-- Migration: Logística - Faturamento e Repasses
-- Executar no Supabase SQL Editor

-- 1. Tabela de Pagamentos/Repasses Consolidados por Entregador
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_payouts (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id       UUID        NOT NULL REFERENCES public.mktplace_feira_logistics_drivers(id) ON DELETE CASCADE,
  amount          NUMERIC     NOT NULL DEFAULT 0,
  period_start    DATE        NOT NULL,
  period_end      DATE        NOT NULL,
  status          TEXT        DEFAULT 'pending', -- pending, paid
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_logistics_payouts" ON public.mktplace_feira_logistics_payouts
  FOR ALL USING (true) WITH CHECK (true);
