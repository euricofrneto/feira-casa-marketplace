-- ═══════════════════════════════════════════════════════════════════════════
-- FIX DE SEGURANÇA CRÍTICO — RLS ausente expõe credenciais e PII via anon key
-- Card: "🔴 CRÍTICO: RLS ausente expõe credenciais e dados de admins/feirantes
-- sem login" (board Webapp Feira.casa, coluna A Fazer)
--
-- v2: a primeira rodada desta migration criou as views e a policy nova de
-- "authenticated" em cada tabela, mas não bloqueou nada de fato porque cada
-- uma dessas tabelas já tinha uma policy ANTIGA com roles={public} (ou seja,
-- todo mundo, incluindo anon) coexistindo — no RLS do Postgres as policies
-- da mesma tabela se somam por OR, então a antiga permissiva continuava
-- liberando geral mesmo com a nova restritiva do lado. Confirmado rodando
-- `SELECT tablename, policyname, roles, cmd FROM pg_policies WHERE ...` no
-- SQL Editor. Esta v2 dropa exatamente essas policies antigas pelo nome.
--
-- Rode este arquivo inteiro no Supabase Dashboard → SQL Editor do projeto
-- (gqowzefhajrcnnnydfpf). Idempotente: pode rodar mais de uma vez sem erro.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1) mktplace_feira_admins ─────────────────────────────────────────────
-- Achado: "Permitir leitura de administradores" (SELECT, {public}) deixava
-- os 8 admins (nome, email, department, permissions, access_level) públicos.
-- Achado EXTRA e mais grave: "Permitir inserção de administradores" (INSERT,
-- {public}) — qualquer um na internet, SEM LOGIN, podia inserir uma linha
-- na tabela de admins via REST API. Conferi os 8 registros atuais via
-- service role e todos batem com o time real (nenhum e-mail estranho) —
-- não há evidência de exploração, mas o buraco existia.
ALTER TABLE mktplace_feira_admins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir leitura de administradores" ON mktplace_feira_admins;
DROP POLICY IF EXISTS "Permitir inserção de administradores" ON mktplace_feira_admins;

DROP POLICY IF EXISTS "admins_authenticated_select" ON mktplace_feira_admins;
CREATE POLICY "admins_authenticated_select" ON mktplace_feira_admins
  FOR SELECT TO authenticated USING (true);
-- Sem policy de INSERT para ninguém agora — a criação de admin no app
-- sempre passa por server action com supabaseAdmin (service role, ignora
-- RLS), então isso não quebra nada; só fecha o buraco.

-- ── 2) mktplace_feira_admin_settings ─────────────────────────────────────
-- Achado: "Somente admin lê configurações" (SELECT, {public}) e "Somente
-- admin grava configurações" (ALL, {public}) deixavam a chave "ai_providers"
-- (api_key de cada provedor de IA em texto puro), "smtp_config" e
-- "wp_db_config" públicas — apesar do nome sugerir que já era restrito.
ALTER TABLE mktplace_feira_admin_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Somente admin lê configurações" ON mktplace_feira_admin_settings;
DROP POLICY IF EXISTS "Somente admin grava configurações" ON mktplace_feira_admin_settings;

DROP POLICY IF EXISTS "admin_settings_authenticated_select" ON mktplace_feira_admin_settings;
CREATE POLICY "admin_settings_authenticated_select" ON mktplace_feira_admin_settings
  FOR SELECT TO authenticated USING (true);
-- Escrita também só via service role (server action) — sem policy de
-- INSERT/UPDATE/DELETE pra ninguém no client, de propósito.

-- ── 3) mktplace_feira_partners ────────────────────────────────────────────
-- Achado: "Admin lê todos os parceiros" (SELECT, {public}) — apesar do nome,
-- valia pra qualquer um, expondo cpf_cnpj, telefone, endereço completo,
-- pix_key/pix_type, credit_limit, accountant_email/phone, signup_ip e logs
-- de consentimento LGPD dos 34 feirantes. As outras policies da tabela
-- ("Parceiros veem/editam próprio perfil", "Inserção via trigger/auth...")
-- já são corretamente restritas a auth.uid() = id — não mexo nelas.
CREATE OR REPLACE VIEW mktplace_feira_partners_public AS
SELECT id, full_name, business_name, specialty, avatar_url, status, user_type, is_sponsored, created_at
FROM mktplace_feira_partners
WHERE status = 'approved';
GRANT SELECT ON mktplace_feira_partners_public TO anon, authenticated;

ALTER TABLE mktplace_feira_partners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin lê todos os parceiros" ON mktplace_feira_partners;

DROP POLICY IF EXISTS "partners_authenticated_select" ON mktplace_feira_partners;
CREATE POLICY "partners_authenticated_select" ON mktplace_feira_partners
  FOR SELECT TO authenticated USING (true);
-- Leitura pública passa a ser SEMPRE pela view acima — já troquei em
-- src/app/page.tsx e src/app/feirantes/[id]/page.tsx nesta mesma entrega.

-- ── 4) mktplace_feira_producers — SEM MUDANÇA ────────────────────────────
-- Investiguei e essa tabela é pública por design mesmo (stall_name,
-- banner_url, is_verified, rating — sem PII nem dado financeiro), com
-- policies explícitas tipo "Bancas são públicas" / "Producers públicos".
-- Não é o mesmo tipo de bug das outras — deixei como estava. As policies
-- extras que eu tinha criado na v1 (producers_public_active_select /
-- producers_authenticated_select_all) ficam, são inofensivas.

