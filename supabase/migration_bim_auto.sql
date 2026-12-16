-- Cálculo automático do HEART Framework (a partir de pedidos/devoluções/
-- favoritos reais) + config de tracking (GA4/Meta Pixel/Hotjar).

-- 1. Guarda, ao lado do score, uma explicação curta de como ele foi calculado
-- (não confundir com `notes`, que continua sendo o comentário livre do admin).
ALTER TABLE mktplace_feira_heart_scores
  ADD COLUMN IF NOT EXISTS formula_label TEXT;

-- 2. Config de tracking (GA4/Meta Pixel/Hotjar), reaproveitando a tabela
-- genérica de admin_settings já usada por outras integrações (whatsapp_ai_config
-- etc). Semeia com o measurement ID que já estava hardcoded em
-- src/components/AnalyticsScripts.tsx, para não quebrar o rastreamento atual.
INSERT INTO mktplace_feira_admin_settings (key, value)
VALUES (
  'tracking_config',
  '{
    "ga4_measurement_id": "G-WM9EDYWWEC",
    "ga4_active": true,
    "ga4_property_id": "",
    "meta_pixel_id": "",
    "meta_pixel_active": false,
    "meta_access_token": "",
    "hotjar_site_id": "",
    "hotjar_active": false
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;
