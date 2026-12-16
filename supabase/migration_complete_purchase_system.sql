-- ═══════════════════════════════════════════════════════════════════════════
-- COMPLETE PURCHASE SYSTEM MIGRATION
-- Run in: Supabase Dashboard → SQL Editor
-- Covers: user taxonomy IDs, cart, orders (fixed), purchase history
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. USER TAXONOMY — display_id with UC / US / UR prefix
--    UC = User Consumer (compradores B2C)
--    US = User Seller   (feirantes/produtores)
--    UR = User Recipes  (chefs / restaurantes)
--    No two display_ids can be equal (UNIQUE constraint)
-- ─────────────────────────────────────────────────────────────────────────────

-- Helper: generates sequential human-readable IDs
CREATE SEQUENCE IF NOT EXISTS seq_user_display_id START 1000000 INCREMENT 1;

CREATE OR REPLACE FUNCTION generate_display_id(prefix TEXT) RETURNS TEXT AS $$
BEGIN
  RETURN prefix || '-' || LPAD(nextval('seq_user_display_id')::TEXT, 8, '0');
END;
$$ LANGUAGE plpgsql;

-- B2C consumers → UC
ALTER TABLE public.mktplace_feira_userb2c
  ADD COLUMN IF NOT EXISTS display_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS user_type  TEXT NOT NULL DEFAULT 'UC';

UPDATE public.mktplace_feira_userb2c
SET display_id = generate_display_id('UC')
WHERE display_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_userb2c_display_id
  ON public.mktplace_feira_userb2c (display_id);

-- Feirantes/sellers → US
ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS display_id TEXT UNIQUE;

UPDATE public.mktplace_feira_partners
SET display_id = generate_display_id(
  CASE
    WHEN user_type IN ('chef','restaurante') THEN 'UR'
    ELSE 'US'
  END
)
WHERE display_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_display_id
  ON public.mktplace_feira_partners (display_id);

-- Trigger: auto-assign display_id on INSERT for B2C
CREATE OR REPLACE FUNCTION fn_assign_uc_display_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.display_id IS NULL THEN
    NEW.display_id := generate_display_id('UC');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_uc_display_id ON public.mktplace_feira_userb2c;
CREATE TRIGGER trg_assign_uc_display_id
  BEFORE INSERT ON public.mktplace_feira_userb2c
  FOR EACH ROW EXECUTE FUNCTION fn_assign_uc_display_id();

