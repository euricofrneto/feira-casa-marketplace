-- Cards da Gestão de Projeto passam a ser endereçados a usuários de verdade
-- (admins), com ordem — o primeiro da lista é o responsável principal, os
-- seguintes são responsáveis secundários. Mantém a coluna assignee_name
-- antiga (não usada mais pela UI) por segurança, sem apagar dado.

ALTER TABLE public.mktplace_feira_project_cards
  ADD COLUMN IF NOT EXISTS assignee_ids UUID[] DEFAULT '{}';

SELECT 'Coluna assignee_ids criada com sucesso.' AS status;
