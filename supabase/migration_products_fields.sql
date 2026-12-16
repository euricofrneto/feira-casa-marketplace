-- Add is_active and category text fields to mktplace_feira_products
-- Run in Supabase SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS category TEXT;

-- Backfill category from category_id if available
UPDATE public.mktplace_feira_products p
SET category = c.name
FROM public.mktplace_feira_categories c
WHERE p.category_id = c.id
  AND p.category IS NULL;

-- Update RLS: allow vendor to manage their own products via admin service role
-- (admin client bypasses RLS, so this is just for public client access)
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON public.mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON public.mktplace_feira_products
  FOR ALL
  USING (
    producer_id IN (
      SELECT id FROM public.mktplace_feira_producers
      WHERE user_id = auth.uid() OR id = auth.uid()
    )
  );
