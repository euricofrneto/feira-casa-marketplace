-- migration_admin_roles_logs.sql
-- Adiciona suporte a perfis granulares e logs de auditoria para o painel administrativo

-- 1. Tabela de Perfis (Roles)
CREATE TABLE IF NOT EXISTS mktplace_feira_roles (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    color TEXT DEFAULT '#125d30',
    permissions JSONB DEFAULT '{}', -- Ex: {"users": {"view": true, "edit": true}, "finance": {"view": true}}
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabela de Logs de Auditoria
CREATE TABLE IF NOT EXISTS mktplace_feira_audit_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL, -- Ex: 'CREATE_USER', 'UPDATE_PERMISSION', 'DELETE_PRODUCT'
    module TEXT NOT NULL, -- Ex: 'USUARIOS', 'LOGISTICA', 'FINANCEIRO'
    details JSONB DEFAULT '{}',
    ip_address TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Atualizar a tabela de Profiles para suportar Role_ID
ALTER TABLE mktplace_feira_profiles ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES mktplace_feira_roles(id);

-- 4. Inserir Perfis Iniciais (Seed)
INSERT INTO mktplace_feira_roles (name, description, color, permissions) VALUES
('Admin Master', 'Acesso total e irrestrito a todos os módulos.', '#15803d', '{"all": true}'),
('Financeiro', 'Gestão de faturamento, repasses e relatórios contábeis.', '#2563eb', '{"financeiro": {"view": true, "edit": true}, "relatorios": {"view": true}}'),
('Operador Logístico', 'Gestão de rotas, delivery, feiras e frotas.', '#f97316', '{"logistica": {"view": true, "edit": true}, "feiras": {"view": true, "edit": true}}'),
('Marketing & CRM', 'Gestão de banners, campanhas, cupons e leads.', '#9333ea', '{"marketing": {"view": true, "edit": true}, "crm": {"view": true, "edit": true}}'),
('Suporte', 'Atendimento ao cliente, visualização de pedidos e perfis básicos.', '#6b7280', '{"suporte": {"view": true}, "pedidos": {"view": true}, "usuarios": {"view": true}}'),
('Franqueado Regional', 'Visão regionalizada de métricas e logística.', '#0891b2', '{"franquia": {"view": true, "edit": false}, "logistica": {"view": true}}')
ON CONFLICT (name) DO NOTHING;

-- 5. Habilitar RLS
ALTER TABLE mktplace_feira_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_audit_logs ENABLE ROW LEVEL SECURITY;

-- 6. Funções SECURITY DEFINER (evitam recursão infinita nas policies RLS)
-- Estas funções executam como owner e bypassam RLS, quebrando ciclos de referência.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_admin_master()
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM mktplace_feira_profiles p
    JOIN mktplace_feira_roles r ON p.role_id = r.id
    WHERE p.id = auth.uid() AND r.name = 'Admin Master'
  );
$$;

-- 7. Políticas de RLS para Roles (usando funções SECURITY DEFINER)
DROP POLICY IF EXISTS "Qualquer admin logado vê roles" ON mktplace_feira_roles;
CREATE POLICY "Qualquer admin logado vê roles" ON mktplace_feira_roles
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Somente Admin Master gerencia roles" ON mktplace_feira_roles;
CREATE POLICY "Somente Admin Master gerencia roles" ON mktplace_feira_roles
  FOR ALL USING (public.is_admin_master());

-- 8. Políticas de RLS para Audit Logs
DROP POLICY IF EXISTS "Admins veem logs" ON mktplace_feira_audit_logs;
CREATE POLICY "Admins veem logs" ON mktplace_feira_audit_logs
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Sistema insere logs" ON mktplace_feira_audit_logs;
CREATE POLICY "Sistema insere logs" ON mktplace_feira_audit_logs FOR INSERT WITH CHECK (true);

-- 9. Corrigir policy recursiva na tabela de profiles (se ainda existir a versão antiga)
DROP POLICY IF EXISTS "Admin vê tudo" ON public.mktplace_feira_profiles;
CREATE POLICY "Admin vê tudo" ON public.mktplace_feira_profiles
  FOR ALL USING (public.is_admin());

-- 11. Trigger para Updated_At em Roles
DROP TRIGGER IF EXISTS update_mktplace_feira_roles_updated_at ON mktplace_feira_roles;
CREATE TRIGGER update_mktplace_feira_roles_updated_at BEFORE UPDATE ON mktplace_feira_roles FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();
