-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Atualizar lista de Gateways de Pagamento
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Remover PIX avulso (já é tratado dentro das instituições)
DELETE FROM public.mktplace_feira_payment_gateways WHERE name = 'pix_direct';

-- 2. Inserir novos provedores
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox)
VALUES
  ('asaas', 'Asaas', FALSE, TRUE),
  ('abacate_pay', 'Abacate Pay', FALSE, TRUE),
  ('dom_pagamentos', 'Dom Pagamentos', FALSE, TRUE)
ON CONFLICT (name) DO NOTHING;
