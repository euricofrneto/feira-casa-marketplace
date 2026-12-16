-- Migration to support structured variations inside mktplace_feira_products
-- Safe to re-run

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_variable BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS variations JSONB DEFAULT '[]'::jsonb;
