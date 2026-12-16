-- Tabela de mapeamento de tarefas de construção do projeto
CREATE TABLE IF NOT EXISTS public.mktplace_feira_build_tasks (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  title           TEXT    NOT NULL,
  description     TEXT,                         -- o que precisa ser feito
  how_to          TEXT,                         -- como será implementado
  solution        TEXT,                         -- solução/notas de implementação
  status          TEXT    NOT NULL DEFAULT 'backlog',
  -- backlog | todo | doing | done | blocked
  priority        TEXT    NOT NULL DEFAULT 'media',
  -- alta | media | baixa
  area            TEXT    NOT NULL DEFAULT 'geral',
  -- frontend | backend | database | integracao | ux | geral | auth | financeiro | logistica
  order_index     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_build_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "build_tasks_select_service" ON public.mktplace_feira_build_tasks
  FOR SELECT USING (auth.role() = 'service_role');
CREATE POLICY "build_tasks_write_service" ON public.mktplace_feira_build_tasks
  FOR ALL USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_build_tasks_status ON public.mktplace_feira_build_tasks(status);
CREATE INDEX IF NOT EXISTS idx_build_tasks_order  ON public.mktplace_feira_build_tasks(order_index);
