-- Adiciona campos de vínculo de usuários ao ticket
ALTER TABLE public.mktplace_feira_devolucoes
  ADD COLUMN IF NOT EXISTS customer_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vendor_user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_to_name  TEXT;   -- ex: "Admin Central" ou "Franqueado SP"

-- Permite que o feirante leia e atualize (somente messages) seus próprios tickets
CREATE POLICY "dev_select_vendor" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (vendor_user_id = auth.uid());

-- Permite que o cliente leia seus próprios tickets
CREATE POLICY "dev_select_customer" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (customer_user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_dev_vendor_user   ON public.mktplace_feira_devolucoes(vendor_user_id);
CREATE INDEX IF NOT EXISTS idx_dev_customer_user ON public.mktplace_feira_devolucoes(customer_user_id);
