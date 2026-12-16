-- Rastreia a importação WordPress (WooCommerce + Dokan) -> Supabase, pra
-- rodar a importação várias vezes sem duplicar feirante/produto já trazido.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_wp_import_map (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  wp_type      TEXT NOT NULL,          -- 'vendor' | 'product'
  wp_id        BIGINT NOT NULL,        -- ID original no WordPress (wp_users.ID ou wp_posts.ID)
  supabase_id  UUID NOT NULL,          -- id correspondente em mktplace_feira_partners/producers/products
  imported_at  TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_wp_import_map_unique UNIQUE (wp_type, wp_id)
);

ALTER TABLE public.mktplace_feira_wp_import_map ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia import map" ON public.mktplace_feira_wp_import_map;
CREATE POLICY "Admin gerencia import map" ON public.mktplace_feira_wp_import_map FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de mapeamento de importação do WordPress criada.' AS status;
