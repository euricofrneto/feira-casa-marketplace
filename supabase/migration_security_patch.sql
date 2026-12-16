-- ═══════════════════════════════════════════════════════════════════════════
-- SECURITY PATCH: Prevent Data Leak on Payment Gateways Table
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Remove a política perigosa que permite leitura pública irrestrita
DROP POLICY IF EXISTS "gateway_public_read" ON public.mktplace_feira_payment_gateways;

-- 2. Cria uma política restrita que proíbe leitura direta (já que o frontend usa a function get_active_gateway_public)
CREATE POLICY "gateway_public_read_denied" ON public.mktplace_feira_payment_gateways
  FOR SELECT USING (FALSE);

-- Nota: O service_role (Admin Backend) já tem acesso através da política "gateway_service_role"
