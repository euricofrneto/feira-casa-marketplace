-- ===========================================
-- Feira.Casa / mktplacefeira — Schema Completo
-- VERSÃO: Postgres Puro (sem Supabase)
-- Gerado automaticamente — compatível com pgAdmin, psql, qualquer Postgres 14+
--
-- COMO USAR NO pgAdmin:
--   1. Abra o pgAdmin e selecione o banco de dados Feira.casa
--   2. Ferramentas > Ferramenta de Consulta
--   3. Clique no ícone de pasta (Abrir arquivo)
--   4. Selecione este arquivo init_postgres_puro.sql
--   5. Clique em Executar (F5)
--
-- COMO USAR NO terminal (psql):
--   psql -U postgres -d feira_casa -f init_postgres_puro.sql
--
-- Para autenticar usuários via RLS, use:
--   SET app.current_user_id = '<uuid-do-usuario>';
-- ===========================================

-- 0. EXTENSÕES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ===========================================
-- MOCK DO SCHEMA AUTH (substitui Supabase Auth)
-- Em produção com Supabase real, este bloco é ignorado pois auth.users já existe.
-- ===========================================
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  encrypted_password TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
  role TEXT DEFAULT 'authenticated'
);

CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::UUID;
$$ LANGUAGE sql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT AS $$
  SELECT COALESCE(current_setting('app.current_role', true), 'anon');
$$ LANGUAGE sql SECURITY DEFINER;

-- ===========================================
-- 1. ENUMS
-- ===========================================
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('customer', 'vendor', 'chef', 'b2b', 'admin');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'cliente';
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'feirante';
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'b2c';
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'logista';
EXCEPTION WHEN others THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM ('pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ===========================================
-- 2. FUNÇÕES UTILITÁRIAS
-- ===========================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ===========================================
-- 3. TABELAS PRINCIPAIS
-- ===========================================

-- Perfis de Usuário
CREATE TABLE IF NOT EXISTS mktplace_feira_profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  user_type user_role DEFAULT 'customer',
  avatar_url TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_profiles_updated_at ON mktplace_feira_profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON mktplace_feira_profiles FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Trigger: cria perfil ao inserir usuário em auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    COALESCE((new.raw_user_meta_data->>'user_type')::user_role, 'customer'::user_role)
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, mktplace_feira_profiles.full_name);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Categorias
CREATE TABLE IF NOT EXISTS mktplace_feira_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  slug TEXT UNIQUE NOT NULL,
  parent_id UUID REFERENCES mktplace_feira_categories(id),
  level INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bancas / Produtores
CREATE TABLE IF NOT EXISTS mktplace_feira_producers (
  id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE PRIMARY KEY,
  stall_name TEXT NOT NULL,
  description TEXT,
  rating NUMERIC(2,1) DEFAULT 5.0,
  banner_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  category_main TEXT,
  status TEXT DEFAULT 'active',
  phone TEXT,
  whatsapp TEXT,
  instagram TEXT,
  website TEXT,
  zip_code TEXT,
  city TEXT,
  state TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_producers_updated_at ON mktplace_feira_producers;
CREATE TRIGGER update_producers_updated_at BEFORE UPDATE ON mktplace_feira_producers FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Produtos
CREATE TABLE IF NOT EXISTS mktplace_feira_products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  category_id UUID REFERENCES mktplace_feira_categories(id),
  title TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10,2) NOT NULL,
  unit TEXT NOT NULL,
  image_url TEXT,
  is_organic BOOLEAN DEFAULT FALSE,
  is_promotion BOOLEAN DEFAULT FALSE,
  stock INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_products_updated_at ON mktplace_feira_products;
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON mktplace_feira_products FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Receitas (Chefs)
CREATE TABLE IF NOT EXISTS mktplace_feira_recipes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  chef_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  prep_time TEXT,
  difficulty TEXT,
  servings TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_recipes_updated_at ON mktplace_feira_recipes;
CREATE TRIGGER update_recipes_updated_at BEFORE UPDATE ON mktplace_feira_recipes FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Endereços
CREATE TABLE IF NOT EXISTS mktplace_feira_addresses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  street TEXT NOT NULL,
  number TEXT NOT NULL,
  complement TEXT,
  neighborhood TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip_code TEXT NOT NULL,
  is_default BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pedidos