-- ── 5) mktplace_feira_profiles ────────────────────────────────────────────
-- Achado: "Profiles são públicos", "Qualquer um vê perfis básicos" (SELECT,
-- {public}) e "Admin vê tudo" (ALL, {public}) expunham email, telefone e
-- todos os campos de consentimento/IP/login dos 42 perfis (tabela de
-- identidade genérica de cliente/feirante/chef/admin). "Usuários editam
-- próprio perfil" (UPDATE) já é restrita a auth.uid() = id — não mexo nela.
CREATE OR REPLACE VIEW mktplace_feira_profiles_public AS
SELECT id, full_name, avatar_url
FROM mktplace_feira_profiles;
GRANT SELECT ON mktplace_feira_profiles_public TO anon, authenticated;

ALTER TABLE mktplace_feira_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Profiles são públicos" ON mktplace_feira_profiles;
DROP POLICY IF EXISTS "Qualquer um vê perfis básicos" ON mktplace_feira_profiles;
DROP POLICY IF EXISTS "Admin vê tudo" ON mktplace_feira_profiles;

DROP POLICY IF EXISTS "profiles_authenticated_select" ON mktplace_feira_profiles;
CREATE POLICY "profiles_authenticated_select" ON mktplace_feira_profiles
  FOR SELECT TO authenticated USING (true);
-- Leitura pública passa a ser pela view acima — já troquei em
-- src/app/feiras/[id]/page.tsx nesta mesma entrega.

-- ── 6) "infinite recursion detected in policy" em orders/order_items ─────
-- Causa raiz encontrada (via pg_policies): duas policies se referenciam em
-- círculo —
--   • "Vendors veem pedidos de seus produtos" (em mktplace_feira_orders)
--     faz EXISTS(...) consultando mktplace_feira_order_items
--   • "Usuários veem itens de seus pedidos" (em mktplace_feira_order_items)
--     faz EXISTS(...) consultando mktplace_feira_orders de volta
-- Avaliar uma exige avaliar a outra, que exige avaliar a primeira de novo →
-- loop infinito, e o Postgres aborta com 42P17 (visto se repetindo nos logs
-- de produção — isso está quebrando de verdade leituras de pedido agora).
--
-- Fix padrão pra esse caso: mover a checagem cruzada pra dentro de uma
-- função SECURITY DEFINER, que roda sem re-disparar o RLS da tabela
-- referenciada, quebrando o ciclo sem mudar quem tem acesso a quê.
CREATE OR REPLACE FUNCTION fn_order_has_producer_item(p_order_id uuid, p_producer_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM mktplace_feira_order_items oi
    JOIN mktplace_feira_products p ON p.id = oi.product_id
    WHERE oi.order_id = p_order_id AND p.producer_id = p_producer_id
  );
$$;

DROP POLICY IF EXISTS "Vendors veem pedidos de seus produtos" ON mktplace_feira_orders;
CREATE POLICY "Vendors veem pedidos de seus produtos" ON mktplace_feira_orders
  FOR SELECT TO authenticated
  USING (fn_order_has_producer_item(id, auth.uid()));
-- Nenhuma outra policy de orders/order_items precisou mudar — essa era a
-- única ponta do ciclo. As demais (clientes veem seus pedidos por
-- customer_id, order_items por producer_id/order_id) já eram diretas, sem
-- ida-e-volta entre as duas tabelas.

-- ── 7) mktplace_feira_pos / mktplace_feira_pos_fairs ────────────────────────
-- Usadas sem login em src/app/feiras/[id]/page.tsx e
-- src/app/feirantes/[id]/page.tsx pra mostrar em quais feiras um feirante
-- vende (endereço/localização de banca — não é PII, é informação pública por
-- natureza). Aqui o problema não é vazamento de dado sensível, é falta de
-- controle mesmo (qualquer status, inclusive pontos de venda inativos,
-- ficava visível). Trava ao mesmo recorte que a UI já usa.
ALTER TABLE mktplace_feira_pos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pos_public_active_select" ON mktplace_feira_pos;
CREATE POLICY "pos_public_active_select" ON mktplace_feira_pos
  FOR SELECT TO anon, authenticated USING (status = 'active');
DROP POLICY IF EXISTS "pos_authenticated_select_all" ON mktplace_feira_pos;
CREATE POLICY "pos_authenticated_select_all" ON mktplace_feira_pos
  FOR SELECT TO authenticated USING (true);

ALTER TABLE mktplace_feira_pos_fairs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pos_fairs_public_select" ON mktplace_feira_pos_fairs;
CREATE POLICY "pos_fairs_public_select" ON mktplace_feira_pos_fairs
  FOR SELECT TO anon, authenticated USING (true);
-- pos_fairs é só a tabela de junção (pos_id, fair_id) — sem dado sensível,
-- a proteção real já está em quem pode ler mktplace_feira_pos acima.

-- ── 8) Depois de rodar tudo acima, valide de novo com a anon key ────────────
-- (isso eu rodo daqui mesmo assim que você confirmar que aplicou a migration)
