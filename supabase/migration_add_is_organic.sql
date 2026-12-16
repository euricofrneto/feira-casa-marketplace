-- Adiciona a coluna is_organic na tabela de produtos
ALTER TABLE public.mktplace_feira_products 
ADD COLUMN IF NOT EXISTS is_organic BOOLEAN DEFAULT FALSE;
