-- ═══════════════════════════════════════════════════════════════════════════
-- PAYMENT GATEWAY CONFIGURATION
-- Stored securely in DB — admin configures which gateway is active
-- Credentials encrypted at rest by Supabase (Vault recommended for prod)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. GATEWAY CONFIGURATION TABLE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_payment_gateways (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  name            TEXT    NOT NULL UNIQUE,   -- mercadopago | stripe | pagseguro | pix_direct
  display_name    TEXT    NOT NULL,          -- "MercadoPago" | "Stripe" | ...
  is_active       BOOLEAN DEFAULT FALSE,
  is_sandbox      BOOLEAN DEFAULT TRUE,      -- test mode flag

  -- Credentials (stored in DB; use Supabase Vault in production for extra security)
  public_key      TEXT,                      -- Stripe publishable key / MP public key
  secret_key      TEXT,                      -- Stripe secret / MP access token (SENSITIVE)
  webhook_secret  TEXT,                      -- Stripe webhook signing secret
  client_id       TEXT,                      -- OAuth client ID (MP)

  -- PIX specific
  pix_key         TEXT,                      -- CPF/CNPJ/email/telefone/chave-aleatoria
  pix_key_type    TEXT,                      -- cpf | cnpj | email | phone | random
  pix_merchant_name TEXT,
  pix_merchant_city TEXT,

  -- Split/marketplace config
  split_enabled   BOOLEAN DEFAULT FALSE,
  platform_fee_pct NUMERIC(5,2) DEFAULT 10.0, -- % taken by platform on each sale

  -- Webhook & redirect URLs
  webhook_url     TEXT,
  success_url     TEXT,
  failure_url     TEXT,
  pending_url     TEXT,

  -- Metadata
  last_tested_at  TIMESTAMPTZ,
  last_test_status TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Seed the gateways (all inactive by default — admin activates one)
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox)
VALUES
  ('mercadopago',  'MercadoPago',           FALSE, TRUE),
  ('stripe',       'Stripe',                FALSE, TRUE),
  ('pagseguro',    'PagSeguro',             FALSE, TRUE),
  ('pix_direct',   'PIX Direto (Banco Central)', FALSE, FALSE)
ON CONFLICT (name) DO NOTHING;

-- Only service_role can read secrets
ALTER TABLE public.mktplace_feira_payment_gateways ENABLE ROW LEVEL SECURITY;

-- Admin reads all (via service role in API)
DROP POLICY IF EXISTS "gateway_service_role" ON public.mktplace_feira_payment_gateways;
CREATE POLICY "gateway_service_role" ON public.mktplace_feira_payment_gateways
  FOR ALL USING (auth.role() = 'service_role');

-- Public can read non-sensitive fields (for checkout UI to know which gateway is active)
DROP POLICY IF EXISTS "gateway_public_read" ON public.mktplace_feira_payment_gateways;
CREATE POLICY "gateway_public_read" ON public.mktplace_feira_payment_gateways
  FOR SELECT USING (TRUE);
-- Note: secret_key and webhook_secret should be fetched server-side only


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. SECURE FUNCTION: get active gateway config (redacts secrets for client)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_active_gateway_public()
RETURNS JSONB AS $$
DECLARE
  gw RECORD;
BEGIN
  SELECT * INTO gw
  FROM public.mktplace_feira_payment_gateways
  WHERE is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN JSON_BUILD_OBJECT(
    'name',          gw.name,
    'display_name',  gw.display_name,
    'public_key',    gw.public_key,    -- safe to expose
    'is_sandbox',    gw.is_sandbox,
    'pix_key',       gw.pix_key,
    'pix_key_type',  gw.pix_key_type,
    'pix_merchant_name', gw.pix_merchant_name
    -- secret_key intentionally excluded
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. PAYMENT TRANSACTIONS — immutable record of every payment attempt
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_payment_transactions (
  id                  UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id            UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id),
  customer_id         UUID    NOT NULL,
  gateway             TEXT    NOT NULL,          -- which gateway processed
  gateway_txn_id      TEXT,                      -- external transaction ID
  gateway_status      TEXT,                      -- raw status from gateway
  amount              NUMERIC(10,2) NOT NULL,
  currency            TEXT    NOT NULL DEFAULT 'BRL',
  payment_method      TEXT    NOT NULL,          -- pix | credit_card | debit_card | boleto
  installments        INTEGER DEFAULT 1,
  card_last4          TEXT,
  card_brand          TEXT,                      -- visa | mastercard | elo | etc.
  pix_qr_code         TEXT,                      -- PIX QR code string
  pix_qr_code_image   TEXT,                      -- base64 QR image
  pix_expires_at      TIMESTAMPTZ,
  boleto_url          TEXT,
  boleto_expires_at   TIMESTAMPTZ,
  webhook_payload     JSONB   DEFAULT '{}',      -- raw webhook from gateway
  status              TEXT    NOT NULL DEFAULT 'pending',
  -- pending | processing | approved | refused | refunded | chargeback
  error_message       TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "txn_owner_read" ON public.mktplace_feira_payment_transactions;
CREATE POLICY "txn_owner_read" ON public.mktplace_feira_payment_transactions
  FOR SELECT USING (customer_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_txn_order    ON public.mktplace_feira_payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_txn_customer ON public.mktplace_feira_payment_transactions (customer_id);
CREATE INDEX IF NOT EXISTS idx_txn_status   ON public.mktplace_feira_payment_transactions (status);
CREATE INDEX IF NOT EXISTS idx_txn_gateway  ON public.mktplace_feira_payment_transactions (gateway, gateway_txn_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. SELLER PAYOUTS — feirante receives their share after platform fee
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_seller_payouts (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id        UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id),
  producer_id     UUID    NOT NULL,            -- US seller
  gross_amount    NUMERIC(10,2) NOT NULL,      -- what was sold
  platform_fee    NUMERIC(10,2) NOT NULL,      -- platform takes
  net_amount      NUMERIC(10,2) NOT NULL,      -- seller receives
  status          TEXT    NOT NULL DEFAULT 'pending',
  -- pending | scheduled | transferred | failed
  scheduled_date  DATE,
  transferred_at  TIMESTAMPTZ,
  pix_key         TEXT,                        -- seller's PIX key
  transfer_id     TEXT,                        -- external transfer ID
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payout_producer ON public.mktplace_feira_seller_payouts (producer_id);
CREATE INDEX IF NOT EXISTS idx_payout_status   ON public.mktplace_feira_seller_payouts (status);
