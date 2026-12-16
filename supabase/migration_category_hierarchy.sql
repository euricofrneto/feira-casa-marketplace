-- Adiciona hierarquia (pai → filho) em mktplace_feira_categories
ALTER TABLE public.mktplace_feira_categories
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.mktplace_feira_categories(id) ON DELETE SET NULL;

-- Categorias top-level já existentes mantêm parent_id = NULL (são as categorias-pai).
-- Subcategorias devem ter parent_id apontando para a categoria-pai.

-- Exemplo de como criar subcategorias (rode conforme necessidade):
-- INSERT INTO public.mktplace_feira_categories (name, slug, parent_id)
-- SELECT 'Tomates', 'tomates', id FROM public.mktplace_feira_categories WHERE slug = 'legumes' LIMIT 1
-- ON CONFLICT (slug) DO NOTHING;

-- Índice para performance
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.mktplace_feira_categories(parent_id);
