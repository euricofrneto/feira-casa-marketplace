-- BIM — Business Intelligence Manager
-- Tabelas para as páginas /admin/bim/* (Público, Indicadores, Automações).

-- ── Público: personas cadastráveis ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_personas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  regiao_atendida TEXT,
  perfil_compradores TEXT,
  faixa_etaria TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Indicadores manuais por mês (acessos/visitantes/verba) ──────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_marketing_metrics_manual (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ref_month DATE UNIQUE NOT NULL,
  site_visits INTEGER DEFAULT 0,
  unique_visitors INTEGER DEFAULT 0,
  marketing_spend NUMERIC(10,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── North Star Metric ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_north_star (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  metric_name TEXT NOT NULL,
  current_value NUMERIC,
  target_value NUMERIC,
  unit TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── HEART (5 dimensões fixas) ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_heart_scores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  dimension TEXT UNIQUE NOT NULL,
  score INTEGER DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO mktplace_feira_heart_scores (dimension, score) VALUES
  ('happiness', 0), ('engagement', 0), ('adoption', 0),
  ('retention', 0), ('task_success', 0)
ON CONFLICT (dimension) DO NOTHING;

-- ── ICE Score backlog ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_ice_ideas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  impact INTEGER NOT NULL CHECK (impact BETWEEN 1 AND 10),
  confidence INTEGER NOT NULL CHECK (confidence BETWEEN 1 AND 10),
  ease INTEGER NOT NULL CHECK (ease BETWEEN 1 AND 10),
  status TEXT DEFAULT 'backlog',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Central de Automações (cadastro de regras) ──────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_automation_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  trigger_config JSONB DEFAULT '{}',
  action_type TEXT NOT NULL,
  action_config JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── RLS (segunda camada de defesa; as actions usam supabaseAdmin) ───────────
ALTER TABLE mktplace_feira_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_marketing_metrics_manual ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_north_star ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_heart_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_ice_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_automation_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia personas" ON mktplace_feira_personas;
CREATE POLICY "Admin gerencia personas" ON mktplace_feira_personas FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia metricas manuais" ON mktplace_feira_marketing_metrics_manual;
CREATE POLICY "Admin gerencia metricas manuais" ON mktplace_feira_marketing_metrics_manual FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia north star" ON mktplace_feira_north_star;
CREATE POLICY "Admin gerencia north star" ON mktplace_feira_north_star FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia heart" ON mktplace_feira_heart_scores;
CREATE POLICY "Admin gerencia heart" ON mktplace_feira_heart_scores FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia ice" ON mktplace_feira_ice_ideas;
CREATE POLICY "Admin gerencia ice" ON mktplace_feira_ice_ideas FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia automacoes" ON mktplace_feira_automation_rules;
CREATE POLICY "Admin gerencia automacoes" ON mktplace_feira_automation_rules FOR ALL USING (public.is_admin());
