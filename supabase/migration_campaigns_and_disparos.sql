-- Tabelas reais para duas telas que hoje só existem como mock local:
-- 1) "Campanhas & Popups" (Marketing > Comunicação) — hoje só salva no
--    localStorage do navegador (some ao limpar cache, não aparece pra
--    outro admin).
-- 2) "Disparos" (CRM) — hoje o botão "Agendar Disparo" não salva nada.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_campaigns (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome        TEXT NOT NULL,
  tipo        TEXT NOT NULL DEFAULT 'popup', -- popup | banner | email | push | social
  publico     TEXT,
  data_inicio DATE,
  data_fim    DATE,
  orcamento   TEXT,
  status      TEXT NOT NULL DEFAULT 'ativa', -- ativa | pausada | encerrada
  impressoes  INTEGER NOT NULL DEFAULT 0,
  conversoes  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.mktplace_feira_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia campanhas" ON public.mktplace_feira_campaigns;
CREATE POLICY "Admin gerencia campanhas" ON public.mktplace_feira_campaigns FOR ALL USING (true) WITH CHECK (true);
-- Nota: escrita real acontece via server actions com a service-role key
-- (bypassa RLS); a policy acima só evita bloquear leituras administrativas
-- diretas caso alguma tela ainda leia via client no futuro.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_disparos (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  channel      TEXT NOT NULL DEFAULT 'whatsapp', -- email | whatsapp
  target       TEXT NOT NULL,
  message      TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'agendado', -- agendado | enviado | cancelado
  count        INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.mktplace_feira_crm_disparos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos;
CREATE POLICY "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabelas de campanhas e disparos criadas com sucesso.' AS status;
