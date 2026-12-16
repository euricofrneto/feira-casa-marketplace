-- Storage bucket para imagens do catálogo global
-- Execute no Supabase Dashboard > SQL Editor

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-images',
  'catalog-images',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Permite qualquer um visualizar
CREATE POLICY "Catalog images são públicas" ON storage.objects
  FOR SELECT USING (bucket_id = 'catalog-images');

-- Só admins (service role) podem fazer upload — o código usa supabaseAdmin
CREATE POLICY "Admins fazem upload de imagens do catálogo" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'catalog-images');

CREATE POLICY "Admins deletam imagens do catálogo" ON storage.objects
  FOR DELETE USING (bucket_id = 'catalog-images');
