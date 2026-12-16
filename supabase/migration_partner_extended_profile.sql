-- A tela "Configurações da Conta" do feirante (src/app/portal/feirante/perfil/page.tsx)
-- tinha campos de endereço, PIX e contador que nunca eram persistidos (handleSubmit
-- era um setTimeout fake). Estas colunas passam a existir de fato em mktplace_feira_partners
-- para que o save real (updateOwnFeiranteProfileAction) tenha onde escrever.

ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS zipcode TEXT,
  ADD COLUMN IF NOT EXISTS street TEXT,
  ADD COLUMN IF NOT EXISTS number TEXT,
  ADD COLUMN IF NOT EXISTS complement TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS pix_type TEXT,
  ADD COLUMN IF NOT EXISTS pix_key TEXT,
  ADD COLUMN IF NOT EXISTS accountant_email TEXT,
  ADD COLUMN IF NOT EXISTS accountant_phone TEXT;

SELECT 'Colunas de endereco/pix/contador adicionadas em mktplace_feira_partners.' AS status;
