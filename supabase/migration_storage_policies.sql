-- ═══════════════════════════════════════════════════════════════════════════
-- STORAGE BUCKET POLICIES
-- Run in: Supabase Dashboard → SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- product-images bucket
-- ─────────────────────────────────────────────────────────────────────────────

-- Create bucket if not exists (run only once — safe if already exists)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  10485760,  -- 10 MB
  ARRAY['image/jpeg','image/png','image/webp','image/gif','image/avif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760;

-- Drop old policies to avoid conflicts
DROP POLICY IF EXISTS "product_images_select"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_insert"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_update"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete"   ON storage.objects;
DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;

-- Public read (anyone can view product images)
CREATE POLICY "product_images_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

-- Authenticated users can INSERT (upload)
CREATE POLICY "product_images_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images');

-- Authenticated users can UPDATE (overwrite)
CREATE POLICY "product_images_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images');

-- Authenticated users can DELETE their own files
CREATE POLICY "product_images_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images');


-- ─────────────────────────────────────────────────────────────────────────────
-- catalog-images bucket
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-images',
  'catalog-images',
  true,
  10485760,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "catalog_images_select" ON storage.objects;
DROP POLICY IF EXISTS "catalog_images_insert" ON storage.objects;
DROP POLICY IF EXISTS "catalog_images_update" ON storage.objects;

CREATE POLICY "catalog_images_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'catalog-images');

CREATE POLICY "catalog_images_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'catalog-images');

CREATE POLICY "catalog_images_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'catalog-images');


-- ─────────────────────────────────────────────────────────────────────────────
-- site-assets bucket
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('site-assets', 'site-assets', true, 5242880)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "site_assets_select" ON storage.objects;
DROP POLICY IF EXISTS "site_assets_insert" ON storage.objects;

CREATE POLICY "site_assets_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-assets');

CREATE POLICY "site_assets_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-assets');
