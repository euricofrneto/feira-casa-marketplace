-- Remove constraint on producer_id + title que impedia o mesmo vendedor de ter o mesmo produto em barracas diferentes
DROP INDEX IF EXISTS idx_products_vendor_title_unique;

-- Create constraint on pos_id + title so that a vendor can have the same product across multiple POS
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_pos_title_unique
  ON public.mktplace_feira_products (pos_id, lower(title))
  WHERE pos_id IS NOT NULL;
