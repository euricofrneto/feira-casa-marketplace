-- migration_add_b2c_role.sql
-- Adiciona 'b2c' ao ENUM user_role e migra registros existentes de 'customer' → 'b2c'.
--
-- EXECUTAR NO SUPABASE SQL EDITOR (uma única vez).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. ADICIONAR VALOR 'b2c' AO ENUM (com tratamento de duplicata)
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'b2c';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. MIGRAR TODOS OS PERFIS 'customer' PARA 'b2c'
--    (inclui o user1@example.com que ainda pode estar como customer)
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE public.mktplace_feira_profiles
SET user_type = 'b2c'::user_role
WHERE user_type = 'customer'::user_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. ATUALIZAR A FUNÇÃO DE TRIGGER PARA USAR 'b2c' COMO PADRÃO DE CLIENTE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type user_role;
BEGIN
  -- Interpreta 'customer' como 'b2c' para compatibilidade retroativa
  v_user_type := CASE
    WHEN (new.raw_user_meta_data->>'user_type') = 'customer' THEN 'b2c'::user_role
    WHEN (new.raw_user_meta_data->>'user_type') IS NOT NULL
         AND (new.raw_user_meta_data->>'user_type') != '' THEN
         (new.raw_user_meta_data->>'user_type')::user_role
    ELSE 'b2c'::user_role
  END;

  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    v_user_type
  )
  ON CONFLICT (id) DO UPDATE SET
    email     = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_profiles.full_name),
    user_type = EXCLUDED.user_type;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. CORRIGIR O PERFIL DO USUÁRIO user1@example.com
--    (garante que ele seja B2C e não fique preso como admin/CTO)
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE public.mktplace_feira_profiles
SET user_type = 'b2c'::user_role
WHERE email = 'user1@example.com';

-- Remove entrada da tabela de admins caso exista
DELETE FROM public.mktplace_feira_admins
WHERE email = 'user1@example.com';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. GARANTIR QUE A POLICY DE INSERT EXISTE PARA PROFILES (B2C pode se registrar)
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Usuários criam próprio perfil" ON public.mktplace_feira_profiles;
CREATE POLICY "Usuários criam próprio perfil" ON public.mktplace_feira_profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

SELECT 'Migração concluída! Perfis customer → b2c e perfil euricofrneto corrigido.' AS resultado;
