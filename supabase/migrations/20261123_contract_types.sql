-- Cria tabela de contratos (se não existir) com suporte a múltiplos tipos
CREATE TABLE IF NOT EXISTS public.mktplace_feira_feirante_contracts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version      TEXT NOT NULL,
  title        TEXT NOT NULL DEFAULT 'Contrato de Adesão ao Ecossistema Feira.Casa',
  body_html    TEXT NOT NULL DEFAULT '',
  published    BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,
  created_by   UUID REFERENCES auth.users(id),
  created_at   TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at   TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Adiciona contract_type (idempotente)
ALTER TABLE public.mktplace_feira_feirante_contracts
  ADD COLUMN IF NOT EXISTS contract_type text NOT NULL DEFAULT 'feirante';

-- Adiciona constraint CHECK separada (DROP antes para evitar conflito)
ALTER TABLE public.mktplace_feira_feirante_contracts
  DROP CONSTRAINT IF EXISTS mktplace_feira_feirante_contracts_contract_type_check;

ALTER TABLE public.mktplace_feira_feirante_contracts
  ADD CONSTRAINT mktplace_feira_feirante_contracts_contract_type_check
    CHECK (contract_type IN ('feirante', 'chef', 'franchisee', 'atacadista', 'generico'));

-- Índice para busca por tipo + publicado
CREATE INDEX IF NOT EXISTS idx_feirante_contracts_type_published
  ON public.mktplace_feira_feirante_contracts(contract_type, published);

-- RLS
ALTER TABLE public.mktplace_feira_feirante_contracts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manages contracts" ON mktplace_feira_feirante_contracts;
CREATE POLICY "Admin manages contracts"
  ON mktplace_feira_feirante_contracts FOR ALL
  USING (public.is_admin());

DROP POLICY IF EXISTS "Authenticated reads published contract" ON mktplace_feira_feirante_contracts;
CREATE POLICY "Authenticated reads published contract"
  ON mktplace_feira_feirante_contracts FOR SELECT
  USING (auth.role() = 'authenticated' AND published = true);

-- Tabela de acordos do usuário (se não existir)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_agreements (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) NOT NULL,
  agreement_type TEXT NOT NULL,
  version        TEXT,
  contract_id    UUID REFERENCES public.mktplace_feira_feirante_contracts(id),
  whatsapp_optin BOOLEAN DEFAULT false,
  email_optin    BOOLEAN DEFAULT false,
  user_agent     TEXT,
  created_at     TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Colunas extras em user_agreements (caso a tabela já existisse sem elas)
ALTER TABLE public.mktplace_feira_user_agreements
  ADD COLUMN IF NOT EXISTS whatsapp_optin BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_optin    BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS contract_id    UUID REFERENCES public.mktplace_feira_feirante_contracts(id);

-- RLS para user_agreements
ALTER TABLE public.mktplace_feira_user_agreements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "User manages own agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "User manages own agreements"
  ON mktplace_feira_user_agreements FOR ALL
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admin reads all agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "Admin reads all agreements"
  ON mktplace_feira_user_agreements FOR SELECT
  USING (public.is_admin());
