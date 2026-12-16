-- Adiciona colunas faltantes em mktplace_feira_email_logs.
-- A coluna template_key era inserida pelo código mas não existia na tabela,
-- causando falha silenciosa em todos os inserts de log de e-mail.
ALTER TABLE public.mktplace_feira_email_logs
  ADD COLUMN IF NOT EXISTS template_key TEXT,
  ADD COLUMN IF NOT EXISTS created_at   TIMESTAMPTZ DEFAULT NOW();
