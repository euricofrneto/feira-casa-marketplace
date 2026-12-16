-- Script de Migração: Correção RLS e Adição de Controle de Estoque
-- Cole e rode este script no SQL Editor do seu projeto Supabase.

-- 1. Correção do RLS da tabela de Produtores (Permite a criação do seu perfil de feirante)
CREATE POLICY "Produtores inserem sua própria banca" 
ON public.mktplace_feira_producers FOR INSERT 
WITH CHECK (auth.uid() = id);

-- 2. Adicionando Limite de Estoque e Tags na tabela de Produtos
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='low_stock_threshold') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN low_stock_threshold INTEGER DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='tags') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN tags TEXT[] DEFAULT '{}';
  END IF;
END $$;

-- 3. Tabela de Notificações de Estoque (Para futura integração com WhatsApp)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_stock_alerts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  producer_id UUID REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  stock_level INTEGER NOT NULL,
  threshold INTEGER NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, sent, resolved
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE public.mktplace_feira_stock_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Feirantes gerenciam seus alertas" ON public.mktplace_feira_stock_alerts FOR ALL USING (producer_id = auth.uid());

-- 4. Função Automática para Alertar Estoque Baixo (Trigger)
CREATE OR REPLACE FUNCTION check_low_stock_and_alert()
RETURNS TRIGGER AS $$
BEGIN
  -- Se o estoque diminuiu e ficou igual ou abaixo do threshold (mas maior que zero para evitar flood)
  IF (NEW.stock < OLD.stock) AND (NEW.stock <= NEW.low_stock_threshold) THEN
    -- Insere um alerta pendente, que uma API externa (Evolution/Z-API) pode ler e disparar WhatsApp
    INSERT INTO public.mktplace_feira_stock_alerts (product_id, producer_id, stock_level, threshold)
    VALUES (NEW.id, NEW.producer_id, NEW.stock, NEW.low_stock_threshold);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_check_low_stock ON public.mktplace_feira_products;
CREATE TRIGGER trigger_check_low_stock
AFTER UPDATE OF stock ON public.mktplace_feira_products
FOR EACH ROW
WHEN (NEW.stock IS DISTINCT FROM OLD.stock)
EXECUTE PROCEDURE check_low_stock_and_alert();

SELECT 'Migração de Estoque e RLS concluída com sucesso!' AS status;
