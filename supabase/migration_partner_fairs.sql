-- Tabela de vínculo entre parceiros (feirantes) e feiras
-- Execute no SQL Editor do Supabase antes de usar a página Minhas Feiras.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_partner_fairs (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID NOT NULL REFERENCES public.mktplace_feira_partners(id) ON DELETE CASCADE,
  fair_id    UUID NOT NULL REFERENCES public.mktplace_feira_fairs(id)    ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(partner_id, fair_id)
);

ALTER TABLE public.mktplace_feira_partner_fairs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parceiros veem suas feiras"      ON public.mktplace_feira_partner_fairs;
DROP POLICY IF EXISTS "Parceiros gerenciam suas feiras" ON public.mktplace_feira_partner_fairs;
DROP POLICY IF EXISTS "Insert via service role"         ON public.mktplace_feira_partner_fairs;

CREATE POLICY "Parceiros veem suas feiras"      ON public.mktplace_feira_partner_fairs FOR SELECT USING (partner_id = auth.uid());
CREATE POLICY "Parceiros gerenciam suas feiras" ON public.mktplace_feira_partner_fairs FOR ALL    USING (partner_id = auth.uid());
CREATE POLICY "Insert via service role"         ON public.mktplace_feira_partner_fairs FOR INSERT WITH CHECK (true);

SELECT 'mktplace_feira_partner_fairs criada com sucesso!' AS status;
