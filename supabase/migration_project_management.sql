-- Módulo "Gestão de Projeto" (admin) — quadro Kanban interno da equipe
-- Feira.Casa para acompanhar o desenvolvimento do próprio produto.
-- Segue o mesmo padrão de RLS das outras tabelas admin-only deste projeto
-- (mktplace_feira_campaigns): policy permissiva, porque toda leitura/escrita
-- real acontece via server actions com a service-role key.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_boards (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_columns (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id   UUID NOT NULL REFERENCES public.mktplace_feira_project_boards(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  color      TEXT DEFAULT '#6b7280',
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_cards (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id        UUID NOT NULL REFERENCES public.mktplace_feira_project_boards(id) ON DELETE CASCADE,
  column_id       UUID NOT NULL REFERENCES public.mktplace_feira_project_columns(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT,
  priority        TEXT DEFAULT 'normal', -- baixa | normal | alta | urgente
  due_date        DATE,
  assignee_name   TEXT,
  cover_image_url TEXT,
  position        INTEGER NOT NULL DEFAULT 0,
  created_by      UUID,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_checklist_items (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id    UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  done       BOOLEAN DEFAULT false,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_attachments (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id     UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  file_url    TEXT NOT NULL,
  file_name   TEXT,
  file_type   TEXT, -- 'image' | 'file'
  uploaded_by UUID,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_comments (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id     UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  author_name TEXT,
  text        TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_columns_board_id ON public.mktplace_feira_project_columns(board_id);
CREATE INDEX IF NOT EXISTS idx_project_cards_board_id ON public.mktplace_feira_project_cards(board_id);
CREATE INDEX IF NOT EXISTS idx_project_cards_column_id ON public.mktplace_feira_project_cards(column_id);
CREATE INDEX IF NOT EXISTS idx_project_checklist_card_id ON public.mktplace_feira_project_checklist_items(card_id);
CREATE INDEX IF NOT EXISTS idx_project_attachments_card_id ON public.mktplace_feira_project_attachments(card_id);
CREATE INDEX IF NOT EXISTS idx_project_comments_card_id ON public.mktplace_feira_project_comments(card_id);

ALTER TABLE public.mktplace_feira_project_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia boards" ON public.mktplace_feira_project_boards;
CREATE POLICY "Admin gerencia boards" ON public.mktplace_feira_project_boards FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia colunas" ON public.mktplace_feira_project_columns;
CREATE POLICY "Admin gerencia colunas" ON public.mktplace_feira_project_columns FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia cards" ON public.mktplace_feira_project_cards;
CREATE POLICY "Admin gerencia cards" ON public.mktplace_feira_project_cards FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items;
CREATE POLICY "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia anexos" ON public.mktplace_feira_project_attachments;
CREATE POLICY "Admin gerencia anexos" ON public.mktplace_feira_project_attachments FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia comentarios" ON public.mktplace_feira_project_comments;
CREATE POLICY "Admin gerencia comentarios" ON public.mktplace_feira_project_comments FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabelas de Gestão de Projeto criadas com sucesso.' AS status;
