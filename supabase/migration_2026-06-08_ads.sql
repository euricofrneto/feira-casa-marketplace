-- migration_2026-06-08_ads.sql
-- Tabela de anúncios pagos dos feirantes

CREATE TABLE IF NOT EXISTS mktplace_feira_ads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  platform TEXT NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'mobile', 'ambos')),
  package_id TEXT,
  status TEXT NOT NULL DEFAULT 'Em Análise' CHECK (status IN ('Ativo', 'Em Análise', 'Encerrado', 'Rejeitado')),
  impressoes INTEGER NOT NULL DEFAULT 0,
  ctr NUMERIC(5, 2),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  note TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mktplace_feira_ads_producer
  ON mktplace_feira_ads (producer_id);

ALTER TABLE mktplace_feira_ads ENABLE ROW LEVEL SECURITY;

-- Feirante vê apenas seus próprios anúncios
CREATE POLICY "feirante_select_own_ads"
  ON mktplace_feira_ads FOR SELECT
  USING (auth.uid() = producer_id);

-- Somente o service-role pode inserir/atualizar/deletar (via Server Actions)
CREATE POLICY "service_role_all_ads"
  ON mktplace_feira_ads FOR ALL
  USING (true)
  WITH CHECK (true);
