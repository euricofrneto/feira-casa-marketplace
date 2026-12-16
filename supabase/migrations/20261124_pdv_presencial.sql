-- PDV Presencial: adiciona suporte a vendas na banca ao modelo de pedidos existente
-- Rodado em: 2026-11-24

-- 1. Novas colunas na tabela de pedidos
ALTER TABLE mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS sale_type         TEXT    NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS pos_id            UUID    REFERENCES mktplace_feira_pos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS walk_in_customer  TEXT,
  ADD COLUMN IF NOT EXISTS payment_qr_code   TEXT,
  ADD COLUMN IF NOT EXISTS payment_qr_base64 TEXT,
  ADD COLUMN IF NOT EXISTS payment_link      TEXT;

-- sale_type aceita apenas os valores definidos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'mktplace_feira_user_orders'
      AND constraint_name = 'mktplace_feira_user_orders_sale_type_check'
  ) THEN
    ALTER TABLE mktplace_feira_user_orders
      ADD CONSTRAINT mktplace_feira_user_orders_sale_type_check
      CHECK (sale_type IN ('online', 'presencial'));
  END IF;
END $$;

-- 2. Estender payment_method para incluir 'dinheiro' (venda à vista na banca)
-- Remove a constraint antiga se existir, e recria com o novo valor permitido
DO $$
DECLARE
  _constraint_name text;
BEGIN
  SELECT constraint_name INTO _constraint_name
  FROM information_schema.table_constraints
  WHERE table_name = 'mktplace_feira_user_orders'
    AND constraint_type = 'CHECK'
    AND constraint_name ILIKE '%payment_method%'
  LIMIT 1;

  IF _constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE mktplace_feira_user_orders DROP CONSTRAINT %I', _constraint_name);
  END IF;

  ALTER TABLE mktplace_feira_user_orders
    ADD CONSTRAINT mktplace_feira_user_orders_payment_method_check
    CHECK (payment_method IN ('pix','credit_card','boleto','dinheiro','link'));
EXCEPTION WHEN others THEN
  -- Se não houver constraint anterior, apenas adiciona a nova
  BEGIN
    ALTER TABLE mktplace_feira_user_orders
      ADD CONSTRAINT mktplace_feira_user_orders_payment_method_check
      CHECK (payment_method IN ('pix','credit_card','boleto','dinheiro','link'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- 3. Índices para buscas no painel presencial
CREATE INDEX IF NOT EXISTS idx_orders_sale_type ON mktplace_feira_user_orders (sale_type);
CREATE INDEX IF NOT EXISTS idx_orders_pos_id    ON mktplace_feira_user_orders (pos_id) WHERE pos_id IS NOT NULL;
