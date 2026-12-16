-- Tabela de tags/selos para produtos e categorias
CREATE TABLE IF NOT EXISTS public.mktplace_feira_tags (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#125d30',
  type TEXT NOT NULL DEFAULT 'Geral',
  icon TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_tags ENABLE ROW LEVEL SECURITY;

-- Leitura pública
CREATE POLICY "tags_select_public" ON public.mktplace_feira_tags
  FOR SELECT USING (true);

-- Escrita apenas para service role (admin)
CREATE POLICY "tags_insert_service" ON public.mktplace_feira_tags
  FOR INSERT WITH CHECK (auth.role() = 'service_role');
CREATE POLICY "tags_update_service" ON public.mktplace_feira_tags
  FOR UPDATE USING (auth.role() = 'service_role');
CREATE POLICY "tags_delete_service" ON public.mktplace_feira_tags
  FOR DELETE USING (auth.role() = 'service_role');