CREATE TABLE IF NOT EXISTS mktplace_feira_orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  address_id UUID REFERENCES mktplace_feira_addresses(id),
  total_amount NUMERIC(10,2) NOT NULL,
  status order_status DEFAULT 'pending',
  payment_method TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_orders_updated_at ON mktplace_feira_orders;
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON mktplace_feira_orders FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Itens de Pedido
CREATE TABLE IF NOT EXISTS mktplace_feira_order_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES mktplace_feira_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES mktplace_feira_products(id),
  quantity INTEGER NOT NULL,
  unit_price NUMERIC(10,2) NOT NULL,
  total_price NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 4. FEIRAS E LOGÍSTICA
-- ===========================================

-- Zonas de Entrega
CREATE TABLE IF NOT EXISTS mktplace_feira_delivery_zones (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT,
  state TEXT,
  zip_codes TEXT[],
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Feiras
CREATE TABLE IF NOT EXISTS mktplace_feira_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT,
  city TEXT,
  state TEXT,
  address TEXT,
  neighborhood TEXT,
  cep TEXT,
  complement TEXT,
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  operating_days TEXT[],
  operating_hours TEXT,
  image_url TEXT,
  type TEXT,
  modality TEXT,
  periodicity TEXT,
  how_to_get_there TEXT,
  history TEXT,
  status TEXT DEFAULT 'Ativo',
  is_active BOOLEAN DEFAULT TRUE,
  delivery_zone_id UUID REFERENCES mktplace_feira_delivery_zones(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pontos de Venda (POS)
CREATE TABLE IF NOT EXISTS mktplace_feira_pos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  name TEXT,
  zip_code TEXT,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vinculação POS <-> Feiras
CREATE TABLE IF NOT EXISTS mktplace_feira_pos_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pos_id UUID REFERENCES mktplace_feira_pos(id) ON DELETE CASCADE,
  fair_id UUID REFERENCES mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pos_id, fair_id)
);

