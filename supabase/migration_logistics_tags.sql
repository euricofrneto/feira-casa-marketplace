-- Migration: Criar tabela de tags e categorias de logística para as feiras
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_tags (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  name          TEXT        NOT NULL,
  group_type    TEXT        NOT NULL, -- 'tipo_feira', 'modalidade', 'periodicidade'
  color         TEXT        DEFAULT '#125d30',
  created_at    TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_logistics_tags_name_group_unique UNIQUE (name, group_type)
);

ALTER TABLE public.mktplace_feira_logistics_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_logistics_tags" ON public.mktplace_feira_logistics_tags
  FOR ALL USING (true) WITH CHECK (true);

-- Inserir alguns dados iniciais padrão
INSERT INTO public.mktplace_feira_logistics_tags (name, group_type, color) VALUES
-- Tipos de Feira
('Feira Livre', 'tipo_feira', '#125d30'),
('Feira de Orgânicos', 'tipo_feira', '#15803d'),
('Feira Agroecológica', 'tipo_feira', '#166534'),
('Mercado Municipal', 'tipo_feira', '#0284c7'),
('Outro', 'tipo_feira', '#6b7280'),

-- Modalidade
('Varejo', 'modalidade', '#4f46e5'),
('Atacado', 'modalidade', '#7c3aed'),
('Misto (Atacado e Varejo)', 'modalidade', '#2563eb'),

-- Periodicidade
('Diária', 'periodicidade', '#ea580c'),
('Semanal', 'periodicidade', '#d97706'),
('Quinzenal', 'periodicidade', '#ca8a04'),
('Mensal', 'periodicidade', '#65a30d')
ON CONFLICT (name, group_type) DO NOTHING;
