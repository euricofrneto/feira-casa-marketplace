-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Adicionar Finalidade (Purpose) e Novos Gateways
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Adicionar a coluna `purpose` se ela não existir
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_payment_gateways' AND column_name='purpose'
  ) THEN
    ALTER TABLE public.mktplace_feira_payment_gateways ADD COLUMN purpose TEXT DEFAULT 'both';
  END IF;
END $$;

-- 2. Remover PIX avulso (já é tratado dentro das instituições)
DELETE FROM public.mktplace_feira_payment_gateways WHERE name = 'pix_direct';

-- 3. Inserir novos provedores
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox, purpose)
VALUES
  ('asaas', 'Asaas', FALSE, TRUE, 'subscriptions'),
  ('abacate_pay', 'Abacate Pay', FALSE, TRUE, 'both'),
  ('dom_pagamentos', 'Dom Pagamentos', FALSE, TRUE, 'sales')
ON CONFLICT (name) DO UPDATE 
SET purpose = EXCLUDED.purpose
WHERE public.mktplace_feira_payment_gateways.purpose IS NULL;