-- Configurações de Logística
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_configs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  zone_id UUID REFERENCES mktplace_feira_delivery_zones(id),
  config JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Janelas de Entrega
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_delivery_windows (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  zone_id UUID REFERENCES mktplace_feira_delivery_zones(id) ON DELETE CASCADE,
  window_day TEXT NOT NULL,
  window_start TIME NOT NULL,
  window_end TIME NOT NULL,
  cutoff_day TEXT,
  cutoff_time TIME,
  method TEXT DEFAULT 'Todos',
  interval_min INTEGER DEFAULT 30,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Veículos de Logística
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_vehicles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  zone_id UUID REFERENCES mktplace_feira_delivery_zones(id),
  plate TEXT,
  model TEXT,
  capacity_kg NUMERIC(10,2),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Motoristas
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_drivers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  license TEXT,
  vehicle_id UUID REFERENCES mktplace_feira_logistics_vehicles(id),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Rotas
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_routes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id UUID REFERENCES mktplace_feira_logistics_drivers(id),
  vehicle_id UUID REFERENCES mktplace_feira_logistics_vehicles(id),
  route_date DATE,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Paradas de Rota
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_route_stops (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id UUID REFERENCES mktplace_feira_logistics_routes(id) ON DELETE CASCADE,
  order_id UUID REFERENCES mktplace_feira_orders(id),
  sequence INTEGER,
  status TEXT DEFAULT 'pending',
  arrived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pagamentos de Logística
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_payouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id UUID REFERENCES mktplace_feira_logistics_drivers(id),
  amount NUMERIC(10,2),
  period_start DATE,
  period_end DATE,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Webhooks de Logística
CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_webhooks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  url TEXT NOT NULL,
  event TEXT NOT NULL,
  secret TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 5. PARCEIROS E USUÁRIOS B2C
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_partners (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  business_name TEXT,
  cnpj TEXT,
  phone TEXT,
  email TEXT,
  city TEXT,
  state TEXT,
  logo_url TEXT,
  banner_url TEXT,
  description TEXT,
  status TEXT DEFAULT 'active',
  role TEXT DEFAULT 'partner',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Vinculação Parceiros <-> Feiras
CREATE TABLE IF NOT EXISTS mktplace_feira_partner_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID REFERENCES mktplace_feira_partners(id) ON DELETE CASCADE,
  fair_id UUID REFERENCES mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(partner_id, fair_id)
);

CREATE TABLE IF NOT EXISTS mktplace_feira_userb2c (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE UNIQUE,
  company_name TEXT,
  cnpj TEXT,
  phone TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 6. CREDENCIAIS E INTEGRAÇÕES
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_credentials (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  service TEXT NOT NULL,
  key_name TEXT NOT NULL,
  key_value TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(service, key_name)
);

CREATE TABLE IF NOT EXISTS mktplace_feira_integration_configs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID REFERENCES mktplace_feira_partners(id),
  integration_type TEXT NOT NULL,
  config JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 7. PAGAMENTOS E FINANCEIRO
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_payment_gateways (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  config JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_payment_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES mktplace_feira_orders(id),
  gateway_id UUID REFERENCES mktplace_feira_payment_gateways(id),
  amount NUMERIC(10,2) NOT NULL,
  status TEXT DEFAULT 'pending',
  external_id TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_seller_payouts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id),
  amount NUMERIC(10,2) NOT NULL,
  status TEXT DEFAULT 'pending',
  period_start DATE,
  period_end DATE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_devolucoes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES mktplace_feira_orders(id),
  producer_id UUID REFERENCES mktplace_feira_producers(id),
  amount NUMERIC(10,2),
  reason TEXT,
  status TEXT DEFAULT 'pending',
  pix_key TEXT,
  whatsapp TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_chart_of_accounts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  type TEXT,
  parent_id UUID REFERENCES mktplace_feira_chart_of_accounts(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_accounting_entries (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id UUID REFERENCES mktplace_feira_chart_of_accounts(id),
  amount NUMERIC(10,2) NOT NULL,
  type TEXT,
  reference_id UUID,
  reference_type TEXT,
  description TEXT,
  entry_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 8. ASSINATURAS E PLANOS
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_subscription_plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  interval TEXT DEFAULT 'monthly',
  features JSONB DEFAULT '[]',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_subscriptions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID REFERENCES mktplace_feira_partners(id),
  plan_id UUID REFERENCES mktplace_feira_subscription_plans(id),
  status TEXT DEFAULT 'active',
  starts_at TIMESTAMPTZ DEFAULT NOW(),
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 9. MARKETING E CRM
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_ad_banners (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT,
  image_url TEXT,
  link_url TEXT,
  position TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_campaigns (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT,
  status TEXT DEFAULT 'draft',
  target_segment JSONB DEFAULT '{}',
  content JSONB DEFAULT '{}',
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_crm_disparos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  campaign_id UUID REFERENCES mktplace_feira_campaigns(id),
  recipient_id UUID,
  channel TEXT,
  status TEXT DEFAULT 'pending',
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_crm_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT,
  email TEXT,
  phone TEXT,
  source TEXT,
  status TEXT DEFAULT 'new',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_crm_insights (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID REFERENCES mktplace_feira_partners(id),
  metric TEXT NOT NULL,
  value NUMERIC,
  period DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_email_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT,
  template TEXT,
  status TEXT DEFAULT 'sent',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 10. WHATSAPP
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID REFERENCES mktplace_feira_partners(id),
  phone_number_id TEXT,
  access_token TEXT,
  webhook_token TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  variables TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_phone TEXT NOT NULL,
  template_id UUID REFERENCES mktplace_feira_whatsapp_templates(id),
  status TEXT DEFAULT 'sent',
  message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 11. CONFIGURAÇÕES DO SITE E ADMIN
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_site_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value JSONB,
  description TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_admin_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_roles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  permissions JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_audit_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id),
  action TEXT NOT NULL,
  table_name TEXT,
  record_id UUID,
  old_data JSONB,
  new_data JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_system_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  level TEXT DEFAULT 'info',
  message TEXT NOT NULL,
  context JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 12. TAGS E FAVORITOS
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_tags (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_favorites (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, producer_id)
);

CREATE TABLE IF NOT EXISTS mktplace_feira_favorite_producers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, producer_id)
);

-- ===========================================
-- 13. BUILD TASKS (Gerenciamento de Projetos)
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_build_tasks (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'todo',
  priority TEXT DEFAULT 'medium',
  category TEXT,
  assignee_id UUID REFERENCES mktplace_feira_profiles(id),
  due_date DATE,
  tags TEXT[],
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_build_tasks_updated_at ON mktplace_feira_build_tasks;
CREATE TRIGGER update_build_tasks_updated_at BEFORE UPDATE ON mktplace_feira_build_tasks FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- ===========================================
-- 14. CONFORMIDADE E TERMOS
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_terms_versions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  version TEXT UNIQUE NOT NULL,
  content TEXT NOT NULL,
  published_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_consent_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id),
  terms_version TEXT,
  accepted_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address TEXT
);

CREATE TABLE IF NOT EXISTS mktplace_feira_user_activity (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES mktplace_feira_profiles(id),
  action TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===========================================
-- 15. FRANQUIAS
-- ===========================================

CREATE TABLE IF NOT EXISTS mktplace_feira_franchisee_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  city TEXT,
  state TEXT,
  status TEXT DEFAULT 'new',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_franchise_territories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  franchisee_id UUID,
  status TEXT DEFAULT 'available',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(city, state)
);

-- ===========================================
-- 16. ROW LEVEL SECURITY (RLS)
-- Nota: auth.uid() usa SET app.current_user_id = '<uuid>' para identificar o usuário
-- ===========================================

-- Perfis
ALTER TABLE mktplace_feira_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Qualquer um vê perfis básicos" ON mktplace_feira_profiles;
CREATE POLICY "Qualquer um vê perfis básicos" ON mktplace_feira_profiles FOR SELECT USING (true);
DROP POLICY IF EXISTS "Usuários editam próprio perfil" ON mktplace_feira_profiles;
CREATE POLICY "Usuários editam próprio perfil" ON mktplace_feira_profiles FOR UPDATE USING (auth.uid() = id);
DROP POLICY IF EXISTS "Admin vê tudo" ON mktplace_feira_profiles;
CREATE POLICY "Admin vê tudo" ON mktplace_feira_profiles FOR ALL USING (
  EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

-- Produtos
ALTER TABLE mktplace_feira_products ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Produtos são públicos" ON mktplace_feira_products;
CREATE POLICY "Produtos são públicos" ON mktplace_feira_products FOR SELECT USING (true);
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON mktplace_feira_products FOR ALL USING (
  producer_id = auth.uid() OR
  EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

-- Pedidos
ALTER TABLE mktplace_feira_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Clientes veem seus pedidos" ON mktplace_feira_orders;
CREATE POLICY "Clientes veem seus pedidos" ON mktplace_feira_orders FOR SELECT USING (auth.uid() = customer_id);
DROP POLICY IF EXISTS "Clientes criam pedidos" ON mktplace_feira_orders;
CREATE POLICY "Clientes criam pedidos" ON mktplace_feira_orders FOR INSERT WITH CHECK (auth.uid() = customer_id);
DROP POLICY IF EXISTS "Admin vê todos os pedidos" ON mktplace_feira_orders;
CREATE POLICY "Admin vê todos os pedidos" ON mktplace_feira_orders FOR SELECT USING (
  EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

-- Endereços
ALTER TABLE mktplace_feira_addresses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Usuários gerenciam seus endereços" ON mktplace_feira_addresses;
CREATE POLICY "Usuários gerenciam seus endereços" ON mktplace_feira_addresses FOR ALL USING (auth.uid() = user_id);

-- ===========================================
-- 17. SEED DATA
-- ===========================================

INSERT INTO mktplace_feira_categories (name, icon, slug) VALUES
('Frutas', 'Apple', 'frutas'),
('Legumes', 'Carrot', 'legumes'),
('Verduras', 'Leaf', 'verduras'),
('Ovos e Laticínios', 'Egg', 'ovos-laticinios'),
('Grãos e Temperos', 'Wheat', 'graos-temperos'),
('Orgânicos', 'Sprout', 'organicos'),
('Artesanato', 'Scissors', 'artesanato'),
('Panificação', 'Cake', 'panificacao')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO mktplace_feira_roles (name, permissions) VALUES
('admin', '["all"]'),
('partner', '["manage_store", "manage_products", "view_orders"]'),
('vendor', '["manage_products", "view_orders"]'),
('customer', '["place_orders", "view_own_orders"]')
ON CONFLICT (name) DO NOTHING;

-- ===========================================
-- COMO USAR NO pgAdmin:
-- 1. Abra o pgAdmin e selecione o banco de dados
-- 2. Ferramentas > Ferramenta de Consulta
-- 3. Clique no ícone de pasta (Abrir arquivo)
-- 4. Selecione este arquivo init_postgres_puro.sql
-- 5. Clique em Executar (F5)
--
-- Para autenticar usuários, use:
--   SET app.current_user_id = '<uuid-do-usuario>';
--
-- Para criar um usuário manualmente:
--   INSERT INTO auth.users (email) VALUES ('admin@exemplo.com') RETURNING id;
--   -- Use o id retornado como o UUID do usuário
-- ===========================================
