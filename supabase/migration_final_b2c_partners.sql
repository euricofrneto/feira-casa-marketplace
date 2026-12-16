-- =========================================================================================
-- MODO DE USO: 
-- Copie todo este conteúdo, cole no SQL Editor do seu Supabase e clique em RUN.
-- Ele é seguro para rodar múltiplas vezes, pois usa "IF NOT EXISTS" e "OR REPLACE".
-- =========================================================================================

-- ─────────────────────────────────────────────────────────────────────────────────────────
-- 1. TABELA PARA CLIENTES B2C
-- ─────────────────────────────────────────────────────────────────────────────────────────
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

-- Habilitar RLS (Row Level Security)
ALTER TABLE public.mktplace_feira_userb2c ENABLE ROW LEVEL SECURITY;

-- Políticas de Segurança
DROP POLICY IF EXISTS "Usuários veem próprio perfil b2c" ON public.mktplace_feira_userb2c;
CREATE POLICY "Usuários veem próprio perfil b2c" ON public.mktplace_feira_userb2c 
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Usuários editam próprio perfil b2c" ON public.mktplace_feira_userb2c;
CREATE POLICY "Usuários editam próprio perfil b2c" ON public.mktplace_feira_userb2c 
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Inserção via trigger/auth b2c" ON public.mktplace_feira_userb2c;
CREATE POLICY "Inserção via trigger/auth b2c" ON public.mktplace_feira_userb2c 
  FOR INSERT WITH CHECK (true);


-- ─────────────────────────────────────────────────────────────────────────────────────────
-- 2. TABELA PARA PARCEIROS (FEIRANTES, CHEFS E LOJISTAS)
-- ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_partners (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  phone TEXT,
  cpf_cnpj TEXT,
  business_name TEXT, -- Usado para "Nome da Banca" ou "Nome do Restaurante"
  specialty TEXT, -- Usado para especialidade de Chefs
  user_type TEXT NOT NULL, -- Valores esperados: 'chef', 'vendor', 'lojista'
  status TEXT DEFAULT 'pending', -- Valores esperados: 'pending', 'active', 'suspended'
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Habilitar RLS (Row Level Security)
ALTER TABLE public.mktplace_feira_partners ENABLE ROW LEVEL SECURITY;

-- Políticas de Segurança
DROP POLICY IF EXISTS "Parceiros veem próprio perfil" ON public.mktplace_feira_partners;
CREATE POLICY "Parceiros veem próprio perfil" ON public.mktplace_feira_partners 
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Parceiros editam próprio perfil" ON public.mktplace_feira_partners;
CREATE POLICY "Parceiros editam próprio perfil" ON public.mktplace_feira_partners 
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Inserção via trigger/auth parceiros" ON public.mktplace_feira_partners;
CREATE POLICY "Inserção via trigger/auth parceiros" ON public.mktplace_feira_partners 
  FOR INSERT WITH CHECK (true);


-- ─────────────────────────────────────────────────────────────────────────────────────────
-- 3. GATILHO CENTRAL (ROTEADOR DE USUÁRIOS)
-- ─────────────────────────────────────────────────────────────────────────────────────────
-- Esta função é chamada automaticamente pelo Supabase sempre que uma nova conta é criada.
-- Ela direciona os dados para a tabela correta baseada no user_type.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  -- Identifica o tipo do usuário (padrão é b2c se não vier informado)
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- ==============================================================
  -- ROTA 1: Clientes (B2C)
  -- ==============================================================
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

  -- ==============================================================
  -- ROTA 2: Parceiros (Chefs, Feirantes, Lojistas)
  -- ==============================================================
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
      -- Prioriza 'banca_name' para feirante, senão 'business_name'
      COALESCE(new.raw_user_meta_data->>'banca_name', new.raw_user_meta_data->>'business_name', ''), 
      new.raw_user_meta_data->>'specialty'
    )
    ON CONFLICT (id) DO UPDATE SET 
      email = EXCLUDED.email, 
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_partners.full_name), 
      phone = COALESCE(EXCLUDED.phone, mktplace_feira_partners.phone), 
      user_type = EXCLUDED.user_type, 
      business_name = COALESCE(EXCLUDED.business_name, mktplace_feira_partners.business_name), 
      specialty = COALESCE(EXCLUDED.specialty, mktplace_feira_partners.specialty);
  
  -- ==============================================================
  -- ROTA 3: Outros (Administradores, Franquias, etc) -> Profiles
  -- ==============================================================
  ELSE
    -- Nota: v_user_type::user_role exige que o tipo exista no ENUM user_role
    BEGIN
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
    EXCEPTION WHEN OTHERS THEN
      -- Se falhar o cast do ENUM, insere pelo menos sem quebrar o trigger, assumindo admin (ou null se o banco permitir)
      -- Modifique conforme a regra de fallback da sua aplicação
      INSERT INTO public.mktplace_feira_profiles (id, email, full_name)
      VALUES (new.id, new.email, COALESCE(new.raw_user_meta_data->>'full_name', ''))
      ON CONFLICT (id) DO NOTHING;
    END;
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

SELECT 'Tabelas (userb2c e partners) e Gatilho criados com sucesso!' AS status_migracao;
