-- Hardening de segurança a partir do Security Advisor do Supabase.
--
-- IMPORTANTE — o que este arquivo NÃO mexe, de propósito:
--   * mktplace_feira_measurement_units — tem telas (Unidades de Medida)
--     gravando direto com a anon key (handleAddUnit/handleDeleteUnit).
--     Travar aqui quebraria a funcionalidade; precisa migrar pra uma
--     Server Action antes de travar a policy.
--   * cotacoes_detalhes_pedidos, cotacoes_multiplas, cotações_entrega,
--     mktplace_feira_audit_logs, mktplace_feira_system_logs,
--     mktplace_feira_whatsapp_logs — INSERT vem de webhook do n8n ou do
--     próprio sistema, sem contexto de usuário logado. Travar quebraria a
--     automação.
--   * mktplace_feira_admins / mktplace_feira_partners / mktplace_feira_userb2c
--     (policies "Inserção via trigger/auth*") — o INSERT vem do trigger de
--     cadastro do Supabase Auth no signup. Travar quebraria o cadastro.
--   * public.delivery_zones (sem o prefixo mktplace_feira_) — não tem
--     nenhuma referência no código deste app; parece ser de outro sistema
--     compartilhando o banco. Não mexer sem confirmar.

-- ─────────────────────────────────────────────────────────────────────────
-- 1) function_search_path_mutable — fecha o vetor de search_path hijacking.
--    Não muda nenhum comportamento: só fixa o schema que essas funções já
--    usam implicitamente. Feito via bloco dinâmico pra não depender de
--    adivinhar a assinatura exata de cada função.
-- ─────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  fn text;
  fn_names text[] := ARRAY[
    'check_subscription_expirations',
    'update_updated_at_column',
    'fn_sync_partner_to_producer',
    'get_active_gateway_public',
    'handle_updated_at',
    'set_updated_at',
    'handle_new_user'
  ];
  fn_signature regprocedure;
BEGIN
  FOREACH fn IN ARRAY fn_names LOOP
    FOR fn_signature IN
      SELECT p.oid::regprocedure
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = fn
    LOOP
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn_signature);
    END LOOP;
  END LOOP;
END $$;

-- ─────────────────────────────────────────────────────────────────────────
-- 2) rls_policy_always_true — tabelas confirmadas como escritas só por
--    Server Action (supabaseAdmin, que ignora RLS de qualquer forma). Trava
--    o acesso direto de anon/authenticated; não afeta o app porque ele nunca
--    usou esse caminho pra essas tabelas.
-- ─────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Admin gerencia campanhas" ON public.mktplace_feira_campaigns;
CREATE POLICY "Admin gerencia campanhas" ON public.mktplace_feira_campaigns FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos;
CREATE POLICY "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia boards" ON public.mktplace_feira_project_boards;
CREATE POLICY "Admin gerencia boards" ON public.mktplace_feira_project_boards FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia colunas" ON public.mktplace_feira_project_columns;
CREATE POLICY "Admin gerencia colunas" ON public.mktplace_feira_project_columns FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia cards" ON public.mktplace_feira_project_cards;
CREATE POLICY "Admin gerencia cards" ON public.mktplace_feira_project_cards FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items;
CREATE POLICY "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia anexos" ON public.mktplace_feira_project_attachments;
CREATE POLICY "Admin gerencia anexos" ON public.mktplace_feira_project_attachments FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia comentarios" ON public.mktplace_feira_project_comments;
CREATE POLICY "Admin gerencia comentarios" ON public.mktplace_feira_project_comments FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Somente admin grava configurações" ON public.mktplace_feira_admin_settings;
CREATE POLICY "Somente admin grava configurações" ON public.mktplace_feira_admin_settings FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights;
CREATE POLICY "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "allow_all_integrations" ON public.mktplace_feira_integration_configs;
CREATE POLICY "allow_all_integrations" ON public.mktplace_feira_integration_configs FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "delivery_zones_allow_all" ON public.mktplace_feira_delivery_zones;
CREATE POLICY "delivery_zones_allow_all" ON public.mktplace_feira_delivery_zones FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin le logs de email" ON public.mktplace_feira_email_logs;
CREATE POLICY "Admin le logs de email" ON public.mktplace_feira_email_logs FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia import map" ON public.mktplace_feira_wp_import_map;
CREATE POLICY "Admin gerencia import map" ON public.mktplace_feira_wp_import_map FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Admin gerencia auditoria" ON public.mktplace_feira_system_audit;
CREATE POLICY "Admin gerencia auditoria" ON public.mktplace_feira_system_audit FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "allow_all" ON public.mktplace_feira_logistics_configs;
CREATE POLICY "allow_all" ON public.mktplace_feira_logistics_configs FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
DROP POLICY IF EXISTS "allow_full_access_logistics_configs" ON public.mktplace_feira_logistics_configs;
-- (a policy acima já cobre tudo; a duplicada só existia porque havia 2 policies "ALL" na mesma tabela)

DROP POLICY IF EXISTS "allow_all_logistics_tags" ON public.mktplace_feira_logistics_tags;
CREATE POLICY "allow_all_logistics_tags" ON public.mktplace_feira_logistics_tags FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "site_settings_admin_write" ON public.mktplace_feira_site_settings;
CREATE POLICY "site_settings_admin_write" ON public.mktplace_feira_site_settings FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

DROP POLICY IF EXISTS "service_role_all_ads" ON public.mktplace_feira_ads;
CREATE POLICY "service_role_all_ads" ON public.mktplace_feira_ads FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

SELECT 'Hardening aplicado: search_path das funções + RLS das tabelas confirmadas como Server-Action-only.' AS status;
