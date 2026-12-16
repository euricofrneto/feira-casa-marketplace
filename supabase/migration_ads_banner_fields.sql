-- Adiciona os campos necessários para o anúncio do feirante (mktplace_feira_ads)
-- carregar imagem mobile dedicada e um redirecionamento estruturado (loja/url),
-- espelhando as colunas já existentes em mktplace_feira_ad_banners.

ALTER TABLE mktplace_feira_ads
  ADD COLUMN IF NOT EXISTS mobile_image_url TEXT,
  ADD COLUMN IF NOT EXISTS link_type TEXT NOT NULL DEFAULT 'loja',
  ADD COLUMN IF NOT EXISTS target_id UUID,
  ADD COLUMN IF NOT EXISTS cta TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage
    WHERE table_name = 'mktplace_feira_ads' AND constraint_name = 'mktplace_feira_ads_link_type_check'
  ) THEN
    ALTER TABLE mktplace_feira_ads
      ADD CONSTRAINT mktplace_feira_ads_link_type_check CHECK (link_type IN ('url', 'loja'));
  END IF;
END $$;
