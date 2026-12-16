-- Candidatos a franqueado — /admin/crm/franqueados.
-- Tabela dedicada: os campos (NPS, % onboarding, capacidade de investimento,
-- status jurídico, etapa do funil de franquia) não correspondem ao shape
-- genérico já usado por mktplace_feira_crm_leads (Kanban de leads em
-- /admin/crm, que usa stage/notes/history para leads em geral).

CREATE TABLE IF NOT EXISTS mktplace_feira_franchisee_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cidade TEXT,
  estado TEXT,
  territorio_interesse TEXT,
  capacidade_investimento TEXT, -- 'R$150k' | 'R$300k' | 'R$500k+'
  status_juridico TEXT DEFAULT 'PF', -- 'PF' | 'PJ'
  nps_score INTEGER DEFAULT 0 CHECK (nps_score BETWEEN 0 AND 100),
  etapa TEXT DEFAULT 'prospecto', -- prospecto | contato | proposta | negociacao | onboarding
  onboarding_pct INTEGER DEFAULT 0 CHECK (onboarding_pct BETWEEN 0 AND 100),
  experiencia_anterior TEXT,
  como_conheceu TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_franchise_territories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT UNIQUE NOT NULL,
  status TEXT DEFAULT 'disponivel', -- disponivel | negociando | fechado
  responsavel_lead_id UUID REFERENCES mktplace_feira_franchisee_leads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_franchisee_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_franchise_territories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia candidatos franqueado" ON mktplace_feira_franchisee_leads;
CREATE POLICY "Admin gerencia candidatos franqueado" ON mktplace_feira_franchisee_leads FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia territorios" ON mktplace_feira_franchise_territories;
CREATE POLICY "Admin gerencia territorios" ON mktplace_feira_franchise_territories FOR ALL USING (public.is_admin());

-- Seed inicial dos territórios de expansão acompanhados hoje (sem responsável
-- vinculado ainda — isso é preenchido conforme candidatos reais avançam).
INSERT INTO mktplace_feira_franchise_territories (nome, status) VALUES
  ('SP-Interior', 'disponivel'),
  ('PR', 'disponivel'),
  ('CE', 'disponivel'),
  ('PE', 'disponivel'),
  ('AM', 'disponivel'),
  ('SC', 'disponivel')
ON CONFLICT (nome) DO NOTHING;
