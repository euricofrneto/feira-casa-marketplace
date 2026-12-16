-- Dados reais para a tela CRM > Insiders & Insights (hoje 100% mock).
-- NPS, risco de churn, oportunidades de crescimento, funcionalidades
-- pedidas e o feed de insights não são calculados em nenhum lugar do
-- sistema — por isso esta tabela é de ENTRADA MANUAL (o time de CRM
-- alimenta pela própria tela), em vez de inventar um cálculo automático
-- sem dados reais por trás.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_insights (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  kind       TEXT NOT NULL, -- 'nps' | 'churn' | 'opportunity' | 'feature_request' | 'insight'
  data       JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_crm_insights ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights;
CREATE POLICY "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de CRM Insights criada (vazia — alimentada manualmente pela tela).' AS status;
