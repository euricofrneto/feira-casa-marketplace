-- Script de Migração: Features do Feirante
-- Catálogo Global, Múltiplas Feiras e Solicitação de Saques PIX

-- 1. Catálogo Global de Produtos (Referência para Feirantes)
CREATE TABLE IF NOT EXISTS mktplace_feira_global_catalog (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  category_id UUID REFERENCES mktplace_feira_categories(id),
  title TEXT NOT NULL,
  unit TEXT NOT NULL, -- Ex: kg, unidade, maço
  suggested_price NUMERIC(10,2),
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE mktplace_feira_global_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Catálogo Global é público" ON mktplace_feira_global_catalog;
CREATE POLICY "Catálogo Global é público" ON mktplace_feira_global_catalog FOR SELECT USING (true);

-- 2. Feiras do Feirante (Múltiplas Feiras)
CREATE TABLE IF NOT EXISTS mktplace_feira_producer_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  fair_id UUID REFERENCES mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(producer_id, fair_id)
);

-- RLS
ALTER TABLE mktplace_feira_producer_fairs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feiras do Feirante são públicas" ON mktplace_feira_producer_fairs;
CREATE POLICY "Feiras do Feirante são públicas" ON mktplace_feira_producer_fairs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Feirantes gerenciam suas feiras" ON mktplace_feira_producer_fairs;
CREATE POLICY "Feirantes gerenciam suas feiras" ON mktplace_feira_producer_fairs FOR ALL USING (producer_id = auth.uid());

-- 3. Solicitações de Saque PIX
CREATE TABLE IF NOT EXISTS mktplace_feira_withdrawals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL,
  pix_key TEXT NOT NULL,
  status TEXT DEFAULT 'pendente', -- pendente, processando, concluido, rejeitado
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  notes TEXT
);

-- RLS
ALTER TABLE mktplace_feira_withdrawals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feirantes veem seus saques" ON mktplace_feira_withdrawals;
CREATE POLICY "Feirantes veem seus saques" ON mktplace_feira_withdrawals FOR SELECT USING (producer_id = auth.uid());
DROP POLICY IF EXISTS "Feirantes criam saques" ON mktplace_feira_withdrawals;
CREATE POLICY "Feirantes criam saques" ON mktplace_feira_withdrawals FOR INSERT WITH CHECK (producer_id = auth.uid());

-- Inserir alguns dados iniciais no catálogo global para facilitar os testes
INSERT INTO mktplace_feira_global_catalog (title, unit, suggested_price) VALUES
('Tomate Carmem', 'kg', 8.90),
('Alface Crespa', 'maço', 3.50),
('Banana Prata', 'kg', 6.00),
('Cenoura', 'kg', 5.50),
('Batata Inglesa', 'kg', 7.00),
('Cebola', 'kg', 6.50),
('Alho', 'cabeça', 2.00)
ON CONFLICT DO NOTHING;
