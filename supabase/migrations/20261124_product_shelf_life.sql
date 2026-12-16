-- Prazo de validade e categoria de frescor por produto
-- Alimenta alertas de vencimento e cálculo de desperdício por produto

ALTER TABLE mktplace_feira_products
  ADD COLUMN IF NOT EXISTS freshness_category TEXT DEFAULT 'outro'
    CHECK (freshness_category IN ('fresco','conserva','industrializado','outro')),
  ADD COLUMN IF NOT EXISTS shelf_life_days     INTEGER;

-- Defaults inteligentes por categoria de frescor:
--   fresco        → 5 dias  (alface, cenoura, frutas, legumes, etc.)
--   conserva      → 60 dias (doces, compotas, geleias, mel, etc.)
--   industrializado → NULL  (sem alerta; data vem da embalagem)
--   outro         → NULL   (indefinido; feirante preenche manualmente)

COMMENT ON COLUMN mktplace_feira_products.freshness_category IS
  'fresco=in natura (3-7d) | conserva=processado artesanal (30-90d) | industrializado=prazo longo | outro';

COMMENT ON COLUMN mktplace_feira_products.shelf_life_days IS
  'Vida útil em dias após a colheita/fabricação. NULL = sem alerta automático.';

-- Índice para alertas de vencimento (produtos frescos com estoque > 0)
CREATE INDEX IF NOT EXISTS idx_products_freshness
  ON mktplace_feira_products (freshness_category, shelf_life_days)
  WHERE is_active = true AND stock > 0;
