-- Product promotions and featured flag
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_featured        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_on_promotion    BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS promotion_label    TEXT,                        -- e.g. "Promoção da Semana"
  ADD COLUMN IF NOT EXISTS promotion_start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS promotion_end_date   TIMESTAMPTZ;

-- Index for querying active promotions
CREATE INDEX IF NOT EXISTS idx_products_promo
  ON public.mktplace_feira_products (is_on_promotion, promotion_end_date)
  WHERE is_on_promotion = TRUE;

CREATE INDEX IF NOT EXISTS idx_products_featured
  ON public.mktplace_feira_products (is_featured)
  WHERE is_featured = TRUE;
