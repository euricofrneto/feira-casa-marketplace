-- Fix: mktplace_feira_pos cannot be created via admin for partners that have
-- no corresponding record in mktplace_feira_profiles (required FK for producers).
--
-- 1. Backfill mktplace_feira_profiles for all existing partners
-- 2. Add trigger to auto-create profile when a partner is inserted
-- 3. Backfill mktplace_feira_producers for partners that already have a profile
--    but no producer record (so admin can create PDVs for them)
--
-- Run in: Supabase Dashboard → SQL Editor

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Backfill profiles from partners (safe: INSERT ... ON CONFLICT DO NOTHING)
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
SELECT
  p.id,
  p.email,
  COALESCE(p.business_name, p.full_name, 'Feirante') AS full_name,
  (CASE WHEN p.user_type::text = 'partner' THEN 'feirante' ELSE COALESCE(p.user_type::text, 'feirante') END)::user_role AS user_type,
  p.created_at
FROM public.mktplace_feira_partners p
WHERE NOT EXISTS (
  SELECT 1 FROM public.mktplace_feira_profiles pr WHERE pr.id = p.id
)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Backfill producers for partners that now have a profile but no producer
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
SELECT
  p.id,
  COALESCE(p.business_name, p.full_name, 'Minha Banca') AS stall_name,
  CASE WHEN p.status = 'approved' THEN 'approved' ELSE 'pending' END,
  p.created_at
FROM public.mktplace_feira_partners p
WHERE EXISTS (
  SELECT 1 FROM public.mktplace_feira_profiles pr WHERE pr.id = p.id
)
AND NOT EXISTS (
  SELECT 1 FROM public.mktplace_feira_producers pr WHERE pr.id = p.id
)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Trigger: auto-create profile + producer when a new partner is inserted
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_sync_partner_to_producer()
RETURNS TRIGGER AS $$
BEGIN
  -- Ensure profile exists
  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.business_name, NEW.full_name, 'Feirante'),
    (CASE WHEN NEW.user_type::text = 'partner' THEN 'feirante' ELSE COALESCE(NEW.user_type::text, 'feirante') END)::user_role,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  -- Ensure producer exists
  INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.business_name, NEW.full_name, 'Minha Banca'),
    CASE WHEN NEW.status = 'approved' THEN 'approved' ELSE 'pending' END,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_partner_to_producer ON public.mktplace_feira_partners;

CREATE TRIGGER trg_sync_partner_to_producer
  AFTER INSERT OR UPDATE OF status ON public.mktplace_feira_partners
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_partner_to_producer();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Optional: add 'status' column to mktplace_feira_pos for better tracking
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS document_status TEXT DEFAULT 'pending';
