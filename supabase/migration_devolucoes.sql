CREATE TABLE IF NOT EXISTS public.mktplace_feira_devolucoes (
  id               UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number     TEXT    NOT NULL,
  customer_name    TEXT    NOT NULL,
  vendor_name      TEXT    NOT NULL,
  reason           TEXT    NOT NULL,
  description      TEXT,
  severity         TEXT    NOT NULL DEFAULT 'Media',   -- Alta | Media | Baixa
  status           TEXT    NOT NULL DEFAULT 'pendente', -- pendente | em_analise | aprovado | resolvido | rejeitado
  refund_amount    NUMERIC(10,2),
  resolution_notes TEXT,
  messages         JSONB   NOT NULL DEFAULT '[]',
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_devolucoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "dev_select_service" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (auth.role() = 'service_role');
CREATE POLICY "dev_write_service"  ON public.mktplace_feira_devolucoes
  FOR ALL   USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_dev_status   ON public.mktplace_feira_devolucoes(status);
CREATE INDEX IF NOT EXISTS idx_dev_severity ON public.mktplace_feira_devolucoes(severity);
