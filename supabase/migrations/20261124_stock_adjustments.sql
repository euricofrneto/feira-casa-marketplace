-- Ajustes de estoque: fonte de dados para o cálculo de desperdício
CREATE TABLE IF NOT EXISTS mktplace_feira_stock_adjustments (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  producer_id  UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id   UUID        NOT NULL REFERENCES mktplace_feira_products(id) ON DELETE CASCADE,
  pos_id       UUID        REFERENCES mktplace_feira_pos(id) ON DELETE SET NULL,
  quantity     NUMERIC     NOT NULL CHECK (quantity > 0),
  reason       TEXT        NOT NULL CHECK (reason IN ('perda','quebra','estragado','doacao','consumo_proprio','sobra_feira','outros')),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_adj_producer ON mktplace_feira_stock_adjustments (producer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_adj_product  ON mktplace_feira_stock_adjustments (product_id);

-- RLS: feirante vê só os próprios ajustes; admin vê tudo via service_role
ALTER TABLE mktplace_feira_stock_adjustments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feirante_own_adjustments" ON mktplace_feira_stock_adjustments
  FOR ALL USING (auth.uid() = producer_id);
