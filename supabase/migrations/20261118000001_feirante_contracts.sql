-- Tabela de versões do contrato de adesão dos feirantes
CREATE TABLE IF NOT EXISTS mktplace_feira_feirante_contracts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version      TEXT NOT NULL,                      -- ex: '1.0', '1.1'
  title        TEXT NOT NULL DEFAULT 'Contrato de Adesão ao Ecossistema Feira.Casa',
  body_html    TEXT NOT NULL DEFAULT '',            -- conteúdo rico em HTML
  published    BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,
  created_by   UUID REFERENCES auth.users(id),
  created_at   TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at   TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Apenas admins gerenciam contratos; leitura pública para usuários autenticados
ALTER TABLE mktplace_feira_feirante_contracts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin manages contracts" ON mktplace_feira_feirante_contracts;
CREATE POLICY "Admin manages contracts"
  ON mktplace_feira_feirante_contracts FOR ALL
  USING (public.is_admin());

DROP POLICY IF EXISTS "Authenticated reads published contract" ON mktplace_feira_feirante_contracts;
CREATE POLICY "Authenticated reads published contract"
  ON mktplace_feira_feirante_contracts FOR SELECT
  USING (auth.role() = 'authenticated' AND published = true);

-- Coluna extra em user_agreements para registrar opt-ins de comunicação
ALTER TABLE mktplace_feira_user_agreements
  ADD COLUMN IF NOT EXISTS whatsapp_optin BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_optin    BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS contract_id    UUID REFERENCES mktplace_feira_feirante_contracts(id);
