-- Protege contra duplicatas de produtos sem pos_id (producer-level products).
-- A constraint existente idx_products_pos_title_unique cobre apenas pos_id IS NOT NULL.
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_producer_title_no_pos
  ON mktplace_feira_products (producer_id, lower(title))
  WHERE pos_id IS NULL AND producer_id IS NOT NULL;
