-- Add missing core columns to mktplace_feira_products
-- The table was created without price, unit, stock, which are needed by
-- the portal (Meus Produtos) and the POS wizard product forms.
-- Safe to re-run (uses ADD COLUMN IF NOT EXISTS).
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS price            NUMERIC(10,2)  DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unit             TEXT           DEFAULT 'unidade',
  ADD COLUMN IF NOT EXISTS stock            INTEGER        DEFAULT 0,
  ADD COLUMN IF NOT EXISTS category         TEXT,
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN        DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS tags             TEXT[]         DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER     DEFAULT 0;

-- Backfill promotion_price → price for any existing rows
UPDATE public.mktplace_feira_products
SET price = promotion_price
WHERE price = 0 AND promotion_price IS NOT NULL AND promotion_price > 0;

-- The UNIQUE constraint on title prevents vendors from selling the same
-- product name as another vendor. Remove it so multiple vendors can list
-- the same product (e.g. "Tomate").
ALTER TABLE public.mktplace_feira_products
  DROP CONSTRAINT IF EXISTS mktplace_feira_products_title_key;

-- Composite unique: same vendor cannot list the same title twice,
-- but different vendors can.
-- (producer_id can be NULL for catalog-only entries, so we use a partial index)
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_vendor_title_unique
  ON public.mktplace_feira_products (producer_id, lower(title))
  WHERE producer_id IS NOT NULL;
