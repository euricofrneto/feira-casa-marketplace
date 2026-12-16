-- 1. Criar a tabela dedicada para usuários B2C
CREATE TABLE IF NOT EXISTS public.mktplace_feira_userb2c (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  phone TEXT,
  cpf TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Habilitar RLS
ALTER TABLE public.mktplace_feira_userb2c ENABLE ROW LEVEL SECURITY;

-- 3. Políticas de Segurança
DROP POLICY IF EXISTS "Usuários veem próprio perfil b2c" ON public.mktplace_feira_userb2c;
CREATE POLICY "Usuários veem próprio perfil b2c" ON public.mktplace_feira_userb2c 
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Usuários editam próprio perfil b2c" ON public.mktplace_feira_userb2c;
CREATE POLICY "Usuários editam próprio perfil b2c" ON public.mktplace_feira_userb2c 
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Inserção via trigger/auth" ON public.mktplace_feira_userb2c;
CREATE POLICY "Inserção via trigger/auth" ON public.mktplace_feira_userb2c 
  FOR INSERT WITH CHECK (true); -- Permitir inserção para que o trigger ou o front funcione

-- 4. Ajustar o Trigger Global para rotear B2C para a tabela nova
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- Se for B2C, vai para a tabela dedicada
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
  
  -- Senão, vai para a tabela de profiles geral (Admin, Vendor, etc)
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

-- 5. Criar (ou recriar) o trigger que dispara a função ao criar um usuário no Auth
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