-- Trigger: auto-assign display_id on INSERT for partners
CREATE OR REPLACE FUNCTION fn_assign_us_display_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.display_id IS NULL THEN
    NEW.display_id := generate_display_id(
      CASE WHEN NEW.user_type IN ('chef','restaurante') THEN 'UR' ELSE 'US' END
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_us_display_id ON public.mktplace_feira_partners;
CREATE TRIGGER trg_assign_us_display_id
  BEFORE INSERT ON public.mktplace_feira_partners
  FOR EACH ROW EXECUTE FUNCTION fn_assign_us_display_id();


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. CART — persistent cart per user (session-safe)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.mktplace_feira_carts (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,                 -- references auth.users.id (UC)
  session_id TEXT,                             -- for guest/anonymous carts
  status     TEXT    NOT NULL DEFAULT 'active',-- active | abandoned | converted
  coupon_code TEXT,
  discount_amount NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT cart_user_or_session CHECK (user_id IS NOT NULL OR session_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_cart_items (
  id             UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  cart_id        UUID    NOT NULL REFERENCES public.mktplace_feira_carts(id) ON DELETE CASCADE,
  product_id     UUID    NOT NULL REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  quantity       INTEGER NOT NULL DEFAULT 1,
  unit_price     NUMERIC(10,2) NOT NULL,        -- price captured at add-to-cart time
  variation_data JSONB   DEFAULT '{}',          -- for variable products
  notes          TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (cart_id, product_id)
);

-- RLS: user only sees own cart
ALTER TABLE public.mktplace_feira_carts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_owner" ON public.mktplace_feira_carts
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "cart_items_owner" ON public.mktplace_feira_cart_items
  FOR ALL USING (
    cart_id IN (SELECT id FROM public.mktplace_feira_carts WHERE user_id = auth.uid())
  );


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. ORDERS — fixed + enriched (was referencing profiles, now references userb2c)
-- ─────────────────────────────────────────────────────────────────────────────

-- New comprehensive orders table (replaces the old mktplace_feira_orders if incomplete)
DROP TABLE IF EXISTS public.mktplace_feira_order_items CASCADE;
DROP TABLE IF EXISTS public.mktplace_feira_user_orders CASCADE;

CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_orders (
  id                  UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number        TEXT    UNIQUE NOT NULL,  -- human-readable: ORD-20240101-0001
  customer_id         UUID    NOT NULL,          -- auth.users.id (UC)
  customer_display_id TEXT,                      -- UC-00001234 (denormalized for speed)
  cart_id             UUID    REFERENCES public.mktplace_feira_carts(id),

  -- Delivery
  delivery_method     TEXT    NOT NULL DEFAULT 'delivery', -- delivery | pickup
  delivery_address    JSONB   DEFAULT '{}',      -- {street, number, complement, neighborhood, city, state, zip}
  delivery_fee        NUMERIC(10,2) DEFAULT 0,
  scheduled_date      DATE,
  scheduled_time      TEXT,

  -- Pricing
  subtotal            NUMERIC(10,2) NOT NULL,
  discount_amount     NUMERIC(10,2) DEFAULT 0,
  coupon_code         TEXT,
  service_fee         NUMERIC(10,2) DEFAULT 0,   -- platform fee %
  total_amount        NUMERIC(10,2) NOT NULL,

  -- Payment
  payment_method      TEXT,                      -- pix | credit_card | boleto
  payment_gateway     TEXT,                      -- mercadopago | stripe | pagseguro | pix_direct
  gateway_payment_id  TEXT,                      -- external payment ID from gateway
  gateway_status      TEXT,                      -- gateway-specific status
  paid_at             TIMESTAMPTZ,

  -- Status & tracking
  status              TEXT    NOT NULL DEFAULT 'pendente',
  -- pendente | aguardando_pagamento | pago | preparando | saiu_para_entrega | entregue | cancelado | reembolsado
  cancellation_reason TEXT,
  notes               TEXT,

  -- Metadata
  ip_address          TEXT,
  user_agent          TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_order_items (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id        UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  product_id      UUID    REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  producer_id     UUID,                          -- denormalized for seller lookup
  product_title   TEXT    NOT NULL,              -- snapshot at purchase time
  product_image   TEXT,
  unit_price      NUMERIC(10,2) NOT NULL,
  quantity        INTEGER NOT NULL,
  total_price     NUMERIC(10,2) NOT NULL,
  variation_data  JSONB   DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Order number generator: ORD-YYYYMMDD-NNNN
CREATE OR REPLACE FUNCTION generate_order_number() RETURNS TEXT AS $$
DECLARE
  today TEXT := TO_CHAR(NOW(), 'YYYYMMDD');
  seq   BIGINT;
BEGIN
  SELECT COUNT(*)+1 INTO seq
  FROM public.mktplace_feira_user_orders
  WHERE created_at::DATE = NOW()::DATE;
  RETURN 'ORD-' || today || '-' || LPAD(seq::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

-- Actually let's use a simpler approach for the trigger
CREATE OR REPLACE FUNCTION fn_set_order_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    NEW.order_number := generate_order_number();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_order_number ON public.mktplace_feira_user_orders;
CREATE TRIGGER trg_set_order_number
  BEFORE INSERT ON public.mktplace_feira_user_orders
  FOR EACH ROW EXECUTE FUNCTION fn_set_order_number();

-- RLS
ALTER TABLE public.mktplace_feira_user_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_owner_read" ON public.mktplace_feira_user_orders
  FOR SELECT USING (customer_id = auth.uid());

CREATE POLICY "order_items_owner_read" ON public.mktplace_feira_order_items
  FOR SELECT USING (
    order_id IN (SELECT id FROM public.mktplace_feira_user_orders WHERE customer_id = auth.uid())
  );

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.mktplace_feira_user_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status   ON public.mktplace_feira_user_orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created  ON public.mktplace_feira_user_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.mktplace_feira_order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_producer ON public.mktplace_feira_order_items (producer_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. PURCHASE HISTORY VIEW — easy per-customer history
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.v_customer_purchase_history AS
SELECT
  o.id,
  o.order_number,
  o.customer_id,
  o.customer_display_id,
  o.status,
  o.payment_method,
  o.payment_gateway,
  o.total_amount,
  o.delivery_method,
  o.scheduled_date,
  o.created_at,
  o.paid_at,
  JSON_AGG(
    JSON_BUILD_OBJECT(
      'product_id',    i.product_id,
      'title',         i.product_title,
      'image',         i.product_image,
      'quantity',      i.quantity,
      'unit_price',    i.unit_price,
      'total_price',   i.total_price,
      'producer_id',   i.producer_id
    )
  ) AS items
FROM public.mktplace_feira_user_orders o
JOIN public.mktplace_feira_order_items i ON i.order_id = o.id
GROUP BY o.id;
