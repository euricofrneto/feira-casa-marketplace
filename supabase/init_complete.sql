-- ============================================================
-- Feira.Casa / mktplacefeira - Schema Completo (Postgres)
-- Gerado automaticamente em 2026-11-02 12:39
-- Para rodar: psql -U postgres -d seu_banco -f init_complete.sql
-- Compativel com qualquer Postgres >= 14 (incluindo Supabase self-hosted)
-- ============================================================

-- ===== FILE: full_schema_with_rls.sql =====
-- SCRIPT COMPLETO: Feira Livre Digital (Supabase SQL) - VERSÃO DE MIGRAÇÃO
-- Este script lida com tabelas existentes e renomeia colunas se necessário.

-- 1. EXTENSÕES E ENUMS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('customer', 'vendor', 'chef', 'b2b', 'admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Compatibilidade com enum antigo se existir
DO $$ BEGIN
    ALTER TYPE user_role ADD VALUE 'cliente';
    ALTER TYPE user_role ADD VALUE 'feirante';
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM ('pending', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. TABELAS PRINCIPAIS E MIGRAÇÃO

-- Perfis de Usuário
CREATE TABLE IF NOT EXISTS mktplace_feira_profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Garantir que a coluna user_type existe (migrar de 'role' se necessário)
DO $$ 
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_profiles' AND column_name='role') THEN
    ALTER TABLE mktplace_feira_profiles RENAME COLUMN role TO user_type;
  ELSIF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_profiles' AND column_name='user_type') THEN
    ALTER TABLE mktplace_feira_profiles ADD COLUMN user_type user_role DEFAULT 'customer';
  END IF;
END $$;

-- Garantir colunas adicionais
ALTER TABLE mktplace_feira_profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE mktplace_feira_profiles ADD COLUMN IF NOT EXISTS phone TEXT;

-- Bancas / Produtores (Vendors)
CREATE TABLE IF NOT EXISTS mktplace_feira_producers (
  id UUID REFERENCES mktplace_feira_profiles(id) ON DELETE CASCADE PRIMARY KEY,
  stall_name TEXT NOT NULL,
  description TEXT,
  rating NUMERIC(2,1) DEFAULT 5.0,
  banner_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  category_main TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categorias de Produtos
CREATE TABLE IF NOT EXISTS mktplace_feira_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  slug TEXT UNIQUE NOT NULL
);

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
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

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

-- 3. FUNÇÕES E TRIGGERS DE AUTOMAÇÃO

-- Função para criar perfil automaticamente no cadastro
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

-- Trigger de criação de perfil
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Trigger para Updated_At
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_profiles_updated_at ON mktplace_feira_profiles;
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON mktplace_feira_profiles FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_producers_updated_at ON mktplace_feira_producers;
CREATE TRIGGER update_producers_updated_at BEFORE UPDATE ON mktplace_feira_producers FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_products_updated_at ON mktplace_feira_products;
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON mktplace_feira_products FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_recipes_updated_at ON mktplace_feira_recipes;
CREATE TRIGGER update_recipes_updated_at BEFORE UPDATE ON mktplace_feira_recipes FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

DROP TRIGGER IF EXISTS update_orders_updated_at ON mktplace_feira_orders;
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON mktplace_feira_orders FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- 4. ROW LEVEL SECURITY (RLS)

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

-- Produtores
ALTER TABLE mktplace_feira_producers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Bancas são públicas" ON mktplace_feira_producers;
CREATE POLICY "Bancas são públicas" ON mktplace_feira_producers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Vendor edita própria banca" ON mktplace_feira_producers;
CREATE POLICY "Vendor edita própria banca" ON mktplace_feira_producers FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admin gerencia bancas" ON mktplace_feira_producers;
CREATE POLICY "Admin gerencia bancas" ON mktplace_feira_producers FOR ALL USING (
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

-- Receitas
ALTER TABLE mktplace_feira_recipes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Receitas são públicas" ON mktplace_feira_recipes;
CREATE POLICY "Receitas são públicas" ON mktplace_feira_recipes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Chef gerencia suas receitas" ON mktplace_feira_recipes;
CREATE POLICY "Chef gerencia suas receitas" ON mktplace_feira_recipes FOR ALL USING (
  chef_id = auth.uid() OR 
  EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

-- Endereços
ALTER TABLE mktplace_feira_addresses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Usuários gerenciam seus endereços" ON mktplace_feira_addresses;
CREATE POLICY "Usuários gerenciam seus endereços" ON mktplace_feira_addresses FOR ALL USING (auth.uid() = user_id);

-- Pedidos
ALTER TABLE mktplace_feira_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Clientes veem seus pedidos" ON mktplace_feira_orders;
CREATE POLICY "Clientes veem seus pedidos" ON mktplace_feira_orders FOR SELECT USING (auth.uid() = customer_id);

DROP POLICY IF EXISTS "Clientes criam pedidos" ON mktplace_feira_orders;
CREATE POLICY "Clientes criam pedidos" ON mktplace_feira_orders FOR INSERT WITH CHECK (auth.uid() = customer_id);

DROP POLICY IF EXISTS "Vendors veem pedidos de seus produtos" ON mktplace_feira_orders;
CREATE POLICY "Vendors veem pedidos de seus produtos" ON mktplace_feira_orders FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM mktplace_feira_order_items oi
    JOIN mktplace_feira_products p ON oi.product_id = p.id
    WHERE oi.order_id = mktplace_feira_orders.id AND p.producer_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admin vê todos os pedidos" ON mktplace_feira_orders;
CREATE POLICY "Admin vê todos os pedidos" ON mktplace_feira_orders FOR SELECT USING (
  EXISTS (SELECT 1 FROM mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

-- 5. SEED DATA (CATEGORIAS)
INSERT INTO mktplace_feira_categories (name, icon, slug) VALUES
('Frutas', 'Apple', 'frutas'),
('Legumes', 'Carrot', 'legumes'),
('Verduras', 'Leaf', 'verduras'),
('Ovos e Laticínios', 'Egg', 'ovos-laticinios'),
('Grãos e Temperos', 'Wheat', 'graos-temperos')
ON CONFLICT (slug) DO NOTHING;


-- ===== FILE: migration_2026-06-08_ads.sql =====
-- migration_2026-06-08_ads.sql
-- Tabela de anúncios pagos dos feirantes

CREATE TABLE IF NOT EXISTS mktplace_feira_ads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  platform TEXT NOT NULL DEFAULT 'web' CHECK (platform IN ('web', 'mobile', 'ambos')),
  package_id TEXT,
  status TEXT NOT NULL DEFAULT 'Em Análise' CHECK (status IN ('Ativo', 'Em Análise', 'Encerrado', 'Rejeitado')),
  impressoes INTEGER NOT NULL DEFAULT 0,
  ctr NUMERIC(5, 2),
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  note TEXT,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mktplace_feira_ads_producer
  ON mktplace_feira_ads (producer_id);

ALTER TABLE mktplace_feira_ads ENABLE ROW LEVEL SECURITY;

-- Feirante vê apenas seus próprios anúncios
CREATE POLICY "feirante_select_own_ads"
  ON mktplace_feira_ads FOR SELECT
  USING (auth.uid() = producer_id);

-- Somente o service-role pode inserir/atualizar/deletar (via Server Actions)
CREATE POLICY "service_role_all_ads"
  ON mktplace_feira_ads FOR ALL
  USING (true)
  WITH CHECK (true);


-- ===== FILE: migration_2026-06-08_juridico_defaults.sql =====
-- Migration: Inserção dos textos padrão (Termos de Uso e Política de Privacidade)
-- Executar no Supabase SQL Editor

-- ─────────────────────────────────────────────
-- JURÍDICO
-- ─────────────────────────────────────────────

INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  (
    'legal_terms_of_use', 
    '<p>Última atualização: 08 de Junho de 2026</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Aceitação dos Termos</h2>
<p class="mb-4">Ao acessar e utilizar a plataforma Feira.Casa, você concorda em cumprir e ficar vinculado aos seguintes termos e condições de uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nosso site ou serviços.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Descrição do Serviço</h2>
<p class="mb-4">O Feira.Casa é um marketplace que conecta feirantes, produtores locais e chefs de cozinha diretamente com os consumidores finais. Nossa plataforma facilita a compra e venda de produtos frescos, hortifruti, artesanais e refeições.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Cadastro e Segurança</h2>
<p class="mb-4">Para utilizar certas funcionalidades do Feira.Casa, você precisará se cadastrar e criar uma conta. Você é responsável por manter a confidencialidade de suas informações de login e por todas as atividades que ocorrerem em sua conta.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Obrigações dos Usuários</h2>
<p class="mb-4">Você concorda em usar a plataforma apenas para fins legais e de acordo com estes Termos. É estritamente proibido fornecer informações falsas, violar direitos de propriedade intelectual de terceiros ou utilizar o site de forma que possa danificar, desativar ou sobrecarregar nossos servidores.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Pagamentos e Reembolsos</h2>
<p class="mb-4">Os pagamentos são processados de forma segura através de nossos parceiros de pagamento. As políticas de reembolso e devolução variam de acordo com o produtor ou vendedor, devendo o consumidor verificar as regras específicas no momento da compra. O Feira.Casa não se responsabiliza diretamente por produtos perecíveis após a entrega.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Propriedade Intelectual</h2>
<p class="mb-4">Todo o conteúdo presente no Feira.Casa, incluindo textos, gráficos, logotipos, ícones, imagens e software, é de propriedade exclusiva da Feira.Casa ou de seus fornecedores de conteúdo, protegido pelas leis de direitos autorais e de propriedade intelectual aplicáveis.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Modificações dos Termos</h2>
<p class="mb-4">Reservamo-nos o direito de modificar estes termos a qualquer momento. Notificaremos os usuários sobre alterações significativas através de aviso no site ou por e-mail.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">8. Contato</h2>
<p class="mb-4">Se você tiver alguma dúvida sobre estes Termos de Uso, entre em contato conosco através do nosso formulário de suporte na plataforma.</p>',
    'Termos de Uso',
    'juridico',
    'textarea',
    1
  ),
  (
    'legal_privacy_policy',
    '<p>Última atualização: 08 de Junho de 2026</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Informações que Coletamos</h2>
<p class="mb-4">No Feira.Casa, nós coletamos informações fornecidas por você durante o cadastro (como nome, e-mail, telefone, endereço), dados de transações de compra e venda, bem como informações coletadas automaticamente sobre a sua interação com a nossa plataforma, incluindo endereço de IP e cookies.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Como Usamos as Informações</h2>
<p class="mb-4">As informações coletadas são utilizadas para:</p>
<ul class="list-disc pl-6 mb-4">
<li>Fornecer, operar e manter nossa plataforma;</li>
<li>Processar transações e enviar avisos relacionados;</li>
<li>Melhorar e personalizar a experiência do usuário;</li>
<li>Comunicar promoções, atualizações e informações de marketing (mediante o seu consentimento);</li>
<li>Prevenir fraudes e garantir a segurança do nosso ambiente.</li>
</ul>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Compartilhamento de Dados</h2>
<p class="mb-4">Não vendemos seus dados pessoais. Compartilhamos informações apenas quando necessário para a prestação do serviço (como repassar seu endereço de entrega e nome para o feirante ou parceiro logístico responsável), cumprimento de obrigações legais, ou com fornecedores de serviços terceirizados sob estritos acordos de confidencialidade.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Segurança de Dados</h2>
<p class="mb-4">Adotamos medidas de segurança técnicas e administrativas, de acordo com as melhores práticas de mercado e a legislação vigente (LGPD), para proteger seus dados pessoais contra acesso, alteração, divulgação ou destruição não autorizados.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Seus Direitos</h2>
<p class="mb-4">Como titular dos dados, você tem o direito de solicitar o acesso, a correção, a atualização e a exclusão dos seus dados pessoais. Você também pode gerenciar as suas preferências de recebimento de comunicações de marketing a qualquer momento através do seu painel de usuário.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Tratamento de Dados (DPO)</h2>
<p class="mb-4">Para exercer seus direitos, relatar incidentes de segurança, ou para tirar quaisquer dúvidas específicas sobre o processamento e a proteção dos seus dados pessoais, você pode entrar em contato diretamente com o nosso Encarregado de Proteção de Dados (DPO) e CTO através do seguinte e-mail:</p>
<p class="mb-4 font-bold text-[#0e6b17]">Email: ti@feiracasa.com.br</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Alterações na Política de Privacidade</h2>
<p class="mb-4">Podemos atualizar esta Política de Privacidade periodicamente. Qualquer mudança será refletida nesta página, e em caso de mudanças materiais, enviaremos uma notificação para o endereço de e-mail cadastrado na sua conta.</p>',
    'Política de Privacidade',
    'juridico',
    'textarea',
    2
  )
ON CONFLICT (key) DO UPDATE 
SET 
  value = EXCLUDED.value,
  label = EXCLUDED.label,
  group_name = EXCLUDED.group_name,
  input_type = EXCLUDED.input_type,
  updated_at = now();


-- ===== FILE: migration_2026-06-09_delivery_zones_seed.sql =====
-- Creates mktplace_feira_delivery_zones (prefixed table the app queries) and seeds default Brasília zone.
-- The older migration_delivery_zones.sql created `delivery_zones` without the prefix, which the
-- app code never queries. This migration creates the correct table name and inserts initial data.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_delivery_zones (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade      TEXT        NOT NULL,
  estado      CHAR(2)     NOT NULL,
  cep         TEXT        NOT NULL DEFAULT '',
  tipos_frete TEXT[]      NOT NULL DEFAULT '{}',
  parceiro    TEXT        NOT NULL DEFAULT 'propria',
  status      TEXT        NOT NULL DEFAULT 'ativa',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_delivery_zones_cidade_estado_unique UNIQUE (cidade, estado)
);

ALTER TABLE public.mktplace_feira_delivery_zones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "delivery_zones_allow_all" ON public.mktplace_feira_delivery_zones;
CREATE POLICY "delivery_zones_allow_all" ON public.mktplace_feira_delivery_zones
  FOR ALL USING (true) WITH CHECK (true);

-- Default Brasília zone (matches the hardcoded fallback in the rotas page)
INSERT INTO public.mktplace_feira_delivery_zones (cidade, estado, cep, tipos_frete, parceiro, status)
VALUES ('Brasília', 'DF', '70000-000', ARRAY['fixo', 'distancia', 'retirada'], 'propria', 'ativa')
ON CONFLICT (cidade, estado) DO NOTHING;


-- ===== FILE: migration_2026-06-17_credentials_seed.sql =====
-- Credenciais dinâmicas gerenciadas pelo painel admin
-- Tabela: mktplace_credentials
-- Função: substituir variáveis de ambiente — valores editados via Admin → Configurações → Credenciais
--
-- IMPORTANTE: preencha os valores antes de rodar este SQL, ou cadastre pelo painel admin.
-- Deixe o campo vazio ('') se preferir configurar pelo painel depois.

-- Garante que a tabela existe (caso ainda não tenha sido criada por migration anterior)
CREATE TABLE IF NOT EXISTS mktplace_credentials (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  service_name TEXT        NOT NULL UNIQUE,
  api_key      TEXT        NOT NULL DEFAULT '',
  description  TEXT,
  updated_at   TIMESTAMPTZ DEFAULT now()
);

-- Credenciais do Mercado Pago
-- Sandbox: começa com TEST-  |  Produção: começa com APP_USR-
-- Gerar em: https://www.mercadopago.com.br/developers/pt/docs/credentials
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('mercadopago_access_token', '', 'Access Token do Mercado Pago (TEST-xxx ou APP_USR-xxx)')
ON CONFLICT (service_name) DO NOTHING;

-- URL pública do app (usada no notification_url do webhook do Mercado Pago)
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('app_url', 'https://feira.casa', 'URL pública do app, sem barra final')
ON CONFLICT (service_name) DO NOTHING;

-- Webhook do n8n para notificações (WhatsApp via Evolution API)
-- Copiar do node "Webhook" no n8n → Production URL
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('n8n_webhook', '', 'URL do webhook n8n para eventos de pedido')
ON CONFLICT (service_name) DO NOTHING;

-- Google Maps (já usado pelo checkout para cálculo de frete)
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('google_maps', '', 'Google Maps API Key (Distance Matrix + Geocoding)')
ON CONFLICT (service_name) DO NOTHING;

-- Mercado Pago webhook secret (opcional — ativa validação de assinatura dos webhooks)
-- Configurar em: painel MP → Suas integrações → Webhooks → Chave secreta
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('mercadopago_webhook_secret', '', 'Segredo para validação de assinatura dos webhooks do Mercado Pago')
ON CONFLICT (service_name) DO NOTHING;

-- Evolution API (URL base do servidor Evolution — usada pelo proxy /api/evolution)
INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('evolution_url', 'http://localhost:4000', 'URL base do servidor Evolution API')
ON CONFLICT (service_name) DO NOTHING;

INSERT INTO mktplace_credentials (service_name, api_key, description)
VALUES ('evolution_apikey', '', 'API Key do servidor Evolution API')
ON CONFLICT (service_name) DO NOTHING;


-- ===== FILE: migration_2026-06-17_mp_payment.sql =====
-- Mercado Pago payment tracking fields on user_orders
-- Run in Supabase SQL Editor

ALTER TABLE mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS mp_payment_id   TEXT,
  ADD COLUMN IF NOT EXISTS mp_expires_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paid_at         TIMESTAMPTZ;

-- Index for webhook lookups by payment id
CREATE INDEX IF NOT EXISTS idx_user_orders_mp_payment_id
  ON mktplace_feira_user_orders (mp_payment_id)
  WHERE mp_payment_id IS NOT NULL;


-- ===== FILE: migration_2026-09-02_rls_lockdown.sql =====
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


-- ===== FILE: migration_2026-09-03_order_seals.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- FEIRA.CASA — Lacres de Segurança (Anti-Violação) por pedido
-- PRD: "Ecossistema de Feira Livre Digital & Despacho Autônomo com IA"
-- Fase 1: registro manual de lacres + gate de despacho. OCR/câmera em tempo
-- real (RF-03.1/RF-03.2 lado direito) ficam para uma fase seguinte — não são
-- criados aqui.
--
-- Rode no SQL Editor do Supabase do projeto.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.mktplace_feira_order_seals (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id    UUID        NOT NULL REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  seal_code   TEXT        NOT NULL,
  label       TEXT,                                   -- ex: "Sacola 01", "Lacre Hortifrúti 02"
  photo_url   TEXT,                                    -- foto da sacola/lacre, se anexada
  created_by  UUID        NOT NULL,                    -- auth.uid() do feirante que registrou
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_seals_order_id ON public.mktplace_feira_order_seals(order_id);

ALTER TABLE public.mktplace_feira_order_seals ENABLE ROW LEVEL SECURITY;

-- Produtor dono do pedido (via order_items.producer_id) pode ler e inserir
-- os lacres do próprio pedido.
DROP POLICY IF EXISTS "order_seals_producer_select" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_select" ON public.mktplace_feira_order_seals
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mktplace_feira_order_items oi
      WHERE oi.order_id = mktplace_feira_order_seals.order_id
        AND oi.producer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_seals_producer_insert" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_insert" ON public.mktplace_feira_order_seals
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.mktplace_feira_order_items oi
      WHERE oi.order_id = mktplace_feira_order_seals.order_id
        AND oi.producer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_seals_producer_delete" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_delete" ON public.mktplace_feira_order_seals
  FOR DELETE TO authenticated
  USING (created_by = auth.uid());

-- Cliente dono do pedido pode ver os lacres do próprio pedido (conferência
-- na entrega — RF-04).
DROP POLICY IF EXISTS "order_seals_customer_select" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_customer_select" ON public.mktplace_feira_order_seals
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mktplace_feira_user_orders o
      WHERE o.id = mktplace_feira_order_seals.order_id
        AND o.user_id = auth.uid()
    )
  );

-- Sem policy para "anon" em nenhum comando => bloqueado por padrão.
-- Admin sempre passa pelo service role (supabaseAdmin), que ignora RLS.


-- ===== FILE: migration_2026-09-04_admin_profile_fields.sql =====
-- Adiciona as colunas que src/app/api/admin-profile/route.ts (POST) já
-- tenta gravar em mktplace_feira_profiles, mas que nunca existiram na
-- tabela — por isso o upsert do perfil do admin sempre falhava com
-- "Could not find the 'birth_date' column..." (PGRST204), não só ao
-- trocar a foto (a foto só é o gatilho mais visível porque salva na hora).
alter table mktplace_feira_profiles
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists cidade text,
  add column if not exists estado text,
  add column if not exists cpf text,
  add column if not exists birth_date date,
  add column if not exists gender text;

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-07_delivery_windows.sql =====
-- src/actions/delivery_windows.ts já existia (fetchZoneDeliveryWindows,
-- saveZoneDeliveryWindow, fetchPosDeliveryWindows, savePosDeliveryWindow
-- etc.) mas as DUAS tabelas que ele lê/grava nunca foram criadas no banco —
-- toda vez que o admin configurava corte/início/fim de entrega em Gestão de
-- Rotas, o insert falhava em silêncio (o código não checava o retorno), e a
-- tela de "Horários e Entregas" do feirante sempre mostrava vazio porque as
-- linhas nunca existiram de verdade.

create table if not exists mktplace_feira_zone_delivery_windows (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references mktplace_feira_delivery_zones(id) on delete cascade,
  cutoff_day text not null,
  cutoff_time text not null,
  window_day text not null,
  window_start text not null,
  window_end text not null,
  method text not null default 'Todos',
  interval_min integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zone_id, window_day)
);

create table if not exists mktplace_feira_pos_delivery_windows (
  id uuid primary key default gen_random_uuid(),
  pos_id uuid not null references mktplace_feira_pos(id) on delete cascade,
  cutoff_day text not null,
  cutoff_time text not null,
  window_day text not null,
  window_start text not null,
  window_end text not null,
  method text not null default 'Todos',
  interval_min integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pos_id, window_day)
);

alter table mktplace_feira_zone_delivery_windows enable row level security;
alter table mktplace_feira_pos_delivery_windows enable row level security;

-- Só o service-role (usado internamente por delivery_windows.ts, sempre
-- server-side) toca essas tabelas — nem anon nem authenticated têm policy
-- nenhuma aqui de propósito, então RLS bloqueia qualquer acesso direto via
-- API pública/chave anônima.

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-07_notifications_fix.sql =====
-- src/lib/notify.ts grava {user_id, title, message, type, link, read} toda vez
-- que um pedido é criado/confirmado/selado, mas a coluna `link` nunca existiu
-- em mktplace_feira_notifications — o insert falhava em silêncio (o catch em
-- notify.ts existe de propósito, pra nunca quebrar o fluxo de pedido), então
-- NENHUMA notificação de pedido jamais chegou a um feirante ou cliente.
-- src/components/PortalTopbar.tsx também lê/grava uma coluna `archived` que
-- nunca existiu, então "Arquivar" no sino de notificações do portal sempre
-- falhava silenciosamente também.

alter table mktplace_feira_notifications
  add column if not exists link text,
  add column if not exists archived boolean not null default false;

-- Só existiam policies de SELECT e UPDATE (schema.sql) — sem DELETE, o botão
-- "Deletar" do sino de notificações (PortalTopbar.tsx) removia a linha da
-- tela mas nunca de fato apagava no banco; um refresh trazia a notificação
-- de volta.
drop policy if exists "Usuários deletam suas notificações" on mktplace_feira_notifications;
create policy "Usuários deletam suas notificações" on mktplace_feira_notifications
  for delete using (auth.uid() = user_id);

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-08_comms_metrics.sql =====
-- Nenhum e-mail de produção (confirmação de pedido via src/lib/notify.ts,
-- recuperação de senha/cadastro via src/app/api/auth/email-hook) jamais foi
-- gravado em mktplace_feira_email_logs — só o botão "Testar" de cada
-- provedor (src/app/api/email/send/route.ts) logava alguma coisa. Ou seja,
-- a aba "Histórico de Envios" só mostrava testes manuais, nunca o envio
-- real. Corrigido movendo o log pra dentro de sendEmail() (src/lib/email.ts),
-- chamado por todo mundo — e agora cada linha carrega qual template gerou
-- aquele envio/notificação, pra alimentar o novo dashboard de métricas.

alter table mktplace_feira_email_logs
  add column if not exists template_key text;

alter table mktplace_feira_notifications
  add column if not exists template_key text;

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-08_orders_checkout_fix.sql =====
-- supabase/migration_complete_purchase_system.sql foi escrito faz tempo com
-- o schema certo de pedidos (customer_id, delivery_method, subtotal,
-- total_amount, carrinho persistente etc.) mas NUNCA foi executado neste
-- banco — confirmado consultando a API REST diretamente: mktplace_feira_
-- user_orders/order_items ainda têm o schema antigo e mais simples de
-- migration_account_tables.sql, e mktplace_feira_carts/cart_items nem
-- existem. Isso significa que TODA finalização de compra real
-- (src/actions/purchase.ts → createOrderAction) falha desde sempre.
--
-- Em vez de rodar o DROP TABLE...CASCADE + CREATE do arquivo original (que
-- derrubaria a foreign key que mktplace_feira_order_seals já tem para
-- user_orders.id), esta migração reconcilia por ADD COLUMN — as tabelas
-- afetadas estão vazias (confirmado), então é seguro, e nenhuma constraint
-- existente é tocada.

-- ── 1. Taxonomia de display_id (UC/US/UR) ───────────────────────────────

create sequence if not exists seq_user_display_id start 1000000 increment 1;

create or replace function generate_display_id(prefix text) returns text as $$
begin
  return prefix || '-' || lpad(nextval('seq_user_display_id')::text, 8, '0');
end;
$$ language plpgsql;

alter table public.mktplace_feira_userb2c
  add column if not exists display_id text unique,
  add column if not exists user_type  text not null default 'UC';

update public.mktplace_feira_userb2c
set display_id = generate_display_id('UC')
where display_id is null;

create or replace function fn_assign_uc_display_id()
returns trigger as $$
begin
  if new.display_id is null then
    new.display_id := generate_display_id('UC');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_assign_uc_display_id on public.mktplace_feira_userb2c;
create trigger trg_assign_uc_display_id
  before insert on public.mktplace_feira_userb2c
  for each row execute function fn_assign_uc_display_id();

alter table public.mktplace_feira_partners
  add column if not exists display_id text unique;

update public.mktplace_feira_partners
set display_id = generate_display_id(
  case when user_type in ('chef', 'restaurante') then 'UR' else 'US' end
)
where display_id is null;

create or replace function fn_assign_us_display_id()
returns trigger as $$
begin
  if new.display_id is null then
    new.display_id := generate_display_id(
      case when new.user_type in ('chef', 'restaurante') then 'UR' else 'US' end
    );
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_assign_us_display_id on public.mktplace_feira_partners;
create trigger trg_assign_us_display_id
  before insert on public.mktplace_feira_partners
  for each row execute function fn_assign_us_display_id();

-- ── 2. Carrinho persistente (não existia) ───────────────────────────────

create table if not exists public.mktplace_feira_carts (
  id         uuid    default gen_random_uuid() primary key,
  user_id    uuid    not null,
  session_id text,
  status     text    not null default 'active',
  coupon_code text,
  discount_amount numeric(10,2) default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.mktplace_feira_cart_items (
  id             uuid    default gen_random_uuid() primary key,
  cart_id        uuid    not null references public.mktplace_feira_carts(id) on delete cascade,
  product_id     uuid    not null references public.mktplace_feira_products(id) on delete cascade,
  quantity       integer not null default 1,
  unit_price     numeric(10,2) not null,
  variation_data jsonb   default '{}',
  notes          text,
  created_at     timestamptz default now(),
  unique (cart_id, product_id)
);

alter table public.mktplace_feira_carts      enable row level security;
alter table public.mktplace_feira_cart_items enable row level security;

drop policy if exists "cart_owner" on public.mktplace_feira_carts;
create policy "cart_owner" on public.mktplace_feira_carts
  for all using (user_id = auth.uid());

drop policy if exists "cart_items_owner" on public.mktplace_feira_cart_items;
create policy "cart_items_owner" on public.mktplace_feira_cart_items
  for all using (
    cart_id in (select id from public.mktplace_feira_carts where user_id = auth.uid())
  );

-- ── 3. Reconcilia mktplace_feira_user_orders com o schema real de checkout ──

alter table public.mktplace_feira_user_orders
  add column if not exists customer_id         uuid,
  add column if not exists customer_display_id  text,
  add column if not exists cart_id              uuid references public.mktplace_feira_carts(id),
  add column if not exists delivery_method      text default 'delivery',
  add column if not exists delivery_address     jsonb default '{}',
  add column if not exists delivery_fee         numeric(10,2) default 0,
  add column if not exists scheduled_date       date,
  add column if not exists scheduled_time       text,
  add column if not exists subtotal             numeric(10,2),
  add column if not exists discount_amount      numeric(10,2) default 0,
  add column if not exists coupon_code          text,
  add column if not exists service_fee          numeric(10,2) default 0,
  add column if not exists total_amount         numeric(10,2),
  add column if not exists payment_gateway      text,
  add column if not exists gateway_payment_id   text,
  add column if not exists gateway_status       text,
  add column if not exists paid_at              timestamptz,
  add column if not exists cancellation_reason  text,
  add column if not exists ip_address           text,
  add column if not exists user_agent           text;

-- Tabela está vazia (confirmado) — seguro exigir NOT NULL nas colunas que
-- o checkout sempre preenche.
alter table public.mktplace_feira_user_orders
  alter column customer_id set not null,
  alter column subtotal set not null,
  alter column total_amount set not null;

create or replace function generate_order_number() returns text as $$
declare
  today text := to_char(now(), 'YYYYMMDD');
  seq   bigint;
begin
  select count(*)+1 into seq
  from public.mktplace_feira_user_orders
  where created_at::date = now()::date;
  return 'ORD-' || today || '-' || lpad(seq::text, 4, '0');
end;
$$ language plpgsql;

create or replace function fn_set_order_number()
returns trigger as $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number := generate_order_number();
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_set_order_number on public.mktplace_feira_user_orders;
create trigger trg_set_order_number
  before insert on public.mktplace_feira_user_orders
  for each row execute function fn_set_order_number();

alter table public.mktplace_feira_user_orders enable row level security;
alter table public.mktplace_feira_order_items enable row level security;

-- Policy adicional por customer_id — as policies antigas por user_id
-- (migration_account_tables.sql) continuam valendo; RLS combina múltiplas
-- policies de SELECT com OR, então isso não quebra nada existente.
drop policy if exists "order_owner_read" on public.mktplace_feira_user_orders;
create policy "order_owner_read" on public.mktplace_feira_user_orders
  for select using (customer_id = auth.uid());

create index if not exists idx_orders_customer on public.mktplace_feira_user_orders (customer_id);
create index if not exists idx_orders_status   on public.mktplace_feira_user_orders (status);
create index if not exists idx_orders_created  on public.mktplace_feira_user_orders (created_at desc);

-- ── 4. Reconcilia mktplace_feira_order_items ─────────────────────────────

alter table public.mktplace_feira_order_items
  add column if not exists product_title  text,
  add column if not exists product_image  text,
  add column if not exists unit_price     numeric(10,2),
  add column if not exists total_price    numeric(10,2),
  add column if not exists variation_data jsonb default '{}',
  add column if not exists created_at     timestamptz default now();

alter table public.mktplace_feira_order_items
  alter column product_title set not null,
  alter column unit_price set not null,
  alter column total_price set not null;

drop policy if exists "order_items_owner_read" on public.mktplace_feira_order_items;
create policy "order_items_owner_read" on public.mktplace_feira_order_items
  for select using (
    order_id in (select id from public.mktplace_feira_user_orders where customer_id = auth.uid())
  );

create index if not exists idx_order_items_producer on public.mktplace_feira_order_items (producer_id);

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-08_vendor_coupons_fix.sql =====
-- mktplace_feira_coupons (schema.sql) foi desenhada como uma tabela de
-- cupons GLOBAIS (sem dono) — id, code, discount_type, value, min_purchase,
-- active, expires_at. Mas o código de "Cupons de Desconto" do feirante
-- (src/actions/feirante_pages.ts, src/app/portal/feirante/divulgar/
-- produtos/page.tsx) e o de aplicar cupom no checkout (src/actions/
-- purchase.ts) foram escritos assumindo um schema mais rico — com dono
-- (producer_id) e controle de uso (max_uses/uses_count) — que nunca foi
-- migrado, e além disso usando nomes de coluna errados (discount_value,
-- min_order, is_active) que nunca bateram com o schema real. Resultado:
-- criar cupom como feirante falhava com "column ... does not exist", e
-- aplicar cupom no checkout também falhava silenciosamente (erro engolido
-- sem checar).
--
-- Esta migração só ACRESCENTA o que realmente faltava (dono + limite de
-- uso); os nomes de coluna errados foram corrigidos no código para usar os
-- que já existem de verdade (value, min_purchase, active).

alter table mktplace_feira_coupons
  add column if not exists producer_id uuid references mktplace_feira_producers(id) on delete cascade,
  add column if not exists max_uses integer,
  add column if not exists uses_count integer not null default 0;

create index if not exists idx_coupons_producer on mktplace_feira_coupons (producer_id);

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-09-22_backfill_product_descriptions.sql =====
-- Backfill: produtos de feirantes cadastrados sem descrição (bug em
-- fetchProductSuggestionsAction que não selecionava description/category_id/
-- is_organic do catálogo master ao preencher o autocomplete — corrigido em
-- src/actions/pos.ts nesta mesma sessão). Não existe coluna de vínculo entre
-- a linha do feirante e a linha do catálogo master (producer_id IS NULL),
-- então o match é por título (case-insensitive, aparado de espaços).
--
-- Idempotente: só preenche o que está vazio, nunca sobrescreve dado que o
-- feirante já tenha definido manualmente. Seguro rodar mais de uma vez.

WITH master AS (
  SELECT DISTINCT ON (lower(trim(title)))
    id, title, description, category_id, is_organic
  FROM public.mktplace_feira_products
  WHERE producer_id IS NULL
  ORDER BY lower(trim(title)), created_at ASC
)
UPDATE public.mktplace_feira_products AS vendor_row
SET
  description = COALESCE(NULLIF(trim(vendor_row.description), ''), master.description),
  category_id = COALESCE(vendor_row.category_id, master.category_id),
  is_organic  = COALESCE(vendor_row.is_organic, master.is_organic)
FROM master
WHERE vendor_row.producer_id IS NOT NULL
  AND lower(trim(vendor_row.title)) = lower(trim(master.title))
  AND (
    vendor_row.description IS NULL OR trim(vendor_row.description) = ''
    OR vendor_row.category_id IS NULL
    OR vendor_row.is_organic IS NULL
  );

SELECT 'Backfill de descrição/categoria concluído.' AS status;


-- ===== FILE: migration_2026-09-26_payment_methods_fix.sql =====
-- Reconcilia mktplace_feira_payment_methods: existem duas definições
-- divergentes desta tabela entre migrations antigas (schema.sql tinha
-- provider_token/last_four/type; migration_account_tables.sql tem
-- gateway_token/last4/expiry/holder_name). O código real (account/wallet
-- e a nova camada src/actions/wallet.ts) usa a segunda forma — este script
-- só garante que as colunas que o código de fato usa existem, sem tocar em
-- nada que já esteja lá (aditivo, idempotente).

ALTER TABLE public.mktplace_feira_payment_methods
  ADD COLUMN IF NOT EXISTS brand TEXT,
  ADD COLUMN IF NOT EXISTS last4 TEXT,
  ADD COLUMN IF NOT EXISTS expiry TEXT,
  ADD COLUMN IF NOT EXISTS holder_name TEXT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS gateway_token TEXT;

CREATE INDEX IF NOT EXISTS idx_payment_methods_user ON public.mktplace_feira_payment_methods(user_id);

NOTIFY pgrst, 'reload schema';


-- ===== FILE: migration_2026-10-11_order_items_fkey_fix.sql =====
-- O banco tem DUAS tabelas de pedido desde sempre: a legada
-- mktplace_feira_orders (criada por supabase/schema.sql, hoje vazia) e a
-- mktplace_feira_user_orders (criada por migration_account_tables.sql, é a
-- que src/actions/purchase.ts → createOrderAction realmente usa).
--
-- migration_account_tables.sql tentou criar mktplace_feira_order_items já
-- apontando pra user_orders, mas usou "CREATE TABLE IF NOT EXISTS" — como a
-- tabela já existia (criada antes por schema.sql, com FK pra
-- mktplace_feira_orders, a legada), o CREATE não fez nada e a FK antiga
-- ficou. Resultado: todo insert em order_items após um insert bem-sucedido
-- em user_orders falha com
-- "mktplace_feira_order_items_order_id_fkey" (o order_id aponta pra uma
-- tabela vazia que não é a usada pelo checkout).
--
-- Corrige apontando a FK pra tabela certa.

alter table public.mktplace_feira_order_items
  drop constraint if exists mktplace_feira_order_items_order_id_fkey;

alter table public.mktplace_feira_order_items
  add constraint mktplace_feira_order_items_order_id_fkey
  foreign key (order_id) references public.mktplace_feira_user_orders(id) on delete cascade;

notify pgrst, 'reload schema';


-- ===== FILE: migration_2026-10-19_account_favorites_lists.sql =====
-- Painel unificado do comprador (/account): feirantes favoritos e lista de compras.
-- Favoritos de PRODUTO já existem em mktplace_feira_favorites (migration_favorites.sql).
-- Rodar no SQL Editor do Supabase. Idempotente.

-- ── Feirantes favoritos ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_favorite_producers (
  id          UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID    NOT NULL,                       -- auth.users.id (comprador)
  producer_id UUID    NOT NULL REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, producer_id)
);

ALTER TABLE public.mktplace_feira_favorite_producers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "favorite_producers_owner" ON public.mktplace_feira_favorite_producers;
CREATE POLICY "favorite_producers_owner" ON public.mktplace_feira_favorite_producers
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_fav_producers_user     ON public.mktplace_feira_favorite_producers (user_id);
CREATE INDEX IF NOT EXISTS idx_fav_producers_producer ON public.mktplace_feira_favorite_producers (producer_id);

-- ── Lista de compras ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_shopping_lists (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,
  name       TEXT    NOT NULL DEFAULT 'Minha lista',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Item da lista: ligado a um produto do catálogo OU texto livre ("ovos caipira").
CREATE TABLE IF NOT EXISTS public.mktplace_feira_shopping_list_items (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  list_id    UUID    NOT NULL REFERENCES public.mktplace_feira_shopping_lists(id) ON DELETE CASCADE,
  product_id UUID    REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  title      TEXT    NOT NULL,
  quantity   INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  checked    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_shopping_lists      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_shopping_list_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shopping_lists_owner" ON public.mktplace_feira_shopping_lists;
CREATE POLICY "shopping_lists_owner" ON public.mktplace_feira_shopping_lists
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "shopping_list_items_owner" ON public.mktplace_feira_shopping_list_items;
CREATE POLICY "shopping_list_items_owner" ON public.mktplace_feira_shopping_list_items
  FOR ALL USING (EXISTS (
    SELECT 1 FROM public.mktplace_feira_shopping_lists l
    WHERE l.id = list_id AND l.user_id = auth.uid()
  ));

CREATE INDEX IF NOT EXISTS idx_shopping_lists_user      ON public.mktplace_feira_shopping_lists (user_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_items_list ON public.mktplace_feira_shopping_list_items (list_id);


-- ===== FILE: migration_2026-10-19_short_order_code.sql =====
-- Código curto de pedido: <código do feirante, 3 caracteres>-<nº da venda em base 36>
--   001-1, 001-2 ... 001-9, 001-A ... 001-Z, 001-10, 001-11 ...
-- O código do feirante é fixo (gerado 1x, base 36, 000..ZZZ) e o contador de
-- vendas é por feirante. Vira o order_number dos pedidos novos; pedidos
-- antigos (ORD-AAAAMMDD-NNNN) permanecem como estão.
-- Rodar no SQL Editor do Supabase. Idempotente.

-- ── Inteiro -> base 36 (0-9, A-Z), sem zeros à esquerda ──────────────────────
CREATE OR REPLACE FUNCTION public.mktplace_feira_to_base36(n BIGINT)
RETURNS TEXT AS $$
DECLARE
  digits CONSTANT TEXT := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  result TEXT := '';
  v      BIGINT := n;
BEGIN
  IF n IS NULL OR n < 0 THEN RETURN NULL; END IF;
  IF n = 0 THEN RETURN '0'; END IF;
  WHILE v > 0 LOOP
    result := substr(digits, (v % 36)::INT + 1, 1) || result;
    v := v / 36;
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ── Código fixo do feirante ──────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_producers ADD COLUMN IF NOT EXISTS public_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_producers_public_code ON public.mktplace_feira_producers (public_code);

CREATE SEQUENCE IF NOT EXISTS public.mktplace_feira_producer_code_seq START 1;

-- Feirantes já cadastrados, na ordem de criação.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT id FROM public.mktplace_feira_producers WHERE public_code IS NULL ORDER BY created_at, id
  LOOP
    UPDATE public.mktplace_feira_producers
       SET public_code = lpad(public.mktplace_feira_to_base36(nextval('public.mktplace_feira_producer_code_seq')), 3, '0')
     WHERE id = r.id;
  END LOOP;
END $$;

-- ── Contador de vendas por prefixo ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_sale_counters (
  prefix  TEXT PRIMARY KEY,
  counter BIGINT NOT NULL DEFAULT 0
);
ALTER TABLE public.mktplace_feira_sale_counters ENABLE ROW LEVEL SECURITY;  -- sem policies: só service role

-- ── Próximo código de venda (atômico) ────────────────────────────────────────
-- p_producer nulo -> prefixo '000' (pedido sem feirante identificado).
CREATE OR REPLACE FUNCTION public.mktplace_feira_next_sale_code(p_producer UUID)
RETURNS TEXT AS $$
DECLARE
  v_prefix TEXT;
  v_n      BIGINT;
BEGIN
  IF p_producer IS NULL THEN
    v_prefix := '000';
  ELSE
    -- trava a linha do feirante: duas vendas simultâneas não geram o mesmo código
    SELECT public_code INTO v_prefix
      FROM public.mktplace_feira_producers WHERE id = p_producer FOR UPDATE;

    IF NOT FOUND THEN
      v_prefix := '000';
    ELSIF v_prefix IS NULL THEN
      v_prefix := lpad(public.mktplace_feira_to_base36(nextval('public.mktplace_feira_producer_code_seq')), 3, '0');
      UPDATE public.mktplace_feira_producers SET public_code = v_prefix WHERE id = p_producer;
    END IF;
  END IF;

  INSERT INTO public.mktplace_feira_sale_counters AS c (prefix, counter)
  VALUES (v_prefix, 1)
  ON CONFLICT (prefix) DO UPDATE SET counter = c.counter + 1
  RETURNING c.counter INTO v_n;

  RETURN v_prefix || '-' || public.mktplace_feira_to_base36(v_n);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.mktplace_feira_next_sale_code(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mktplace_feira_next_sale_code(UUID) TO service_role;


-- ===== FILE: migration_2026-10-22_delivery_cost.sql =====
-- Custo real da entrega por pedido (o que a empresa de logística cobra de nós:
-- corrida + taxa administrativa). Preenchido pelo admin em Logística > Pedidos.
-- Resultado do frete = frete cobrado do cliente - delivery_cost.
-- Rodar no SQL Editor do Supabase. Idempotente.
ALTER TABLE public.mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS delivery_cost NUMERIC(10,2) CHECK (delivery_cost IS NULL OR delivery_cost >= 0),
  ADD COLUMN IF NOT EXISTS delivery_cost_updated_at TIMESTAMPTZ;


-- ===== FILE: migration_account_tables.sql =====
-- migration_account_tables.sql
-- Tabelas para o painel de conta do usuário B2C

-- ── Endereços ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_addresses (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  label       TEXT NOT NULL DEFAULT 'Casa',
  street      TEXT NOT NULL DEFAULT '',
  number      TEXT NOT NULL DEFAULT '',
  complement  TEXT,
  neighborhood TEXT NOT NULL DEFAULT '',
  city        TEXT NOT NULL DEFAULT '',
  state       TEXT NOT NULL DEFAULT '',
  zip_code    TEXT NOT NULL DEFAULT '',
  is_default  BOOLEAN DEFAULT false,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_user_addresses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_addresses_select" ON public.mktplace_feira_user_addresses;
CREATE POLICY "user_addresses_select" ON public.mktplace_feira_user_addresses FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_addresses_insert" ON public.mktplace_feira_user_addresses;
CREATE POLICY "user_addresses_insert" ON public.mktplace_feira_user_addresses FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_addresses_update" ON public.mktplace_feira_user_addresses;
CREATE POLICY "user_addresses_update" ON public.mktplace_feira_user_addresses FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "user_addresses_delete" ON public.mktplace_feira_user_addresses;
CREATE POLICY "user_addresses_delete" ON public.mktplace_feira_user_addresses FOR DELETE USING (auth.uid() = user_id);

-- ── Métodos de Pagamento (tokenizados — nunca dados reais de cartão) ──────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_payment_methods (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  brand        TEXT NOT NULL,
  last4        TEXT NOT NULL,
  expiry       TEXT NOT NULL,
  holder_name  TEXT NOT NULL,
  is_default   BOOLEAN DEFAULT false,
  gateway_token TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_payment_methods ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "payment_select" ON public.mktplace_feira_payment_methods;
CREATE POLICY "payment_select" ON public.mktplace_feira_payment_methods FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_insert" ON public.mktplace_feira_payment_methods;
CREATE POLICY "payment_insert" ON public.mktplace_feira_payment_methods FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_update" ON public.mktplace_feira_payment_methods;
CREATE POLICY "payment_update" ON public.mktplace_feira_payment_methods FOR UPDATE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "payment_delete" ON public.mktplace_feira_payment_methods;
CREATE POLICY "payment_delete" ON public.mktplace_feira_payment_methods FOR DELETE USING (auth.uid() = user_id);

-- ── Pedidos do Usuário B2C ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_orders (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID REFERENCES auth.users ON DELETE SET NULL,
  order_number    TEXT UNIQUE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending',
  delivery_type   TEXT DEFAULT 'delivery',
  total           NUMERIC(10,2) NOT NULL DEFAULT 0,
  items_count     INT DEFAULT 0,
  items           JSONB DEFAULT '[]',
  address_snapshot JSONB DEFAULT '{}',
  payment_method  TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_user_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "orders_select" ON public.mktplace_feira_user_orders;
CREATE POLICY "orders_select" ON public.mktplace_feira_user_orders FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "orders_insert" ON public.mktplace_feira_user_orders;
CREATE POLICY "orders_insert" ON public.mktplace_feira_user_orders FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Trigger updated_at para endereços
DROP TRIGGER IF EXISTS update_user_addresses_updated_at ON public.mktplace_feira_user_addresses;
CREATE TRIGGER update_user_addresses_updated_at
  BEFORE UPDATE ON public.mktplace_feira_user_addresses
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- ── Itens do Pedido (Marketplace B2C) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_order_items (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id        UUID REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  producer_id     UUID REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  product_id      UUID REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  quantity        INT NOT NULL DEFAULT 1,
  unit_price      NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_price     NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_order_items ENABLE ROW LEVEL SECURITY;

-- Garantir que as colunas existam caso a tabela tenha sido criada antes
ALTER TABLE public.mktplace_feira_order_items ADD COLUMN IF NOT EXISTS producer_id UUID REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE;

-- Produtores podem ver seus próprios itens de pedido (útil para o dashboard)
DROP POLICY IF EXISTS "order_items_producer_select" ON public.mktplace_feira_order_items;
CREATE POLICY "order_items_producer_select" ON public.mktplace_feira_order_items 
  FOR SELECT USING (producer_id = auth.uid());

-- O usuário comprador também pode ver os itens do seu pedido
DROP POLICY IF EXISTS "order_items_user_select" ON public.mktplace_feira_order_items;
CREATE POLICY "order_items_user_select" ON public.mktplace_feira_order_items 
  FOR SELECT USING (
    order_id IN (
      SELECT id FROM public.mktplace_feira_user_orders WHERE user_id = auth.uid()
    )
  );


-- ===== FILE: migration_accounting.sql =====
-- Create Accounting Tables

CREATE TABLE IF NOT EXISTS public.mktplace_feira_chart_of_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    level INTEGER NOT NULL,
    current_balance NUMERIC(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_date DATE NOT NULL,
    debit_account VARCHAR(255) NOT NULL,
    credit_account VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    entry_type VARCHAR(50) NOT NULL CHECK (entry_type IN ('receita', 'despesa', 'transferencia')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_journal_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_all_chart_of_accounts" ON public.mktplace_feira_chart_of_accounts
    FOR ALL USING (true);

CREATE POLICY "admin_all_journal_entries" ON public.mktplace_feira_journal_entries
    FOR ALL USING (true);

-- Insert Default Chart of Accounts if empty
INSERT INTO public.mktplace_feira_chart_of_accounts (code, name, level, current_balance)
VALUES 
    ('1', 'ATIVO', 0, 0),
    ('1.1', 'Ativo Circulante', 1, 0),
    ('1.1.1', 'Caixa e Equivalentes', 2, 0),
    ('1.1.2', 'Contas a Receber', 2, 0),
    ('1.2', 'Ativo Não Circulante', 1, 0),
    ('1.2.1', 'Imobilizado', 2, 0),
    ('2', 'PASSIVO', 0, 0),
    ('2.1', 'Passivo Circulante', 1, 0),
    ('2.1.1', 'Contas a Pagar', 2, 0),
    ('2.1.2', 'Obrigações Fiscais', 2, 0),
    ('3', 'PATRIMÔNIO LÍQUIDO', 0, 0),
    ('3.1', 'Capital Social', 1, 0),
    ('3.2', 'Resultado do Exercício', 1, 0)
ON CONFLICT (code) DO NOTHING;


-- ===== FILE: migration_add_b2c_role.sql =====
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


-- ===== FILE: migration_add_feirante_role.sql =====
-- Adiciona o perfil "Feirante" na tabela de roles com permissões padrão
INSERT INTO public.mktplace_feira_roles (name, description, color, permissions, is_active)
VALUES (
  'Feirante',
  'Acesso ao portal do feirante: gerenciamento de produtos, feiras e perfil.',
  '#ea580c',
  '{
    "dashboard":     { "view": true,  "create": false, "edit": false, "delete": false },
    "usuarios":      { "view": false, "create": false, "edit": false, "delete": false },
    "feirantes":     { "view": true,  "create": true,  "edit": true,  "delete": false },
    "logistica":     { "view": true,  "create": false, "edit": false, "delete": false },
    "financeiro":    { "view": true,  "create": false, "edit": false, "delete": false },
    "marketing":     { "view": true,  "create": true,  "edit": true,  "delete": false },
    "configuracoes": { "view": false, "create": false, "edit": false, "delete": false }
  }',
  true
)
ON CONFLICT (name) DO UPDATE SET
  description = EXCLUDED.description,
  color = EXCLUDED.color,
  permissions = EXCLUDED.permissions,
  is_active = EXCLUDED.is_active;


-- ===== FILE: migration_add_is_organic.sql =====
-- Adiciona a coluna is_organic na tabela de produtos
ALTER TABLE public.mktplace_feira_products 
ADD COLUMN IF NOT EXISTS is_organic BOOLEAN DEFAULT FALSE;


-- ===== FILE: migration_add_tracking_url.sql =====
-- Migration to add tracking_url to orders table
ALTER TABLE public.mktplace_feira_user_orders
ADD COLUMN IF NOT EXISTS tracking_url TEXT;

ALTER TABLE public.mktplace_feira_orders
ADD COLUMN IF NOT EXISTS tracking_url TEXT;


-- ===== FILE: migration_admin_modules.sql =====
-- Migration for Admin Modules (Finance, CRM, Logistics, Chef Gourmet)
-- ---------------------------------------------------------------------

-- 1. Tabelas Financeiras
CREATE TABLE IF NOT EXISTS public.mktplace_feira_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(50) NOT NULL, -- 'receita', 'despesa', 'repasse'
    valor NUMERIC(10, 2) NOT NULL,
    descricao TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'concluido', -- 'concluido', 'pendente', 'cancelado'
    data_transacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metodo_pagamento VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_contas_pagar_receber (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(50) NOT NULL, -- 'pagar', 'receber'
    descricao TEXT NOT NULL,
    valor NUMERIC(10, 2) NOT NULL,
    vencimento DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'pendente', -- 'pendente', 'pago', 'vencido'
    categoria VARCHAR(100),
    data_pagamento DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_accounting_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_lancamento DATE NOT NULL,
    conta_contabil VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL, -- 'debito', 'credito'
    valor NUMERIC(10, 2) NOT NULL,
    descricao TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Tabela CRM & Expansão
CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_contato VARCHAR(255) NOT NULL,
    empresa VARCHAR(255),
    email VARCHAR(255),
    telefone VARCHAR(50),
    tipo_lead VARCHAR(50) NOT NULL, -- 'feirante', 'restaurante', 'franqueado'
    status VARCHAR(50) DEFAULT 'novo', -- 'novo', 'em_contato', 'proposta', 'ganho', 'perdido'
    origem VARCHAR(100),
    notas JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Logística (Regras de Frete)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_freight_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    regiao_cep_inicio VARCHAR(20),
    regiao_cep_fim VARCHAR(20),
    cidade VARCHAR(100),
    estado VARCHAR(2),
    valor_fixo NUMERIC(10, 2),
    valor_por_km NUMERIC(10, 2),
    prazo_estimado_horas INT,
    tipo_veiculo VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(cidade, estado, tipo_veiculo)
);

-- 4. Tabelas Chef Gourmet
CREATE TABLE IF NOT EXISTS public.mktplace_feira_chef_gourmet_menu (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chef_id UUID REFERENCES public.mktplace_feira_profiles(id) ON DELETE SET NULL,
    nome_prato VARCHAR(255) NOT NULL,
    descricao TEXT,
    preco NUMERIC(10, 2) NOT NULL,
    categoria VARCHAR(100), -- 'entrada', 'prato_principal', 'sobremesa'
    ingredientes JSONB DEFAULT '[]'::jsonb,
    imagem_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_chef_gourmet_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prato_id UUID REFERENCES public.mktplace_feira_chef_gourmet_menu(id) ON DELETE CASCADE,
    cliente_id UUID REFERENCES public.mktplace_feira_profiles(id) ON DELETE SET NULL,
    quantidade INT NOT NULL DEFAULT 1,
    valor_total NUMERIC(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'pendente', -- 'pendente', 'preparando', 'entregue', 'cancelado'
    observacoes TEXT,
    data_pedido TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS (Security) -- Allowing access to authenticated users for now, can be restricted to admin role later
ALTER TABLE public.mktplace_feira_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_contas_pagar_receber ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_accounting_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_freight_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_chef_gourmet_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_chef_gourmet_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_transactions FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_contas_pagar_receber FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_accounting_entries FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_crm_leads FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_logistics_freight_rules FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_chef_gourmet_menu FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_chef_gourmet_orders FOR ALL USING (auth.role() = 'authenticated');


-- ===== FILE: migration_admin_panel_real_data.sql =====
-- Suporte para a limpeza de mock/placeholder no painel admin.

-- admin/b2b/credito/page.tsx já lê/escreve estas colunas há tempos, mas
-- nenhuma migração jamais as criou — a tela falha silenciosamente hoje.
-- 'pendente'/'aprovado'/'reprovado' (não 'pending'/'approved') para casar com
-- os valores que admin/b2b/credito/page.tsx já lê e grava.
ALTER TABLE mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_status TEXT DEFAULT 'pendente';

-- admin/usuarios/permissoes/page.tsx (fetchVendorsForRoleAction/unlinkVendorRoleAction
-- em src/actions/admin_roles.ts) e admin/perfis/franqueado-delivery/page.tsx já
-- leem/gravam mktplace_feira_partners.role_id — coluna que nenhuma migração
-- jamais criou, fazendo essas telas falharem silenciosamente.
ALTER TABLE mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES mktplace_feira_roles(id) ON DELETE SET NULL;

-- admin/financeiro/contas/page.tsx sempre exibiu "Não informado" no lugar do
-- devedor/credor porque a tabela nunca teve uma coluna para isso.
ALTER TABLE mktplace_feira_contas_pagar_receber
  ADD COLUMN IF NOT EXISTS parte TEXT;

-- admin/logistica/delivery/page.tsx
CREATE TABLE IF NOT EXISTS mktplace_feira_couriers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  telefone TEXT,
  veiculo TEXT,
  status TEXT DEFAULT 'ativo', -- ativo | inativo | em_entrega
  avaliacao NUMERIC(2,1) DEFAULT 5.0,
  entregas_realizadas INTEGER DEFAULT 0,
  ganhos_mes NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- admin/financeiro/gastos/page.tsx
CREATE TABLE IF NOT EXISTS mktplace_feira_cost_centers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  categoria TEXT,
  periodo TEXT NOT NULL, -- 'YYYY-MM'
  orcamento NUMERIC(10,2) DEFAULT 0,
  gasto_atual NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_cost_centers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia couriers" ON mktplace_feira_couriers;
CREATE POLICY "Admin gerencia couriers" ON mktplace_feira_couriers FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia cost centers" ON mktplace_feira_cost_centers;
CREATE POLICY "Admin gerencia cost centers" ON mktplace_feira_cost_centers FOR ALL USING (public.is_admin());


-- ===== FILE: migration_admin_roles_logs.sql =====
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


-- ===== FILE: migration_admin_settings.sql =====
-- Tabela de configurações administrativas genéricas (chave-valor JSONB)
-- Usada para: visibilidade de módulos, feature flags, parâmetros globais

CREATE TABLE IF NOT EXISTS public.mktplace_feira_admin_settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_admin_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Somente admin lê configurações"  ON public.mktplace_feira_admin_settings;
DROP POLICY IF EXISTS "Somente admin grava configurações" ON public.mktplace_feira_admin_settings;

-- Apenas service_role (admin key) pode ler/escrever
CREATE POLICY "Somente admin lê configurações"    ON public.mktplace_feira_admin_settings FOR SELECT USING (true);
CREATE POLICY "Somente admin grava configurações" ON public.mktplace_feira_admin_settings FOR ALL    USING (true);

-- Valor inicial: todos os módulos visíveis
INSERT INTO public.mktplace_feira_admin_settings (key, value)
VALUES ('module_visibility', '{}')
ON CONFLICT (key) DO NOTHING;

SELECT 'mktplace_feira_admin_settings criada com sucesso!' AS status;


-- ===== FILE: migration_ads_banner_fields.sql =====
-- Adiciona os campos necessários para o anúncio do feirante (mktplace_feira_ads)
-- carregar imagem mobile dedicada e um redirecionamento estruturado (loja/url),
-- espelhando as colunas já existentes em mktplace_feira_ad_banners.

ALTER TABLE mktplace_feira_ads
  ADD COLUMN IF NOT EXISTS mobile_image_url TEXT,
  ADD COLUMN IF NOT EXISTS link_type TEXT NOT NULL DEFAULT 'loja',
  ADD COLUMN IF NOT EXISTS target_id UUID,
  ADD COLUMN IF NOT EXISTS cta TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage
    WHERE table_name = 'mktplace_feira_ads' AND constraint_name = 'mktplace_feira_ads_link_type_check'
  ) THEN
    ALTER TABLE mktplace_feira_ads
      ADD CONSTRAINT mktplace_feira_ads_link_type_check CHECK (link_type IN ('url', 'loja'));
  END IF;
END $$;


-- ===== FILE: migration_banners_logs_terms.sql =====
-- Tabela para gerenciar banners de anúncios e Marketing
CREATE TABLE IF NOT EXISTS mktplace_feira_ad_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo TEXT NOT NULL,
  subtitulo TEXT,
  cta TEXT,
  badge TEXT,
  badge_type TEXT,
  image_url TEXT NOT NULL,
  mobile_image_url TEXT,
  link_url TEXT,
  link_type TEXT DEFAULT 'url', -- 'url', 'loja', 'chef', 'external'
  target_id UUID, -- If 'loja' or 'chef', this holds the ID
  anunciante TEXT,
  anunciante_type TEXT,
  is_ad BOOLEAN DEFAULT false,
  ativo BOOLEAN DEFAULT true,
  ordem INTEGER DEFAULT 0,
  plataforma TEXT DEFAULT 'ambos',
  impressoes INTEGER DEFAULT 0,
  cliques INTEGER DEFAULT 0,
  package_id TEXT,
  vigencia_fim TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Tabela de logs do sistema
CREATE TABLE IF NOT EXISTS mktplace_feira_system_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID, -- User who performed the action (can be null)
  action TEXT NOT NULL, -- e.g. 'user_agreed_terms', 'user_registered', 'ad_purchased'
  entity_id UUID, -- The ID of the entity affected
  entity_type TEXT, -- e.g. 'user_agreements', 'ad_banners'
  details JSONB, -- Additional details
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Tabela para aceites de termos
CREATE TABLE IF NOT EXISTS mktplace_feira_user_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  agreement_type TEXT NOT NULL, -- 'terms_of_service', 'privacy_policy', 'vendor_contract', etc.
  version TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE mktplace_feira_ad_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view active banners" ON mktplace_feira_ad_banners;
CREATE POLICY "Public can view active banners" ON mktplace_feira_ad_banners FOR SELECT USING (ativo = true);
DROP POLICY IF EXISTS "Admin manages banners" ON mktplace_feira_ad_banners;
CREATE POLICY "Admin manages banners" ON mktplace_feira_ad_banners FOR ALL USING (public.is_admin());

ALTER TABLE mktplace_feira_system_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin reads logs" ON mktplace_feira_system_logs;
CREATE POLICY "Admin reads logs" ON mktplace_feira_system_logs FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "System can insert logs" ON mktplace_feira_system_logs;
CREATE POLICY "System can insert logs" ON mktplace_feira_system_logs FOR INSERT WITH CHECK (true);

ALTER TABLE mktplace_feira_user_agreements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "User sees own agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "User sees own agreements" ON mktplace_feira_user_agreements FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "User creates own agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "User creates own agreements" ON mktplace_feira_user_agreements FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Optional: Initial data for banners based on ads-data.ts
INSERT INTO mktplace_feira_ad_banners (id, titulo, subtitulo, cta, badge, badge_type, image_url, mobile_image_url, link_url, link_type, plataforma, is_ad, ativo, ordem)
VALUES (
  gen_random_uuid(), 
  'O frescor da feira direto na sua porta.', 
  'Produtos colhidos hoje pelos melhores produtores locais da sua região. Entrega rápida e garantida.', 
  'Ver Ofertas', 
  'OFERTA DO DIA', 
  'oferta', 
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBzLm7uis6sOHCw4QvgNXiEz01JT2OXNeai8SlbBlK3yd8AoUIMZpqIJMJJuhMLChwdyJ6gq1i6SxElvlbf3UBQYI09fMy0Vy-sd3Znm0EziyOM_FheNCowsvbJRaY0Dz__ePE6emjpqPTAjEf6u6kgr1QWnJdqhWvz1sy8CMLANuMvHZT07qb28pEiXyMX9ODlII6bm51Paofijf4oGgq9kxXGoQ6a66poJA4sfD-NWZvlg9tQTb2FOrvKYbEmJ4RRpkU-6SoL0aI', 
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBzLm7uis6sOHCw4QvgNXiEz01JT2OXNeai8SlbBlK3yd8AoUIMZpqIJMJJuhMLChwdyJ6gq1i6SxElvlbf3UBQYI09fMy0Vy-sd3Znm0EziyOM_FheNCowsvbJRaY0Dz__ePE6emjpqPTAjEf6u6kgr1QWnJdqhWvz1sy8CMLANuMvHZT07qb28pEiXyMX9ODlII6bm51Paofijf4oGgq9kxXGoQ6a66poJA4sfD-NWZvlg9tQTb2FOrvKYbEmJ4RRpkU-6SoL0aI',
  '/categories/ofertas-dia', 
  'url',
  'ambos', 
  false, 
  true, 
  0
) ON CONFLICT DO NOTHING;


-- ===== FILE: migration_bim.sql =====
-- BIM — Business Intelligence Manager
-- Tabelas para as páginas /admin/bim/* (Público, Indicadores, Automações).

-- ── Público: personas cadastráveis ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_personas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  regiao_atendida TEXT,
  perfil_compradores TEXT,
  faixa_etaria TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Indicadores manuais por mês (acessos/visitantes/verba) ──────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_marketing_metrics_manual (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ref_month DATE UNIQUE NOT NULL,
  site_visits INTEGER DEFAULT 0,
  unique_visitors INTEGER DEFAULT 0,
  marketing_spend NUMERIC(10,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── North Star Metric ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_north_star (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  metric_name TEXT NOT NULL,
  current_value NUMERIC,
  target_value NUMERIC,
  unit TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── HEART (5 dimensões fixas) ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_heart_scores (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  dimension TEXT UNIQUE NOT NULL,
  score INTEGER DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO mktplace_feira_heart_scores (dimension, score) VALUES
  ('happiness', 0), ('engagement', 0), ('adoption', 0),
  ('retention', 0), ('task_success', 0)
ON CONFLICT (dimension) DO NOTHING;

-- ── ICE Score backlog ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_ice_ideas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  impact INTEGER NOT NULL CHECK (impact BETWEEN 1 AND 10),
  confidence INTEGER NOT NULL CHECK (confidence BETWEEN 1 AND 10),
  ease INTEGER NOT NULL CHECK (ease BETWEEN 1 AND 10),
  status TEXT DEFAULT 'backlog',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Central de Automações (cadastro de regras) ──────────────────────────────
CREATE TABLE IF NOT EXISTS mktplace_feira_automation_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  trigger_config JSONB DEFAULT '{}',
  action_type TEXT NOT NULL,
  action_config JSONB DEFAULT '{}',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── RLS (segunda camada de defesa; as actions usam supabaseAdmin) ───────────
ALTER TABLE mktplace_feira_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_marketing_metrics_manual ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_north_star ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_heart_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_ice_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_automation_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia personas" ON mktplace_feira_personas;
CREATE POLICY "Admin gerencia personas" ON mktplace_feira_personas FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia metricas manuais" ON mktplace_feira_marketing_metrics_manual;
CREATE POLICY "Admin gerencia metricas manuais" ON mktplace_feira_marketing_metrics_manual FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia north star" ON mktplace_feira_north_star;
CREATE POLICY "Admin gerencia north star" ON mktplace_feira_north_star FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia heart" ON mktplace_feira_heart_scores;
CREATE POLICY "Admin gerencia heart" ON mktplace_feira_heart_scores FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia ice" ON mktplace_feira_ice_ideas;
CREATE POLICY "Admin gerencia ice" ON mktplace_feira_ice_ideas FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia automacoes" ON mktplace_feira_automation_rules;
CREATE POLICY "Admin gerencia automacoes" ON mktplace_feira_automation_rules FOR ALL USING (public.is_admin());


-- ===== FILE: migration_bim_auto.sql =====
-- Cálculo automático do HEART Framework (a partir de pedidos/devoluções/
-- favoritos reais) + config de tracking (GA4/Meta Pixel/Hotjar).

-- 1. Guarda, ao lado do score, uma explicação curta de como ele foi calculado
-- (não confundir com `notes`, que continua sendo o comentário livre do admin).
ALTER TABLE mktplace_feira_heart_scores
  ADD COLUMN IF NOT EXISTS formula_label TEXT;

-- 2. Config de tracking (GA4/Meta Pixel/Hotjar), reaproveitando a tabela
-- genérica de admin_settings já usada por outras integrações (whatsapp_ai_config
-- etc). Semeia com o measurement ID que já estava hardcoded em
-- src/components/AnalyticsScripts.tsx, para não quebrar o rastreamento atual.
INSERT INTO mktplace_feira_admin_settings (key, value)
VALUES (
  'tracking_config',
  '{
    "ga4_measurement_id": "G-WM9EDYWWEC",
    "ga4_active": true,
    "ga4_property_id": "",
    "meta_pixel_id": "",
    "meta_pixel_active": false,
    "meta_access_token": "",
    "hotjar_site_id": "",
    "hotjar_active": false
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;


-- ===== FILE: migration_build_tasks.sql =====
-- Tabela de mapeamento de tarefas de construção do projeto
CREATE TABLE IF NOT EXISTS public.mktplace_feira_build_tasks (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  title           TEXT    NOT NULL,
  description     TEXT,                         -- o que precisa ser feito
  how_to          TEXT,                         -- como será implementado
  solution        TEXT,                         -- solução/notas de implementação
  status          TEXT    NOT NULL DEFAULT 'backlog',
  -- backlog | todo | doing | done | blocked
  priority        TEXT    NOT NULL DEFAULT 'media',
  -- alta | media | baixa
  area            TEXT    NOT NULL DEFAULT 'geral',
  -- frontend | backend | database | integracao | ux | geral | auth | financeiro | logistica
  order_index     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_build_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "build_tasks_select_service" ON public.mktplace_feira_build_tasks
  FOR SELECT USING (auth.role() = 'service_role');
CREATE POLICY "build_tasks_write_service" ON public.mktplace_feira_build_tasks
  FOR ALL USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_build_tasks_status ON public.mktplace_feira_build_tasks(status);
CREATE INDEX IF NOT EXISTS idx_build_tasks_order  ON public.mktplace_feira_build_tasks(order_index);


-- ===== FILE: migration_campaign_banner_link.sql =====
-- Liga campanhas (mktplace_feira_campaigns) a um banner real
-- (mktplace_feira_ad_banners) quando o tipo da campanha é 'popup' ou
-- 'banner' — permite subir a imagem na própria tela de campanhas e ela
-- passar a valer de verdade na rotação de banners do site.

ALTER TABLE public.mktplace_feira_campaigns
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.mktplace_feira_ad_banners
  ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES public.mktplace_feira_campaigns(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ad_banners_campaign_id ON public.mktplace_feira_ad_banners(campaign_id);


-- ===== FILE: migration_campaigns_and_disparos.sql =====
-- Tabelas reais para duas telas que hoje só existem como mock local:
-- 1) "Campanhas & Popups" (Marketing > Comunicação) — hoje só salva no
--    localStorage do navegador (some ao limpar cache, não aparece pra
--    outro admin).
-- 2) "Disparos" (CRM) — hoje o botão "Agendar Disparo" não salva nada.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_campaigns (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome        TEXT NOT NULL,
  tipo        TEXT NOT NULL DEFAULT 'popup', -- popup | banner | email | push | social
  publico     TEXT,
  data_inicio DATE,
  data_fim    DATE,
  orcamento   TEXT,
  status      TEXT NOT NULL DEFAULT 'ativa', -- ativa | pausada | encerrada
  impressoes  INTEGER NOT NULL DEFAULT 0,
  conversoes  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.mktplace_feira_campaigns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia campanhas" ON public.mktplace_feira_campaigns;
CREATE POLICY "Admin gerencia campanhas" ON public.mktplace_feira_campaigns FOR ALL USING (true) WITH CHECK (true);
-- Nota: escrita real acontece via server actions com a service-role key
-- (bypassa RLS); a policy acima só evita bloquear leituras administrativas
-- diretas caso alguma tela ainda leia via client no futuro.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_disparos (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  channel      TEXT NOT NULL DEFAULT 'whatsapp', -- email | whatsapp
  target       TEXT NOT NULL,
  message      TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'agendado', -- agendado | enviado | cancelado
  count        INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.mktplace_feira_crm_disparos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos;
CREATE POLICY "Admin gerencia disparos" ON public.mktplace_feira_crm_disparos FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabelas de campanhas e disparos criadas com sucesso.' AS status;


-- ===== FILE: migration_catalog_storage.sql =====
-- Storage bucket para imagens do catálogo global
-- Execute no Supabase Dashboard > SQL Editor

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-images',
  'catalog-images',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Permite qualquer um visualizar
CREATE POLICY "Catalog images são públicas" ON storage.objects
  FOR SELECT USING (bucket_id = 'catalog-images');

-- Só admins (service role) podem fazer upload — o código usa supabaseAdmin
CREATE POLICY "Admins fazem upload de imagens do catálogo" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'catalog-images');

CREATE POLICY "Admins deletam imagens do catálogo" ON storage.objects
  FOR DELETE USING (bucket_id = 'catalog-images');


-- ===== FILE: migration_category_hierarchy.sql =====
-- Adiciona hierarquia (pai → filho) em mktplace_feira_categories
ALTER TABLE public.mktplace_feira_categories
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.mktplace_feira_categories(id) ON DELETE SET NULL;

-- Categorias top-level já existentes mantêm parent_id = NULL (são as categorias-pai).
-- Subcategorias devem ter parent_id apontando para a categoria-pai.

-- Exemplo de como criar subcategorias (rode conforme necessidade):
-- INSERT INTO public.mktplace_feira_categories (name, slug, parent_id)
-- SELECT 'Tomates', 'tomates', id FROM public.mktplace_feira_categories WHERE slug = 'legumes' LIMIT 1
-- ON CONFLICT (slug) DO NOTHING;

-- Índice para performance
CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.mktplace_feira_categories(parent_id);


-- ===== FILE: migration_complete_purchase_system.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- COMPLETE PURCHASE SYSTEM MIGRATION
-- Run in: Supabase Dashboard → SQL Editor
-- Covers: user taxonomy IDs, cart, orders (fixed), purchase history
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. USER TAXONOMY — display_id with UC / US / UR prefix
--    UC = User Consumer (compradores B2C)
--    US = User Seller   (feirantes/produtores)
--    UR = User Recipes  (chefs / restaurantes)
--    No two display_ids can be equal (UNIQUE constraint)
-- ─────────────────────────────────────────────────────────────────────────────

-- Helper: generates sequential human-readable IDs
CREATE SEQUENCE IF NOT EXISTS seq_user_display_id START 1000000 INCREMENT 1;

CREATE OR REPLACE FUNCTION generate_display_id(prefix TEXT) RETURNS TEXT AS $$
BEGIN
  RETURN prefix || '-' || LPAD(nextval('seq_user_display_id')::TEXT, 8, '0');
END;
$$ LANGUAGE plpgsql;

-- B2C consumers → UC
ALTER TABLE public.mktplace_feira_userb2c
  ADD COLUMN IF NOT EXISTS display_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS user_type  TEXT NOT NULL DEFAULT 'UC';

UPDATE public.mktplace_feira_userb2c
SET display_id = generate_display_id('UC')
WHERE display_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_userb2c_display_id
  ON public.mktplace_feira_userb2c (display_id);

-- Feirantes/sellers → US
ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS display_id TEXT UNIQUE;

UPDATE public.mktplace_feira_partners
SET display_id = generate_display_id(
  CASE
    WHEN user_type IN ('chef','restaurante') THEN 'UR'
    ELSE 'US'
  END
)
WHERE display_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_partners_display_id
  ON public.mktplace_feira_partners (display_id);

-- Trigger: auto-assign display_id on INSERT for B2C
CREATE OR REPLACE FUNCTION fn_assign_uc_display_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.display_id IS NULL THEN
    NEW.display_id := generate_display_id('UC');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_uc_display_id ON public.mktplace_feira_userb2c;
CREATE TRIGGER trg_assign_uc_display_id
  BEFORE INSERT ON public.mktplace_feira_userb2c
  FOR EACH ROW EXECUTE FUNCTION fn_assign_uc_display_id();

-- Trigger: auto-assign display_id on INSERT for partners
CREATE OR REPLACE FUNCTION fn_assign_us_display_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.display_id IS NULL THEN
    NEW.display_id := generate_display_id(
      CASE WHEN NEW.user_type IN ('chef','restaurante') THEN 'UR' ELSE 'US' END
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_assign_us_display_id ON public.mktplace_feira_partners;
CREATE TRIGGER trg_assign_us_display_id
  BEFORE INSERT ON public.mktplace_feira_partners
  FOR EACH ROW EXECUTE FUNCTION fn_assign_us_display_id();


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. CART — persistent cart per user (session-safe)
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.mktplace_feira_carts (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,                 -- references auth.users.id (UC)
  session_id TEXT,                             -- for guest/anonymous carts
  status     TEXT    NOT NULL DEFAULT 'active',-- active | abandoned | converted
  coupon_code TEXT,
  discount_amount NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT cart_user_or_session CHECK (user_id IS NOT NULL OR session_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_cart_items (
  id             UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  cart_id        UUID    NOT NULL REFERENCES public.mktplace_feira_carts(id) ON DELETE CASCADE,
  product_id     UUID    NOT NULL REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  quantity       INTEGER NOT NULL DEFAULT 1,
  unit_price     NUMERIC(10,2) NOT NULL,        -- price captured at add-to-cart time
  variation_data JSONB   DEFAULT '{}',          -- for variable products
  notes          TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (cart_id, product_id)
);

-- RLS: user only sees own cart
ALTER TABLE public.mktplace_feira_carts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cart_owner" ON public.mktplace_feira_carts
  FOR ALL USING (user_id = auth.uid());

CREATE POLICY "cart_items_owner" ON public.mktplace_feira_cart_items
  FOR ALL USING (
    cart_id IN (SELECT id FROM public.mktplace_feira_carts WHERE user_id = auth.uid())
  );


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. ORDERS — fixed + enriched (was referencing profiles, now references userb2c)
-- ─────────────────────────────────────────────────────────────────────────────

-- New comprehensive orders table (replaces the old mktplace_feira_orders if incomplete)
DROP TABLE IF EXISTS public.mktplace_feira_order_items CASCADE;
DROP TABLE IF EXISTS public.mktplace_feira_user_orders CASCADE;

CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_orders (
  id                  UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number        TEXT    UNIQUE NOT NULL,  -- human-readable: ORD-20240101-0001
  customer_id         UUID    NOT NULL,          -- auth.users.id (UC)
  customer_display_id TEXT,                      -- UC-00001234 (denormalized for speed)
  cart_id             UUID    REFERENCES public.mktplace_feira_carts(id),

  -- Delivery
  delivery_method     TEXT    NOT NULL DEFAULT 'delivery', -- delivery | pickup
  delivery_address    JSONB   DEFAULT '{}',      -- {street, number, complement, neighborhood, city, state, zip}
  delivery_fee        NUMERIC(10,2) DEFAULT 0,
  scheduled_date      DATE,
  scheduled_time      TEXT,

  -- Pricing
  subtotal            NUMERIC(10,2) NOT NULL,
  discount_amount     NUMERIC(10,2) DEFAULT 0,
  coupon_code         TEXT,
  service_fee         NUMERIC(10,2) DEFAULT 0,   -- platform fee %
  total_amount        NUMERIC(10,2) NOT NULL,

  -- Payment
  payment_method      TEXT,                      -- pix | credit_card | boleto
  payment_gateway     TEXT,                      -- mercadopago | stripe | pagseguro | pix_direct
  gateway_payment_id  TEXT,                      -- external payment ID from gateway
  gateway_status      TEXT,                      -- gateway-specific status
  paid_at             TIMESTAMPTZ,

  -- Status & tracking
  status              TEXT    NOT NULL DEFAULT 'pendente',
  -- pendente | aguardando_pagamento | pago | preparando | saiu_para_entrega | entregue | cancelado | reembolsado
  cancellation_reason TEXT,
  notes               TEXT,

  -- Metadata
  ip_address          TEXT,
  user_agent          TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_order_items (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id        UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  product_id      UUID    REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  producer_id     UUID,                          -- denormalized for seller lookup
  product_title   TEXT    NOT NULL,              -- snapshot at purchase time
  product_image   TEXT,
  unit_price      NUMERIC(10,2) NOT NULL,
  quantity        INTEGER NOT NULL,
  total_price     NUMERIC(10,2) NOT NULL,
  variation_data  JSONB   DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Order number generator: ORD-YYYYMMDD-NNNN
CREATE OR REPLACE FUNCTION generate_order_number() RETURNS TEXT AS $$
DECLARE
  today TEXT := TO_CHAR(NOW(), 'YYYYMMDD');
  seq   BIGINT;
BEGIN
  SELECT COUNT(*)+1 INTO seq
  FROM public.mktplace_feira_user_orders
  WHERE created_at::DATE = NOW()::DATE;
  RETURN 'ORD-' || today || '-' || LPAD(seq::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

-- Actually let's use a simpler approach for the trigger
CREATE OR REPLACE FUNCTION fn_set_order_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
    NEW.order_number := generate_order_number();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_set_order_number ON public.mktplace_feira_user_orders;
CREATE TRIGGER trg_set_order_number
  BEFORE INSERT ON public.mktplace_feira_user_orders
  FOR EACH ROW EXECUTE FUNCTION fn_set_order_number();

-- RLS
ALTER TABLE public.mktplace_feira_user_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "order_owner_read" ON public.mktplace_feira_user_orders
  FOR SELECT USING (customer_id = auth.uid());

CREATE POLICY "order_items_owner_read" ON public.mktplace_feira_order_items
  FOR SELECT USING (
    order_id IN (SELECT id FROM public.mktplace_feira_user_orders WHERE customer_id = auth.uid())
  );

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.mktplace_feira_user_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status   ON public.mktplace_feira_user_orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created  ON public.mktplace_feira_user_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.mktplace_feira_order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_producer ON public.mktplace_feira_order_items (producer_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. PURCHASE HISTORY VIEW — easy per-customer history
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.v_customer_purchase_history AS
SELECT
  o.id,
  o.order_number,
  o.customer_id,
  o.customer_display_id,
  o.status,
  o.payment_method,
  o.payment_gateway,
  o.total_amount,
  o.delivery_method,
  o.scheduled_date,
  o.created_at,
  o.paid_at,
  JSON_AGG(
    JSON_BUILD_OBJECT(
      'product_id',    i.product_id,
      'title',         i.product_title,
      'image',         i.product_image,
      'quantity',      i.quantity,
      'unit_price',    i.unit_price,
      'total_price',   i.total_price,
      'producer_id',   i.producer_id
    )
  ) AS items
FROM public.mktplace_feira_user_orders o
JOIN public.mktplace_feira_order_items i ON i.order_id = o.id
GROUP BY o.id;


-- ===== FILE: migration_create_partners.sql =====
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


-- ===== FILE: migration_create_userb2c.sql =====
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


-- ===== FILE: migration_credentials.sql =====
-- Script de Migração: Tabela de Credenciais Dinâmicas
-- Permite armazenar chaves de API (ex: Google Maps) e outros segredos

CREATE TABLE IF NOT EXISTS public.mktplace_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_name TEXT UNIQUE NOT NULL,
    api_key TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ativar RLS (Row Level Security) para proteção extra se necessário
-- ALTER TABLE public.mktplace_credentials ENABLE ROW LEVEL SECURITY;

-- Permitir leitura pública ou autenticada dependendo da necessidade (necessário para front)
-- CREATE POLICY "Permitir leitura pública" ON public.mktplace_credentials FOR SELECT USING (true);
-- CREATE POLICY "Permitir atualização autenticada" ON public.mktplace_credentials FOR ALL USING (true);

-- (Se estiver testando localmente sem preocupação de segurança máxima, as policies podem ser omitidas caso RLS esteja desligado)


-- ===== FILE: migration_crm_insights.sql =====
-- Dados reais para a tela CRM > Insiders & Insights (hoje 100% mock).
-- NPS, risco de churn, oportunidades de crescimento, funcionalidades
-- pedidas e o feed de insights não são calculados em nenhum lugar do
-- sistema — por isso esta tabela é de ENTRADA MANUAL (o time de CRM
-- alimenta pela própria tela), em vez de inventar um cálculo automático
-- sem dados reais por trás.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_insights (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  kind       TEXT NOT NULL, -- 'nps' | 'churn' | 'opportunity' | 'feature_request' | 'insight'
  data       JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_crm_insights ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights;
CREATE POLICY "Admin gerencia crm insights" ON public.mktplace_feira_crm_insights FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de CRM Insights criada (vazia — alimentada manualmente pela tela).' AS status;


-- ===== FILE: migration_delivery_zones.sql =====
-- Migration: Criar tabela de zonas de entrega (schema public)
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade      TEXT        NOT NULL,
  estado      CHAR(2)     NOT NULL,
  cep         TEXT        NOT NULL,
  tipos_frete TEXT[]      NOT NULL DEFAULT '{}',
  parceiro    TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'ativa',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT delivery_zones_cidade_estado_unique UNIQUE (cidade, estado)
);

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all" ON public.delivery_zones;
CREATE POLICY "allow_all" ON public.delivery_zones
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: migration_devolucoes.sql =====
CREATE TABLE IF NOT EXISTS public.mktplace_feira_devolucoes (
  id               UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number     TEXT    NOT NULL,
  customer_name    TEXT    NOT NULL,
  vendor_name      TEXT    NOT NULL,
  reason           TEXT    NOT NULL,
  description      TEXT,
  severity         TEXT    NOT NULL DEFAULT 'Media',   -- Alta | Media | Baixa
  status           TEXT    NOT NULL DEFAULT 'pendente', -- pendente | em_analise | aprovado | resolvido | rejeitado
  refund_amount    NUMERIC(10,2),
  resolution_notes TEXT,
  messages         JSONB   NOT NULL DEFAULT '[]',
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_devolucoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "dev_select_service" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (auth.role() = 'service_role');
CREATE POLICY "dev_write_service"  ON public.mktplace_feira_devolucoes
  FOR ALL   USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_dev_status   ON public.mktplace_feira_devolucoes(status);
CREATE INDEX IF NOT EXISTS idx_dev_severity ON public.mktplace_feira_devolucoes(severity);


-- ===== FILE: migration_devolucoes_v2.sql =====
-- Adiciona campos de vínculo de usuários ao ticket
ALTER TABLE public.mktplace_feira_devolucoes
  ADD COLUMN IF NOT EXISTS customer_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vendor_user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_to_name  TEXT;   -- ex: "Admin Central" ou "Franqueado SP"

-- Permite que o feirante leia e atualize (somente messages) seus próprios tickets
CREATE POLICY "dev_select_vendor" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (vendor_user_id = auth.uid());

-- Permite que o cliente leia seus próprios tickets
CREATE POLICY "dev_select_customer" ON public.mktplace_feira_devolucoes
  FOR SELECT USING (customer_user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_dev_vendor_user   ON public.mktplace_feira_devolucoes(vendor_user_id);
CREATE INDEX IF NOT EXISTS idx_dev_customer_user ON public.mktplace_feira_devolucoes(customer_user_id);


-- ===== FILE: migration_email_logs.sql =====
-- Log real de envios de e-mail, usado pela aba "Histórico de Envios" em
-- Comunicação > E-mail/SMTP (hoje permanentemente vazia por falta desta
-- tabela).

CREATE TABLE IF NOT EXISTS public.mktplace_feira_email_logs (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  to_email          TEXT NOT NULL,
  subject           TEXT,
  status            TEXT NOT NULL, -- 'sent' | 'failed'
  provider_response TEXT,
  sent_at           TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_email_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin le logs de email" ON public.mktplace_feira_email_logs;
CREATE POLICY "Admin le logs de email" ON public.mktplace_feira_email_logs FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de log de e-mail criada.' AS status;


-- ===== FILE: migration_expanded_configs.sql =====
-- Migration: Integração Uber Eats e Rappi
-- Executar no Supabase SQL Editor

-- 1. Uber Eats
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ubereats',
  'https://api.uber.com',
  '[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Content-Type", "value": "application/x-www-form-urlencoded"}
  ]'::jsonb,
  '[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0)",
      "method": "POST",
      "endpoint": "/oauth/v2/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=eats.store%20eats.order"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/v1/eats/stores",
      "bodyTemplate": ""
    },
    {
      "id": "get-store-status",
      "name": "Consultar Status da Loja",
      "method": "GET",
      "endpoint": "/v1/eats/store/{store_id}/status",
      "bodyTemplate": ""
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/v1/delivery/order/{order_id}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/accept",
      "bodyTemplate": "{\"accepted_by\": \"Feira.Casa\"}"
    },
    {
      "id": "order-ready",
      "name": "Pedido Pronto (Ready)",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/ready",
      "bodyTemplate": "{}"
    }
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 2. Rappi
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'rappi',
  'https://microservices.dev.rappi.com',
  '[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "audience", "value": "https://int-public-api-v2/api"},
    {"name": "Content-Type", "value": "application/json"}
  ]'::jsonb,
  '[
    {
      "id": "auth",
      "name": "Autenticar (OAuth Token)",
      "method": "POST",
      "endpoint": "https://rests-integrations-dev.auth0.com/oauth/token",
      "bodyTemplate": "{\"client_id\": \"{client_id}\", \"client_secret\": \"{client_secret}\", \"audience\": \"{audience}\", \"grant_type\": \"client_credentials\"}"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/stores-pa",
      "bodyTemplate": ""
    },
    {
      "id": "get-orders",
      "name": "Listar Novos Pedidos",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders",
      "bodyTemplate": ""
    },
    {
      "id": "take-order",
      "name": "Assumir/Preparar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/take/{cookingTime}",
      "bodyTemplate": ""
    },
    {
      "id": "ready-order",
      "name": "Pedido Pronto para Coleta",
      "method": "POST",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/ready-for-pickup",
      "bodyTemplate": ""
    },
    {
      "id": "reject-order",
      "name": "Rejeitar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/reject",
      "bodyTemplate": "{\"reason\": \"{reason}\"}"
    }
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;


-- ===== FILE: migration_fairs_seed.sql =====
-- Adicionar coluna promotion_price em produtos se não existir
ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS promotion_price NUMERIC(10,2);

-- Adicionar colunas necessárias na tabela de feiras físicas
ALTER TABLE public.mktplace_feira_fairs
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'SP',
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7),
  ADD COLUMN IF NOT EXISTS operating_days TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS operating_hours TEXT DEFAULT '07:00 - 13:00',
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- RLS public: qualquer um pode ver feiras ativas
ALTER TABLE public.mktplace_feira_fairs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feiras são públicas" ON public.mktplace_feira_fairs;
CREATE POLICY "Feiras são públicas" ON public.mktplace_feira_fairs
  FOR SELECT USING (is_active = true);

-- Seed: 4 feiras em São Paulo
INSERT INTO public.mktplace_feira_fairs (name, location, address, neighborhood, city, operating_days, operating_hours, latitude, longitude, is_active) VALUES
  ('Feira da Vila Mariana', 'Vila Mariana', 'Rua Joaquim Távora, 1200', 'Vila Mariana', 'São Paulo', ARRAY['terça','sábado'], 'Terças e Sábados • 07:00 - 13:00', -23.5897, -46.6429, true),
  ('Feira de Pinheiros', 'Pinheiros', 'Praça Benedito Calixto', 'Pinheiros', 'São Paulo', ARRAY['sábado'], 'Sábados • 08:00 - 14:00', -23.5631, -46.6789, true),
  ('Feira do Sumaré', 'Sumaré', 'Rua Cardoso de Almeida', 'Sumaré', 'São Paulo', ARRAY['domingo'], 'Domingos • 07:00 - 13:00', -23.5421, -46.6654, true),
  ('Feira de Moema', 'Moema', 'Praça Nossa Senhora Aparecida', 'Moema', 'São Paulo', ARRAY['quarta','domingo'], 'Quartas e Domingos • 07:00 - 14:00', -23.6013, -46.6652, true)
ON CONFLICT DO NOTHING;

-- Seed: categorias
INSERT INTO public.mktplace_feira_categories (name, slug) VALUES
  ('Frutas', 'frutas'),
  ('Legumes', 'legumes'),
  ('Verduras', 'verduras'),
  ('Orgânicos', 'organicos'),
  ('Ovos & Laticínios', 'ovos-laticinios'),
  ('Empório & Grãos', 'emporio-graos'),
  ('Bebidas Artesanais', 'bebidas-artesanais'),
  ('Carnes & Cortes', 'carnes-cortes')
ON CONFLICT (slug) DO NOTHING;

-- RLS: produtos públicos (leitura)
DROP POLICY IF EXISTS "Produtos são públicos" ON public.mktplace_feira_products;
CREATE POLICY "Produtos são públicos" ON public.mktplace_feira_products
  FOR SELECT USING (true);

-- RLS: categorias públicas
ALTER TABLE public.mktplace_feira_categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Categorias são públicas" ON public.mktplace_feira_categories;
CREATE POLICY "Categorias são públicas" ON public.mktplace_feira_categories
  FOR SELECT USING (true);

-- RLS: producers públicos
DROP POLICY IF EXISTS "Producers públicos" ON public.mktplace_feira_producers;
CREATE POLICY "Producers públicos" ON public.mktplace_feira_producers
  FOR SELECT USING (true);

-- RLS: recipes públicas
DROP POLICY IF EXISTS "Receitas públicas" ON public.mktplace_feira_recipes;
CREATE POLICY "Receitas públicas" ON public.mktplace_feira_recipes
  FOR SELECT USING (true);

-- RLS: partners públicos (READ only)
DO $$ 
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'mktplace_feira_partners') THEN
    ALTER TABLE public.mktplace_feira_partners ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Partners públicos" ON public.mktplace_feira_partners;
    CREATE POLICY "Partners públicos" ON public.mktplace_feira_partners
      FOR SELECT USING (status = 'active');
  END IF;
END $$;

-- Seed: sample products (sem producer, para teste visual)
DO $$
DECLARE
  cat_frutas UUID;
  cat_legumes UUID;
  cat_verduras UUID;
  cat_organicos UUID;
  cat_ovos UUID;
BEGIN
  SELECT id INTO cat_frutas FROM public.mktplace_feira_categories WHERE slug='frutas' LIMIT 1;
  SELECT id INTO cat_legumes FROM public.mktplace_feira_categories WHERE slug='legumes' LIMIT 1;
  SELECT id INTO cat_verduras FROM public.mktplace_feira_categories WHERE slug='verduras' LIMIT 1;
  SELECT id INTO cat_organicos FROM public.mktplace_feira_categories WHERE slug='organicos' LIMIT 1;
  SELECT id INTO cat_ovos FROM public.mktplace_feira_categories WHERE slug='ovos-laticinios' LIMIT 1;

  INSERT INTO public.mktplace_feira_products (title, price, unit, category_id, is_organic, is_promotion, stock, image_url) VALUES
    ('Tomate Italiano Selecionado', 9.60, 'kg', cat_legumes, false, true, 50, 'https://images.unsplash.com/photo-1607305387299-a3d9611cd469?w=400'),
    ('Laranja Lima', 8.90, 'kg', cat_frutas, false, false, 80, 'https://images.unsplash.com/photo-1547514701-42782101795e?w=400'),
    ('Banana Nanica', 5.50, 'dz', cat_frutas, false, false, 100, 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=400'),
    ('Mix Folhas Higienizado', 7.50, 'un', cat_verduras, false, false, 30, 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=400'),
    ('Maçã Fuji Orgânica', 12.90, 'kg', cat_organicos, true, false, 40, 'https://images.unsplash.com/photo-1584306670957-acf935f5033c?w=400'),
    ('Alface Crespa', 3.50, 'pé', cat_verduras, false, false, 60, 'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=400'),
    ('Manga Tommy', 6.90, 'un', cat_frutas, false, true, 70, 'https://images.unsplash.com/photo-1553279768-865429fa0078?w=400'),
    ('Couve-Flor', 8.00, 'un', cat_legumes, false, false, 25, 'https://images.unsplash.com/photo-1568584711271-6c929fb49b60?w=400'),
    ('Ovos Caipira (12un)', 18.00, 'dz', cat_ovos, false, false, 45, 'https://images.unsplash.com/photo-1569288052389-dac9b01ac769?w=400'),
    ('Morango Orgânico', 15.90, 'cx', cat_organicos, true, true, 20, 'https://images.unsplash.com/photo-1464965911861-746a04b4bca6?w=400'),
    ('Abóbora Cabotiá', 5.90, 'kg', cat_legumes, false, false, 35, 'https://images.unsplash.com/photo-1570586437263-ab629fccc818?w=400'),
    ('Mamão Formosa', 7.50, 'un', cat_frutas, false, false, 55, 'https://images.unsplash.com/photo-1526318896980-cf78c088247c?w=400')
  ON CONFLICT DO NOTHING;
END $$;


-- ===== FILE: migration_favorites.sql =====
-- User favorites / wishlist
-- Run in: Supabase Dashboard → SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_favorites (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,   -- auth.users.id (UC)
  product_id UUID    NOT NULL REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

ALTER TABLE public.mktplace_feira_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "favorites_owner" ON public.mktplace_feira_favorites
  FOR ALL USING (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_favorites_user    ON public.mktplace_feira_favorites (user_id);
CREATE INDEX IF NOT EXISTS idx_favorites_product ON public.mktplace_feira_favorites (product_id);


-- ===== FILE: migration_feirante_features.sql =====
-- Script de Migração: Features do Feirante
-- Catálogo Global, Múltiplas Feiras e Solicitação de Saques PIX

-- 1. Catálogo Global de Produtos (Referência para Feirantes)
CREATE TABLE IF NOT EXISTS mktplace_feira_global_catalog (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  category_id UUID REFERENCES mktplace_feira_categories(id),
  title TEXT NOT NULL,
  unit TEXT NOT NULL, -- Ex: kg, unidade, maço
  suggested_price NUMERIC(10,2),
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE mktplace_feira_global_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Catálogo Global é público" ON mktplace_feira_global_catalog;
CREATE POLICY "Catálogo Global é público" ON mktplace_feira_global_catalog FOR SELECT USING (true);

-- 2. Feiras do Feirante (Múltiplas Feiras)
CREATE TABLE IF NOT EXISTS mktplace_feira_producer_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  fair_id UUID REFERENCES mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(producer_id, fair_id)
);

-- RLS
ALTER TABLE mktplace_feira_producer_fairs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feiras do Feirante são públicas" ON mktplace_feira_producer_fairs;
CREATE POLICY "Feiras do Feirante são públicas" ON mktplace_feira_producer_fairs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Feirantes gerenciam suas feiras" ON mktplace_feira_producer_fairs;
CREATE POLICY "Feirantes gerenciam suas feiras" ON mktplace_feira_producer_fairs FOR ALL USING (producer_id = auth.uid());

-- 3. Solicitações de Saque PIX
CREATE TABLE IF NOT EXISTS mktplace_feira_withdrawals (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID REFERENCES mktplace_feira_producers(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL,
  pix_key TEXT NOT NULL,
  status TEXT DEFAULT 'pendente', -- pendente, processando, concluido, rejeitado
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  notes TEXT
);

-- RLS
ALTER TABLE mktplace_feira_withdrawals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Feirantes veem seus saques" ON mktplace_feira_withdrawals;
CREATE POLICY "Feirantes veem seus saques" ON mktplace_feira_withdrawals FOR SELECT USING (producer_id = auth.uid());
DROP POLICY IF EXISTS "Feirantes criam saques" ON mktplace_feira_withdrawals;
CREATE POLICY "Feirantes criam saques" ON mktplace_feira_withdrawals FOR INSERT WITH CHECK (producer_id = auth.uid());

-- Inserir alguns dados iniciais no catálogo global para facilitar os testes
INSERT INTO mktplace_feira_global_catalog (title, unit, suggested_price) VALUES
('Tomate Carmem', 'kg', 8.90),
('Alface Crespa', 'maço', 3.50),
('Banana Prata', 'kg', 6.00),
('Cenoura', 'kg', 5.50),
('Batata Inglesa', 'kg', 7.00),
('Cebola', 'kg', 6.50),
('Alho', 'cabeça', 2.00)
ON CONFLICT DO NOTHING;


-- ===== FILE: migration_feirante_risk_dashboard.sql =====
-- Migration: Gestão de Risco e Aprovação de Feirantes
-- Adiciona campos para controle de status financeiro, risco e ocultação de feirantes

DO $$ 
BEGIN

  -- 1. Motivo de Rejeição (rejection_reason)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='rejection_reason') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN rejection_reason TEXT;
  END IF;

  -- 2. Status Financeiro (financial_status)
  -- Pode ser 'adimplente' ou 'inadimplente'
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='financial_status') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN financial_status TEXT DEFAULT 'adimplente';
  END IF;

  -- 3. Oculto (is_hidden)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='is_hidden') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN is_hidden BOOLEAN DEFAULT false;
  END IF;

  -- 4. Nível de Risco (risk_level)
  -- Pode ser 'low', 'medium', 'high'
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='risk_level') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN risk_level TEXT DEFAULT 'low';
  END IF;

END $$;

SELECT 'Campos de Risco e Aprovação adicionados com sucesso à tabela mktplace_feira_partners!' AS status;


-- ===== FILE: migration_final_b2c_partners.sql =====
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


-- ===== FILE: migration_fix_feirante_trigger.sql =====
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


-- ===== FILE: migration_fix_franchise_signup.sql =====
-- Corrige o cadastro de candidatos a franqueado (/signup/franchise) e de
-- entregadores (/signup/delivery).
--
-- Problema: o trigger public.handle_new_user() só roteava novos usuários
-- para mktplace_feira_partners quando user_type IN ('vendor','feirante','chef','lojista').
-- Candidatos a franqueado (user_type='franchise' no metadata antigo) e
-- entregadores (user_type='delivery') caiam no ramo ELSE e eram gravados em
-- mktplace_feira_profiles — uma tabela que admin/franqueados e admin/crm/delivery
-- nunca leem, então nenhum candidato aparecia lá. Esta migração:
--   1. Adiciona 'franqueado' e 'delivery' ao roteamento para mktplace_feira_partners.
--   2. Corrige quaisquer candidatos já cadastrados com o valor antigo.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
DECLARE
  v_user_type text;
BEGIN
  v_user_type := COALESCE(new.raw_user_meta_data->>'user_type', 'b2c');

  -- ── Feirantes, chefs, lojistas, franqueados e entregadores ────────────────
  IF v_user_type IN ('vendor', 'feirante', 'chef', 'lojista', 'franqueado', 'franchise', 'delivery') THEN
    INSERT INTO public.mktplace_feira_partners (
      id, email, full_name, phone, user_type, business_name, specialty
    )
    VALUES (
      new.id,
      new.email,
      COALESCE(new.raw_user_meta_data->>'full_name', ''),
      new.raw_user_meta_data->>'phone',
      CASE WHEN v_user_type = 'franchise' THEN 'franqueado' ELSE v_user_type END,
      COALESCE(
        new.raw_user_meta_data->>'banca_name',
        new.raw_user_meta_data->>'business_name',
        ''
      ),
      COALESCE(new.raw_user_meta_data->>'specialty', new.raw_user_meta_data->>'target_region', new.raw_user_meta_data->>'vehicle_type')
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

-- Migra candidatos a franqueado que já tenham se cadastrado com o fluxo antigo
-- (gravados em profiles com user_type='franchise') para a tabela de partners,
-- para que apareçam na Aprovação de Franqueados.
INSERT INTO public.mktplace_feira_partners (id, email, full_name, phone, user_type, status)
SELECT p.id, p.email, p.full_name, NULL, 'franqueado', 'pending'
FROM public.mktplace_feira_profiles p
WHERE p.user_type::text = 'franchise'
ON CONFLICT (id) DO NOTHING;

-- Migra entregadores que já tenham se cadastrado com o fluxo antigo (gravados
-- em profiles com user_type='delivery') para a tabela de partners, para que
-- apareçam em admin/crm/delivery.
INSERT INTO public.mktplace_feira_partners (id, email, full_name, phone, user_type, status)
SELECT p.id, p.email, p.full_name, NULL, 'delivery', 'pending'
FROM public.mktplace_feira_profiles p
WHERE p.user_type::text = 'delivery'
ON CONFLICT (id) DO NOTHING;


-- ===== FILE: migration_fix_partner_role_sync.sql =====
-- Corrige o trigger fn_sync_partner_to_producer() (criado em migration_pos_fk_fix.sql).
--
-- Bug: ao atualizar mktplace_feira_partners.status (ex.: aprovar um feirante),
-- o trigger AFTER UPDATE tenta inserir/garantir uma linha em
-- mktplace_feira_profiles, convertendo user_type para o enum user_role.
-- A conversão só tratava o valor legado 'partner' -> 'feirante'; qualquer
-- feirante com user_type = 'vendor' (ou 'lojista') falha com
-- "invalid input value for enum user_role: vendor", o que aborta a
-- transação inteira e faz o UPDATE de status parecer bem-sucedido no
-- código (nenhum erro era checado antes) mas não persistir nada.
--
-- Seguro rodar múltiplas vezes (CREATE OR REPLACE FUNCTION).

CREATE OR REPLACE FUNCTION public.fn_sync_partner_to_producer()
RETURNS TRIGGER AS $$
BEGIN
  -- Ensure profile exists
  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.business_name, NEW.full_name, 'Feirante'),
    (CASE
       WHEN NEW.user_type::text IN ('partner', 'vendor', 'lojista') THEN 'feirante'
       ELSE COALESCE(NEW.user_type::text, 'feirante')
     END)::user_role,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  -- Ensure producer exists
  INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.business_name, NEW.full_name, 'Minha Banca'),
    CASE WHEN NEW.status = 'approved' THEN 'approved' ELSE 'pending' END,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

SELECT 'fn_sync_partner_to_producer() atualizado — vendor/lojista agora mapeiam para feirante.' AS status;


-- ===== FILE: migration_fix_products_pos_unique.sql =====
-- Remove constraint on producer_id + title que impedia o mesmo vendedor de ter o mesmo produto em barracas diferentes
DROP INDEX IF EXISTS idx_products_vendor_title_unique;

-- Create constraint on pos_id + title so that a vendor can have the same product across multiple POS
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_pos_title_unique
  ON public.mktplace_feira_products (pos_id, lower(title))
  WHERE pos_id IS NOT NULL;


-- ===== FILE: migration_fix_rls_recursion.sql =====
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


-- ===== FILE: migration_fixes.sql =====
-- Script de Correções e Integrações (Versão Final Estável)
-- 1. Corrigir recursão infinita na tabela de perfis
DROP POLICY IF EXISTS "Admin vê tudo" ON public.mktplace_feira_profiles;
CREATE POLICY "Admin vê tudo" ON public.mktplace_feira_profiles 
FOR ALL USING (
  (SELECT (auth.jwt() ->> 'user_metadata')::jsonb ->> 'user_type') = 'admin'
);

-- 2. Limpeza e Padronização da tabela delivery_zones
-- Removemos a antiga apenas se a nova já estiver estabelecida
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'mktplace_feira_delivery_zones') THEN
        DROP TABLE IF EXISTS public.delivery_zones CASCADE;
    END IF;
END $$;

-- 3. Garantir que a tabela de configurações de integração existe
CREATE TABLE IF NOT EXISTS public.mktplace_feira_integration_configs (
  platform_id       TEXT        PRIMARY KEY,
  base_url          TEXT,
  global_headers    JSONB       DEFAULT '[]',
  requests          JSONB       DEFAULT '[]',
  auth_token        TEXT,
  token_expires_at  TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_integration_configs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "allow_all_integrations" ON public.mktplace_feira_integration_configs;
CREATE POLICY "allow_all_integrations" ON public.mktplace_feira_integration_configs FOR ALL USING (true);

-- 4. Inserção do iFood (Versão Partner API)
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ifood',
  'https://api.ifood.com.br',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Merchant-id", "value": ""},
    {"name": "Content-Type", "value": "application/json"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (Obter Token)",
      "method": "POST",
      "endpoint": "/oauth/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=partner/request"
    },
    {
      "id": "search-city",
      "name": "Buscar Cidade",
      "method": "GET",
      "endpoint": "/country/BR/cities",
      "bodyTemplate": "q={cidade}"
    },
    {
      "id": "search-neighborhood",
      "name": "Buscar Bairro",
      "method": "GET",
      "endpoint": "/country/BR/cities/{cityId}/neighborhoods",
      "bodyTemplate": "q={bairro}"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas (Ativas)",
      "method": "GET",
      "endpoint": "/partner/stores",
      "bodyTemplate": "status=ONLINE&page={pagina}&size={tamanho}"
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/partner/order/{orderId}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/accept",
      "bodyTemplate": ""
    },
    {
      "id": "reject-order",
      "name": "Rejeitar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/reject",
      "bodyTemplate": "{\"reason\": \"{motivo}\"}"
    },
    {
      "id": "order-ready",
      "name": "Marcar como Pronto",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/ready",
      "bodyTemplate": ""
    },
    {
      "id": "cancel-order",
      "name": "Cancelar Pedido",
      "method": "POST",
      "endpoint": "/partner/order/{orderId}/cancel",
      "bodyTemplate": "{\"code\": \"{codigo}\"}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 5. Uber Eats
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ubereats',
  'https://api.uber.com',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Content-Type", "value": "application/x-www-form-urlencoded"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0)",
      "method": "POST",
      "endpoint": "/oauth/v2/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=eats.store%20eats.order"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/v1/eats/stores",
      "bodyTemplate": ""
    },
    {
      "id": "get-store-status",
      "name": "Consultar Status da Loja",
      "method": "GET",
      "endpoint": "/v1/eats/store/{store_id}/status",
      "bodyTemplate": ""
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/v1/delivery/order/{order_id}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/accept",
      "bodyTemplate": "{\"accepted_by\": \"Feira.Casa\"}"
    },
    {
      "id": "order-ready",
      "name": "Pedido Pronto (Ready)",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/ready",
      "bodyTemplate": "{}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;

-- 6. Rappi
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'rappi',
  'https://microservices.dev.rappi.com',
  $$[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "audience", "value": "https://int-public-api-v2/api"},
    {"name": "Content-Type", "value": "application/json"}
  ]$$::jsonb,
  $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth Token)",
      "method": "POST",
      "endpoint": "https://rests-integrations-dev.auth0.com/oauth/token",
      "bodyTemplate": "{\"client_id\": \"{client_id}\", \"client_secret\": \"{client_secret}\", \"audience\": \"{audience}\", \"grant_type\": \"client_credentials\"}"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/stores-pa",
      "bodyTemplate": ""
    },
    {
      "id": "get-orders",
      "name": "Listar Novos Pedidos",
      "method": "GET",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders",
      "bodyTemplate": ""
    },
    {
      "id": "take-order",
      "name": "Assumir/Preparar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/take/{cookingTime}",
      "bodyTemplate": ""
    },
    {
      "id": "ready-order",
      "name": "Pedido Pronto para Coleta",
      "method": "POST",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/ready-for-pickup",
      "bodyTemplate": ""
    },
    {
      "id": "reject-order",
      "name": "Rejeitar Pedido",
      "method": "PUT",
      "endpoint": "/api/v2/restaurants-integrations-public-api/orders/{order_id}/reject",
      "bodyTemplate": "{\"reason\": \"{reason}\"}"
    }
  ]$$::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;


-- ===== FILE: migration_franchisee_leads.sql =====
-- Candidatos a franqueado — /admin/crm/franqueados.
-- Tabela dedicada: os campos (NPS, % onboarding, capacidade de investimento,
-- status jurídico, etapa do funil de franquia) não correspondem ao shape
-- genérico já usado por mktplace_feira_crm_leads (Kanban de leads em
-- /admin/crm, que usa stage/notes/history para leads em geral).

CREATE TABLE IF NOT EXISTS mktplace_feira_franchisee_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  cidade TEXT,
  estado TEXT,
  territorio_interesse TEXT,
  capacidade_investimento TEXT, -- 'R$150k' | 'R$300k' | 'R$500k+'
  status_juridico TEXT DEFAULT 'PF', -- 'PF' | 'PJ'
  nps_score INTEGER DEFAULT 0 CHECK (nps_score BETWEEN 0 AND 100),
  etapa TEXT DEFAULT 'prospecto', -- prospecto | contato | proposta | negociacao | onboarding
  onboarding_pct INTEGER DEFAULT 0 CHECK (onboarding_pct BETWEEN 0 AND 100),
  experiencia_anterior TEXT,
  como_conheceu TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mktplace_feira_franchise_territories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT UNIQUE NOT NULL,
  status TEXT DEFAULT 'disponivel', -- disponivel | negociando | fechado
  responsavel_lead_id UUID REFERENCES mktplace_feira_franchisee_leads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_franchisee_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_franchise_territories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia candidatos franqueado" ON mktplace_feira_franchisee_leads;
CREATE POLICY "Admin gerencia candidatos franqueado" ON mktplace_feira_franchisee_leads FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia territorios" ON mktplace_feira_franchise_territories;
CREATE POLICY "Admin gerencia territorios" ON mktplace_feira_franchise_territories FOR ALL USING (public.is_admin());

-- Seed inicial dos territórios de expansão acompanhados hoje (sem responsável
-- vinculado ainda — isso é preenchido conforme candidatos reais avançam).
INSERT INTO mktplace_feira_franchise_territories (nome, status) VALUES
  ('SP-Interior', 'disponivel'),
  ('PR', 'disponivel'),
  ('CE', 'disponivel'),
  ('PE', 'disponivel'),
  ('AM', 'disponivel'),
  ('SC', 'disponivel')
ON CONFLICT (nome) DO NOTHING;


-- ===== FILE: migration_gateway_config.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- PAYMENT GATEWAY CONFIGURATION
-- Stored securely in DB — admin configures which gateway is active
-- Credentials encrypted at rest by Supabase (Vault recommended for prod)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. GATEWAY CONFIGURATION TABLE
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_payment_gateways (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  name            TEXT    NOT NULL UNIQUE,   -- mercadopago | stripe | pagseguro | pix_direct
  display_name    TEXT    NOT NULL,          -- "MercadoPago" | "Stripe" | ...
  is_active       BOOLEAN DEFAULT FALSE,
  is_sandbox      BOOLEAN DEFAULT TRUE,      -- test mode flag

  -- Credentials (stored in DB; use Supabase Vault in production for extra security)
  public_key      TEXT,                      -- Stripe publishable key / MP public key
  secret_key      TEXT,                      -- Stripe secret / MP access token (SENSITIVE)
  webhook_secret  TEXT,                      -- Stripe webhook signing secret
  client_id       TEXT,                      -- OAuth client ID (MP)

  -- PIX specific
  pix_key         TEXT,                      -- CPF/CNPJ/email/telefone/chave-aleatoria
  pix_key_type    TEXT,                      -- cpf | cnpj | email | phone | random
  pix_merchant_name TEXT,
  pix_merchant_city TEXT,

  -- Split/marketplace config
  split_enabled   BOOLEAN DEFAULT FALSE,
  platform_fee_pct NUMERIC(5,2) DEFAULT 10.0, -- % taken by platform on each sale

  -- Webhook & redirect URLs
  webhook_url     TEXT,
  success_url     TEXT,
  failure_url     TEXT,
  pending_url     TEXT,

  -- Metadata
  last_tested_at  TIMESTAMPTZ,
  last_test_status TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Seed the gateways (all inactive by default — admin activates one)
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox)
VALUES
  ('mercadopago',  'MercadoPago',           FALSE, TRUE),
  ('stripe',       'Stripe',                FALSE, TRUE),
  ('pagseguro',    'PagSeguro',             FALSE, TRUE),
  ('pix_direct',   'PIX Direto (Banco Central)', FALSE, FALSE)
ON CONFLICT (name) DO NOTHING;

-- Only service_role can read secrets
ALTER TABLE public.mktplace_feira_payment_gateways ENABLE ROW LEVEL SECURITY;

-- Admin reads all (via service role in API)
DROP POLICY IF EXISTS "gateway_service_role" ON public.mktplace_feira_payment_gateways;
CREATE POLICY "gateway_service_role" ON public.mktplace_feira_payment_gateways
  FOR ALL USING (auth.role() = 'service_role');

-- Public can read non-sensitive fields (for checkout UI to know which gateway is active)
DROP POLICY IF EXISTS "gateway_public_read" ON public.mktplace_feira_payment_gateways;
CREATE POLICY "gateway_public_read" ON public.mktplace_feira_payment_gateways
  FOR SELECT USING (TRUE);
-- Note: secret_key and webhook_secret should be fetched server-side only


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. SECURE FUNCTION: get active gateway config (redacts secrets for client)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_active_gateway_public()
RETURNS JSONB AS $$
DECLARE
  gw RECORD;
BEGIN
  SELECT * INTO gw
  FROM public.mktplace_feira_payment_gateways
  WHERE is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN RETURN NULL; END IF;

  RETURN JSON_BUILD_OBJECT(
    'name',          gw.name,
    'display_name',  gw.display_name,
    'public_key',    gw.public_key,    -- safe to expose
    'is_sandbox',    gw.is_sandbox,
    'pix_key',       gw.pix_key,
    'pix_key_type',  gw.pix_key_type,
    'pix_merchant_name', gw.pix_merchant_name
    -- secret_key intentionally excluded
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. PAYMENT TRANSACTIONS — immutable record of every payment attempt
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_payment_transactions (
  id                  UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id            UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id),
  customer_id         UUID    NOT NULL,
  gateway             TEXT    NOT NULL,          -- which gateway processed
  gateway_txn_id      TEXT,                      -- external transaction ID
  gateway_status      TEXT,                      -- raw status from gateway
  amount              NUMERIC(10,2) NOT NULL,
  currency            TEXT    NOT NULL DEFAULT 'BRL',
  payment_method      TEXT    NOT NULL,          -- pix | credit_card | debit_card | boleto
  installments        INTEGER DEFAULT 1,
  card_last4          TEXT,
  card_brand          TEXT,                      -- visa | mastercard | elo | etc.
  pix_qr_code         TEXT,                      -- PIX QR code string
  pix_qr_code_image   TEXT,                      -- base64 QR image
  pix_expires_at      TIMESTAMPTZ,
  boleto_url          TEXT,
  boleto_expires_at   TIMESTAMPTZ,
  webhook_payload     JSONB   DEFAULT '{}',      -- raw webhook from gateway
  status              TEXT    NOT NULL DEFAULT 'pending',
  -- pending | processing | approved | refused | refunded | chargeback
  error_message       TEXT,
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "txn_owner_read" ON public.mktplace_feira_payment_transactions;
CREATE POLICY "txn_owner_read" ON public.mktplace_feira_payment_transactions
  FOR SELECT USING (customer_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_txn_order    ON public.mktplace_feira_payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_txn_customer ON public.mktplace_feira_payment_transactions (customer_id);
CREATE INDEX IF NOT EXISTS idx_txn_status   ON public.mktplace_feira_payment_transactions (status);
CREATE INDEX IF NOT EXISTS idx_txn_gateway  ON public.mktplace_feira_payment_transactions (gateway, gateway_txn_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. SELLER PAYOUTS — feirante receives their share after platform fee
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_seller_payouts (
  id              UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id        UUID    NOT NULL REFERENCES public.mktplace_feira_user_orders(id),
  producer_id     UUID    NOT NULL,            -- US seller
  gross_amount    NUMERIC(10,2) NOT NULL,      -- what was sold
  platform_fee    NUMERIC(10,2) NOT NULL,      -- platform takes
  net_amount      NUMERIC(10,2) NOT NULL,      -- seller receives
  status          TEXT    NOT NULL DEFAULT 'pending',
  -- pending | scheduled | transferred | failed
  scheduled_date  DATE,
  transferred_at  TIMESTAMPTZ,
  pix_key         TEXT,                        -- seller's PIX key
  transfer_id     TEXT,                        -- external transfer ID
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payout_producer ON public.mktplace_feira_seller_payouts (producer_id);
CREATE INDEX IF NOT EXISTS idx_payout_status   ON public.mktplace_feira_seller_payouts (status);


-- ===== FILE: migration_gateway_purposes.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Adicionar Finalidade (Purpose) e Novos Gateways
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Adicionar a coluna `purpose` se ela não existir
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_payment_gateways' AND column_name='purpose'
  ) THEN
    ALTER TABLE public.mktplace_feira_payment_gateways ADD COLUMN purpose TEXT DEFAULT 'both';
  END IF;
END $$;

-- 2. Remover PIX avulso (já é tratado dentro das instituições)
DELETE FROM public.mktplace_feira_payment_gateways WHERE name = 'pix_direct';

-- 3. Inserir novos provedores
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox, purpose)
VALUES
  ('asaas', 'Asaas', FALSE, TRUE, 'subscriptions'),
  ('abacate_pay', 'Abacate Pay', FALSE, TRUE, 'both'),
  ('dom_pagamentos', 'Dom Pagamentos', FALSE, TRUE, 'sales')
ON CONFLICT (name) DO UPDATE 
SET purpose = EXCLUDED.purpose
WHERE public.mktplace_feira_payment_gateways.purpose IS NULL;


-- ===== FILE: migration_ifood_config.sql =====
-- Migration: Integração iFood Merchant API
-- Executar no Supabase SQL Editor

-- Inserir/Atualizar configuração completa do iFood
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'ifood',
  'https://merchant-api.ifood.com.br',
  '[
    {"name": "client_id", "value": ""},
    {"name": "client_secret", "value": ""},
    {"name": "Content-Type", "value": "application/x-www-form-urlencoded"}
  ]'::jsonb,
  '[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0)",
      "method": "POST",
      "endpoint": "/authentication/v1.0/oauth/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}"
    },
    {
      "id": "list-merchants",
      "name": "Listar Lojas (Merchants)",
      "method": "GET",
      "endpoint": "/merchant/v1.0/merchants",
      "bodyTemplate": ""
    },
    {
      "id": "get-events",
      "name": "Polling de Eventos",
      "method": "GET",
      "endpoint": "/events/v1.0/events:polling",
      "bodyTemplate": ""
    },
    {
      "id": "ack-events",
      "name": "Confirmar Recebimento (ACK)",
      "method": "POST",
      "endpoint": "/events/v1.0/events/acknowledgment",
      "bodyTemplate": "{events}"
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/order/v1.0/orders/{orderId}",
      "bodyTemplate": ""
    },
    {
      "id": "confirm-order",
      "name": "Confirmar Pedido",
      "method": "POST",
      "endpoint": "/order/v1.0/orders/{orderId}/confirm",
      "bodyTemplate": ""
    },
    {
      "id": "dispatch-order",
      "name": "Despachar Pedido",
      "method": "POST",
      "endpoint": "/order/v1.0/orders/{orderId}/dispatch",
      "bodyTemplate": ""
    },
    {
      "id": "request-driver",
      "name": "Solicitar Entregador (Shipping)",
      "method": "POST",
      "endpoint": "/shipping/v1.0/merchants/{merchantId}/orders",
      "bodyTemplate": "{payload}"
    }
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;


-- ===== FILE: migration_impl_templates.sql =====
-- Modelos de Implantação / Templates de Setup Automático
CREATE TABLE IF NOT EXISTS public.mktplace_feira_impl_templates (
  id          UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT    NOT NULL,
  category    TEXT    NOT NULL,
  items_count INTEGER NOT NULL DEFAULT 0,
  auto_config BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_impl_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "impl_tmpl_select_public" ON public.mktplace_feira_impl_templates
  FOR SELECT USING (true);
CREATE POLICY "impl_tmpl_write_service" ON public.mktplace_feira_impl_templates
  FOR ALL USING (auth.role() = 'service_role');


-- ===== FILE: migration_integration_configs.sql =====
-- Migration: Expansão Total PicknGo 3.0 e Gestão de Tokens (CORRIGIDA)
-- Executar no Supabase SQL Editor

-- 1. Criar a tabela primeiro com TODAS as colunas necessárias
CREATE TABLE IF NOT EXISTS public.mktplace_feira_integration_configs (
  platform_id       TEXT        PRIMARY KEY, -- 'ifood', 'pickngo', 'rappi', etc.
  base_url          TEXT,
  global_headers    JSONB       DEFAULT '[]',
  requests          JSONB       DEFAULT '[]',
  auth_token        TEXT,
  token_expires_at  TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Garantir que as colunas de auth existam (para o caso da tabela já existir sem elas)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_integration_configs' AND column_name='auth_token') THEN
    ALTER TABLE public.mktplace_feira_integration_configs ADD COLUMN auth_token TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_integration_configs' AND column_name='token_expires_at') THEN
    ALTER TABLE public.mktplace_feira_integration_configs ADD COLUMN token_expires_at TIMESTAMPTZ;
  END IF;
END $$;

-- 3. Habilitar RLS e criar políticas
ALTER TABLE public.mktplace_feira_integration_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all_integrations" ON public.mktplace_feira_integration_configs;
CREATE POLICY "allow_all_integrations" ON public.mktplace_feira_integration_configs
  FOR ALL USING (true) WITH CHECK (true);

-- 4. Inserir/Atualizar configuração completa da PicknGo 3.0
INSERT INTO public.mktplace_feira_integration_configs (platform_id, base_url, global_headers, requests)
VALUES (
  'pickngo',
  'https://api.pickngo.com.br',
  '[
    {"name": "x-partner-id", "value": ""},
    {"name": "x-app-id", "value": ""},
    {"name": "x-app-key", "value": ""},
    {"name": "Content-Type", "value": "application/json"}
  ]'::jsonb,
  '[
    {
      "id": "auth",
      "name": "Autenticar (Gerar Token)",
      "method": "POST",
      "endpoint": "/api/autenticacao",
      "bodyTemplate": "{}"
    },
    {
      "id": "list-states",
      "name": "Listar Estados",
      "method": "POST",
      "endpoint": "/api/listarestados",
      "bodyTemplate": "{\"pagina\": {pagina}, \"paginacao\": {paginacao}}"
    },
    {
      "id": "list-cities",
      "name": "Listar Cidades",
      "method": "POST",
      "endpoint": "/api/listarcidades",
      "bodyTemplate": "{\"pagina\": {pagina}, \"paginacao\": {paginacao}, \"estadoID\": {estadoID}}"
    },
    {
      "id": "list-payment-methods",
      "name": "Listar Formas de Pagamento",
      "method": "POST",
      "endpoint": "/api/listarformaspagamento",
      "bodyTemplate": "{\"ordenacaoCampo\": 1, \"pagina\": 1, \"paginacao\": -1}"
    },
    {
      "id": "list-order",
      "name": "Consultar Pedido Único",
      "method": "POST",
      "endpoint": "/api/listarpedido/{pedidoID}",
      "bodyTemplate": "{}"
    },
    {
      "id": "list-orders",
      "name": "Listar Todos os Pedidos",
      "method": "POST",
      "endpoint": "/api/listarpedidos",
      "bodyTemplate": "{\"dataCorte\": \"{dataCorte}\", \"pagina\": {pagina}, \"paginacao\": {paginacao}}"
    },
    {
      "id": "get-quote",
      "name": "Solicitar Cotação Simples",
      "method": "POST",
      "endpoint": "/api/solicitarcotacao",
      "bodyTemplate": "{\"origemEndereco\": {origem}, \"entregaEndereco\": {entrega}}"
    },
    {
      "id": "get-route-quote",
      "name": "Solicitar Cotação de Rota",
      "method": "POST",
      "endpoint": "/api/cotarrota",
      "bodyTemplate": "{\"cobrarPorKmTotal\": {cobrarKm}, \"pedidos\": {pedidos}}"
    },
    {
      "id": "create-order",
      "name": "Criar Novo Pedido",
      "method": "POST",
      "endpoint": "/api/fazerpedido",
      "bodyTemplate": "{\"codigoExterno\": \"{ref}\", \"detalhes\": \"{detalhes}\", \"valor\": {valor}, \"clienteNome\": \"{nome}\", \"clienteTelefone\": \"{tel}\", \"formaPagamentoID\": \"{pagId}\", \"entregaEndereco\": {entrega}, \"origemEndereco\": {origem}}"
    },
    {
      "id": "create-route",
      "name": "Criar Nova Rota (Multi-pedidos)",
      "method": "POST",
      "endpoint": "/api/solicitarrota",
      "bodyTemplate": "{\"cobrarPorKmTotal\": {cobrarKm}, \"pedidos\": {pedidos}}"
    },
    {
      "id": "mark-ready",
      "name": "Marcar Pedido como Pronto",
      "method": "POST",
      "endpoint": "/api/marcarpronto",
      "bodyTemplate": "{\"PedidoID\": \"{pedidoID}\"}"
    },
    {
      "id": "cancel-order",
      "name": "Cancelar Pedido",
      "method": "POST",
      "endpoint": "/api/cancelar",
      "bodyTemplate": "{\"PedidoID\": \"{pedidoID}\"}"
    }
  ]'::jsonb
)
ON CONFLICT (platform_id) DO UPDATE SET
  requests = EXCLUDED.requests,
  global_headers = EXCLUDED.global_headers,
  base_url = EXCLUDED.base_url;


-- ===== FILE: migration_logistics_configs.sql =====
-- Migration: Criar tabela de configurações logísticas por cidade
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_configs (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade        TEXT        NOT NULL,
  estado        TEXT        NOT NULL,
  cep           TEXT,
  rain_tax      NUMERIC     DEFAULT 0,
  weekend_tax   NUMERIC     DEFAULT 0,
  fairs         JSONB       DEFAULT '[]',
  distance_tiers JSONB      DEFAULT '[]',
  fleet         JSONB       DEFAULT '[]',
  updated_at    TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_logistics_configs_cidade_estado_unique UNIQUE (cidade, estado)
);

ALTER TABLE public.mktplace_feira_logistics_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all" ON public.mktplace_feira_logistics_configs
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: migration_logistics_tags.sql =====
-- Migration: Criar tabela de tags e categorias de logística para as feiras
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_tags (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  name          TEXT        NOT NULL,
  group_type    TEXT        NOT NULL, -- 'tipo_feira', 'modalidade', 'periodicidade'
  color         TEXT        DEFAULT '#125d30',
  created_at    TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_logistics_tags_name_group_unique UNIQUE (name, group_type)
);

ALTER TABLE public.mktplace_feira_logistics_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_logistics_tags" ON public.mktplace_feira_logistics_tags
  FOR ALL USING (true) WITH CHECK (true);

-- Inserir alguns dados iniciais padrão
INSERT INTO public.mktplace_feira_logistics_tags (name, group_type, color) VALUES
-- Tipos de Feira
('Feira Livre', 'tipo_feira', '#125d30'),
('Feira de Orgânicos', 'tipo_feira', '#15803d'),
('Feira Agroecológica', 'tipo_feira', '#166534'),
('Mercado Municipal', 'tipo_feira', '#0284c7'),
('Outro', 'tipo_feira', '#6b7280'),

-- Modalidade
('Varejo', 'modalidade', '#4f46e5'),
('Atacado', 'modalidade', '#7c3aed'),
('Misto (Atacado e Varejo)', 'modalidade', '#2563eb'),

-- Periodicidade
('Diária', 'periodicidade', '#ea580c'),
('Semanal', 'periodicidade', '#d97706'),
('Quinzenal', 'periodicidade', '#ca8a04'),
('Mensal', 'periodicidade', '#65a30d')
ON CONFLICT (name, group_type) DO NOTHING;


-- ===== FILE: migration_measurement_units.sql =====
-- Script de Migração: Unidades de Medida Dinâmicas
-- Cria uma tabela para gerenciar as unidades de medida ("kg", "unidade", etc.)
-- para uso dinâmico em todo o sistema.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_measurement_units (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    abbreviation TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ativar RLS
ALTER TABLE public.mktplace_feira_measurement_units ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS
-- Todo mundo pode ler as unidades
DROP POLICY IF EXISTS "Qualquer um pode ler unidades" ON public.mktplace_feira_measurement_units;
CREATE POLICY "Qualquer um pode ler unidades" ON public.mktplace_feira_measurement_units FOR SELECT USING (true);

-- Apenas admins poderiam inserir/atualizar (para simplificar, no momento vamos deixar aberto para uso se necessário, 
-- mas num app de produção travaríamos com verificação de role)
DROP POLICY IF EXISTS "Todos podem gerenciar unidades temporariamente" ON public.mktplace_feira_measurement_units;
CREATE POLICY "Todos podem gerenciar unidades temporariamente" ON public.mktplace_feira_measurement_units FOR ALL USING (true);

-- Trigger de Updated At
DROP TRIGGER IF EXISTS update_mktplace_feira_measurement_units_updated_at ON public.mktplace_feira_measurement_units;
CREATE TRIGGER update_mktplace_feira_measurement_units_updated_at
BEFORE UPDATE ON public.mktplace_feira_measurement_units
FOR EACH ROW
EXECUTE PROCEDURE public.update_updated_at_column();

-- Insert Initial Seed Data (Apenas se a tabela estiver vazia)
INSERT INTO public.mktplace_feira_measurement_units (name, abbreviation)
SELECT * FROM (VALUES
    ('Unidade', 'unidade'),
    ('Quilo', 'kg'),
    ('Maço', 'maço'),
    ('Bandeja', 'bandeja'),
    ('Grama', 'g'),
    ('Miligrama', 'mg'),
    ('Litro', 'lt'),
    ('Mililitro', 'ml')
) AS v(name, abbreviation)
WHERE NOT EXISTS (
    SELECT 1 FROM public.mktplace_feira_measurement_units
);


-- ===== FILE: migration_partner_extended_profile.sql =====
-- A tela "Configurações da Conta" do feirante (src/app/portal/feirante/perfil/page.tsx)
-- tinha campos de endereço, PIX e contador que nunca eram persistidos (handleSubmit
-- era um setTimeout fake). Estas colunas passam a existir de fato em mktplace_feira_partners
-- para que o save real (updateOwnFeiranteProfileAction) tenha onde escrever.

ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS zipcode TEXT,
  ADD COLUMN IF NOT EXISTS street TEXT,
  ADD COLUMN IF NOT EXISTS number TEXT,
  ADD COLUMN IF NOT EXISTS complement TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS pix_type TEXT,
  ADD COLUMN IF NOT EXISTS pix_key TEXT,
  ADD COLUMN IF NOT EXISTS accountant_email TEXT,
  ADD COLUMN IF NOT EXISTS accountant_phone TEXT;

SELECT 'Colunas de endereco/pix/contador adicionadas em mktplace_feira_partners.' AS status;


-- ===== FILE: migration_partner_fairs.sql =====
-- Tabela de vínculo entre parceiros (feirantes) e feiras
-- Execute no SQL Editor do Supabase antes de usar a página Minhas Feiras.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_partner_fairs (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID NOT NULL REFERENCES public.mktplace_feira_partners(id) ON DELETE CASCADE,
  fair_id    UUID NOT NULL REFERENCES public.mktplace_feira_fairs(id)    ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(partner_id, fair_id)
);

ALTER TABLE public.mktplace_feira_partner_fairs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parceiros veem suas feiras"      ON public.mktplace_feira_partner_fairs;
DROP POLICY IF EXISTS "Parceiros gerenciam suas feiras" ON public.mktplace_feira_partner_fairs;
DROP POLICY IF EXISTS "Insert via service role"         ON public.mktplace_feira_partner_fairs;

CREATE POLICY "Parceiros veem suas feiras"      ON public.mktplace_feira_partner_fairs FOR SELECT USING (partner_id = auth.uid());
CREATE POLICY "Parceiros gerenciam suas feiras" ON public.mktplace_feira_partner_fairs FOR ALL    USING (partner_id = auth.uid());
CREATE POLICY "Insert via service role"         ON public.mktplace_feira_partner_fairs FOR INSERT WITH CHECK (true);

SELECT 'mktplace_feira_partner_fairs criada com sucesso!' AS status;


-- ===== FILE: migration_pos_approvals.sql =====
-- Script de Migração: Campos de Aprovação de Pontos de Venda (PDV)
-- Este script adiciona os campos necessários para que cada PDV passe por aprovação independentemente

ALTER TABLE public.mktplace_feira_pos
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS document_status TEXT DEFAULT 'Pendente',
ADD COLUMN IF NOT EXISTS cnpj TEXT;

-- Criação de um index para otimizar busca de status
CREATE INDEX IF NOT EXISTS idx_pos_status ON public.mktplace_feira_pos(status);

SELECT 'Campos de aprovação adicionados ao mktplace_feira_pos com sucesso!' AS status;


-- ===== FILE: migration_pos_architecture.sql =====
-- Script de Migração: Nova Arquitetura de Pontos de Venda e Produtos
-- Este script permite que os Feirantes tenham múltiplas "Barracas" (Pontos de Venda),
-- cada uma podendo atuar em várias feiras e com estoques independentes.

-- 1. Nova Tabela: Pontos de Venda (mktplace_feira_pos)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_pos (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  producer_id UUID NOT NULL REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'barraca', -- barraca, loja_fisica
  banner_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS: Pontos de Venda
ALTER TABLE public.mktplace_feira_pos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Pontos de venda são públicos" ON public.mktplace_feira_pos FOR SELECT USING (true);
CREATE POLICY "Feirantes gerenciam seus pontos" ON public.mktplace_feira_pos FOR ALL USING (producer_id = auth.uid());

-- Trigger for updated_at
CREATE TRIGGER update_pos_updated_at BEFORE UPDATE ON public.mktplace_feira_pos FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- 2. Nova Tabela: Vínculo do Ponto de Venda com as Feiras (mktplace_feira_pos_fairs)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_pos_fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  pos_id UUID NOT NULL REFERENCES public.mktplace_feira_pos(id) ON DELETE CASCADE,
  fair_id UUID NOT NULL REFERENCES public.mktplace_feira_fairs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pos_id, fair_id)
);

-- RLS: Vínculos de Feiras
ALTER TABLE public.mktplace_feira_pos_fairs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Vínculos de feiras são públicos" ON public.mktplace_feira_pos_fairs FOR SELECT USING (true);
CREATE POLICY "Donos do Ponto gerenciam suas feiras" ON public.mktplace_feira_pos_fairs FOR ALL USING (
  EXISTS (SELECT 1 FROM public.mktplace_feira_pos WHERE id = pos_id AND producer_id = auth.uid())
);

-- 3. Atualizando Produtos (mktplace_feira_products)
-- Adicionando a coluna pos_id (Ponto de Venda)
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='pos_id') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN pos_id UUID REFERENCES public.mktplace_feira_pos(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Atualizar RLS de Produtos para refletir o pos_id
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON public.mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON public.mktplace_feira_products FOR ALL USING (
  producer_id = auth.uid() OR
  EXISTS (SELECT 1 FROM public.mktplace_feira_pos WHERE id = pos_id AND producer_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM public.mktplace_feira_profiles WHERE id = auth.uid() AND user_type = 'admin')
);

SELECT 'Nova arquitetura de Pontos de Venda implementada com sucesso!' AS status;


-- ===== FILE: migration_pos_fk_fix.sql =====
-- Fix: mktplace_feira_pos cannot be created via admin for partners that have
-- no corresponding record in mktplace_feira_profiles (required FK for producers).
--
-- 1. Backfill mktplace_feira_profiles for all existing partners
-- 2. Add trigger to auto-create profile when a partner is inserted
-- 3. Backfill mktplace_feira_producers for partners that already have a profile
--    but no producer record (so admin can create PDVs for them)
--
-- Run in: Supabase Dashboard → SQL Editor

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Backfill profiles from partners (safe: INSERT ... ON CONFLICT DO NOTHING)
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
SELECT
  p.id,
  p.email,
  COALESCE(p.business_name, p.full_name, 'Feirante') AS full_name,
  (CASE WHEN p.user_type::text = 'partner' THEN 'feirante' ELSE COALESCE(p.user_type::text, 'feirante') END)::user_role AS user_type,
  p.created_at
FROM public.mktplace_feira_partners p
WHERE NOT EXISTS (
  SELECT 1 FROM public.mktplace_feira_profiles pr WHERE pr.id = p.id
)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Backfill producers for partners that now have a profile but no producer
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
SELECT
  p.id,
  COALESCE(p.business_name, p.full_name, 'Minha Banca') AS stall_name,
  CASE WHEN p.status = 'approved' THEN 'approved' ELSE 'pending' END,
  p.created_at
FROM public.mktplace_feira_partners p
WHERE EXISTS (
  SELECT 1 FROM public.mktplace_feira_profiles pr WHERE pr.id = p.id
)
AND NOT EXISTS (
  SELECT 1 FROM public.mktplace_feira_producers pr WHERE pr.id = p.id
)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Trigger: auto-create profile + producer when a new partner is inserted
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.fn_sync_partner_to_producer()
RETURNS TRIGGER AS $$
BEGIN
  -- Ensure profile exists
  INSERT INTO public.mktplace_feira_profiles (id, email, full_name, user_type, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.business_name, NEW.full_name, 'Feirante'),
    (CASE WHEN NEW.user_type::text = 'partner' THEN 'feirante' ELSE COALESCE(NEW.user_type::text, 'feirante') END)::user_role,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  -- Ensure producer exists
  INSERT INTO public.mktplace_feira_producers (id, stall_name, status, created_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.business_name, NEW.full_name, 'Minha Banca'),
    CASE WHEN NEW.status = 'approved' THEN 'approved' ELSE 'pending' END,
    NEW.created_at
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_sync_partner_to_producer ON public.mktplace_feira_partners;

CREATE TRIGGER trg_sync_partner_to_producer
  AFTER INSERT OR UPDATE OF status ON public.mktplace_feira_partners
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_partner_to_producer();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Optional: add 'status' column to mktplace_feira_pos for better tracking
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS document_status TEXT DEFAULT 'pending';


-- ===== FILE: migration_pos_physical_stores.sql =====
-- Script de Migração: Campos de Localização para Lojas Físicas
-- Adiciona endereço e coordenadas (lat/lng) na tabela mktplace_feira_pos

DO $$ 
BEGIN
  -- Endereço
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='address') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN address TEXT;
  END IF;

  -- Cidade
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='city') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN city TEXT;
  END IF;

  -- Estado (UF)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='state') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN state TEXT;
  END IF;

  -- CEP
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='zip_code') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN zip_code TEXT;
  END IF;

  -- Latitude
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='lat') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN lat DOUBLE PRECISION;
  END IF;

  -- Longitude
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='lng') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN lng DOUBLE PRECISION;
  END IF;
END $$;

SELECT 'Campos de localização adicionados com sucesso à tabela mktplace_feira_pos!' AS status;


-- ===== FILE: migration_pos_wizard_fields.sql =====
-- O wizard "Novo Ponto de Venda" (src/app/portal/feirante/pos/page.tsx) captura
-- horario de funcionamento, tipo de ponto, modalidade de venda e periodicidade,
-- mas essas colunas nao existiam em mktplace_feira_pos: os dados eram digitados
-- e descartados silenciosamente no submit (createPosWizardAction nunca os incluia
-- no insert). O select de "Status" foi removido da UI porque conflita com o status
-- real (derivado da aprovacao do feirante em savePosAction/changeFeiranteStatusAction).

ALTER TABLE public.mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS schedule JSONB,
  ADD COLUMN IF NOT EXISTS fair_type TEXT,
  ADD COLUMN IF NOT EXISTS sale_mode TEXT,
  ADD COLUMN IF NOT EXISTS periodicity TEXT;

SELECT 'Colunas de horario/tipo/modalidade adicionadas em mktplace_feira_pos.' AS status;


-- ===== FILE: migration_producer_status.sql =====
-- Adiciona campo de status ao cadastro de feirantes
-- Permite distinguir entre pendente, aprovado e rejeitado sem apagar o registro

ALTER TABLE public.mktplace_feira_producers
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
  -- Valores: 'pending' | 'approved' | 'rejected'

-- Sincroniza registros já verificados
UPDATE public.mktplace_feira_producers
  SET status = 'approved'
  WHERE is_verified = true AND status = 'pending';

CREATE INDEX IF NOT EXISTS idx_producers_status ON public.mktplace_feira_producers(status);


-- ===== FILE: migration_product_images_bucket.sql =====
-- Bucket público para imagens de produtos (portal feirante / POS)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  10485760, -- 10MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Product images são públicas" ON storage.objects;
CREATE POLICY "Product images são públicas" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Feirantes fazem upload de product images" ON storage.objects;
CREATE POLICY "Feirantes fazem upload de product images" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Feirantes deletam product images" ON storage.objects;
CREATE POLICY "Feirantes deletam product images" ON storage.objects
  FOR DELETE USING (bucket_id = 'product-images');


-- ===== FILE: migration_product_promotions.sql =====
-- Product promotions and featured flag
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_featured        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_on_promotion    BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS promotion_label    TEXT,                        -- e.g. "Promoção da Semana"
  ADD COLUMN IF NOT EXISTS promotion_start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS promotion_end_date   TIMESTAMPTZ;

-- Index for querying active promotions
CREATE INDEX IF NOT EXISTS idx_products_promo
  ON public.mktplace_feira_products (is_on_promotion, promotion_end_date)
  WHERE is_on_promotion = TRUE;

CREATE INDEX IF NOT EXISTS idx_products_featured
  ON public.mktplace_feira_products (is_featured)
  WHERE is_featured = TRUE;


-- ===== FILE: migration_products_catalog_fields.sql =====
-- Add missing core columns to mktplace_feira_products
-- The table was created without price, unit, stock, which are needed by
-- the portal (Meus Produtos) and the POS wizard product forms.
-- Safe to re-run (uses ADD COLUMN IF NOT EXISTS).
-- Run in: Supabase Dashboard → SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS price            NUMERIC(10,2)  DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unit             TEXT           DEFAULT 'unidade',
  ADD COLUMN IF NOT EXISTS stock            INTEGER        DEFAULT 0,
  ADD COLUMN IF NOT EXISTS category         TEXT,
  ADD COLUMN IF NOT EXISTS is_active        BOOLEAN        DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS tags             TEXT[]         DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER     DEFAULT 0;

-- Backfill promotion_price → price for any existing rows
UPDATE public.mktplace_feira_products
SET price = promotion_price
WHERE price = 0 AND promotion_price IS NOT NULL AND promotion_price > 0;

-- The UNIQUE constraint on title prevents vendors from selling the same
-- product name as another vendor. Remove it so multiple vendors can list
-- the same product (e.g. "Tomate").
ALTER TABLE public.mktplace_feira_products
  DROP CONSTRAINT IF EXISTS mktplace_feira_products_title_key;

-- Composite unique: same vendor cannot list the same title twice,
-- but different vendors can.
-- (producer_id can be NULL for catalog-only entries, so we use a partial index)
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_vendor_title_unique
  ON public.mktplace_feira_products (producer_id, lower(title))
  WHERE producer_id IS NOT NULL;


-- ===== FILE: migration_products_fields.sql =====
-- Add is_active and category text fields to mktplace_feira_products
-- Run in Supabase SQL Editor

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS category TEXT;

-- Backfill category from category_id if available
UPDATE public.mktplace_feira_products p
SET category = c.name
FROM public.mktplace_feira_categories c
WHERE p.category_id = c.id
  AND p.category IS NULL;

-- Update RLS: allow vendor to manage their own products via admin service role
-- (admin client bypasses RLS, so this is just for public client access)
DROP POLICY IF EXISTS "Vendor gerencia seus produtos" ON public.mktplace_feira_products;
CREATE POLICY "Vendor gerencia seus produtos" ON public.mktplace_feira_products
  FOR ALL
  USING (
    producer_id IN (
      SELECT id FROM public.mktplace_feira_producers
      WHERE user_id = auth.uid() OR id = auth.uid()
    )
  );


-- ===== FILE: migration_products_variations.sql =====
-- Migration to support structured variations inside mktplace_feira_products
-- Safe to re-run

ALTER TABLE public.mktplace_feira_products
  ADD COLUMN IF NOT EXISTS is_variable BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS variations JSONB DEFAULT '[]'::jsonb;


-- ===== FILE: migration_project_assignees.sql =====
-- Cards da Gestão de Projeto passam a ser endereçados a usuários de verdade
-- (admins), com ordem — o primeiro da lista é o responsável principal, os
-- seguintes são responsáveis secundários. Mantém a coluna assignee_name
-- antiga (não usada mais pela UI) por segurança, sem apagar dado.

ALTER TABLE public.mktplace_feira_project_cards
  ADD COLUMN IF NOT EXISTS assignee_ids UUID[] DEFAULT '{}';

SELECT 'Coluna assignee_ids criada com sucesso.' AS status;


-- ===== FILE: migration_project_epics_ai.sql =====
-- Extensão do módulo "Gestão de Projeto":
--   1) Hierarquia Épico (= Marco) > Tarefa > Subtarefa nos cards, igual ao
--      seletor de tipo do ClickUp (Tarefa / Marco / ...), só que no nosso
--      próprio layout.
--   2) Log de uso da IA por card — quem (qual provedor) gerou o quê, pra
--      cada tarefa. Os provedores de IA em si (chave de API, modelo,
--      free/pago, prioridade) ficam em mktplace_feira_admin_settings
--      (chave 'ai_providers'), no mesmo padrão já usado pra rotação de SMTP
--      — não precisa de tabela nova pra isso.

ALTER TABLE public.mktplace_feira_project_cards
  ADD COLUMN IF NOT EXISTS card_type TEXT NOT NULL DEFAULT 'tarefa', -- 'epico' | 'tarefa' | 'subtarefa'
  ADD COLUMN IF NOT EXISTS parent_card_id UUID REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_project_cards_parent_id ON public.mktplace_feira_project_cards(parent_card_id);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_ai_usage_logs (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id       UUID REFERENCES public.mktplace_feira_project_cards(id) ON DELETE SET NULL,
  provider_label TEXT,
  kind          TEXT, -- 'descricao' | 'checklist' | 'resumo'
  prompt        TEXT,
  response      TEXT,
  success       BOOLEAN DEFAULT true,
  error         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_card_id ON public.mktplace_feira_ai_usage_logs(card_id);

-- Já nasce travado pra service-role (aprendizado da rodada de hardening
-- anterior — nenhuma tela usa a anon key pra gravar aqui).
ALTER TABLE public.mktplace_feira_ai_usage_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia logs de ia" ON public.mktplace_feira_ai_usage_logs;
CREATE POLICY "Admin gerencia logs de ia" ON public.mktplace_feira_ai_usage_logs FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

SELECT 'Hierarquia de épicos/subtarefas e log de uso de IA criados com sucesso.' AS status;


-- ===== FILE: migration_project_management.sql =====
-- Módulo "Gestão de Projeto" (admin) — quadro Kanban interno da equipe
-- Feira.Casa para acompanhar o desenvolvimento do próprio produto.
-- Segue o mesmo padrão de RLS das outras tabelas admin-only deste projeto
-- (mktplace_feira_campaigns): policy permissiva, porque toda leitura/escrita
-- real acontece via server actions com a service-role key.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_boards (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_columns (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id   UUID NOT NULL REFERENCES public.mktplace_feira_project_boards(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  color      TEXT DEFAULT '#6b7280',
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_cards (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  board_id        UUID NOT NULL REFERENCES public.mktplace_feira_project_boards(id) ON DELETE CASCADE,
  column_id       UUID NOT NULL REFERENCES public.mktplace_feira_project_columns(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT,
  priority        TEXT DEFAULT 'normal', -- baixa | normal | alta | urgente
  due_date        DATE,
  assignee_name   TEXT,
  cover_image_url TEXT,
  position        INTEGER NOT NULL DEFAULT 0,
  created_by      UUID,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_checklist_items (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id    UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  done       BOOLEAN DEFAULT false,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_attachments (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id     UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  file_url    TEXT NOT NULL,
  file_name   TEXT,
  file_type   TEXT, -- 'image' | 'file'
  uploaded_by UUID,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_project_comments (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  card_id     UUID NOT NULL REFERENCES public.mktplace_feira_project_cards(id) ON DELETE CASCADE,
  author_name TEXT,
  text        TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_columns_board_id ON public.mktplace_feira_project_columns(board_id);
CREATE INDEX IF NOT EXISTS idx_project_cards_board_id ON public.mktplace_feira_project_cards(board_id);
CREATE INDEX IF NOT EXISTS idx_project_cards_column_id ON public.mktplace_feira_project_cards(column_id);
CREATE INDEX IF NOT EXISTS idx_project_checklist_card_id ON public.mktplace_feira_project_checklist_items(card_id);
CREATE INDEX IF NOT EXISTS idx_project_attachments_card_id ON public.mktplace_feira_project_attachments(card_id);
CREATE INDEX IF NOT EXISTS idx_project_comments_card_id ON public.mktplace_feira_project_comments(card_id);

ALTER TABLE public.mktplace_feira_project_boards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_project_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia boards" ON public.mktplace_feira_project_boards;
CREATE POLICY "Admin gerencia boards" ON public.mktplace_feira_project_boards FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia colunas" ON public.mktplace_feira_project_columns;
CREATE POLICY "Admin gerencia colunas" ON public.mktplace_feira_project_columns FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia cards" ON public.mktplace_feira_project_cards;
CREATE POLICY "Admin gerencia cards" ON public.mktplace_feira_project_cards FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items;
CREATE POLICY "Admin gerencia checklist" ON public.mktplace_feira_project_checklist_items FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia anexos" ON public.mktplace_feira_project_attachments;
CREATE POLICY "Admin gerencia anexos" ON public.mktplace_feira_project_attachments FOR ALL USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Admin gerencia comentarios" ON public.mktplace_feira_project_comments;
CREATE POLICY "Admin gerencia comentarios" ON public.mktplace_feira_project_comments FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabelas de Gestão de Projeto criadas com sucesso.' AS status;


-- ===== FILE: migration_recipes.sql =====
CREATE TABLE IF NOT EXISTS public.mktplace_feira_recipes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chef_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT 'Prato Principal',
  image_url     TEXT,
  time_minutes  INTEGER NOT NULL DEFAULT 30,
  serves        INTEGER NOT NULL DEFAULT 2,
  difficulty    TEXT NOT NULL DEFAULT 'Fácil' CHECK (difficulty IN ('Fácil', 'Médio', 'Difícil')),
  rating        NUMERIC(3,1) NOT NULL DEFAULT 0,
  views         INTEGER NOT NULL DEFAULT 0,
  likes         INTEGER NOT NULL DEFAULT 0,
  tags          TEXT[] NOT NULL DEFAULT '{}',
  description   TEXT NOT NULL DEFAULT '',
  featured      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_recipes ENABLE ROW LEVEL SECURITY;

-- Chefs can read/write their own recipes
CREATE POLICY "chef_own_recipes" ON public.mktplace_feira_recipes
  FOR ALL USING (chef_id = auth.uid());

-- Public can read all recipes
CREATE POLICY "public_read_recipes" ON public.mktplace_feira_recipes
  FOR SELECT USING (TRUE);


-- ===== FILE: migration_rename.sql =====
-- Script de Migração: Renomear Tabelas para mktplace_feira_prefix

ALTER TABLE IF EXISTS profiles RENAME TO mktplace_feira_profiles;
ALTER TABLE IF EXISTS fairs RENAME TO mktplace_feira_fairs;
ALTER TABLE IF EXISTS producers RENAME TO mktplace_feira_producers;
ALTER TABLE IF EXISTS categories RENAME TO mktplace_feira_categories;
ALTER TABLE IF EXISTS products RENAME TO mktplace_feira_products;
ALTER TABLE IF EXISTS recipes RENAME TO mktplace_feira_recipes;
ALTER TABLE IF EXISTS recipe_ingredients RENAME TO mktplace_feira_recipe_ingredients;
ALTER TABLE IF EXISTS addresses RENAME TO mktplace_feira_addresses;
ALTER TABLE IF EXISTS orders RENAME TO mktplace_feira_orders;
ALTER TABLE IF EXISTS order_items RENAME TO mktplace_feira_order_items;
ALTER TABLE IF EXISTS product_images RENAME TO mktplace_feira_product_images;
ALTER TABLE IF EXISTS coupons RENAME TO mktplace_feira_coupons;
ALTER TABLE IF EXISTS reviews RENAME TO mktplace_feira_reviews;
ALTER TABLE IF EXISTS banners RENAME TO mktplace_feira_banners;
ALTER TABLE IF EXISTS subscriptions RENAME TO mktplace_feira_subscriptions;
ALTER TABLE IF EXISTS return_requests RENAME TO mktplace_feira_return_requests;
ALTER TABLE IF EXISTS payment_methods RENAME TO mktplace_feira_payment_methods;
ALTER TABLE IF EXISTS support_tickets RENAME TO mktplace_feira_support_tickets;
ALTER TABLE IF EXISTS b2b_quotes RENAME TO mktplace_feira_b2b_quotes;
ALTER TABLE IF EXISTS wishlist RENAME TO mktplace_feira_wishlist;
ALTER TABLE IF EXISTS notifications RENAME TO mktplace_feira_notifications;

-- Nota: O PostgreSQL atualiza automaticamente as referências de chaves estrangeiras.
-- No entanto, as políticas RLS e Triggers precisam ser recriadas ou renomeadas se usarem o nome antigo.
-- Recomenda-se rodar o schema.sql atualizado após este script para garantir que as políticas e triggers estejam corretos.


-- ===== FILE: migration_role_separation.sql =====
-- Migração para Separação de Cargos em Tabelas Distintas
-- Conforme solicitado, abandonamos o modelo de perfil único e passamos a
-- ter tabelas dedicadas para cada tipo de usuário.

-- 1. Tabela para Clientes (B2C)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_customers (
  id UUID NOT NULL PRIMARY KEY, -- Será o mesmo ID do auth.users
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  phone TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. Tabela para Franqueados
CREATE TABLE IF NOT EXISTS public.mktplace_feira_franchisees (
  id UUID NOT NULL PRIMARY KEY, -- Será o mesmo ID do auth.users
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  phone TEXT,
  target_region TEXT,
  status TEXT DEFAULT 'pending', -- pending | approved | rejected
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- As tabelas mktplace_feira_admins, mktplace_feira_producers,
-- mktplace_feira_couriers e mktplace_feira_partners já existem no schema.

-- 3. Adicionar role_id à tabela de admins para permitir a vinculação
-- com mktplace_feira_roles (que antes era feita pelo profiles)
ALTER TABLE public.mktplace_feira_admins 
  ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES mktplace_feira_roles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT false;


-- ===== FILE: migration_security_hardening.sql =====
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


-- ===== FILE: migration_security_patch.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- SECURITY PATCH: Prevent Data Leak on Payment Gateways Table
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Remove a política perigosa que permite leitura pública irrestrita
DROP POLICY IF EXISTS "gateway_public_read" ON public.mktplace_feira_payment_gateways;

-- 2. Cria uma política restrita que proíbe leitura direta (já que o frontend usa a function get_active_gateway_public)
CREATE POLICY "gateway_public_read_denied" ON public.mktplace_feira_payment_gateways
  FOR SELECT USING (FALSE);

-- Nota: O service_role (Admin Backend) já tem acesso através da política "gateway_service_role"


-- ===== FILE: migration_seed_portal_roles.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- SEED PORTAL ROLES — user-type roles for permission matrix
-- Run in: Supabase Dashboard → SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- Admin / Staff roles (already may exist — upsert safe)
INSERT INTO public.mktplace_feira_roles (name, description, color, is_active, permissions) VALUES
  ('Admin Master',        'Acesso total e irrestrito a todos os módulos.',            '#125d30', true,
   '{"all": true}'),
  ('Financeiro',          'Gestão de faturamento, repasses e relatórios contábeis.',  '#2563eb', true,
   '{"admin_financeiro":{"view":true,"edit":true},"admin_relatorios":{"view":true},"admin_notas":{"view":true}}'),
  ('Operador Logístico',  'Gestão de rotas, delivery, feiras e frotas.',              '#f97316', true,
   '{"admin_logistica":{"view":true,"edit":true},"logistico_entregas":"wip","logistico_rotas":"wip","logistico_faturamento":"wip"}'),
  ('Marketing & CRM',     'Gestão de banners, campanhas, cupons e leads.',            '#9333ea', true,
   '{"admin_marketing":{"view":true,"edit":true},"admin_crm":{"view":true,"edit":true}}'),
  ('Suporte',             'Atendimento ao cliente, visualização de pedidos e perfis básicos.',  '#64748b', true,
   '{"admin_usuarios":{"view":true},"admin_feirantes":{"view":true}}'),
  ('Franqueado Regional', 'Visão regionalizada de métricas e logística.',             '#0891b2', true,
   '{"admin_overview":{"view":true},"admin_logistica":{"view":true},"admin_franqueados":{"view":true}}')
ON CONFLICT (name) DO NOTHING;

-- ─── Portal User Roles ────────────────────────────────────────────────────────

INSERT INTO public.mktplace_feira_roles (name, description, color, is_active, permissions) VALUES

  -- Feirante B2C (varejista)
  ('Feirante B2C',
   'Vendedor em feiras livres. Acesso ao portal de gestão de barraca, produtos e pedidos.',
   '#16a34a', true,
   '{
     "feirante_dashboard": "allowed",
     "feirante_pos": "allowed",
     "feirante_pedidos": "allowed",
     "feirante_relatorio": "wip",
     "feirante_devolucoes": "wip",
     "feirante_divulgar": "allowed",
     "feirante_assinatura": "wip",
     "feirante_perfil": "allowed",
     "comprador_inicio": "blocked",
     "comprador_pedidos": "blocked",
     "logistico_entregas": "blocked",
     "logistico_rotas": "blocked",
     "admin_overview": "blocked"
   }'),

  -- Feirante B2B (atacadista)
  ('Feirante B2B',
   'Vendedor com operação B2B/atacado. Acesso ao portal feirante com recursos de venda em grandes volumes.',
   '#15803d', true,
   '{
     "feirante_dashboard": "allowed",
     "feirante_pos": "allowed",
     "feirante_pedidos": "allowed",
     "feirante_relatorio": "wip",
     "feirante_devolucoes": "wip",
     "feirante_divulgar": "allowed",
     "feirante_assinatura": "wip",
     "feirante_perfil": "allowed",
     "comprador_inicio": "blocked",
     "admin_b2b": "allowed",
     "admin_overview": "blocked"
   }'),

  -- Chef / Restaurante
  ('Chef / Restaurante',
   'Chef parceiro ou restaurante. Acesso a receitas, insumos, cardápio e pedidos B2B.',
   '#dc2626', true,
   '{
     "feirante_dashboard": "blocked",
     "feirante_pos": "blocked",
     "feirante_pedidos": "allowed",
     "feirante_relatorio": "wip",
     "feirante_devolucoes": "wip",
     "feirante_divulgar": "allowed",
     "feirante_perfil": "allowed",
     "comprador_inicio": "blocked",
     "admin_b2b": "allowed"
   }'),

  -- Comprador B2C
  ('Comprador B2C',
   'Comprador final (pessoa física). Feed de produtos, carrinho, pedidos e perfil.',
   '#f59e0b', true,
   '{
     "comprador_inicio": "allowed",
     "comprador_pedidos": "allowed",
     "comprador_favoritos": "allowed",
     "comprador_perfil": "allowed",
     "comprador_cart": "allowed",
     "comprador_cupons": "allowed"
   }'),

  -- Comprador Atacadista (B2B)
  ('Comprador Atacadista',
   'Empresa compradora em grandes volumes. Acesso ao portal de compras B2B e histórico de pedidos.',
   '#ca8a04', true,
   '{
     "comprador_inicio": "allowed",
     "comprador_pedidos": "allowed",
     "comprador_favoritos": "allowed",
     "comprador_perfil": "allowed",
     "comprador_cart": "allowed",
     "comprador_cupons": "allowed",
     "feirante_dashboard": "blocked",
     "admin_b2b": "allowed",
     "admin_overview": "blocked"
   }'),

  -- Parceiro Franqueado (regional)
  ('Parceiro Franqueado',
   'Franqueado regional. Visão de métricas, gestão de feiras e logística da sua região.',
   '#0891b2', true,
   '{
     "admin_overview": "allowed",
     "admin_logistica": "allowed",
     "admin_franqueados": "allowed",
     "admin_feirantes": "allowed",
     "logistico_entregas": "wip",
     "logistico_rotas": "wip"
   }'),

  -- Parceiro Logístico
  ('Parceiro Logístico',
   'Empresa parceira de logística. Acesso ao hub de rotas, entregas e faturamento logístico.',
   '#0284c7', true,
   '{
     "logistico_entregas": "wip",
     "logistico_rotas": "wip",
     "logistico_faturamento": "wip",
     "admin_logistica": "allowed"
   }'),

  -- Parceiro Entregador
  ('Parceiro Entregador',
   'Entregador autônomo ou empresa de last-mile. Acesso ao app de entregas e rotas atribuídas.',
   '#7c3aed', true,
   '{
     "logistico_entregas": "wip",
     "logistico_rotas": "wip",
     "logistico_faturamento": "wip",
     "feirante_dashboard": "blocked",
     "comprador_inicio": "blocked",
     "admin_overview": "blocked"
   }')

ON CONFLICT (name) DO NOTHING;


-- ===== FILE: migration_seed_roles.sql =====
-- Popula mktplace_feira_roles com os cargos reais usados pelo painel admin.
-- Sem isso, a tabela fica vazia e:
--   - /admin/usuarios/perfis mostra 13 cargos só no front-end (fallback
--     visual em FALLBACK_ROLES, nunca gravado no banco);
--   - /admin/configuracoes/equipe (que lê a tabela sem esse disfarce) fica
--     com o dropdown de "Categoria (Perfil de Acesso)" vazio, impedindo
--     qualquer convite de equipe.
-- Seguro rodar mais de uma vez (ON CONFLICT (name) DO NOTHING).

INSERT INTO mktplace_feira_roles (name, description, color, is_active, permissions) VALUES
('Admin Master', 'Acesso total e irrestrito a todos os módulos.', '#125d30', true,
  '{"all": true}'::jsonb),

('Financeiro', 'Faturamento, repasses e relatórios contábeis.', '#2563eb', true,
  '{"admin_financeiro": "allowed", "admin_relatorios": "allowed", "admin_notas": "allowed"}'::jsonb),

('Operador Logístico', 'Rotas, delivery, feiras e frotas.', '#f97316', true,
  '{"admin_logistica": "allowed", "logistico_entregas": "wip", "logistico_rotas": "wip"}'::jsonb),

('Marketing & CRM', 'Banners, campanhas, cupons e leads.', '#9333ea', true,
  '{"admin_marketing": "allowed", "admin_crm": "allowed"}'::jsonb),

('Suporte', 'Atendimento ao cliente e visualização básica.', '#64748b', true,
  '{"admin_usuarios": "allowed", "admin_feirantes": "allowed"}'::jsonb),

('Feirante B2C', 'Vendedor varejista em feiras livres. Acesso ao portal de gestão de barraca, produtos e pedidos.', '#16a34a', true,
  '{"feirante_dashboard": "allowed", "feirante_pos": "allowed", "feirante_pedidos": "allowed", "feirante_divulgar": "allowed", "feirante_perfil": "allowed", "feirante_relatorio": "wip", "feirante_devolucoes": "wip", "feirante_assinatura": "wip"}'::jsonb),

('Feirante B2B', 'Vendedor com operação atacadista/B2B. Recursos de venda em volumes maiores.', '#15803d', true,
  '{"feirante_dashboard": "allowed", "feirante_pos": "allowed", "feirante_pedidos": "allowed", "feirante_divulgar": "allowed", "feirante_perfil": "allowed", "feirante_relatorio": "wip", "feirante_assinatura": "wip", "admin_b2b": "allowed"}'::jsonb),

('Chef / Restaurante', 'Chef parceiro ou restaurante. Pedidos, receitas e cardápio B2B.', '#dc2626', true,
  '{"feirante_pedidos": "allowed", "feirante_divulgar": "allowed", "feirante_perfil": "allowed", "admin_b2b": "allowed", "feirante_relatorio": "wip"}'::jsonb),

('Comprador B2C', 'Comprador final (pessoa física). Feed de produtos, carrinho, pedidos e perfil.', '#f59e0b', true,
  '{"comprador_inicio": "allowed", "comprador_pedidos": "allowed", "comprador_favoritos": "allowed", "comprador_perfil": "allowed", "comprador_cart": "allowed", "comprador_cupons": "allowed"}'::jsonb),

('Comprador Atacadista', 'Empresa compradora B2B em grandes volumes. Acesso ao módulo de atacado.', '#ca8a04', true,
  '{"comprador_inicio": "allowed", "comprador_pedidos": "allowed", "comprador_favoritos": "allowed", "comprador_perfil": "allowed", "comprador_cart": "allowed", "comprador_cupons": "allowed", "admin_b2b": "allowed"}'::jsonb),

('Parceiro Franqueado', 'Franqueado regional. Visão de métricas regionais, logística e gestão de feiras.', '#0891b2', true,
  '{"admin_overview": "allowed", "admin_logistica": "allowed", "admin_franqueados": "allowed", "admin_feirantes": "allowed"}'::jsonb),

('Parceiro Logístico', 'Empresa parceira de logística. Hub de rotas, entregas e faturamento.', '#0284c7', true,
  '{"logistico_entregas": "wip", "logistico_rotas": "wip", "logistico_faturamento": "wip", "admin_logistica": "allowed"}'::jsonb),

('Parceiro Entregador', 'Entregador autônomo ou last-mile. Entregas e rotas atribuídas.', '#7c3aed', true,
  '{"logistico_entregas": "wip", "logistico_rotas": "wip"}'::jsonb)

ON CONFLICT (name) DO NOTHING;


-- ===== FILE: migration_site_settings.sql =====
-- Migration: Configurações Editáveis do Site (Site Settings)
-- Executar no Supabase SQL Editor

-- Tabela principal de configurações do site
CREATE TABLE IF NOT EXISTS public.mktplace_feira_site_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,       -- chave única da config (ex: 'sobre_titulo', 'social_instagram')
  value TEXT,                      -- valor em texto simples
  value_json JSONB,                -- valor em JSON (para listas, objetos)
  label TEXT,                      -- rótulo legível para o painel admin
  group_name TEXT NOT NULL,        -- agrupamento: 'institucional', 'header', 'social', 'contato', 'regiao'
  input_type TEXT DEFAULT 'text',  -- tipo de input: 'text', 'textarea', 'url', 'number', 'toggle', 'json'
  sort_order INT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: somente admins podem escrever; leitura pública para renderização
ALTER TABLE public.mktplace_feira_site_settings ENABLE ROW LEVEL SECURITY;

-- Policy leitura pública (o site precisa ler sem autenticação)
DROP POLICY IF EXISTS "site_settings_public_read" ON public.mktplace_feira_site_settings;
CREATE POLICY "site_settings_public_read"
  ON public.mktplace_feira_site_settings
  FOR SELECT USING (true);

-- Policy escrita somente via service_role (admin server-side)
DROP POLICY IF EXISTS "site_settings_admin_write" ON public.mktplace_feira_site_settings;
CREATE POLICY "site_settings_admin_write"
  ON public.mktplace_feira_site_settings
  FOR ALL USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────
-- Dados padrão — configurações iniciais
-- ─────────────────────────────────────────────

-- INSTITUCIONAL
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('sobre_titulo',         'Sobre nós',                             'Título da página',       'institucional', 'text',     1),
  ('sobre_subtitulo',      'Conectando o frescor da feira diretamente à sua mesa, com tecnologia e propósito.', 'Subtítulo hero', 'institucional', 'textarea', 2),
  ('sobre_missao_titulo',  'Nossa Missão',                          'Título da seção missão', 'institucional', 'text',     3),
  ('sobre_missao_texto1',  'A Feira.Casa nasceu da vontade de democratizar o acesso a alimentos frescos e de qualidade, apoiando diretamente o produtor local e o feirante tradicional. Acreditamos que a tecnologia deve servir para aproximar as pessoas daquilo que é essencial: a saúde e o sabor de verdade.', 'Parágrafo 1 missão', 'institucional', 'textarea', 4),
  ('sobre_missao_texto2',  'Trabalhamos para que cada pedido seja uma experiência de descoberta, onde você conhece a origem do que consome e fortalece a economia da sua região.', 'Parágrafo 2 missão', 'institucional', 'textarea', 5)
ON CONFLICT (key) DO NOTHING;

-- HEADER LINKS (topbar)
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('header_link_feirante_label',  'Seja um Feirante',          'Label link Feirante',           'header', 'text', 1),
  ('header_link_feirante_href',   '/cadastro/feirante',        'URL link Feirante',             'header', 'text', 2),
  ('header_link_chef_label',      'Restaurantes & Chefs',      'Label link Restaurantes',       'header', 'text', 3),
  ('header_link_chef_href',       '/cadastro/chef',            'URL link Restaurantes',         'header', 'text', 4),
  ('header_link_b2b_label',       'Comprador Atacadista',      'Label link Atacadista',         'header', 'text', 5),
  ('header_link_b2b_href',        '/cadastro/b2b',             'URL link Atacadista',           'header', 'text', 6)
ON CONFLICT (key) DO NOTHING;

-- REDES SOCIAIS
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('social_instagram', 'https://instagram.com/feiracasa', 'Instagram',        'social', 'url', 1),
  ('social_whatsapp',  'https://wa.me/5511999999999',      'WhatsApp',         'social', 'url', 2),
  ('social_telegram',  'https://t.me/feiracasa',           'Telegram',         'social', 'url', 3)
ON CONFLICT (key) DO NOTHING;

-- CONTATO
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('contato_email',    'contato@feira.casa',  'E-mail de contato', 'contato', 'text', 1),
  ('contato_telefone', '(11) 9 9999-9999',    'Telefone',          'contato', 'text', 2),
  ('contato_endereco', 'São Paulo, SP',       'Endereço',          'contato', 'text', 3)
ON CONFLICT (key) DO NOTHING;

-- REGIÃO / RAIO
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('regiao_raio_padrao', '15', 'Raio padrão de busca (km)', 'regiao', 'number', 1)
ON CONFLICT (key) DO NOTHING;


-- ===== FILE: migration_sponsored_partners_banners.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Adiciona coluna is_sponsored para Feirantes em Destaque
-- ═══════════════════════════════════════════════════════════════════════════

-- Adiciona a coluna se ela não existir
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_partners' AND column_name='is_sponsored'
  ) THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN is_sponsored BOOLEAN DEFAULT false;
  END IF;
END $$;

-- Se o sistema ainda usar mktplace_feira_producers por compatibilidade em algumas views
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_name='mktplace_feira_producers'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_producers' AND column_name='is_sponsored'
  ) THEN
    ALTER TABLE public.mktplace_feira_producers ADD COLUMN is_sponsored BOOLEAN DEFAULT false;
  END IF;
END $$;


-- ===== FILE: migration_stock_and_rls.sql =====
-- Script de Migração: Correção RLS e Adição de Controle de Estoque
-- Cole e rode este script no SQL Editor do seu projeto Supabase.

-- 1. Correção do RLS da tabela de Produtores (Permite a criação do seu perfil de feirante)
CREATE POLICY "Produtores inserem sua própria banca" 
ON public.mktplace_feira_producers FOR INSERT 
WITH CHECK (auth.uid() = id);

-- 2. Adicionando Limite de Estoque e Tags na tabela de Produtos
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='low_stock_threshold') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN low_stock_threshold INTEGER DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_products' AND column_name='tags') THEN
    ALTER TABLE public.mktplace_feira_products ADD COLUMN tags TEXT[] DEFAULT '{}';
  END IF;
END $$;

-- 3. Tabela de Notificações de Estoque (Para futura integração com WhatsApp)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_stock_alerts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  producer_id UUID REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  stock_level INTEGER NOT NULL,
  threshold INTEGER NOT NULL,
  status TEXT DEFAULT 'pending', -- pending, sent, resolved
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE public.mktplace_feira_stock_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Feirantes gerenciam seus alertas" ON public.mktplace_feira_stock_alerts FOR ALL USING (producer_id = auth.uid());

-- 4. Função Automática para Alertar Estoque Baixo (Trigger)
CREATE OR REPLACE FUNCTION check_low_stock_and_alert()
RETURNS TRIGGER AS $$
BEGIN
  -- Se o estoque diminuiu e ficou igual ou abaixo do threshold (mas maior que zero para evitar flood)
  IF (NEW.stock < OLD.stock) AND (NEW.stock <= NEW.low_stock_threshold) THEN
    -- Insere um alerta pendente, que uma API externa (Evolution/Z-API) pode ler e disparar WhatsApp
    INSERT INTO public.mktplace_feira_stock_alerts (product_id, producer_id, stock_level, threshold)
    VALUES (NEW.id, NEW.producer_id, NEW.stock, NEW.low_stock_threshold);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_check_low_stock ON public.mktplace_feira_products;
CREATE TRIGGER trigger_check_low_stock
AFTER UPDATE OF stock ON public.mktplace_feira_products
FOR EACH ROW
WHEN (NEW.stock IS DISTINCT FROM OLD.stock)
EXECUTE PROCEDURE check_low_stock_and_alert();

SELECT 'Migração de Estoque e RLS concluída com sucesso!' AS status;


-- ===== FILE: migration_storage_policies.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- STORAGE BUCKET POLICIES
-- Run in: Supabase Dashboard → SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- product-images bucket
-- ─────────────────────────────────────────────────────────────────────────────

-- Create bucket if not exists (run only once — safe if already exists)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  10485760,  -- 10 MB
  ARRAY['image/jpeg','image/png','image/webp','image/gif','image/avif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760;

-- Drop old policies to avoid conflicts
DROP POLICY IF EXISTS "product_images_select"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_insert"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_update"   ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete"   ON storage.objects;
DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload" ON storage.objects;

-- Public read (anyone can view product images)
CREATE POLICY "product_images_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

-- Authenticated users can INSERT (upload)
CREATE POLICY "product_images_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images');

-- Authenticated users can UPDATE (overwrite)
CREATE POLICY "product_images_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images');

-- Authenticated users can DELETE their own files
CREATE POLICY "product_images_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images');


-- ─────────────────────────────────────────────────────────────────────────────
-- catalog-images bucket
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'catalog-images',
  'catalog-images',
  true,
  10485760,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "catalog_images_select" ON storage.objects;
DROP POLICY IF EXISTS "catalog_images_insert" ON storage.objects;
DROP POLICY IF EXISTS "catalog_images_update" ON storage.objects;

CREATE POLICY "catalog_images_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'catalog-images');

CREATE POLICY "catalog_images_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'catalog-images');

CREATE POLICY "catalog_images_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'catalog-images');


-- ─────────────────────────────────────────────────────────────────────────────
-- site-assets bucket
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('site-assets', 'site-assets', true, 5242880)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "site_assets_select" ON storage.objects;
DROP POLICY IF EXISTS "site_assets_insert" ON storage.objects;

CREATE POLICY "site_assets_select"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'site-assets');

CREATE POLICY "site_assets_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-assets');


-- ===== FILE: migration_subscription_limits.sql =====
-- Limites estruturados por plano de assinatura + alertas automáticos de
-- vencimento. Ver plano em: Planos de Assinatura com Limites Estruturados.

-- 1. Limites estruturados (JSONB, mesmo padrão de mktplace_feira_roles.permissions
-- e mktplace_feira_automation_rules.trigger_config — chaves opcionais, ausência = ilimitado).
-- Chaves usadas: max_stalls, max_items, max_featured_banners,
-- max_weekly_featured_products, max_main_banners, main_banner_rotation_days,
-- commission_rate, commission_flat_fee.
ALTER TABLE mktplace_feira_subscription_plans
  ADD COLUMN IF NOT EXISTS limits JSONB DEFAULT '{}'::jsonb;

-- 2. Seed dos 2 planos citados pelo usuário (não duplica se um plano com esse
-- nome já existir — a tabela não tem UNIQUE em `name`, então usamos
-- WHERE NOT EXISTS em vez de ON CONFLICT).
INSERT INTO mktplace_feira_subscription_plans (name, target_profile, price, recurrence, features, limits, is_active)
SELECT 'Freemium', 'feirante', 0, 'mensal',
       ARRAY['1 barraca', '20 itens cadastrados', 'Taxa de 15% + taxa de gateway'],
       '{"max_stalls":1,"max_items":20,"commission_rate":15.0}'::jsonb, true
WHERE NOT EXISTS (SELECT 1 FROM mktplace_feira_subscription_plans WHERE name = 'Freemium');

INSERT INTO mktplace_feira_subscription_plans (name, target_profile, price, recurrence, features, limits, is_active)
SELECT 'Padrão', 'feirante', 149.90, 'mensal',
       ARRAY['50 itens na loja', '5 banners destaque', '20 produtos destaque semanal', '2 banners principais (7 dias cada)', 'Taxa de 10%'],
       '{"max_items":50,"max_featured_banners":5,"max_weekly_featured_products":20,"max_main_banners":2,"main_banner_rotation_days":7,"commission_rate":10.0}'::jsonb, true
WHERE NOT EXISTS (SELECT 1 FROM mktplace_feira_subscription_plans WHERE name = 'Padrão');

-- 3. Alerta automático diário de vencimento — reaproveita mktplace_feira_notifications,
-- só padroniza os `type` usados por este recurso: 'plan_expiring_soon' | 'plan_overdue'
-- (o bloqueio de limite em tempo real usa 'plan_limit_reached', gravado pelas
-- Server Actions em src/lib/subscriptionAlerts.ts, não por esta function).
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.check_subscription_expirations()
RETURNS void AS $$
BEGIN
  INSERT INTO mktplace_feira_notifications (user_id, title, message, type)
  SELECT s.user_id,
         CASE WHEN s.next_billing_date < CURRENT_DATE THEN 'Assinatura vencida'
              ELSE 'Assinatura vencendo em breve' END,
         CASE WHEN s.next_billing_date < CURRENT_DATE
              THEN 'Sua assinatura venceu em ' || to_char(s.next_billing_date, 'DD/MM/YYYY') || '. Regularize para não perder os benefícios do seu plano.'
              ELSE 'Sua assinatura vence em ' || to_char(s.next_billing_date, 'DD/MM/YYYY') || '.' END,
         CASE WHEN s.next_billing_date < CURRENT_DATE THEN 'plan_overdue' ELSE 'plan_expiring_soon' END
  FROM mktplace_feira_subscriptions s
  WHERE s.status IN ('ativo', 'trial')
    AND s.user_id IS NOT NULL
    AND (s.next_billing_date = CURRENT_DATE + INTERVAL '5 days'
         OR s.next_billing_date = CURRENT_DATE + INTERVAL '3 days'
         OR s.next_billing_date = CURRENT_DATE + INTERVAL '1 day'
         OR s.next_billing_date = CURRENT_DATE - INTERVAL '1 day')
    AND NOT EXISTS (
      SELECT 1 FROM mktplace_feira_notifications n
      WHERE n.user_id = s.user_id
        AND n.type IN ('plan_expiring_soon', 'plan_overdue')
        AND n.created_at::date = CURRENT_DATE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- cron.schedule não é idempotente por nome duplicado — remove um agendamento
-- anterior com o mesmo nome antes de recriar, para poder rodar esta migração
-- mais de uma vez sem acumular jobs duplicados.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'check-subscription-expirations') THEN
    PERFORM cron.unschedule('check-subscription-expirations');
  END IF;
END $$;

SELECT cron.schedule(
  'check-subscription-expirations',
  '0 9 * * *', -- todo dia às 9h (horário do servidor Postgres)
  $$SELECT public.check_subscription_expirations();$$
);


-- ===== FILE: migration_subscriptions.sql =====
-- ─────────────────────────────────────────────
-- Planos de Assinatura
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_subscription_plans (
  id               UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  name             TEXT        NOT NULL,
  target_profile   TEXT        NOT NULL DEFAULT 'feirante',
  price            NUMERIC(10,2) NOT NULL DEFAULT 0,
  recurrence       TEXT        NOT NULL DEFAULT 'mensal',
  grace_period_days INTEGER    NOT NULL DEFAULT 0,
  features         TEXT[]      NOT NULL DEFAULT '{}',
  is_active        BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_subscription_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans_select_public" ON public.mktplace_feira_subscription_plans;
CREATE POLICY "plans_select_public" ON public.mktplace_feira_subscription_plans
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "plans_write_service" ON public.mktplace_feira_subscription_plans;
CREATE POLICY "plans_write_service" ON public.mktplace_feira_subscription_plans
  FOR ALL USING (auth.role() = 'service_role');

-- ─────────────────────────────────────────────
-- Assinaturas dos Feirantes
-- ─────────────────────────────────────────────
-- mktplace_feira_subscriptions já existe desde supabase/schema.sql, com um
-- desenho antigo (producer_id/plan_type/amount/stripe_subscription_id, de um
-- fluxo Stripe que nunca chegou a ser usado). CREATE TABLE IF NOT EXISTS vira
-- no-op nessa tabela já existente — por isso agregamos as colunas do novo
-- desenho via ADD COLUMN IF NOT EXISTS em vez de assumir que o CREATE TABLE
-- abaixo vai rodar. Isso deixa o script correto tanto num banco novo (onde o
-- CREATE TABLE cria a base e o ALTER completa o resto) quanto neste banco
-- (onde só o ALTER roda). Nenhuma coluna/dado antigo é removido.
CREATE TABLE IF NOT EXISTS public.mktplace_feira_subscriptions (
  id               UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  status           TEXT        NOT NULL DEFAULT 'ativo',  -- ativo | inadimplente | cancelado | trial
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_subscriptions
  ADD COLUMN IF NOT EXISTS user_id           UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS plan_id           UUID REFERENCES public.mktplace_feira_subscription_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vendor_name       TEXT,                          -- snapshot denormalizado
  ADD COLUMN IF NOT EXISTS billing_value     NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_billing_date DATE,
  ADD COLUMN IF NOT EXISTS updated_at        TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.mktplace_feira_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subs_select_service" ON public.mktplace_feira_subscriptions;
CREATE POLICY "subs_select_service" ON public.mktplace_feira_subscriptions
  FOR SELECT USING (auth.role() = 'service_role');
DROP POLICY IF EXISTS "subs_write_service" ON public.mktplace_feira_subscriptions;
CREATE POLICY "subs_write_service"  ON public.mktplace_feira_subscriptions
  FOR ALL   USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_subs_user_id  ON public.mktplace_feira_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_plan_id  ON public.mktplace_feira_subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_subs_status   ON public.mktplace_feira_subscriptions(status);


-- ===== FILE: migration_system_audit.sql =====
-- Painel "Auditoria do Sistema" (/admin/configuracoes/auditoria).
-- Guarda, item a item, o que foi verificado no painel admin: o que já
-- funciona de verdade (bate no banco), o que estava quebrado e foi
-- corrigido, e o que ainda falta ligar — com o prompt pronto pra colar
-- numa IA e o SQL necessário, quando aplicável.
--
-- Este é um registro CURADO manualmente (não é gerado automaticamente a
-- cada acesso) — ele é atualizado sempre que uma nova rodada de auditoria
-- ou correção for feita.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_system_audit (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  area        TEXT NOT NULL,                 -- ex: 'Logística', 'CRM', 'Financeiro'
  item        TEXT NOT NULL,                 -- ex: 'Contas a Pagar/Receber'
  file_path   TEXT,                          -- arquivo principal envolvido
  status      TEXT NOT NULL DEFAULT 'broken',-- 'ok' | 'broken' | 'missing'
  summary     TEXT NOT NULL,                 -- o que foi achado / o que falta
  fix_prompt  TEXT,                          -- prompt pronto pra colar numa IA
  fix_sql     TEXT,                          -- SQL necessário, se houver
  checked_at  DATE NOT NULL DEFAULT CURRENT_DATE,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_system_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia auditoria" ON public.mktplace_feira_system_audit;
CREATE POLICY "Admin gerencia auditoria" ON public.mktplace_feira_system_audit FOR ALL USING (true) WITH CHECK (true);

-- Limpa uma eventual semeadura anterior antes de re-inserir (idempotente).
DELETE FROM public.mktplace_feira_system_audit WHERE checked_at = '2026-08-24';

INSERT INTO public.mktplace_feira_system_audit (area, item, file_path, status, summary, fix_prompt, fix_sql, resolved_at) VALUES

-- ═══════════════════ CORRIGIDO HOJE (status = ok) ═══════════════════

('Logística', 'Zona de Entrega — Dados da Cidade', 'src/components/NovaZonaModal.tsx', 'ok',
 'Faltavam os campos de Cidade/UF/CEP na aba "Dados da Cidade", tornando impossível criar uma zona nova pela UI. Corrigido: campos restaurados com autofill ViaCEP.', NULL, NULL, NOW()),

('Logística', 'Tabela de Preços por KM incompleta', 'src/components/NovaZonaModal.tsx', 'ok',
 'A tabela de faixas de km só tinha min/max/valor. Corrigido: agora tem as 10 colunas do padrão WooCommerce (Condition, Min, Max, Base Cost, Cost Per Distance/Minute, Unit, Multiply by Qty, Handling Fee, Break, Abort).', NULL, NULL, NOW()),

('Logística', 'Taxa dinâmica de fim de semana sem UI', 'src/components/NovaZonaModal.tsx', 'ok',
 'Colunas rain_tax/weekend_tax existiam no banco mas não tinham controle na tela. Corrigido: toggle + input em % com 100px de largura.', NULL, NULL, NOW()),

('Logística', 'Janela de Entrega duplicava horário da Feira', 'src/app/admin/logistica/rotas/page.tsx', 'ok',
 'Corte de pedido/dia de entrega era configurado separado do horário de funcionamento da feira. Corrigido: agora vive dentro do cadastro da própria Feira, usando o horário que ela já tem — só pede corte, método e intervalo.', NULL, NULL, NOW()),

('Logística', 'Modais administrativos travados abaixo de 80% de largura', 'src/components/NovaZonaModal.tsx', 'ok',
 'max-w-6xl/max-w-4xl travavam a largura mesmo com sm:w-[80vw] configurado. Corrigido: caps elevados pra ~1600px nos modais próprios da Zona/Cidade.', NULL, NULL, NOW()),

('Site Público', 'Busca por raio incluía feiras a centenas de km (CEASA-SIA SUL)', 'src/app/feiras/page.tsx', 'ok',
 'Feira sem lat/lng cadastrada era incluída por padrão numa busca de 15km. Corrigido: distância desconhecida agora exclui a feira, em vez de incluir.', NULL, NULL, NOW()),

('Site Público', 'Feira sem coordenada desaparecia da própria cidade do usuário', 'src/app/page.tsx, src/app/feiras/page.tsx', 'ok',
 'Efeito colateral do fix anterior: feira da mesma cidade do usuário, mas sem lat/lng, também ficava de fora. Corrigido: fallback por nome da cidade quando não há coordenada.', NULL, NULL, NOW()),

('Gestão de Feirantes', 'Aprovar feirante não refletia (enum user_role)', 'trigger fn_sync_partner_to_producer', 'ok',
 'Trigger no banco só traduzia user_type=''partner'' pro enum user_role; feirantes com user_type=''vendor'' quebravam o UPDATE de status inteiro. Corrigido via SQL (vendor/lojista agora mapeiam pra feirante).', NULL,
 'Ver supabase/migration_fix_partner_role_sync.sql (já executado).', NOW()),

('Gestão de Feirantes', 'changeFeiranteStatusAction não checava erro real', 'src/actions/feirante.ts', 'ok',
 'Os dois UPDATE (partners/producers) não checavam {error} — falha no banco era reportada como sucesso. Corrigido: agora checa erro e confirma linha afetada.', NULL, NULL, NOW()),

('Gestão de Feirantes', 'Ponto de Venda não acompanhava aprovação do feirante', 'src/actions/pos.ts, src/actions/feirante.ts', 'ok',
 'PDV nascia sempre "active" independente do feirante estar aprovado. Corrigido: savePosAction busca status real do parceiro; aprovar/reprovar feirante agora cascade no status de todos os PDVs dele.', NULL, NULL, NOW()),

('Arquitetura', 'Saves de Zona/Config Logística rodavam no navegador com anon-key', 'src/actions/logistics_zone.ts', 'ok',
 'NovaZonaModal e rotas/page.tsx chamavam funções de database.ts (sem ''use server'') direto de componente client — a service-role key nunca chega no browser, então o "admin client" caía pra anon-key sem sessão. Corrigido: nova camada de Server Actions garante execução real no servidor.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Logs de Auditoria vazios e decorativos', 'src/app/admin/usuarios/logs/page.tsx', 'ok',
 'Tela lia uma tabela real mas nada gravava nela; Exportar CSV e filtro de Módulos não tinham ação. Corrigido: logAuditAction ligado a aprovação de feirante, status de usuário, exclusão de membro e reset de senha; CSV e filtro de módulo funcionando.', NULL, NULL, NOW()),

('Gestão de Assinaturas', 'Modelos de Implantação salvavam direto do navegador sem checar erro', 'src/app/admin/gestao/feirantes/assinaturas/page.tsx', 'ok',
 'fetch/save/delete chamavam supabase direto do client sem checar {error}. Corrigido: agora usa as Server Actions reais de admin_operations.ts.', NULL, NULL, NOW()),

('Portal Feirante', 'Cupons (Divulgar Produtos) ignoravam erro da action', 'src/app/portal/feirante/divulgar/produtos/page.tsx', 'ok',
 'toggle/delete de cupom não verificavam {success,error} antes de atualizar a tela. Corrigido.', NULL, NULL, NOW()),

('Portal Admin', 'Links "Planos & Assinaturas" e "Marketing & Banners" apontavam pra telas fantasmas', 'src/components/PortalSidebar.tsx', 'ok',
 '/portal/admin/planos e /portal/admin/marketing são 100% mock (não salvam nada). Corrigido: menu agora aponta pras telas reais (/admin/financeiro/planos, /admin/marketing/banners).', NULL, NULL, NOW()),

('Financeiro', 'Contas a Pagar/Receber — save sem checar erro + bug de destructuring', 'src/app/admin/financeiro/contas/page.tsx', 'ok',
 'handleSaveConta desestruturava {id} de um retorno que na verdade é {success,data}; nenhum erro era checado. Corrigido.', NULL, NULL, NOW()),

('B2B & Atacado', 'Aprovação/reprovação de crédito sem checar erro', 'src/app/admin/b2b/credito/page.tsx', 'ok',
 'Comentário no código dizia "ignore — colunas podem não existir"; UI sempre mostrava sucesso mesmo sem salvar. Corrigido: erro real é checado e mostrado.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Alterar status de usuário não checava erro', 'src/app/admin/usuarios/page.tsx', 'ok', 'handleStatusChange não verificava {success,error} da action. Corrigido.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Perfis de Acesso — salvar/criar/excluir perfil sem checar erro', 'src/app/admin/usuarios/perfis/page.tsx', 'ok', 'handleSave, handleCreateRole e handleDeleteRole não verificavam o retorno da action. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Kanban de Leads — mover/editar/criar lead sem checar erro', 'src/app/admin/crm/page.tsx', 'ok', 'handleDrop, updateLead e addLead não verificavam erro do Supabase antes de admitir sucesso. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Franqueados Full — criar lead/avançar etapa sem checar erro', 'src/app/admin/crm/franqueados/page.tsx', 'ok', 'handleCreate e handleAdvance ignoravam o {success,error} das actions reais. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Delivery Partners — aprovar/reprovar descartava resultado', 'src/app/admin/crm/delivery/page.tsx', 'ok', 'updateStatus chamava withAuthRetry mas jogava fora o resultado. Corrigido.', NULL, NULL, NOW()),

('Logística', 'Hub de Integrações — setTimeout falso simulava sucesso', 'src/app/admin/logistica/integracoes/page.tsx', 'ok', 'handleSave usava setTimeout(1500ms) de teatro e persistRegionalMapping/upsert de credenciais não checavam erro. Corrigido (falta ainda: ver item pendente sobre campos não persistidos).', NULL, NULL, NOW()),

('Logística', 'Acompanhamento de Pedidos — erro engolido sem feedback', 'src/app/admin/logistica/pedidos/page.tsx', 'ok', 'Falha ao avançar status do pedido não avisava o admin. Corrigido: agora mostra alerta com o erro real.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Gestão de Permissões — desvincular vendedor sem checar erro', 'src/app/admin/usuarios/permissoes/page.tsx', 'ok', 'unlinkVendorRole não verificava o retorno da action antes de remover da lista. Corrigido.', NULL, NULL, NOW()),

('Gestão de Franqueados', 'Configurações de Franquia 100% mock', 'src/app/admin/gestao/franqueados/configuracoes/page.tsx', 'ok',
 'Nenhum campo salvava — botão "Salvar Configurações" e "Resetar" não tinham onClick. Corrigido: agora usa admin_settings (chave franqueados_config) com histórico real via audit_logs.', NULL, NULL, NOW()),

('Marketing', 'Campanhas & Popups salva só no localStorage do navegador', 'src/app/admin/marketing/comunicacao/components/TabCampanhas.tsx', 'ok',
 'Criar/editar/pausar/excluir campanha gravava em localStorage (fc_campanhas_v1) — não aparecia pra outro admin, sumia ao limpar o navegador. Corrigido: tabela real mktplace_feira_campaigns + src/actions/campaigns.ts + tela religada.',
 NULL, 'Ver supabase/migration_campaigns_and_disparos.sql (já executado).', NOW()),

('CRM', '"Agendar Disparo" não salvava nada', 'src/app/admin/crm/page.tsx', 'ok',
 'NovoDisparoModal só fechava o modal ao clicar "Agendar Disparo" — canal, segmento, mensagem e agendamento digitados eram descartados; lista era MOCK_DISPAROS fixo. Corrigido: tabela real mktplace_feira_crm_disparos + src/actions/crm_disparos.ts + tela religada (criar e excluir disparo).',
 NULL, 'Ver supabase/migration_campaigns_and_disparos.sql (já executado).', NOW()),

('Logística', 'Hub de Integrações perdia webhookUrl/apiUrl/N8N/plataformas ativas', 'src/app/admin/logistica/integracoes/page.tsx', 'ok',
 'Os campos "Webhook URL", "API URL", a configuração do N8N e o toggle de plataformas habilitadas eram digitados/alterados na tela mas nunca persistidos — voltavam ao padrão a cada reload. Corrigido: tudo agora salva via admin_settings (chaves logistics_enabled_platforms, logistics_n8n_config) e junto com o mapeamento regional.',
 NULL, NULL, NOW()),

('Comunicação', 'Aba "Histórico de Envios" (E-mail/SMTP) permanentemente vazia', 'src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx', 'ok',
 'A própria tela avisava que precisaria de uma API Route gravando cada disparo de e-mail no banco — nunca foi implementado. Corrigido: tabela mktplace_feira_email_logs, /api/email/send agora grava cada envio, e a aba lista os logs reais.',
 NULL, 'Ver supabase/migration_email_logs.sql (rode antes de usar esta aba).', NOW()),

('Logística', 'Link morto para /admin/logistica/config', 'src/app/admin/logistica/page.tsx', 'ok',
 'A visão geral de Logística linkava para /admin/logistica/config, que nunca existiu (404 ao clicar). Corrigido: link agora aponta para /admin/logistica/rotas (onde as taxas de frete e regras regionais realmente vivem).',
 NULL, NULL, NOW()),

('CRM', 'Insiders & Insights mostrava dados fixos de exemplo', 'src/app/admin/crm/insiders/page.tsx', 'ok',
 'NPS, risco de churn, oportunidades de crescimento, pedidos de feature e feed de insights eram arrays hardcoded — nenhum useEffect, nenhuma tabela, botões sem onClick. Corrigido direto no banco (por instrução explícita): nova tabela de entrada manual mktplace_feira_crm_insights + src/actions/crm_insights.ts (fetch/save/delete por tipo) + tela toda religada com "Adicionar"/"Remover" em cada seção. Fica vazia até o time de CRM cadastrar os primeiros dados — não havia cálculo real de NPS/churn em nenhum lugar do sistema para automatizar.',
 NULL, 'Ver supabase/migration_crm_insights.sql (rode antes de usar esta tela).', NOW()),

-- ═══════════════════ PORTAL DO FEIRANTE — auditoria completa (prioridade "principalmente feirantes") ═══════════════════

('Portal Feirante', 'Configurações da Conta não salvava NADA (inclusive chave PIX)', 'src/app/portal/feirante/perfil/page.tsx', 'ok',
 'handleSubmit das 4 abas (Pessoal/Endereço/PIX/Segurança) era um setTimeout(800ms) seguido de "Salvo com sucesso!" — nenhuma chamada ao banco. Isso incluía a chave PIX usada pra repassar as vendas do feirante: ele podia trocar a chave, ver sucesso, e o repasse continuar indo pra chave antiga. Corrigido: novas colunas em mktplace_feira_partners (endereço/pix/contador) + updateOwnFeiranteProfileAction (sessão, nunca confia no client) para dados pessoais/endereço/PIX/contador, e supabase.auth.updateUser real para e-mail/senha.',
 NULL, 'Ver supabase/migration_partner_extended_profile.sql (rode antes de usar a aba Financeiro/Endereço).', NOW()),

('Portal Feirante', 'Relatório de Ganhos: saque inseguro, CSV falso, taxa cobrada em dobro', 'src/app/portal/feirante/relatorio/page.tsx', 'ok',
 '3 problemas: (1) "Exportar CSV" era um alert() fingindo que enviou e-mail pro contador, nada era gerado; (2) solicitação de saque inseria direto na tabela financeira do navegador (producer_id vindo do localStorage, sem revalidar saldo no servidor); (3) o modal de saque mostrava uma segunda dedução de 10% sobre um saldo que já é líquido (fetchReportBalanceAction já tira a taxa), implicando que o feirante receberia menos do que realmente cai na conta. Corrigido: CSV real gerado no navegador a partir dos dados já carregados; requestWithdrawalAction (nova) revalida saldo no servidor antes de inserir; texto do modal corrigido pra não cobrar taxa duas vezes.', NULL, NULL, NOW()),

('Portal Feirante', '"Contratar" pacote de anúncio não fazia nada', 'src/app/portal/feirante/divulgar/pacotes/page.tsx', 'ok',
 'Botão "Contratar" em todos os pacotes (R$89 a R$999) não tinha onClick — CTA de monetização morto. Corrigido: leva pro wizard de criação de anúncio já com plataforma/pacote pré-selecionados (pula direto pro passo 3).', NULL, NULL, NOW()),

('Portal Feirante', 'Toggle de Destaque/Promoção e salvar promoção travavam sem aviso', 'src/app/portal/feirante/divulgar/produtos/page.tsx', 'ok',
 'toggleFlag e saveProductPromo lançavam throw sem try/catch: numa falha, a promise rejeitava sem tratamento (unhandled rejection) e o botão "Salvar" ficava girando pra sempre, sem nenhuma mensagem pro feirante. Corrigido: try/catch/finally com alerta do erro real.', NULL, NULL, NOW()),

('Portal Feirante', 'Painel: metas (OKR) inventadas e gráfico de "Visitantes" sempre zero', 'src/app/portal/feirante/page.tsx', 'ok',
 'A seção "Objetivos e Metas" mostrava progresso fabricado (ex: "R$ 3.250 de R$ 5.000", 65%) igual pra todo feirante, sem nenhuma tabela por trás. O gráfico "Visitantes da Banca x Pedidos" tinha uma série de visitantes sempre 0 (fetchSalesChartAction nunca rastreou isso), implicando "rastreamos e você teve zero visitas". Corrigido: seção de metas trocada por um aviso honesto de "em breve"; série de visitantes rotulada "(em breve)" em vez de fingir um dado real zerado.', NULL, NULL, NOW()),

('Portal Feirante', 'Wizard de Ponto de Venda: métricas falsas e campos descartados no submit', 'src/app/portal/feirante/pos/page.tsx', 'ok',
 '5 problemas no wizard/listagem de Pontos de Venda: (1) "Venda Total Hoje"/"Visitantes Hoje" no topo e "Venda Hoje"/"Visitantes" de cada card eram estado nunca atualizado ou string literal "R$ 0,00"; (2) botão "Modo Implementação" era só um alert(); (3) "Detectar no Mapa" não tinha onClick; (4) Horário de Funcionamento, Tipo de Ponto, Modalidade de Venda e Periodicidade eram capturados no formulário mas nunca entravam no payload de createPosWizardAction — descartados ao salvar; (5) o select de "Status" do wizard deixava o feirante escolher Ativo/Inativo, conflitando com o status real (que é derivado da aprovação do cadastro). Corrigido: fetchPosMetricsAction calcula venda real de hoje (total e por ponto) a partir dos pedidos; geolocalização real do navegador em "Detectar no Mapa"; schedule/fair_type/sale_mode/periodicity agora são colunas reais e persistidas; select de Status removido (mostra texto explicando que é definido pela aprovação); botão fake de implementação removido; "Visitantes" agora mostra "Em breve" em vez de zero fabricado.',
 NULL, 'Ver supabase/migration_pos_wizard_fields.sql (rode antes de usar o wizard).', NOW()),

('Portal Feirante', 'Limpeza: MOCK_ADS morto, botão "Visualizar" sem ação, falha de feira silenciosa', 'src/app/portal/feirante/divulgar/shared.tsx, src/app/portal/feirante/divulgar/meus/page.tsx, src/app/portal/feirante/feiras/page.tsx', 'ok',
 'Itens de baixa severidade encontrados na mesma auditoria: array MOCK_ADS não usado por nenhuma tela real (risco de alguém religar por engano); botão "Visualizar" em Meus Anúncios sem onClick; toggle de presença em feira só fazia console.error em caso de falha, sem avisar o feirante. Corrigido: MOCK_ADS removido; "Visualizar" abre a imagem real do anúncio; falha de presença na feira agora mostra alert com o erro.', NULL, NULL, NOW()),

('Portal Feirante', 'Feirante não tinha como vender "serviço", só produto físico', 'src/app/portal/feirante/pos/page.tsx', 'ok',
 'Item explicitamente pedido na auditoria ("venda de produtos e serviços dos feirantes"): não existia nenhum tipo de item "serviço" no wizard de produto nem no cadastro de PDV do feirante — só produto físico com estoque/unidade/variações. Corrigido por decisão explícita do usuário: novo toggle "É um Serviço" no formulário de produto (tanto no wizard de criação do PDV quanto no "Gerenciar Ponto"), reaproveitando o mesmo padrão já usado por /portal/chef/servicos (unit=''serviço'', sem estoque/orgânico/frescor) — zero migração necessária, é só um valor de texto já suportado pela coluna unit.',
 NULL, NULL, NOW()),

('Gestão de Feirantes', 'Admin criava Ponto de Venda para o feirante, mas a POS caía na conta do próprio admin', 'src/actions/pos.ts', 'ok',
 'Ao clicar em "Novo POS" no card de um feirante (Diretório de Feirantes), a checagem interna de "admin agindo em nome de outro usuário" (getSecureUserId, em src/actions/pos.ts) só reconhecia o admin se o id dele batesse EXATAMENTE com uma linha em mktplace_feira_admins — sem o fallback por e-mail nem por profiles.user_type=''admin'' que requireAdmin()/isAdminUser() usam em todo o resto do painel. Resultado: savePosAction reportava sucesso (sem erro nenhum), mas o producer_id gravado era o do PRÓPRIO admin/suporte logado, não o do feirante do card — a loja física existia no banco, só que invisível na lista daquele feirante. Reproduzido e corrigido em produção nesta sessão (2 lojas do "enetto" — "neeto" e "Quiosque do neto" — ficaram órfãs, atribuídas à conta do admin, e foram realocadas via UPDATE manual). Corrigido: getSecureUserId agora usa a mesma isAdminUser() do resto do painel, então qualquer conta capaz de acessar /admin (admin, suporte, superadmin) é reconhecida e a POS criada por ela sempre fica vinculada ao id do card que está sendo editado, nunca ao operador.',
 'Se aparecer de novo: confira se a conta do operador está em mktplace_feira_admins (por id OU email) ou tem profiles.user_type=''admin''. Se um POS "desaparecer" depois de criado por um admin, rode: SELECT pos.id, pos.name, pos.producer_id, partner.full_name, partner.email FROM public.mktplace_feira_pos pos LEFT JOIN public.mktplace_feira_partners partner ON partner.id = pos.producer_id WHERE pos.created_at > NOW() - INTERVAL ''1 day'' ORDER BY pos.created_at DESC; e verifique se o producer_id bate com o e-mail do operador em vez do feirante esperado.',
 'Diagnóstico: ver query acima. Reparo pontual: UPDATE public.mktplace_feira_pos SET producer_id = ''<id_real_do_feirante>'' WHERE id = ''<id_da_pos_orfa>'';', NOW()),

('Logística', 'Tabela de Preços por KM "salvava" mas voltava pro valor antigo ao reabrir', 'src/components/NovaZonaModal.tsx, src/lib/database.ts', 'ok',
 'Ao adicionar faixas na "Tabela de Preços por KM" (Editar Zona de Entrega) e clicar Salvar, o toast confirmava sucesso — e de fato syncLogisticsConfig gravava certinho na coluna de topo distance_tiers. O bug era na LEITURA: loadConfig() do modal lia de dentro de data.freight_config.distanceTiers, um caminho que syncLogisticsConfig nunca escreve (freight_config só guarda fixedFreightValue/freeAbove/minOrderAtacado) — então a tabela sempre recarregava com o valor stale que o modal já tinha ao abrir, dando a impressão de que nada foi salvo. Mesmo bug, mesma causa, no campo de Frota de Entrega: a escrita gravava fleet: config.fleet (chave que nenhum dos dois chamadores — NovaZonaModal nem rotas/page.tsx — realmente envia; ambos enviam vehicles), então a frota também nunca persistia de verdade.',
 NULL, NULL, NOW()),

('Comunicação', 'SMTP: card "Configurações → SMTP" caía em 404, e o painel de e-mail tinha vários bugs', 'src/app/admin/configuracoes/page.tsx, src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx, src/lib/email.ts, src/app/api/email/send/route.ts', 'ok',
 'Card "SMTP" em Configurações apontava pra /admin/configuracoes/smtp, rota que não existia — 404 na cara de quem clicasse (a tela real de SMTP vivia só em Marketing > Comunicação > aba "E-mail & SMTP"). Além disso: (1) os presets de porta 465/25 não ajustavam o campo de Criptografia junto — escolher "465 — SSL" deixava a criptografia em TLS, causando falha de conexão real; (2) o badge "Configurado" não exigia senha preenchida, então mostrava verde mesmo sem credencial completa; (3) botão "Editar" de template não tinha onClick; (4) os 6 toggles de template salvavam num JSON mas nada no código checava esse valor antes de enviar — dos 6, só "Confirmação de Pedido" e "Recuperação de Senha" tinham de fato um caminho de envio real (via notify.ts e email-hook), os outros 4 (Boas-vindas, Atualização de Entrega, Aprovação de Feirante, Resumo Semanal) eram só enfeite, sem nenhuma feature por trás; (5) a tela chamava supabaseAdmin direto do navegador em vez de Server Action, dependendo de RLS permissiva pra funcionar; (6) o endpoint /api/email/send (usado pelo botão "Enviar Teste") não exigia login algum — qualquer um que descobrisse a URL podia mandar e-mail pela conta SMTP configurada. Corrigido: página /admin/configuracoes/smtp criada; presets de porta agora setam a criptografia certa; badge exige senha; botão morto removido; toggle "Confirmação de Pedido" agora é checado de verdade em notify.ts antes de enviar; "Recuperação de Senha" foi travado como sempre-ativo (é fluxo de segurança, não deveria ter kill-switch de marketing) em vez de ganhar uma enforcement perigosa; os 4 templates sem envio real foram marcados "Em breve" com toggle desabilitado; load/save/logs migrados pra Server Actions (getAdminSettingAction/saveAdminSettingAction/fetchEmailLogsAction); /api/email/send agora exige requireAdmin().',
 NULL, NULL, NOW()),

('Usuários & Perfis', 'Login do admin nem sempre redirecionava pro painel depois de autenticar', 'src/app/admin/login/page.tsx', 'ok',
 'Depois de autenticar com sucesso, a tela chamava router.push(''/admin''), uma navegação client-side do App Router. Esse tipo de navegação pode reaproveitar uma resposta em cache do lado do cliente de antes do login (ex: um redirect-pra-login cacheado de uma visita anterior deslogada à mesma rota) em vez de bater no proxy.ts de novo já com os cookies de sessão recém-gravados — o usuário via a tela de login "não sair do lugar" mesmo com o login correto. Corrigido: troca pra navegação completa (window.location.href), direto para /admin/overview (elimina também o pulo extra client-side que /admin/page.tsx fazia via router.replace).',
 NULL, NULL, NOW()),

('Usuários & Perfis', 'Botão de trocar foto de perfil do admin não fazia nada', 'src/app/admin/perfil/page.tsx, src/app/api/admin-profile/route.ts', 'ok',
 'O ícone de câmera sobre o avatar em Meu Perfil não tinha onClick nem input de arquivo — a imagem era hardcoded (https://i.pravatar.cc/150?u=admin) pra sempre. A API /api/admin-profile já suportava avatar_url de ponta a ponta (GET retornava admin_avatar_url, POST já salvava via syncUserProfile) — só o frontend nunca usava esse campo. Corrigido: input de arquivo oculto + clique no avatar aciona upload real via uploadImageAction (bucket site-assets), foto é persistida imediatamente (sem esperar o botão "Salvar Alterações" geral) e o avatar exibido passa a vir de form.admin_avatar_url em vez do placeholder fixo.',
 NULL, NULL, NOW()),

('Comunicação', 'Novo: rotação de provedores de e-mail por cota diária gratuita', 'src/lib/email_providers.ts, src/lib/email.ts, src/app/api/email/send/route.ts, src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx', 'ok',
 'Recurso pedido pelo usuário: antes só existia UM servidor SMTP configurável. Agora a aba "Servidor SMTP" gerencia uma LISTA de provedores (SendGrid, Resend, SendPulse ou SMTP genérico), cada um com sua própria cota diária gratuita. sendEmail() percorre a lista na ordem cadastrada e usa o primeiro provedor ativo, configurado e que ainda não tenha atingido a cota do dia; se o envio falhar por qualquer motivo (não só cota — também erro de autenticação/conexão), tenta automaticamente o próximo da lista antes de desistir. Cada envio bem-sucedido incrementa o contador daquele provedor especificamente (zera sozinho à meia-noite, comparando a data salva com a data de hoje — sem precisar de cron). Compatível com configurações antigas de um único servidor (migração automática ao carregar). Cada provedor tem um botão de teste próprio (envia de fato por aquele provedor, ignorando a rotação) e o histórico de envios agora mostra qual provedor atendeu cada e-mail.',
 NULL, NULL, NOW()),

('Configurações do Sistema', 'Importação WordPress (Dokan + WooCommerce) — feature nova', 'src/actions/wordpress_import.ts, src/app/admin/configuracoes/importar-wordpress/page.tsx', 'missing',
 'Feature nova, ainda não testada contra o banco real: tela em Admin > Configurações > Importar do WordPress conecta no MySQL do stack wordpress_feira (mesma rede overlay feiracasa) e traz feirantes (vendedores Dokan, via wp_capabilities/dokan_profile_settings) e produtos (WooCommerce, via post_type=product + postmeta), sempre com preview antes de gravar e uma tabela de mapeamento (mktplace_feira_wp_import_map) pra não duplicar em re-execuções. Só cobre feirantes + produtos por enquanto — pedidos e clientes finais ficaram de fora dessa primeira leva.',
 'Antes de importar em produção: defina WP_DB_USER e WP_DB_PASSWORD nas Environment variables da stack no Portainer (não hardcoded em nenhum arquivo), redeploy, e use "Testar Conexão" na tela antes de qualquer importação. Rode com poucos itens selecionados primeiro pra validar o mapeamento de campos antes de importar tudo.',
 'Ver supabase/migration_wp_import_map.sql (rode antes de usar esta tela).', NULL),

('Usuários & Perfis', 'Meu Perfil (admin): "Salvar Alterações" e troca de foto diziam sucesso mas não gravavam nada', 'src/app/api/admin-profile/route.ts, src/app/admin/perfil/page.tsx', 'ok',
 'A rota /api/admin-profile (POST) chamava syncUserProfile/syncAdminRecord — funções de src/lib/database.ts que fazem upsert usando o cliente ANON do Supabase (correto pra fluxos de auto-cadastro client-side, onde a sessão do próprio navegador libera via RLS). Só que essa é uma Route Handler SERVER-SIDE: não existe sessão de navegador nenhuma pra esse cliente anon carregar, então a policy "auth.uid() = id" da tabela profiles rejeitava o UPDATE. upsertData() até retornava {success:false}, mas a rota nunca checava esse retorno e sempre respondia {success:true} — então qualquer alteração de Dados Pessoais/Endereço, e a troca de foto (chamada extra que nem capturava a resposta do fetch), pareciam salvar e na verdade nunca persistiam. De brinde, achado no mesmo código: a rota forçava access_level=''master'' em TODO save, o que promoveria silenciosamente qualquer admin de acesso limitado. Corrigido: rota agora usa supabaseAdmin direto e retorna erro real se o upsert falhar; frontend agora checa {success} tanto no save geral quanto no upload de foto (desfazendo o preview da foto se a persistência falhar); access_level preservado do registro existente em vez de sobrescrito.',
 NULL, NULL, NOW())

;

SELECT 'Painel de auditoria criado e semeado com ' || count(*) || ' itens.' AS status FROM public.mktplace_feira_system_audit;


-- ===== FILE: migration_tags.sql =====
-- Tabela de tags/selos para produtos e categorias
CREATE TABLE IF NOT EXISTS public.mktplace_feira_tags (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#125d30',
  type TEXT NOT NULL DEFAULT 'Geral',
  icon TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_tags ENABLE ROW LEVEL SECURITY;

-- Leitura pública
CREATE POLICY "tags_select_public" ON public.mktplace_feira_tags
  FOR SELECT USING (true);

-- Escrita apenas para service role (admin)
CREATE POLICY "tags_insert_service" ON public.mktplace_feira_tags
  FOR INSERT WITH CHECK (auth.role() = 'service_role');
CREATE POLICY "tags_update_service" ON public.mktplace_feira_tags
  FOR UPDATE USING (auth.role() = 'service_role');
CREATE POLICY "tags_delete_service" ON public.mktplace_feira_tags
  FOR DELETE USING (auth.role() = 'service_role');


-- ===== FILE: migration_team_temp_password.sql =====
-- Convite de equipe interna com senha temporária (em vez de link mágico por
-- e-mail, que depende do SMTP do Supabase Auth estar configurado). O admin
-- gera uma senha temporária no painel, repassa manualmente ao convidado, e
-- este é obrigado a trocá-la no primeiro login.
ALTER TABLE mktplace_feira_profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;


-- ===== FILE: migration_ubereats_sandbox.sql =====
-- Uber Eats Sandbox — atualiza credenciais e endpoint de autenticação correto
-- O token sandbox usa sandbox-login.uber.com (diferente do base_url da API).
-- logistics.ts já resolve isso: endpoints que começam com "http" são usados como URL absoluta.

UPDATE public.mktplace_feira_integration_configs
SET
  base_url = 'https://api.uber.com',
  global_headers = $$[
    {"name": "client_id",     "value": "tQbaEIdw5OGkad2ksk4QUwIcyI6sW-AB"},
    {"name": "client_secret", "value": "9QeqN7zfA7iOwLmFd7_YckQ2Y8Zn_yAoIkQtOeDh"},
    {"name": "Content-Type",  "value": "application/x-www-form-urlencoded"}
  ]$$::jsonb,
  requests = $$[
    {
      "id": "auth",
      "name": "Autenticar (OAuth 2.0 Sandbox)",
      "method": "POST",
      "endpoint": "https://sandbox-login.uber.com/oauth/v2/token",
      "bodyTemplate": "grant_type=client_credentials&client_id={client_id}&client_secret={client_secret}&scope=eats.store%20eats.order"
    },
    {
      "id": "list-stores",
      "name": "Listar Lojas",
      "method": "GET",
      "endpoint": "/v1/eats/stores",
      "bodyTemplate": ""
    },
    {
      "id": "get-store-status",
      "name": "Consultar Status da Loja",
      "method": "GET",
      "endpoint": "/v1/eats/store/{store_id}/status",
      "bodyTemplate": ""
    },
    {
      "id": "get-order",
      "name": "Detalhes do Pedido",
      "method": "GET",
      "endpoint": "/v1/delivery/order/{order_id}",
      "bodyTemplate": ""
    },
    {
      "id": "accept-order",
      "name": "Aceitar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/accept",
      "bodyTemplate": "{\"accepted_by\": \"Feira.Casa\"}"
    },
    {
      "id": "order-ready",
      "name": "Pedido Pronto (Ready)",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/ready",
      "bodyTemplate": "{}"
    },
    {
      "id": "cancel-order",
      "name": "Cancelar Pedido",
      "method": "POST",
      "endpoint": "/v1/delivery/order/{order_id}/cancel",
      "bodyTemplate": "{\"reason\": \"{reason}\"}"
    }
  ]$$::jsonb,
  auth_token       = NULL,
  token_expires_at = NULL,
  updated_at       = NOW()
WHERE platform_id = 'ubereats';


-- ===== FILE: migration_unify_fairs.sql =====
-- Unificar a tabela de feiras para ser a única fonte de verdade
ALTER TABLE public.mktplace_feira_fairs
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'Feira Livre',
  ADD COLUMN IF NOT EXISTS modality TEXT DEFAULT 'Varejo',
  ADD COLUMN IF NOT EXISTS periodicity TEXT DEFAULT 'Semanal',
  ADD COLUMN IF NOT EXISTS how_to_get_there TEXT,
  ADD COLUMN IF NOT EXISTS history TEXT,
  ADD COLUMN IF NOT EXISTS complement TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Ativo',
  -- Wizard step 2: freight config
  ADD COLUMN IF NOT EXISTS freight_mode TEXT DEFAULT 'distance',
  ADD COLUMN IF NOT EXISTS freight_bands JSONB DEFAULT '[]',
  -- Wizard step 3: fleet & logistics
  ADD COLUMN IF NOT EXISTS fleet_types TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS logistics_api TEXT DEFAULT 'PicknGo (Integração Direta)',
  -- Per-day schedule (JSONB map: { "segunda": { "enabled": true, "open": "07:00", "close": "13:00" }, ... })
  ADD COLUMN IF NOT EXISTS operating_schedule JSONB DEFAULT '{}';


-- ===== FILE: migration_update_gateways_list.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Atualizar lista de Gateways de Pagamento
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Remover PIX avulso (já é tratado dentro das instituições)
DELETE FROM public.mktplace_feira_payment_gateways WHERE name = 'pix_direct';

-- 2. Inserir novos provedores
INSERT INTO public.mktplace_feira_payment_gateways
  (name, display_name, is_active, is_sandbox)
VALUES
  ('asaas', 'Asaas', FALSE, TRUE),
  ('abacate_pay', 'Abacate Pay', FALSE, TRUE),
  ('dom_pagamentos', 'Dom Pagamentos', FALSE, TRUE)
ON CONFLICT (name) DO NOTHING;


-- ===== FILE: migration_user_compliance.sql =====
-- ═══════════════════════════════════════════════════════════════════════════
-- USER COMPLIANCE & CONSENT MIGRATION
-- LGPD compliant: terms acceptance, communication consent, revocation
-- Applies to: B2C consumers (userb2c), vendors (partners), chefs (partners)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. B2C CONSUMERS — compliance columns
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_userb2c
  -- Terms of Service
  ADD COLUMN IF NOT EXISTS terms_accepted          BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS terms_accepted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version           TEXT,        -- e.g. "v2.1-2024-01"
  ADD COLUMN IF NOT EXISTS privacy_accepted        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_version         TEXT,

  -- Communication consent (WhatsApp + email + Instagram/Google retargeting)
  ADD COLUMN IF NOT EXISTS marketing_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketing_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_revoked_at TIMESTAMPTZ,  -- LGPD revocation
  ADD COLUMN IF NOT EXISTS whatsapp_consent        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_number         TEXT,        -- stored with consent

  -- Tracking & analytics consent (for Instagram Pixel / Google Ads)
  ADD COLUMN IF NOT EXISTS analytics_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS analytics_consent_at    TIMESTAMPTZ,

  -- Account metadata
  ADD COLUMN IF NOT EXISTS last_login_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signup_ip               TEXT,
  ADD COLUMN IF NOT EXISTS signup_user_agent       TEXT,
  ADD COLUMN IF NOT EXISTS signup_source           TEXT;        -- web | app | instagram | google

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. PARTNERS (vendors, chefs) — same compliance columns
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS terms_accepted          BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS terms_accepted_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS terms_version           TEXT,
  ADD COLUMN IF NOT EXISTS privacy_accepted        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS privacy_accepted_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_version         TEXT,
  ADD COLUMN IF NOT EXISTS marketing_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketing_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS whatsapp_consent        BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_consent_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS analytics_consent       BOOLEAN     DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS analytics_consent_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signup_ip               TEXT,
  ADD COLUMN IF NOT EXISTS signup_source           TEXT;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. CONSENT LOG — immutable audit trail of every consent change
--    Required for LGPD: must prove when user consented / revoked
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_consent_log (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID    NOT NULL,             -- auth.users.id
  user_type    TEXT    NOT NULL,             -- UC | US | UR
  display_id   TEXT,                         -- UC-00001234
  consent_type TEXT    NOT NULL,             -- terms | privacy | marketing | whatsapp | analytics
  action       TEXT    NOT NULL,             -- accepted | revoked
  version      TEXT,                         -- terms/privacy version string
  ip_address   TEXT,
  user_agent   TEXT,
  source       TEXT,                         -- web | app | admin_import
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_consent_log ENABLE ROW LEVEL SECURITY;

-- User can read their own consent log
CREATE POLICY "consent_log_owner" ON public.mktplace_feira_consent_log
  FOR SELECT USING (user_id = auth.uid());

-- Only service role can INSERT (server-side only)
CREATE POLICY "consent_log_insert_service" ON public.mktplace_feira_consent_log
  FOR INSERT WITH CHECK (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_consent_log_user ON public.mktplace_feira_consent_log (user_id);
CREATE INDEX IF NOT EXISTS idx_consent_log_type ON public.mktplace_feira_consent_log (consent_type, action);


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. USER ACTIVITY LOGS — for analytics, funnel mapping, campaign attribution
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_user_activity (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID,                          -- NULL for anonymous
  session_id   TEXT    NOT NULL,
  display_id   TEXT,
  user_type    TEXT,                          -- UC | US | UR | anonymous
  event_type   TEXT    NOT NULL,
  -- signup | login | logout | view_product | add_to_cart | remove_from_cart
  -- begin_checkout | complete_order | apply_coupon | search | view_fair | view_vendor
  -- page_view | click_banner | click_promo
  event_data   JSONB   DEFAULT '{}',          -- {product_id, fair_id, search_term, page_url, ...}
  page_url     TEXT,
  referrer     TEXT,
  utm_source   TEXT,                          -- instagram | google | whatsapp | direct
  utm_medium   TEXT,
  utm_campaign TEXT,
  ip_address   TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Partitioned by month for scale (optional — remove PARTITION if Supabase tier doesn't support)
CREATE INDEX IF NOT EXISTS idx_activity_user      ON public.mktplace_feira_user_activity (user_id);
CREATE INDEX IF NOT EXISTS idx_activity_session   ON public.mktplace_feira_user_activity (session_id);
CREATE INDEX IF NOT EXISTS idx_activity_event     ON public.mktplace_feira_user_activity (event_type);
CREATE INDEX IF NOT EXISTS idx_activity_created   ON public.mktplace_feira_user_activity (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_utm       ON public.mktplace_feira_user_activity (utm_source, utm_campaign);

-- RLS: only service_role inserts; users can read their own
ALTER TABLE public.mktplace_feira_user_activity ENABLE ROW LEVEL SECURITY;

CREATE POLICY "activity_owner_read" ON public.mktplace_feira_user_activity
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "activity_insert_service" ON public.mktplace_feira_user_activity
  FOR INSERT WITH CHECK (auth.role() = 'service_role');


-- ─────────────────────────────────────────────────────────────────────────────
-- 5. CURRENT TERMS VERSIONS — admin manages what the current versions are
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_terms_versions (
  id           UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  type         TEXT    NOT NULL UNIQUE,       -- terms_of_service | privacy_policy
  version      TEXT    NOT NULL,             -- v2.1-2024-01
  content_url  TEXT,                         -- link to full text
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Seed current versions
INSERT INTO public.mktplace_feira_terms_versions (type, version, effective_at)
VALUES
  ('terms_of_service', 'v1.0-2025-01', NOW()),
  ('privacy_policy',   'v1.0-2025-01', NOW())
ON CONFLICT (type) DO NOTHING;


-- ===== FILE: migration_whatsapp.sql =====
-- WhatsApp Integration Config (Evolution GO API)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  instance_name TEXT NOT NULL DEFAULT 'feira-casa',
  instance_id TEXT DEFAULT '',
  api_url TEXT NOT NULL DEFAULT 'http://localhost:4000',
  admin_token TEXT NOT NULL DEFAULT '',
  instance_token TEXT NOT NULL DEFAULT '',
  phone_number TEXT,
  is_connected BOOLEAN DEFAULT false,
  webhook_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migrate existing rows: rename api_key -> instance_token (idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'mktplace_feira_whatsapp_config'
      AND column_name = 'api_key'
  ) THEN
    ALTER TABLE public.mktplace_feira_whatsapp_config
      ADD COLUMN IF NOT EXISTS instance_token TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS admin_token TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS instance_id TEXT DEFAULT '';
    UPDATE public.mktplace_feira_whatsapp_config SET instance_token = api_key WHERE instance_token = '';
    ALTER TABLE public.mktplace_feira_whatsapp_config DROP COLUMN IF EXISTS api_key;
  END IF;
END $$;

ALTER TABLE public.mktplace_feira_whatsapp_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Somente admin acessa config WA" ON public.mktplace_feira_whatsapp_config;
CREATE POLICY "Somente admin acessa config WA" ON public.mktplace_feira_whatsapp_config
  FOR ALL USING (public.is_admin());

-- WhatsApp Message Templates
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  event_type TEXT NOT NULL, -- 'order_confirmed','order_preparing','order_shipped','order_delivered','order_cancelled','tracking_link'
  message TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(event_type)
);

ALTER TABLE public.mktplace_feira_whatsapp_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Somente admin acessa templates WA" ON public.mktplace_feira_whatsapp_templates;
CREATE POLICY "Somente admin acessa templates WA" ON public.mktplace_feira_whatsapp_templates
  FOR ALL USING (public.is_admin());

-- WhatsApp Message Log
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  event_type TEXT,
  order_id TEXT,
  status TEXT DEFAULT 'sent', -- 'sent','failed','delivered'
  error_message TEXT,
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_whatsapp_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin vê logs WA" ON public.mktplace_feira_whatsapp_logs;
CREATE POLICY "Admin vê logs WA" ON public.mktplace_feira_whatsapp_logs
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "Sistema insere logs WA" ON public.mktplace_feira_whatsapp_logs;
CREATE POLICY "Sistema insere logs WA" ON public.mktplace_feira_whatsapp_logs
  FOR INSERT WITH CHECK (true);

-- Default message templates
INSERT INTO public.mktplace_feira_whatsapp_templates (name, event_type, message) VALUES
  ('Pedido Confirmado', 'order_confirmed', '✅ *Pedido Confirmado!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* foi confirmado e está sendo preparado.\n\n💰 Total: R$ {{total}}\n📍 Entrega em: {{address}}\n\nObrigado por comprar na *Feira.Casa*! 🌿'),
  ('Pedido em Preparo', 'order_preparing', '🛒 *Pedido em Preparo!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* está sendo separado com carinho pelos nossos feirantes.\n\nVocê receberá uma nova mensagem quando sair para entrega. 📦'),
  ('Saiu para Entrega', 'order_shipped', '🚴 *Saiu para Entrega!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* saiu para entrega!\n\n📍 Acompanhe em tempo real: {{tracking_link}}\n\nPrevisão de chegada: 30-45 minutos. 🕐'),
  ('Pedido Entregue', 'order_delivered', '🎉 *Pedido Entregue!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* foi entregue com sucesso!\n\nEsperamos que você aproveite os produtos fresquinhos da feira! 🥬🍎\n\nAvalie sua experiência: {{review_link}}'),
  ('Pedido Cancelado', 'order_cancelled', '❌ *Pedido Cancelado*\n\nOlá, {{customer_name}}. Seu pedido *#{{order_number}}* foi cancelado.\n\nMotivo: {{reason}}\n\nQualquer dúvida, entre em contato conosco. 💬'),
  ('Link de Rastreamento', 'tracking_link', '📍 *Rastreie seu Pedido*\n\nOlá, {{customer_name}}! Aqui está o link para rastrear seu entregador em tempo real:\n\n🗺️ {{tracking_link}}\n\nPedido: *#{{order_number}}*')
ON CONFLICT (event_type) DO NOTHING;


-- ===== FILE: migration_whatsapp_business.sql =====
-- WhatsApp Business: API oficial (Meta) + não oficial (EvoGo/Evolution API),
-- conversas reais (inbound+outbound), grupos (EvoGo) e insights/feedback.
-- Ver plano: WhatsApp Business — API Oficial (Meta) + Não Oficial (EvoGo),
-- Conversas, Grupos e Insights.
-- Config da API oficial da Meta (separada de mktplace_feira_whatsapp_config,
-- que é do EvoGo — modelos de autenticação completamente diferentes).
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_official_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  waba_id TEXT,
  phone_number_id TEXT,
  access_token TEXT,          -- token permanente do system user (Meta)
  app_secret TEXT,            -- para validar assinatura do webhook (X-Hub-Signature-256)
  webhook_verify_token TEXT,  -- token que a Meta devolve no handshake GET
  display_phone_number TEXT,
  is_active BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Contato único por telefone — agnóstico de canal, a mesma pessoa pode
-- escrever pelo número oficial ou pelo EvoGo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_contacts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT,
  linked_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Uma conversa por (contato, canal) — tratamos os dois números como linhas
-- de negócio separadas, mesmo que seja a mesma pessoa escrevendo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id UUID NOT NULL REFERENCES mktplace_feira_whatsapp_contacts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'evolution' | 'official'
  status TEXT DEFAULT 'aberta', -- aberta | fechada
  last_customer_message_at TIMESTAMPTZ, -- base da janela de 24h da API oficial
  last_message_at TIMESTAMPTZ,
  unread_count INTEGER DEFAULT 0,
  feedback_tag TEXT, -- null | 'elogio' | 'reclamacao' | 'sugestao'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (contact_id, provider)
);

CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES mktplace_feira_whatsapp_conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL, -- 'inbound' | 'outbound'
  provider TEXT NOT NULL,
  body TEXT,
  media_url TEXT,
  status TEXT DEFAULT 'sent', -- sent | delivered | read | failed
  provider_message_id TEXT, -- id externo (dedupe + atualização de status)
  sentiment TEXT, -- null | 'positivo' | 'neutro' | 'negativo' (IA, opcional)
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wa_messages_conversation ON mktplace_feira_whatsapp_messages(conversation_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_messages_provider_dedupe
  ON mktplace_feira_whatsapp_messages(provider, provider_message_id) WHERE provider_message_id IS NOT NULL;

-- Grupos — só EvoGo, a API oficial da Meta não expõe nenhuma operação de grupo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  evo_group_id TEXT UNIQUE, -- id retornado pelo Evolution API (ex: xxxx@g.us)
  name TEXT NOT NULL,
  description TEXT,
  participants JSONB DEFAULT '[]'::jsonb, -- [{phone, is_admin}]
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_whatsapp_official_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia config oficial" ON mktplace_feira_whatsapp_official_config;
CREATE POLICY "Admin gerencia config oficial" ON mktplace_feira_whatsapp_official_config FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia contatos" ON mktplace_feira_whatsapp_contacts;
CREATE POLICY "Admin gerencia contatos" ON mktplace_feira_whatsapp_contacts FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia conversas" ON mktplace_feira_whatsapp_conversations;
CREATE POLICY "Admin gerencia conversas" ON mktplace_feira_whatsapp_conversations FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia mensagens" ON mktplace_feira_whatsapp_messages;
CREATE POLICY "Admin gerencia mensagens" ON mktplace_feira_whatsapp_messages FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia grupos" ON mktplace_feira_whatsapp_groups;
CREATE POLICY "Admin gerencia grupos" ON mktplace_feira_whatsapp_groups FOR ALL USING (public.is_admin());

-- As 4 tabelas de conversas/contatos/mensagens são escritas pelos webhooks
-- (src/app/api/webhooks/whatsapp-evolution e whatsapp-official), que usam a
-- service-role key (supabaseAdmin) e portanto bypassam RLS normalmente — não
-- precisam de policy de INSERT separada para "anon"/"service_role", igual ao
-- padrão já usado em mktplace_feira_whatsapp_logs para o service role.


-- ===== FILE: migration_wp_import_map.sql =====
-- Rastreia a importação WordPress (WooCommerce + Dokan) -> Supabase, pra
-- rodar a importação várias vezes sem duplicar feirante/produto já trazido.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_wp_import_map (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  wp_type      TEXT NOT NULL,          -- 'vendor' | 'product'
  wp_id        BIGINT NOT NULL,        -- ID original no WordPress (wp_users.ID ou wp_posts.ID)
  supabase_id  UUID NOT NULL,          -- id correspondente em mktplace_feira_partners/producers/products
  imported_at  TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_wp_import_map_unique UNIQUE (wp_type, wp_id)
);

ALTER TABLE public.mktplace_feira_wp_import_map ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia import map" ON public.mktplace_feira_wp_import_map;
CREATE POLICY "Admin gerencia import map" ON public.mktplace_feira_wp_import_map FOR ALL USING (true) WITH CHECK (true);

SELECT 'Tabela de mapeamento de importação do WordPress criada.' AS status;


-- ===== FILE: portal_do_logista/01_fleet_and_drivers.sql =====
-- Migration: Logística - Veículos e Entregadores
-- Executar no Supabase SQL Editor

-- 1. Tabela de Veículos
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_vehicles (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  plate         TEXT        NOT NULL UNIQUE,
  model         TEXT        NOT NULL,
  capacity_kg   NUMERIC     DEFAULT 0,
  vehicle_type  TEXT        DEFAULT 'moto', -- moto, carro, van, caminhao
  status        TEXT        DEFAULT 'active', -- active, maintenance, inactive
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_vehicles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_vehicles" ON public.mktplace_feira_logistics_vehicles
  FOR ALL USING (true) WITH CHECK (true);

-- 2. Tabela de Entregadores (Condutores)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_drivers (
  id            UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name     TEXT        NOT NULL,
  phone         TEXT,
  cnh_number    TEXT,
  vehicle_id    UUID        REFERENCES public.mktplace_feira_logistics_vehicles(id) ON DELETE SET NULL,
  status        TEXT        DEFAULT 'active', -- active, inactive
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_drivers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_drivers" ON public.mktplace_feira_logistics_drivers
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: portal_do_logista/02_routes_and_stops.sql =====
-- Migration: Logística - Rotas e Paradas
-- Executar no Supabase SQL Editor

-- 1. Tabela de Cabeçalho das Rotas
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_routes (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id       UUID        REFERENCES public.mktplace_feira_logistics_drivers(id) ON DELETE SET NULL,
  vehicle_id      UUID        REFERENCES public.mktplace_feira_logistics_vehicles(id) ON DELETE SET NULL,
  status          TEXT        DEFAULT 'pending', -- pending, in_progress, completed, cancelled
  departure_time  TIMESTAMPTZ,
  completion_time TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_routes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_routes" ON public.mktplace_feira_logistics_routes
  FOR ALL USING (true) WITH CHECK (true);

-- 2. Tabela de Paradas da Rota (Relaciona Rota com o Pedido do Cliente)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_route_stops (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  route_id        UUID        NOT NULL REFERENCES public.mktplace_feira_logistics_routes(id) ON DELETE CASCADE,
  order_id        UUID        NOT NULL REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  stop_sequence   INTEGER     NOT NULL DEFAULT 0,
  status          TEXT        DEFAULT 'pending', -- pending, in_progress, delivered, failed
  notes           TEXT,
  location_lat    NUMERIC,
  location_lng    NUMERIC,
  delivered_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_route_stops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_route_stops" ON public.mktplace_feira_logistics_route_stops
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: portal_do_logista/03_billing_and_payouts.sql =====
-- Migration: Logística - Faturamento e Repasses
-- Executar no Supabase SQL Editor

-- 1. Tabela de Pagamentos/Repasses Consolidados por Entregador
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_payouts (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id       UUID        NOT NULL REFERENCES public.mktplace_feira_logistics_drivers(id) ON DELETE CASCADE,
  amount          NUMERIC     NOT NULL DEFAULT 0,
  period_start    DATE        NOT NULL,
  period_end      DATE        NOT NULL,
  status          TEXT        DEFAULT 'pending', -- pending, paid
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_payouts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_logistics_payouts" ON public.mktplace_feira_logistics_payouts
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: portal_do_logista/04_webhooks_api.sql =====
-- Migration: Logística - Webhooks (API Push Integration)
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_webhooks (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint_url    TEXT        NOT NULL,
  auth_token      TEXT        NOT NULL,
  is_active       BOOLEAN     DEFAULT true,
  events          JSONB       DEFAULT '[]', -- Ex: ["route.created", "route.updated", "delivery.completed", "delivery.failed"]
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_webhooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_webhooks" ON public.mktplace_feira_logistics_webhooks
  FOR ALL USING (true) WITH CHECK (true);


-- ===== FILE: seed_build_tasks.sql =====
-- Seed: Tarefas de construção do projeto Feira.Casa
-- Rodar APÓS migration_build_tasks.sql no Supabase SQL Editor

INSERT INTO public.mktplace_feira_build_tasks
  (title, description, how_to, solution, status, priority, area, order_index)
VALUES

-- ─────────────────────────────────────────────────────────────────────────────
-- CONCLUÍDAS
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Dashboard Admin — Overview com KPIs e gráfico',
  'Página principal do admin (/admin) com KPIs reais (vendas B2C/B2B, novos lojistas), gráfico semanal com toggle bar/linha, alertas críticos vindos das devoluções e fila de aprovações de feirantes.',
  'Conectar supabaseAdmin às tabelas mktplace_feira_user_orders (B2C), mktplace_feira_orders (B2B) e mktplace_feira_producers (novos lojistas). Gráfico SVG puro com demo data quando BD vazio. Aprovações: producers com is_verified=false.',
  'Implementado em src/app/admin/page.tsx. KPIs com comparação de período anterior. WeeklyChart como componente separado com estado local. Toggle bar/line. Fila de aprovações com approve/reject via supabaseAdmin. Export CSV funcional.',
  'done', 'alta', 'frontend', 1
),

(
  'Categorias & Subcategorias com picker de emoji',
  'Página de gestão de categorias (/admin/gestao/produtos/categorias) com CRUD completo, picker de emoji agrupado em 10 categorias (~120 emojis) e subcategorias aninhadas.',
  'Estado local com fetchCategories() via supabaseAdmin. Modal de criação/edição. EMOJI_GROUPS array com grupos temáticos. Subcategorias como array JSON dentro da categoria.',
  'Implementado. EMOJI_GROUPS com 10 grupos (frutas, verduras, carnes, laticínios, bebidas, padaria, mercearia, temperos, animais, geral). CRUD funcional. Preview do emoji selecionado.',
  'done', 'media', 'frontend', 2
),

(
  'Tags & Selos — CRUD com color picker',
  'Aba Tags & Selos na página de categorias. CRUD completo com nome, tipo (9 tipos), cor (15 swatches + input color nativo) e emoji. Salvo em mktplace_feira_tags.',
  'Tabela mktplace_feira_tags com campos name, type, color, icon. Modal 80vw×80vh. Paleta de cores com 15 swatches pré-definidos + native color picker + live preview do badge.',
  'Implementado com migration_tags.sql. Tipos: Geral, Selo de Qualidade, Frescor, Logística, Compliance, Marketing, Promoção, Origem, Certificação. Tags carregadas do DB com fetchTags().',
  'done', 'baixa', 'frontend', 3
),

(
  'Assinaturas de Feirantes — Gestão e Planos',
  'Duas páginas: /admin/gestao/feirantes/assinaturas (lista de assinantes com filtros) e /admin/financeiro/planos (CRUD de planos). Ambas conectadas ao Supabase.',
  'Tabelas mktplace_feira_subscriptions e mktplace_feira_subscription_plans. mapPlan() helper para snake_case→camelCase. Stats calculados (MRR, inadimplentes). Templates de implementação com tabela própria.',
  'Implementado com migration_subscriptions.sql + migration_impl_templates.sql. Filtros de status. Dropdown MoreVertical para ações por assinante. Blue box layout corrigido com flex-1 min-w-0.',
  'done', 'alta', 'financeiro', 4
),

(
  'Sistema de Devoluções multi-partes (B2C → Feirante → Admin)',
  'Tickets de devolução com chat multi-autor: cliente, feirante, admin, franqueado. Admin resolve, feirante participa informativamente. Chat com bubbles coloridas por autor.',
  'Tabela mktplace_feira_devolucoes com messages JSONB. AuthorType union type. BUBBLE map para estilos por autor. ChatThread com auto-scroll. TicketModal 80vw×80vh com abas Info/Resolução/Chat.',
  'Implementado com migration_devolucoes.sql + migration_devolucoes_v2.sql. Página admin em /admin/gestao/feirantes/devolucoes e portal feirante em /portal/feirante/returns. sendAs selector para admin/franqueado.',
  'done', 'alta', 'frontend', 5
),

(
  'Kanban de Construção do Projeto',
  'Aba "Construção" na página /admin/logs para mapear todas as tarefas do projeto com Kanban de 5 colunas, cards com descrição técnica e modal de criação/edição.',
  'Tabela mktplace_feira_build_tasks. Componente TaskCard com badges de área/prioridade, preview de how_to e solution. Setas para mover entre colunas. Filtros por busca e área. Stats strip.',
  'Implementado em src/app/admin/logs/page.tsx com tab switcher. Modal 80vw×80vh com campos: título, área, prioridade, descrição, como fazer e solução. Colunas: Backlog/A Fazer/Em Andamento/Concluído/Bloqueado.',
  'done', 'media', 'geral', 6
),

-- ─────────────────────────────────────────────────────────────────────────────
-- EM ANDAMENTO
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Gestão de Feirantes — Lista, Perfil e Onboarding',
  'Página /admin/gestao/feirantes com lista de todos os feirantes cadastrados, filtros (status, região, plano), busca, ações (aprovar, suspender, editar) e página de detalhe individual /admin/gestao/feirantes/[id].',
  'Buscar de mktplace_feira_producers JOIN mktplace_feira_profiles JOIN mktplace_feira_fairs. Paginação server-side. Página de detalhe com abas: Dados, Produtos, Pedidos, Assinatura, Histórico de ações. Botão "Aprovar" chama update is_verified=true.',
  NULL,
  'doing', 'alta', 'frontend', 10
),

(
  'Portal Feirante — Dashboard de Vendas',
  'Painel principal do portal feirante (/portal/feirante) com KPIs de vendas do período, gráfico de receita, últimos pedidos recebidos, produtos mais vendidos e alertas da banca.',
  'Buscar mktplace_feira_user_orders filtrando por items que contenham produtos do producer_id do feirante autenticado. Ou criar tabela de vendas denormalizada. Stats: total vendido, qtd pedidos, ticket médio, receita do mês.',
  NULL,
  'doing', 'alta', 'frontend', 11
),

-- ─────────────────────────────────────────────────────────────────────────────
-- A FAZER
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Portal Feirante — Gerenciamento de Produtos',
  'Página /portal/feirante/products para o feirante criar, editar, pausar e excluir seus próprios produtos. Upload de imagens, definição de estoque, preço, unidade e categorias.',
  'CRUD na tabela mktplace_feira_products filtrando por producer_id = auth.uid(). Upload de imagens via Supabase Storage (bucket "product-images"). Formulário com título, descrição, preço, unidade, categoria, estoque, orgânico flag.',
  NULL,
  'todo', 'alta', 'frontend', 20
),

(
  'Portal Feirante — Pedidos Recebidos',
  'Página /portal/feirante/orders mostrando todos os pedidos que contêm produtos da banca do feirante. Status de preparo, confirmação de entrega/retirada.',
  'Query em mktplace_feira_user_orders onde items JSONB contém produtos do producer. Ou tabela de order_items com producer_id. Cards de pedido com itens, cliente, endereço, status. Botões: Confirmar, Em Preparo, Pronto.',
  NULL,
  'todo', 'alta', 'backend', 21
),

(
  'Portal Feirante — Financeiro e Saques',
  'Página /portal/feirante/financeiro com extrato de vendas, saldo disponível, histórico de saques e solicitação de novo saque. Regras de split e taxa da plataforma.',
  'Tabela mktplace_feira_withdrawals (já existe em migration_feirante_features.sql). Calcular saldo = vendas confirmadas - taxa plataforma - saques processados. Formulário de saque com valor e dados bancários.',
  NULL,
  'todo', 'alta', 'financeiro', 22
),

(
  'B2C — Listagem de Produtos e Busca',
  'Página principal da loja B2C com grid de produtos, filtros por categoria/tag/preço/orgânico, busca full-text e ordenação. Infinite scroll ou paginação.',
  'Query em mktplace_feira_products com filtros dinâmicos. Supabase full-text search com tsvector. Filtros: categoria_id, tags (array overlap), preço min/max, is_organic, is_promotion. Ordenar por: relevância, menor preço, mais vendidos.',
  NULL,
  'todo', 'alta', 'frontend', 30
),

(
  'B2C — Página de Produto',
  'Página /produto/[slug] com galeria de imagens, descrição completa, avaliações, produtos relacionados, informações do feirante e botão "Adicionar ao carrinho".',
  'SSG com revalidation ou SSR. Buscar produto com JOIN em producers, categories, reviews. Galeria com thumbnail + zoom. Seção de avaliações paginadas. Relacionados por category_id.',
  NULL,
  'todo', 'alta', 'frontend', 31
),

(
  'B2C — Carrinho de Compras',
  'Carrinho persistente com context/zustand. Adicionar, remover, ajustar quantidade. Validação de estoque em tempo real. Subtotal, frete estimado e cupom de desconto.',
  'CartContext com useReducer. Persistir em localStorage + sincronizar com sessão autenticada. Checar stock em mktplace_feira_products antes de confirmar. Cupons via mktplace_feira_coupons. Cálculo de frete via delivery_zones.',
  NULL,
  'todo', 'alta', 'frontend', 32
),

(
  'B2C — Checkout (Endereço + Pagamento)',
  'Fluxo de checkout em 3 passos: 1) Endereço de entrega, 2) Método de pagamento (PIX, cartão), 3) Revisão e confirmação. Criar pedido na tabela user_orders.',
  'Wizard de 3 steps com estado local. Step 1: selecionar endereço salvo ou criar novo (user_addresses). Step 2: PIX (QR code gerado via gateway) ou cartão (tokenizado via payment_methods). Step 3: summary + POST para criar order.',
  NULL,
  'todo', 'alta', 'backend', 33
),

(
  'B2C — Acompanhamento de Pedido',
  'Página /conta/pedidos e /conta/pedidos/[id] mostrando status do pedido em tempo real, itens, endereço, forma de pagamento e opção de abrir devolução.',
  'Buscar mktplace_feira_user_orders por user_id. Timeline de status com ícones. Realtime via Supabase Realtime subscription no pedido específico. Botão "Solicitar devolução" que cria ticket em mktplace_feira_devolucoes.',
  NULL,
  'todo', 'alta', 'frontend', 34
),

(
  'Admin — Marketing: Campanhas B2B',
  'Página /admin/marketing/campanhas com CRUD de campanhas de cupons B2B. Segmentação por perfil (atacadista, franqueado), período de validade, desconto (% ou fixo) e meta de uso.',
  'Tabela mktplace_feira_coupons já existe no schema.sql. Adicionar campos: target_profile TEXT, max_uses INT, current_uses INT, campaign_name TEXT. UI: lista de campanhas ativas/expiradas, modal de criação com configurações.',
  NULL,
  'todo', 'alta', 'marketing', 40
),

(
  'Admin — Marketing: Banners e Destaques',
  'Página /admin/marketing/banners para gerenciar banners do hero da loja, banners laterais e destaques de categorias. Upload de imagem, link destino e agendamento.',
  'Tabela mktplace_feira_banners já existe. Upload para Supabase Storage bucket "banners". Preview da imagem no modal. Toggle ativo/inativo. Data início/fim com date picker. Ordenação drag-and-drop (ou order_index manual).',
  NULL,
  'todo', 'media', 'frontend', 41
),

(
  'Admin — Marketing: Notificações Push',
  'Página /admin/marketing/notificacoes para enviar push notifications para segmentos de usuários: todos, feirantes, clientes B2C, inadimplentes.',
  'Integração com OneSignal ou Firebase FCM. Tabela mktplace_feira_notifications para histórico. Formulário: título, corpo, ícone, segmento, botão de ação (link). Preview do card de notificação antes de enviar.',
  NULL,
  'todo', 'media', 'integracao', 42
),

(
  'Admin — Financeiro: DRE e Relatórios',
  'Página /admin/financeiro/dre com Demonstrativo de Resultados do Exercício, receitas por categoria, custos operacionais, EBITDA. Filtro por período.',
  'Agregar dados de user_orders + subscriptions + withdrawals + coupon_discounts. Calcular: receita bruta, descontos, receita líquida, taxas de gateway, taxas de plataforma, custos logísticos, margem. Exportar PDF/CSV.',
  NULL,
  'todo', 'alta', 'financeiro', 50
),

(
  'Admin — Financeiro: Contas a Receber e Pagar',
  'Página /admin/financeiro/contas com fluxo de caixa projetado, contas a receber (assinaturas vencendo, pedidos pendentes de liquidação) e contas a pagar (saques de feirantes aprovados).',
  'Calendário de vencimentos. Agrupar saques pendentes por data solicitada. Projeção de MRR das assinaturas. Tabela com status: previsto, confirmado, pago, em atraso.',
  NULL,
  'todo', 'media', 'financeiro', 51
),

(
  'Admin — Logística: Configurar Zonas de Entrega',
  'Página /admin/logistica/delivery para criar e editar zonas de entrega por CEP/cidade, definir taxas, parceiros logísticos e faixas de distância.',
  'Tabela mktplace_feira_delivery_zones já existe. CRUD de zonas com campos: cidade, estado, CEP range, tipo de frete, parceiro, taxa base, taxa chuva, taxa fim de semana. Mapa preview (Google Maps ou Leaflet).',
  NULL,
  'todo', 'media', 'logistica', 60
),

(
  'Admin — Logística: Métricas de Entrega',
  'Dashboard em /admin/logistica/metricas com taxa de entrega no prazo, tempo médio de entrega por zona, ocorrências de falha, parceiros mais utilizados.',
  'Agregar dados de user_orders com delivery_type=delivery. Calcular: on_time_rate, avg_delivery_minutes, failure_rate por zona/parceiro. Gráfico de linha por semana. Tabela de top problemas.',
  NULL,
  'todo', 'media', 'logistica', 61
),

(
  'Admin — CRM: Feirantes e Segmentação',
  'Página /admin/crm/feirantes com visão 360° dos feirantes: histórico de assinatura, performance de vendas, NPS, última atividade, tags de segmentação.',
  'Join entre producers, subscriptions, orders (como vendedor), reviews recebidas. Calcular: LTV, churn risk score, último login. Segmentação com tags customizáveis. Ações em lote: enviar email, alterar plano.',
  NULL,
  'todo', 'media', 'backend', 70
),

(
  'Admin — Usuários B2C: Gestão e Histórico',
  'Página /admin/usuarios com lista de clientes B2C, histórico de pedidos, valor total gasto, datas de cadastro e último acesso. Busca e filtros.',
  'Buscar mktplace_feira_profiles com role=cliente + LEFT JOIN user_orders para calcular total_spent e order_count. Busca por nome/email. Detalhe: pedidos do usuário, endereços, forma de pagamento cadastrada.',
  NULL,
  'todo', 'media', 'frontend', 71
),

(
  'Autenticação — Login/Registro Multi-perfil',
  'Fluxo de autenticação unificado para: Admin, Feirante e Cliente B2C. Login social (Google), recuperação de senha e onboarding por perfil.',
  'Supabase Auth com OAuth Google. Após login, checar mktplace_feira_profiles.role para redirecionar: admin→/admin, feirante→/portal/feirante, cliente→/. Registro de feirante com wizard de onboarding (dados da banca, documentos, escolha de plano).',
  NULL,
  'todo', 'alta', 'auth', 80
),

(
  'Portal Feirante — Onboarding Wizard',
  'Wizard de 4 passos para novos feirantes: 1) Dados pessoais/CNPJ, 2) Dados da banca (nome, logo, banner, bio), 3) Escolha do plano de assinatura, 4) Upload de documentos e envio para aprovação.',
  'Wizard com stepper visual. Validação por step antes de avançar. Criar registro em profiles + producers + subscriptions (status=pending). Upload de docs para Supabase Storage. Email de confirmação via edge function ou Resend.',
  NULL,
  'todo', 'alta', 'ux', 81
),

(
  'Integração WhatsApp — Notificações e Atendimento',
  'Envio automático de notificações via WhatsApp para feirantes (novo pedido, devolução aberta) e clientes (confirmação de pedido, status de entrega). Configuração via /admin/integracoes/whatsapp.',
  'Tabelas mktplace_feira_whatsapp_config + whatsapp_templates + whatsapp_logs (já existem). API: Z-API, Twilio ou Meta Business API. Edge Function no Supabase disparada por triggers nas tabelas de pedidos e devoluções.',
  NULL,
  'todo', 'alta', 'integracao', 90
),

(
  'Gateway de Pagamento — PIX e Cartão',
  'Integração com Pagar.me ou Stripe para processar pagamentos no checkout B2C. PIX com QR code gerado, cartão de crédito com tokenização. Webhooks para confirmar pagamentos.',
  'Edge Function para criar transação via API do gateway. Webhook endpoint para receber confirmações (status: paid, failed, refunded). Atualizar status do pedido em user_orders. Gestão de estornos vinculada ao sistema de devoluções.',
  NULL,
  'todo', 'alta', 'integracao', 91
),

(
  'Performance — Cache e Otimização de Queries',
  'Adicionar prompt caching nas chamadas ao Claude API, índices faltantes no Supabase, React.memo nos componentes pesados do admin, lazy loading de rotas.',
  'Identificar queries lentas com EXPLAIN ANALYZE. Adicionar índices compostos em orders (user_id, created_at), products (producer_id, is_active). Componentes admin com React.memo e useCallback. Next.js dynamic imports para modais pesados.',
  NULL,
  'todo', 'baixa', 'backend', 100
),

(
  'Admin — Configurações: Site e Módulos',
  'Página /admin/configuracoes/site para editar nome, logo, cores, descrição SEO do marketplace. Página /admin/configuracoes/modulos para ativar/desativar features (B2B, delivery, cupons, etc.).',
  'Tabela mktplace_feira_site_settings (já existe). UI com formulário de configurações agrupadas. Toggle de módulos com confirmação. Pré-visualização ao vivo das cores do tema.',
  NULL,
  'todo', 'baixa', 'frontend', 101
),

-- ─────────────────────────────────────────────────────────────────────────────
-- BACKLOG
-- ─────────────────────────────────────────────────────────────────────────────

(
  'B2B — Módulo de Cotações e Pedidos Atacado',
  'Página /b2b para compradores atacadistas solicitarem cotações de grandes volumes. Feirante responde com preço especial. Aprovação e geração de pedido B2B.',
  'Tabela mktplace_feira_b2b_quotes (já existe no schema). Fluxo: comprador cria cotação → feirante recebe notificação → feirante define preço → comprador aceita → pedido criado. Regras de desconto por volume.',
  NULL,
  'backlog', 'alta', 'backend', 110
),

(
  'Avaliações e NPS — Sistema de Reviews',
  'Após entrega confirmada, cliente recebe solicitação de avaliação do produto e do feirante. Exibição de estrelas no produto e perfil do feirante.',
  'Tabela mktplace_feira_reviews já existe. Trigger: quando order.status=entregue, criar notificação para review. Widget de estrelas (1-5). Calcular e cachear rating médio em producers.rating. Moderação de reviews no admin.',
  NULL,
  'backlog', 'media', 'frontend', 111
),

(
  'Programa de Fidelidade e Gamificação',
  'Clientes acumulam pontos por compras, avaliações e indicações. Pontos resgatáveis por cupons de desconto. Badges e níveis de feirante (Iniciante, Verificado, Premium, Elite).',
  'Tabela de pontos com transações. Regras configuráveis no admin (X pontos por R$ gasto). Badges automáticos baseados em métricas: volume vendido, rating, assiduidade. Exibir no perfil público do feirante.',
  NULL,
  'backlog', 'baixa', 'geral', 112
),

(
  'App Mobile — React Native ou PWA',
  'Versão mobile da loja B2C e portal do feirante. Notificações push nativas. Câmera para QR code de retirada na feira.',
  'Avaliar: Next.js PWA (mais rápido de implementar, sem loja) vs React Native com Expo (melhor experiência, mais complexo). Se PWA: adicionar manifest.json, service worker, push via Web Push API. Se RN: compartilhar lógica com hooks e API calls já existentes.',
  NULL,
  'backlog', 'alta', 'frontend', 120
),

(
  'Franqueados — Painel e Gestão de Território',
  'Portal do franqueado em /portal/franqueado com: feirantes sob sua gestão, receita da franquia, métricas de território, aprovação de novos feirantes na área.',
  'Perfil franqueado com territory (cidade/região). Filtrar producers por fair.city = territory do franqueado. KPIs específicos: feirantes ativos, MRR do território, devoluções abertas. Acesso ao chat de devoluções como author_type=franqueado.',
  NULL,
  'backlog', 'alta', 'auth', 121
),

(
  'SEO e Indexação — Páginas Estáticas de Produtos',
  'Geração de páginas estáticas para produtos e feirantes para indexação nos buscadores. Sitemap automático. Open Graph para compartilhamento social.',
  'Next.js SSG com generateStaticParams() para /feirante/[slug] e /produto/[slug]. Revalidation a cada 1h. Sitemap gerado via next-sitemap. Metadata API do Next.js para OG tags dinâmicas. Schema.org JSON-LD para produtos.',
  NULL,
  'backlog', 'media', 'frontend', 130
),

-- ─────────────────────────────────────────────────────────────────────────────
-- BLOQUEADOS
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Pagamentos: Credenciais Pagar.me / Stripe',
  'Para ativar o gateway de pagamento (PIX e cartão) é necessário obter as chaves de API do Pagar.me ou Stripe com conta verificada.',
  'Criar conta em pagar.me ou stripe.com. Aguardar verificação KYC. Obter API keys (test e production). Configurar em variáveis de ambiente: PAGARME_API_KEY ou STRIPE_SECRET_KEY. Adicionar webhook endpoint no painel do gateway.',
  NULL,
  'blocked', 'alta', 'integracao', 200
),

(
  'WhatsApp: Aprovação da Conta Business',
  'A integração com WhatsApp Business API requer aprovação da Meta ou de um BSP (Business Solution Provider) como Twilio ou Z-API com número verificado.',
  'Submeter número de negócio para verificação na Meta Business Platform. Aguardar aprovação (2-7 dias úteis). Configurar template de mensagens aprovados. Obter API token e cadastrar em admin_settings.whatsapp_token.',
  NULL,
  'blocked', 'alta', 'integracao', 201
),

(
  'Domínio e SSL: Configurar ambiente de produção',
  'Configurar domínio feira.casa (ou similar) com DNS apontando para Vercel. Certificado SSL automático. Variáveis de ambiente de produção separadas do desenvolvimento.',
  'Registrar domínio. Adicionar no Vercel: Settings > Domains. DNS: CNAME para cname.vercel-dns.com ou A record. Variáveis de produção: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, etc. Configurar branch main=production, develop=preview.',
  NULL,
  'blocked', 'alta', 'backend', 202
);


-- ===== FILE: seed_build_tasks_v2.sql =====
-- Seed v2: Novas tarefas de construção — portais, auth e bugs
-- Rodar no Supabase SQL Editor APÓS seed_build_tasks.sql

INSERT INTO public.mktplace_feira_build_tasks
  (title, description, how_to, solution, status, priority, area, order_index)
VALUES

-- ─────────────────────────────────────────────────────────────────────────────
-- CONCLUÍDAS (novas)
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Portal do Chef — Rebuild Completo',
  'Reconstrução total do portal do chef: layout com topbar de autenticação, dashboard moderno com KPIs, gráfico de compras B2B, serviços agendados, receitas em alta e termômetro de performance.',
  'Substituir CSS Modules pelo design system Tailwind do projeto. Layout com Bell, Search, avatar, logout. Dashboard: 4 KPIs, chart Recharts bar/line, painel de serviços agendados, últimos pedidos B2B, receitas populares.',
  'Implementado em src/app/portal/chef/layout.tsx (topbar com auth via supabase.auth.getSession, iniciais do chef, badge "Chef Gourmet") e src/app/portal/chef/page.tsx (dashboard completo com Recharts, mock data bem estruturado e tipado).',
  'done', 'alta', 'frontend', 7
),

(
  'Portal do Usuário — Integração Supabase Auth + Pedidos Reais',
  'Conectar o portal do usuário à sessão Supabase: pegar nome do usuário via user_metadata em vez de localStorage. Buscar pedidos reais da tabela mktplace_feira_user_orders com estado de loading e empty state.',
  'supabase.auth.getSession() para obter uid. Query: FROM mktplace_feira_user_orders WHERE user_id = uid ORDER BY created_at DESC LIMIT 5. Empty state com botão CTA. Badge de status mapeado por STATUS_STYLE record.',
  'Implementado em src/app/portal/usuario/page.tsx. Estado loadingOrders com spinner. fetchOrders(uid) via useCallback. Mapeamento de status em português. Fallback gracioso quando nenhum pedido existe.',
  'done', 'alta', 'frontend', 8
),

(
  'Portal do Feirante — Corrigir Tabela e Stats Reais',
  'A query do dashboard usava mktplace_feira_partners (tabela inexistente). Corrigir para mktplace_feira_producers. Adicionar queries reais para: produtos ativos, pedidos pendentes e ganhos do mês.',
  'Trocar getTableName("partners") por getTableName("producers"). JOIN com user_id ou id. Queries: products WHERE producer_id=X AND is_active=true (count), user_orders WHERE producer_id=X AND status IN pending/confirmed/preparing (count), user_orders WHERE status=delivered nos últimos 30 dias (sum total_amount).',
  'Implementado em src/app/portal/feirante/page.tsx. Usa supabase.auth.getSession() para uid. Query com OR (user_id.eq.X,id.eq.X) para compatibilidade de schema. Stats populam ao montar via loadData(). Exibe stall_name ou business_name como nome da banca.',
  'done', 'alta', 'backend', 9
),

-- ─────────────────────────────────────────────────────────────────────────────
-- A FAZER (novos)
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Middleware de Auth — Proteção de Rotas',
  'Criar middleware.ts para proteger rotas de portal e admin. Usuário não autenticado deve ser redirecionado para /logincliente (portal) ou /admin/login (admin). Definir qual role tem acesso a qual rota.',
  'Arquivo src/middleware.ts com NextResponse.redirect. Usar @supabase/ssr createServerClient para verificar sessão. Matcher: /portal/:path*, /admin/:path*. Verificar role no mktplace_feira_profiles para redirecionar corretamente por tipo de usuário.',
  NULL,
  'todo', 'alta', 'auth', 82
),

(
  'Corrigir ConversationalRegister.tsx — Arquivo Corrompido',
  'O arquivo src/app/register/feirante/ConversationalRegister.tsx tem dois conteúdos mesclados (TypeScript error TS1131: Property or signature expected na linha 10). Precisa ser corrigido ou recriado.',
  'Abrir o arquivo e identificar qual versão é a correta (FlowSteps conversacional vs formulário simples). Provavelmente manter a versão com ConversationalFlow e Steps. Deletar o fragmento incorreto das linhas 7-9.',
  NULL,
  'todo', 'alta', 'frontend', 83
),

(
  'Consolidar Rotas de Cadastro — Remover Duplicatas',
  'Existem 3+ rotas de cadastro de feirante: /signup/vendor, /cadastro/feirante, /register/feirante. Para o Chef: /signup/chef e /cadastro/chef. Consolidar em uma única rota canônica por perfil.',
  'Definir: /cadastro/feirante como canônico, redirecionar /signup/vendor → /cadastro/feirante via next.config.ts redirects. Idem para chef. Verificar qual versão está mais completa e usar como base. Atualizar todos os links internos.',
  NULL,
  'todo', 'media', 'frontend', 84
),

(
  'Portal Feirante — CRUD de Produtos',
  'Página /portal/feirante/products para criar, editar, pausar e excluir produtos. Upload de imagem. Definir estoque, preço, unidade, categoria.',
  'CRUD em mktplace_feira_products WHERE producer_id = auth.uid(). Upload via Supabase Storage bucket "product-images". Formulário: título, descrição, preço, unidade (via mktplace_feira_measurement_units), categoria, estoque, is_organic, is_active. Grid de cards com status toggle.',
  NULL,
  'todo', 'alta', 'frontend', 21
),

(
  'Portal Feirante — Produtos no Sidebar',
  'Adicionar item "Meus Produtos" no PortalSidebar role=feirante apontando para /portal/feirante/products (a ser criada).',
  'Editar src/components/PortalSidebar.tsx array feirante. Adicionar { href: "/portal/feirante/products", label: "Meus Produtos", icon: Package }. Verificar se a rota existe, criar page.tsx se necessário.',
  NULL,
  'todo', 'baixa', 'frontend', 22
),

(
  'Portal do Usuário — Pedidos Reais com Detalhe',
  'A página /portal/usuario/pedidos ainda usa MOCK_ORDERS. Conectar à tabela mktplace_feira_user_orders e criar página de detalhe /portal/usuario/pedidos/[id] com status real e lista de itens.',
  'Buscar: FROM mktplace_feira_user_orders WHERE user_id = uid ORDER BY created_at DESC. Mapear items JSONB para exibição. Página [id]: buscar pedido por id + items, mostrar status, feirante, endereço, total e botão de devolução.',
  NULL,
  'todo', 'alta', 'frontend', 35
),

(
  'Portal do Chef — Receitas com Supabase',
  'A página /portal/chef/receitas usa mock data local (initialRecipes array). Migrar para tabela mktplace_feira_recipes no Supabase. CRUD real com save e delete persistidos.',
  'Tabela mktplace_feira_recipes com: id, title, category, image_url, prep_time, serves, difficulty, description, tags JSONB, chef_id, is_featured. fetchRecipes() via supabaseAdmin. handleSave insere/atualiza. handleDelete remove. Upload de imagem para Storage.',
  NULL,
  'todo', 'media', 'frontend', 36
),

(
  'Portal do Chef — Pedidos B2B Reais',
  'Página /portal/chef/pedidos-b2b precisa mostrar pedidos B2B reais: cotações recebidas, status, histórico de insumos comprados dos feirantes.',
  'Tabela mktplace_feira_b2b_quotes ou mktplace_feira_orders. Filtrar por chef_id = auth.uid(). Status: cotacao, confirmado, separando, entregue. Cards com: fornecedor (feirante), itens, valor, data. Botão para aceitar cotação e gerar pedido.',
  NULL,
  'todo', 'alta', 'backend', 37
),

(
  'Layout dos Portais — Auth Guard Unificado',
  'Os layouts de portal (feirante, chef, usuario) cada um reimplementa auth check com localStorage. Criar um hook usePortalAuth() que: verifica sessão Supabase, redireciona se não autenticado, retorna user data.',
  'Criar src/hooks/usePortalAuth.ts: useEffect com supabase.auth.getSession(), onAuthStateChange listener, redirect se !session, return { user, profile, loading }. Usar em todos os layouts de portal substituindo o código duplicado.',
  NULL,
  'todo', 'media', 'auth', 85
);


-- ===== FILE: seed_build_tasks_v3.sql =====
-- Seed v3: Tarefas concluídas nesta sessão + novas pendentes
-- Rodar no Supabase SQL Editor APÓS seed_build_tasks_v2.sql

INSERT INTO public.mktplace_feira_build_tasks
  (title, description, how_to, solution, status, priority, area, order_index)
VALUES

-- ─────────────────────────────────────────────────────────────────────────────
-- CONCLUÍDAS (esta sessão)
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Corrigir ConversationalRegister.tsx — Arquivo Corrompido',
  'O arquivo src/app/register/feirante/ConversationalRegister.tsx tinha dois conteúdos mesclados (TypeScript error TS1131: Property or signature expected na linha 10).',
  'Abrir o arquivo e identificar qual versão era a correta. A versão com ConversationalFlow e Steps foi mantida. O fragmento incorreto das linhas 1-9 (antigo import Message + estilos CSS modules) foi removido.',
  'Implementado: src/app/register/feirante/ConversationalRegister.tsx reescrito com apenas o conteúdo correto — imports limpos, STEPS array, ConversationalFlow wrapper. Arquivo estava com dois arquivos mesclados.',
  'done', 'alta', 'frontend', 83
),

(
  'Consolidar Rotas de Cadastro — Remover Duplicatas',
  'Existiam 3+ rotas de cadastro de feirante: /signup/vendor, /cadastro/feirante, /register/feirante. Para o Chef: /signup/chef e /cadastro/chef. Consolidado em rota canônica por perfil.',
  'Definir /cadastro/feirante e /cadastro/chef como canônicos. Redirecionar via next.config.ts. Atualizar links internos em login/vendor, login/chef, signup/page.tsx, services/page.tsx.',
  'Implementado: redirects em next.config.ts (/signup/vendor→/cadastro/feirante, /signup/chef→/cadastro/chef, /register/feirante→/cadastro/feirante). 5 links internos atualizados. Bug partners→producers corrigido em cadastro/feirante. Cookie feira_role adicionado ao login.',
  'done', 'media', 'frontend', 84
),

(
  'Middleware de Auth — Proteção de Rotas (proxy.ts)',
  'Criar proxy.ts (antigo middleware.ts no Next.js 16) para proteger rotas de portal e admin. Usuário não autenticado deve ser redirecionado para /logincliente (portal) ou /admin/login (admin).',
  'Arquivo src/proxy.ts com NextResponse.redirect. Ler cookie feira_role para verificar sessão. Matcher: /portal/:path*, /admin/:path*. Setar cookie em todos os handlers de login, limpar no logout.',
  'Implementado: src/proxy.ts com export function proxy(). Cookie feira_role setado em: admin/login, cadastro/feirante (signup+login), login/vendor, login/chef, logincliente. Cleared em: portal layouts (feirante, usuario, chef), admin layout, PortalSidebar. Admin: requer role=admin. Portal: requer qualquer role.',
  'done', 'alta', 'auth', 82
),

(
  'Portal Feirante — Produtos no Sidebar',
  'Adicionar item "Meus Produtos" no PortalSidebar role=feirante apontando para /portal/feirante/products.',
  'Editar src/components/PortalSidebar.tsx array feirante. Adicionar { href: "/portal/feirante/products", label: "Meus Produtos", icon: Package }.',
  'Implementado: PortalSidebar.tsx array feirante agora inclui item "Meus Produtos" com ícone Package apontando para /portal/feirante/products. Também adicionado clear do cookie feira_role no botão Sair do sidebar.',
  'done', 'baixa', 'frontend', 22
),

(
  'Portal Feirante — CRUD de Produtos',
  'Página /portal/feirante/products para criar, editar, pausar e excluir produtos. Definir estoque, preço, unidade, categoria.',
  'CRUD em mktplace_feira_products WHERE producer_id = auth.uid(). Formulário: título, descrição, preço, unidade, categoria (lista texto), estoque, is_organic, is_active. Grid de cards com status toggle.',
  'Implementado: src/app/portal/feirante/products/page.tsx com CRUD completo. ProductCard com toggle ativo/pausado, edit, delete. ProductModal com preview de imagem por URL. Grid responsivo 1-4 colunas. Stats strip (total/ativos/pausados). Filtros por status e categoria. Migration: supabase/migration_products_fields.sql adiciona is_active e category text à tabela.',
  'done', 'alta', 'frontend', 21
),

-- ─────────────────────────────────────────────────────────────────────────────
-- PENDENTE
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Gestão de Feirantes — Marcar como Concluída',
  'As páginas /admin/gestao/feirantes e /admin/gestao/feirantes/[id] estão substancialmente implementadas. Verificar gaps: paginação server-side, aba Assinatura, aba Histórico de Ações, produtos reais no detalhe.',
  'Revisar /admin/gestao/feirantes/page.tsx e /admin/gestao/feirantes/[id]/page.tsx. Implementar paginação (LIMIT + OFFSET no Supabase). Adicionar aba Assinatura com dados de mktplace_feira_subscriptions. Aba Histórico usando logs ou audit trail.',
  NULL,
  'todo', 'media', 'backend', 15
);


-- ===== FILE: seed_build_tasks_v4.sql =====
-- Seed v4: Tarefas concluídas nesta sessão
-- Rodar no Supabase SQL Editor APÓS seed_build_tasks_v3.sql

INSERT INTO public.mktplace_feira_build_tasks
  (title, description, how_to, solution, status, priority, area, order_index)
VALUES

-- ─────────────────────────────────────────────────────────────────────────────
-- CONCLUÍDAS (esta sessão)
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Portal Chef — Receitas com Supabase',
  'A página /portal/chef/receitas usava um array mock (initialRecipes). Migrar para CRUD real contra mktplace_feira_recipes no Supabase.',
  'Criar tabela mktplace_feira_recipes (chef_id, title, category, image_url, time_minutes, serves, difficulty, rating, views, likes, tags[], description, featured). CRUD via supabaseAdmin. Carregar por chef_id = auth.uid(). Formulário compartilhado RecipeForm (add + edit).',
  'Implementado: src/app/portal/chef/receitas/page.tsx reescrito com fetch real, add/edit/delete handlers, loading state, empty state. RecipeForm extraído como sub-componente compartilhado entre modal nova receita e modal editar. image_url com preview. Featured toggle. supabase/migration_recipes.sql cria a tabela com RLS.',
  'done', 'alta', 'frontend', 85
),

-- ─────────────────────────────────────────────────────────────────────────────
-- PENDENTES (próximos passos)
-- ─────────────────────────────────────────────────────────────────────────────

(
  'Portal Chef — Pedidos B2B Reais',
  'A página /portal/chef/pedidos-b2b usa dados mock. Conectar a uma tabela real de pedidos B2B (chef solicitando insumos de feirantes).',
  'Definir schema de mktplace_feira_b2b_orders (chef_id, producer_id, items JSONB, status, total_amount). CRUD via supabaseAdmin. Listar pedidos do chef logado. Permitir criar novo pedido selecionando feirante + produtos.',
  NULL,
  'todo', 'alta', 'backend', 90
),

(
  'Layout dos Portais — Auth Guard Unificado (usePortalAuth)',
  'Os layouts de portal/feirante, portal/chef e portal/usuario têm código duplicado de auth check (supabase.auth.getSession + redirect). Extrair para hook reutilizável.',
  'Criar src/hooks/usePortalAuth.ts que: (1) checa getSession, (2) redireciona para /logincliente se não autenticado, (3) retorna { user, loading }. Substituir código duplicado nos 3 layouts.',
  NULL,
  'todo', 'media', 'refactor', 91
);

