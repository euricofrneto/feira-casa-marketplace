-- Reconcilia mktplace_feira_payment_methods: existem duas definições
-- divergentes desta tabela entre migrations antigas (schema.sql tinha
-- provider_token/last_four/type; migration_account_tables.sql tem
-- gateway_token/last4/expiry/holder_name). O código real (account/wallet
-- e a nova camada src/actions/wallet.ts) usa a segunda forma — este script
-- só garante que as colunas que o código de fato usa existem, sem tocar em
-- nada que já esteja lá (aditivo, idempotente).

ALTER TABLE public.mktplace_feira_payment_methods
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS last4 TEXT,
  ADD COLUMN IF NOT EXISTS expiry TEXT,
  ADD COLUMN IF NOT EXISTS holder_name TEXT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS gateway_token TEXT;

CREATE INDEX IF NOT EXISTS idx_payment_methods_user ON public.mktplace_feira_payment_methods(user_id);

NOTIFY pgrst, 'reload schema';
