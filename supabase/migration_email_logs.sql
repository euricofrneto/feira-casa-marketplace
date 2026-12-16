-- Log real de envios de e-mail, usado pela aba "Histórico de Envios" em
-- Comunicação > E-mail/SMTP (hoje permanentemente vazia por falta desta
-- tabela).

CREATE TABLE IF NOT EXISTS public.mktplace_feira_email_logs (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email          TEXT NOT NULL,
  subject           TEXT,
  status            TEXT NOT NULL, -- 'sent' | 'failed'
  provider_response TEXT,
  sent_at           TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_email_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin le logs de email" ON public.mktplace_feira_email_logs;
CREATE POLICY "Admin le logs de email" ON public.mktplace_feira_email_logs FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de log de e-mail criada.' AS status;
