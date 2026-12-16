-- Bucket público para imagens de produtos (portal feirante / POS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  10485760, -- 10MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Product images são públicas" ON storage.objects;
CREATE POLICY "Product images são públicas" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Feirantes fazem upload de product images" ON storage.objects;
CREATE POLICY "Feirantes fazem upload de product images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Feirantes deletam product images" ON storage.objects;
CREATE POLICY "Feirantes deletam product images" ON storage.objects
  FOR DELETE USING (bucket_id = 'product-images');
