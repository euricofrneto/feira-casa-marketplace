-- Script de Migração: Nova Arquitetura de Pontos de Venda e Produtos
-- Este script permite que os Feirantes tenham múltiplas "Barracas" (Pontos de Venda),
-- cada uma podendo atuar em várias feiras e com estoques independentes.

-- 1. Nova Tabela: Pontos de Venda (mktplace_feira_pos)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_pos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID NOT NULL REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'barraca', -- barraca, loja_fisica
  banner_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS: Pontos de Venda
ALTER TABLE public.mktplace_feira_pos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Pontos de venda são públicos" ON public.mktplace_feira_pos FOR SELECT USING (true);
CREATE POLICY "Feirantes gerenciam seus pontos" ON public.mktplace_feira_pos FOR ALL USING (producer_id = auth.uid());

-- Trigger for updated_at
CREATE TRIGGER update_pos_updated_at BEFORE UPDATE ON public.mktplace_feira_pos FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- 2. Nova Tabela: Vínculo do Ponto de Venda com as Feiras (mktplace_feira_pos_fairs)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_pos_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pos_id UUID NOT NULL REFERENCES public.mktplace_feira_pos(id) ON DELETE CASCADE,
  fair_id UUID NOT NULL REFERENCES public.mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pos_id, fair_id)
);

-- RLS: Vínculos de Feiras
ALTER TABLE public.mktplace_feira_pos_fairs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Vínculos de feiras são públicos" ON public.mktplace_feira_pos_fairs FOR SELECT USING (true);
CREATE POLICY "Donos do Ponto gerenciam suas feiras" ON public.mktplace_feira_pos_fairs FOR ALL USING (
  EXISTS (SELECT 1 FROM public.mktplace_feira_pos WHERE id = pos_id AND producer_id = auth.uid())
);

-- 3. Atualizando Produtos (mktplace_feira_products)
-- Adicionando a coluna pos_id (Ponto de Venda)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='pos_id') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN pos_id UUID REFERENCES public.mktplace_feira_pos(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Atualizar RLS de Produtos para refletir o pos_id
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON public.mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON public.mktplace_feira_products FOR ALL USING (
  producer_id = auth.uid() OR
  EXISTS (SELECT 1 FROM public.mktplace_feira_pos WHERE id = pos_id AND producer_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

SELECT 'Nova arquitetura de Pontos de Venda implementada com sucesso!' AS status;
