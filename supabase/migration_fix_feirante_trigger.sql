-- =============================================================================
-- TRIGGER: Roteador de novos usuários → mktplace_feira_partners (feirantes)
-- Rode este arquivo no SQL Editor do Supabase (botão RUN).
-- Seguro para executar múltiplas vezes (usa OR REPLACE e IF NOT EXISTS).
-- =============================================================================

-- 1. Garante que a tabela de parceiros (feirantes, chefs, lojistas) existe
CREATE TABLE IF NOT EXISTS public.mktplace_feira_partners (
  id            UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  full_name     TEXT,
  phone         TEXT,
  cpf_cnpj      TEXT,
  business_name TEXT,
  specialty     TEXT,
  user_type     TEXT NOT NULL DEFAULT 'vendor',
  status        TEXT DEFAULT 'pending',
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_partners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parceiros veem próprio perfil"   ON public.mktplace_feira_partners;
DROP POLICY IF EXISTS "Parceiros editam próprio perfil" ON public.mktplace_feira_partners;
DROP POLICY IF EXISTS "Inserção via trigger/auth"       ON public.mktplace_feira_partners;
DROP POLICY IF EXISTS "Admin lê todos os parceiros"     ON public.mktplace_feira_partners;

CREATE POLICY "Parceiros veem próprio perfil"   ON public.mktplace_feira_partners FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Parceiros editam próprio perfil" ON public.mktplace_feira_partners FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Inserção via trigger/auth"       ON public.mktplace_feira_partners FOR INSERT WITH CHECK (true);
CREATE POLICY "Admin lê todos os parceiros"     ON public.mktplace_feira_partners FOR SELECT USING (true);


-- 2. Função roteadora: direciona cada novo usuário para a tabela correta
--    · 'vendor' | 'feirante'          → mktplace_feira_partners
--    · 'chef'   | 'lojista'           → mktplace_feira_partners
--    · 'b2c'    | 'customer' | (null) → mktplace_feira_userb2c
--    · qualquer outro                 → mktplace_feira_profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- ── Feirantes e demais parceiros ──────────────────────────────────────────
  IF v_user_type IN ('vendor', 'feirante', 'chef', 'lojista') THEN
    INSERT INTO public.mktplace_feira_partners (
      id, email, full_name, phone, user_type, business_name, specialty
    )
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone',
      v_user_type,
      COALESCE(
        new.raw_user_meta_data->>'banca_name',
        new.raw_user_meta_data->>'business_name',
        ''
      ),
      new.raw_user_meta_data->>'specialty'
    )
    ON CONFLICT (id) DO UPDATE SET
      email         = EXCLUDED.email,
      full_name     = COALESCE(EXCLUDED.full_name,     mktplace_feira_partners.full_name),
      phone         = COALESCE(EXCLUDED.phone,         mktplace_feira_partners.phone),
      user_type     = EXCLUDED.user_type,
      business_name = COALESCE(EXCLUDED.business_name, mktplace_feira_partners.business_name),
      specialty     = COALESCE(EXCLUDED.specialty,     mktplace_feira_partners.specialty),
      updated_at    = NOW();

  -- ── Clientes B2C ──────────────────────────────────────────────────────────
  ELSIF v_user_type IN ('b2c', 'customer') THEN
    INSERT INTO public.mktplace_feira_userb2c (id, email, full_name, phone)
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone'
    )
    ON CONFLICT (id) DO UPDATE SET
      email     = EXCLUDED.email,
      full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_userb2c.full_name),
      phone     = COALESCE(EXCLUDED.phone,     mktplace_feira_userb2c.phone);

  -- ── Admins / outros ───────────────────────────────────────────────────────
  ELSE
    BEGIN
      INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type)
      VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', ''),
        v_user_type::user_role
      )
      ON CONFLICT (id) DO UPDATE SET
        email     = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_profiles.full_name);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO public.mktplace_feira_profiles (id, email, full_name)
      VALUES (new.id, new.email, COALESCE(new.raw_user_meta_data->>'full_name', ''))
      ON CONFLICT (id) DO NOTHING;
    END;
  END IF;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- 3. Cria (ou recria) o trigger no auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();


SELECT 'Trigger e tabela mktplace_feira_partners configurados com sucesso!' AS status;
