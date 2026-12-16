-- Convite de equipe interna com senha temporária (em vez de link mágico por
-- e-mail, que depende do SMTP do Supabase Auth estar configurado). O admin
-- gera uma senha temporária no painel, repassa manualmente ao convidado, e
-- este é obrigado a trocá-la no primeiro login.
ALTER TABLE mktplace_feira_profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
