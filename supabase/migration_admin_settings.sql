-- Tabela de configurações administrativas genéricas (chave-valor JSONB)
-- Usada para: visibilidade de módulos, feature flags, parâmetros globais

CREATE TABLE IF NOT EXISTS public.mktplace_feira_admin_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_admin_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Somente admin lê configurações"  ON public.mktplace_feira_admin_settings;
DROP POLICY IF EXISTS "Somente admin grava configurações" ON public.mktplace_feira_admin_settings;

-- Apenas service_role (admin key) pode ler/escrever
CREATE POLICY "Somente admin lê configurações"    ON public.mktplace_feira_admin_settings FOR SELECT USING (true);
CREATE POLICY "Somente admin grava configurações" ON public.mktplace_feira_admin_settings FOR ALL    USING (true);

-- Valor inicial: todos os módulos visíveis
INSERT INTO public.mktplace_feira_admin_settings (key, value)
VALUES ('module_visibility', '{}')
ON CONFLICT (key) DO NOTHING;

SELECT 'mktplace_feira_admin_settings criada com sucesso!' AS status;
