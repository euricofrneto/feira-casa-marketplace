-- 1. Criar a tabela dedicada para parceiros (Chefs, Feirantes, Lojistas)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_partners (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  phone TEXT,
  cpf_cnpj TEXT,
  business_name TEXT, -- Usado para "Nome da Banca" ou "Nome do Restaurante"
  specialty TEXT, -- Usado para especialidade de Chefs
  user_type TEXT NOT NULL, -- 'chef', 'vendor', 'lojista'
  status TEXT DEFAULT 'pending', -- 'pending', 'active', 'suspended'
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Habilitar RLS
ALTER TABLE public.mktplace_feira_partners ENABLE ROW LEVEL SECURITY;

-- 3. Políticas de Segurança
DROP POLICY IF EXISTS "Parceiros veem próprio perfil" ON public.mktplace_feira_partners;
CREATE POLICY "Parceiros veem próprio perfil" ON public.mktplace_feira_partners 
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Parceiros editam próprio perfil" ON public.mktplace_feira_partners;
CREATE POLICY "Parceiros editam próprio perfil" ON public.mktplace_feira_partners 
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Inserção via trigger/auth parceiros" ON public.mktplace_feira_partners;
CREATE POLICY "Inserção via trigger/auth parceiros" ON public.mktplace_feira_partners 
  FOR INSERT WITH CHECK (true);

-- 4. Atualizar o Trigger Global (Roteador de Usuários)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- B2C -> userb2c
  IF v_user_type = 'b2c' OR v_user_type = 'customer' THEN
    INSERT INTO public.mktplace_feira_userb2c (id, email, full_name, phone)
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone'
    )
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_userb2c.full_name),
      phone = COALESCE(EXCLUDED.phone, mktplace_feira_userb2c.phone);

  -- Parceiros (Chef, Feirante, Lojista) -> partners
  ELSIF v_user_type IN ('chef', 'vendor', 'lojista') THEN
    INSERT INTO public.mktplace_feira_partners (
      id, email, full_name, phone, user_type, business_name, specialty
    )
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone',
      v_user_type,
      new.raw_user_meta_data->>'business_name',
      new.raw_user_meta_data->>'specialty'
    )
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_partners.full_name),
      phone = COALESCE(EXCLUDED.phone, mktplace_feira_partners.phone),
      user_type = EXCLUDED.user_type,
      business_name = COALESCE(EXCLUDED.business_name, mktplace_feira_partners.business_name),
      specialty = COALESCE(EXCLUDED.specialty, mktplace_feira_partners.specialty);
  
  -- Outros (Admin, etc) -> profiles genérico
  ELSE
    INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type)
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      v_user_type::user_role
    )
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_profiles.full_name),
      user_type = EXCLUDED.user_type;
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
