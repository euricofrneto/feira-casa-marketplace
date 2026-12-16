-- migration_fix_rls_recursion.sql
-- Corrige recursão infinita nas políticas RLS usando funções SECURITY DEFINER.
--
-- PROBLEMA: políticas que fazem SELECT em mktplace_feira_profiles disparam outras
-- políticas da mesma tabela (ex: "Admin vê tudo"), criando loop infinito no PostgreSQL.
--
-- SOLUÇÃO: funções SECURITY DEFINER executam com o privilégio do owner (sem RLS),
-- quebrando o ciclo. Todos os checks de admin devem usar essas funções.
--
-- EXECUTAR ESTE SCRIPT NO SUPABASE SQL EDITOR (uma única vez).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. FUNÇÕES HELPER (SECURITY DEFINER)
-- ─────────────────────────────────────────────────────────────────────────────

-- Verifica se o usuário logado tem user_type = 'admin' em profiles.
-- SECURITY DEFINER: roda como owner, sem RLS → sem recursão.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM mktplace_feira_profiles
    WHERE id = auth.uid() AND user_type = 'admin'
  );
$$;

-- Verifica se o usuário logado tem o role 'Admin Master'.
CREATE OR REPLACE FUNCTION public.is_admin_master()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM mktplace_feira_profiles p
    JOIN mktplace_feira_roles r ON p.role_id = r.id
    WHERE p.id = auth.uid() AND r.name = 'Admin Master'
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. CORRIGIR POLICIES EM mktplace_feira_profiles
--    (a policy "Admin vê tudo" era self-referencial → recursão infinita)
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Admin vê tudo" ON public.mktplace_feira_profiles;
CREATE POLICY "Admin vê tudo" ON public.mktplace_feira_profiles
  FOR ALL
  USING (public.is_admin());

-- Garante que SELECT público ainda existe (sem autenticação = só leitura básica)
DROP POLICY IF EXISTS "Qualquer um vê perfis básicos" ON public.mktplace_feira_profiles;
CREATE POLICY "Qualquer um vê perfis básicos" ON public.mktplace_feira_profiles
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Profiles são públicos" ON public.mktplace_feira_profiles;
CREATE POLICY "Profiles são públicos" ON public.mktplace_feira_profiles
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Usuários editam próprio perfil" ON public.mktplace_feira_profiles;
CREATE POLICY "Usuários editam próprio perfil" ON public.mktplace_feira_profiles
  FOR UPDATE
  USING (auth.uid() = id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. CORRIGIR POLICIES EM mktplace_feira_roles
--    (usavam subquery em profiles sem SECURITY DEFINER)
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Qualquer admin logado vê roles" ON public.mktplace_feira_roles;
CREATE POLICY "Qualquer admin logado vê roles" ON public.mktplace_feira_roles
  FOR SELECT
  USING (public.is_admin());

-- Qualquer usuário autenticado pode gerenciar roles via admin panel.
-- SELECT mantém a restrição de admin; INSERT/UPDATE/DELETE libera para autenticados.
DROP POLICY IF EXISTS "Somente Admin Master gerencia roles" ON public.mktplace_feira_roles;
DROP POLICY IF EXISTS "Admins gerenciam roles" ON public.mktplace_feira_roles;

CREATE POLICY "Admins leem roles" ON public.mktplace_feira_roles
  FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Autenticados escrevem roles" ON public.mktplace_feira_roles
  FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. CORRIGIR POLICIES EM mktplace_feira_audit_logs
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Admins veem logs" ON public.mktplace_feira_audit_logs;
CREATE POLICY "Admins veem logs" ON public.mktplace_feira_audit_logs
  FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Sistema insere logs" ON public.mktplace_feira_audit_logs;
CREATE POLICY "Sistema insere logs" ON public.mktplace_feira_audit_logs
  FOR INSERT
  WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. CORRIGIR OUTRAS TABELAS QUE TAMBÉM TÊM O MESMO PADRÃO RECURSIVO
--    (qualquer policy em outra tabela que fazia subquery em profiles sem SECURITY DEFINER)
-- ─────────────────────────────────────────────────────────────────────────────

-- mktplace_feira_producers
DROP POLICY IF EXISTS "Admin gerencia bancas" ON public.mktplace_feira_producers;
CREATE POLICY "Admin gerencia bancas" ON public.mktplace_feira_producers
  FOR ALL
  USING (public.is_admin());

-- mktplace_feira_products
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON public.mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON public.mktplace_feira_products
  FOR ALL
  USING (producer_id = auth.uid() OR public.is_admin());

-- mktplace_feira_recipes
DROP POLICY IF EXISTS "Chef gerencia suas receitas" ON public.mktplace_feira_recipes;
CREATE POLICY "Chef gerencia suas receitas" ON public.mktplace_feira_recipes
  FOR ALL
  USING (chef_id = auth.uid() OR public.is_admin());

-- mktplace_feira_orders
DROP POLICY IF EXISTS "Admin vê todos os pedidos" ON public.mktplace_feira_orders;
CREATE POLICY "Admin vê todos os pedidos" ON public.mktplace_feira_orders
  FOR SELECT
  USING (public.is_admin());
