-- Adiciona campos SEO à tabela de produtos do catálogo master
ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS meta_title        text,
  ADD COLUMN IF NOT EXISTS meta_description  text;

-- Corrige slugs de categoria com erro de digitação
UPDATE public.mktplace_feira_categories SET slug = 'artesanato' WHERE slug = 'aretsanato';
UPDATE public.mktplace_feira_categories SET slug = 'cogumelos'  WHERE slug = 'cofumelos';
UPDATE public.mktplace_feira_categories SET slug = 'temperos'   WHERE slug = 'tempeiros';

-- Corrige nomes de produto com erro de digitação (exemplos comuns)
UPDATE public.mktplace_feira_products SET title = 'Maçã Fuji'    WHERE lower(title) = 'maça fuji';
UPDATE public.mktplace_feira_products SET title = 'Maçã Gala'    WHERE lower(title) = 'maça gala';
UPDATE public.mktplace_feira_products SET title = 'Maçã Verde'   WHERE lower(title) = 'maça verde';
