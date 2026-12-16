-- Extensão do módulo "Gestão de Projeto":
--   1) Hierarquia Épico (= Marco) > Tarefa > Subtarefa nos cards, igual ao
--      seletor de tipo do ClickUp (Tarefa / Marco / ...), só que no nosso
--      próprio layout.
--   2) Log de uso da IA por card — quem (qual provedor) gerou o quê, pra
--      cada tarefa. Os provedores de IA em si (chave de API, modelo,
--      free/pago, prioridade) ficam em mktplace_feira_admin_settings
--      (chave 'ai_providers'), no mesmo padrão já usado pra rotação de SMTP
--      — não precisa de tabela nova pra isso.

ALTER TABLE public.mktplace_feira_project_cards
  ADD COLUMN IF NOT EXISTS card_type TEXT NOT NULL DEFAULT 'tarefa', -- 'epico' | 'tarefa' | 'subtarefa'
  ADD COLUMN IF NOT EXISTS parent_card_id UUID REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_project_cards_parent_id ON public.mktplace_feira_project_cards(parent_card_id);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_ai_usage_logs (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id       UUID REFERENCES public.mktplace_feira_project_cards(id) ON DELETE SET NULL,
  provider_label TEXT,
  kind          TEXT, -- 'descricao' | 'checklist' | 'resumo'
  prompt        TEXT,
  response      TEXT,
  success       BOOLEAN DEFAULT true,
  error         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_card_id ON public.mktplace_feira_ai_usage_logs(card_id);

-- Já nasce travado pra service-role (aprendizado da rodada de hardening
-- anterior — nenhuma tela usa a anon key pra gravar aqui).
ALTER TABLE public.mktplace_feira_ai_usage_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia logs de ia" ON public.mktplace_feira_ai_usage_logs;
CREATE POLICY "Admin gerencia logs de ia" ON public.mktplace_feira_ai_usage_logs FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

SELECT 'Hierarquia de épicos/subtarefas e log de uso de IA criados com sucesso.' AS status;
