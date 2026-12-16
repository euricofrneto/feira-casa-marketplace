-- Liga campanhas (mktplace_feira_campaigns) a um banner real
-- (mktplace_feira_ad_banners) quando o tipo da campanha é 'popup' ou
-- 'banner' — permite subir a imagem na própria tela de campanhas e ela
-- passar a valer de verdade na rotação de banners do site.

ALTER TABLE public.mktplace_feira_campaigns
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.mktplace_feira_ad_banners
  ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES public.mktplace_feira_campaigns(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ad_banners_campaign_id ON public.mktplace_feira_ad_banners(campaign_id);
