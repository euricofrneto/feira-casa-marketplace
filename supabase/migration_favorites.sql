-- User favorites / wishlist
-- Run in: Supabase Dashboard → SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_favorites (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,   -- auth.users.id (UC)
  product_id UUID    NOT NULL REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.mktplace_feira_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "favorites_owner" ON public.mktplace_feira_favorites
  FOR ALL USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_favorites_user    ON public.mktplace_feira_favorites (user_id);
CREATE INDEX IF NOT EXISTS idx_favorites_product ON public.mktplace_feira_favorites (product_id);
