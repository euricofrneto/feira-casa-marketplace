-- Tabela de configurações de webhooks (inbound e outbound)
-- Vincula cada webhook a uma credencial salva em mktplace_credentials

CREATE TABLE IF NOT EXISTS mktplace_webhook_configs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text        NOT NULL UNIQUE,
  service       text        NOT NULL,
  webhook_url   text        NOT NULL,
  direction     text        NOT NULL DEFAULT 'outbound'
                            CHECK (direction IN ('inbound', 'outbound')),
  credential_id uuid        REFERENCES mktplace_credentials(id) ON DELETE SET NULL,
  events        text[]      DEFAULT '{}',
  extra_headers jsonb       DEFAULT '{}',
  is_active     boolean     DEFAULT true,
  description   text,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

ALTER TABLE mktplace_webhook_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_only" ON mktplace_webhook_configs
  USING (auth.role() = 'service_role');

-- Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER webhook_configs_updated_at
  BEFORE UPDATE ON mktplace_webhook_configs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ── Dados iniciais ──────────────────────────────────────────────────────────

-- Config do Mercado Pago (inbound) — referencia o webhook secret já cadastrado
INSERT INTO mktplace_webhook_configs
  (name, service, webhook_url, direction, credential_id, events, description)
SELECT
  'mercadopago_inbound',
  'mercadopago',
  'https://feira.casa/api/webhooks/mercadopago',
  'inbound',
  c.id,
  ARRAY['payment'],
  'Webhook de pagamento do Mercado Pago'
FROM mktplace_credentials c
WHERE c.service_name = 'mercadopago_webhook_secret'
ON CONFLICT (name) DO NOTHING;
