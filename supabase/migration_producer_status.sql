-- Adiciona campo de status ao cadastro de feirantes
-- Permite distinguir entre pendente, aprovado e rejeitado sem apagar o registro

ALTER TABLE public.mktplace_feira_producers
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
  -- Valores: 'pending' | 'approved' | 'rejected'

-- Sincroniza registros já verificados
UPDATE public.mktplace_feira_producers
  SET status = 'approved'
  WHERE is_verified = true AND status = 'pending';

CREATE INDEX IF NOT EXISTS idx_producers_status ON public.mktplace_feira_producers(status);
