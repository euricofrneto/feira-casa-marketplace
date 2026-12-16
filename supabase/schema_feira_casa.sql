-- SCRIPT DE CRIAÇÃO DO SCHEMA E TABELAS - FEIRA.CASA
-- Este script cria o schema customizado 'feira.casa' e todas as tabelas necessárias.

-- 1. CRIAÇÃO DO SCHEMA
CREATE SCHEMA IF NOT EXISTS "feira.casa";

-- 2. EXTENSÕES E ENUMS (No schema public para compartilhamento ou feira.casa se preferir)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Criando Enums dentro do schema feira.casa
DO $$ BEGIN
    CREATE TYPE "feira.casa".user_role AS ENUM (
        'admin', 
        'feirante', 
        'chef', 
        'entregador', 
        'cliente', 
        'franqueado',
        'atacadista',
        'customer' -- fallback
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "feira.casa".order_status AS ENUM (
        'pending', 
        'paid', 
        'preparing', 
        'shipped', 
        'delivered', 
        'cancelled',
        'refunded'
    );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 3. TABELAS

-- Perfis de Usuário
CREATE TABLE IF NOT EXISTS "feira.casa".profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  user_type "feira.casa".user_role DEFAULT 'cliente',
  avatar_url TEXT,
  phone TEXT,
  cpf_cnpj TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Franquias / Regiões
CREATE TABLE IF NOT EXISTS "feira.casa".franchises (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id UUID REFERENCES "feira.casa".profiles(id),
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Feiras Físicas
CREATE TABLE IF NOT EXISTS "feira.casa".fairs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  franchise_id UUID REFERENCES "feira.casa".franchises(id),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  neighborhood TEXT,
  city TEXT NOT NULL,
  latitude NUMERIC,
  longitude NUMERIC,
  operating_hours JSONB, -- Ex: {"sunday": "07:00-13:00"}
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bancas / Expositores (Vendors)
CREATE TABLE IF NOT EXISTS "feira.casa".expositors (
  id UUID REFERENCES "feira.casa".profiles(id) ON DELETE CASCADE PRIMARY KEY,
  fair_id UUID REFERENCES "feira.casa".fairs(id),
  stall_name TEXT NOT NULL,
  description TEXT,
  logo_url TEXT,
  banner_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  rating NUMERIC(2,1) DEFAULT 5.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Categorias de Produtos
CREATE TABLE IF NOT EXISTS "feira.casa".categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Produtos
CREATE TABLE IF NOT EXISTS "feira.casa".products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  expositor_id UUID REFERENCES "feira.casa".expositors(id) ON DELETE CASCADE,
  category_id UUID REFERENCES "feira.casa".categories(id),
  title TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10,2) NOT NULL,
  unit TEXT NOT NULL, -- kg, un, maço, etc
  image_url TEXT,
  stock INTEGER DEFAULT 0,
  is_organic BOOLEAN DEFAULT FALSE,
  is_promotion BOOLEAN DEFAULT FALSE,
  promotion_price NUMERIC(10,2),
  tags TEXT[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Receitas (Chefs)
CREATE TABLE IF NOT EXISTS "feira.casa".recipes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  chef_id UUID REFERENCES "feira.casa".profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  ingredients JSONB,
  instructions TEXT,
  image_url TEXT,
  prep_time TEXT,
  difficulty TEXT,
  servings TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- B2B / Atacado: Contratos
CREATE TABLE IF NOT EXISTS "feira.casa".b2b_contracts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  atacadista_id UUID REFERENCES "feira.casa".profiles(id),
  client_id UUID REFERENCES "feira.casa".profiles(id),
  category TEXT,
  credit_limit NUMERIC(10,2),
  status TEXT DEFAULT 'pending', -- pending, active, suspended
  renewal_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Marketing: Banners e Tablóides
CREATE TABLE IF NOT EXISTS "feira.casa".marketing_assets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL, -- banner, tabloid, notification
  title TEXT NOT NULL,
  image_url TEXT,
  link_url TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pedidos
CREATE TABLE IF NOT EXISTS "feira.casa".orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_id UUID REFERENCES "feira.casa".profiles(id),
  total_amount NUMERIC(10,2) NOT NULL,
  status "feira.casa".order_status DEFAULT 'pending',
  payment_method TEXT,
  delivery_address JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Itens do Pedido
CREATE TABLE IF NOT EXISTS "feira.casa".order_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID REFERENCES "feira.casa".orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES "feira.casa".products(id),
  quantity INTEGER NOT NULL,
  unit_price NUMERIC(10,2) NOT NULL
);

-- Logística: Rotas
CREATE TABLE IF NOT EXISTS "feira.casa".logistics_routes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  driver_id UUID REFERENCES "feira.casa".profiles(id),
  status TEXT DEFAULT 'idle', -- idle, in_transit, completed
  current_location JSONB,
  orders_ids UUID[],
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TRIGGERS AUTOMÁTICOS

-- Função para criar perfil automaticamente no cadastro (Auth Hook)
CREATE OR REPLACE FUNCTION "feira.casa".handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO "feira.casa".profiles (id, email, full_name, user_type)
  VALUES (
    new.id, 
    new.email, 
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    COALESCE((new.raw_user_meta_data->>'user_type')::"feira.casa".user_role, 'cliente'::"feira.casa".user_role)
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger no schema auth (sempre disparado pelo Supabase)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE "feira.casa".handle_new_user();

-- Trigger para updated_at genérico
CREATE OR REPLACE FUNCTION "feira.casa".update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Aplicando o trigger de updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON "feira.casa".profiles FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_franchises_updated_at BEFORE UPDATE ON "feira.casa".franchises FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_expositors_updated_at BEFORE UPDATE ON "feira.casa".expositors FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON "feira.casa".products FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_recipes_updated_at BEFORE UPDATE ON "feira.casa".recipes FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_b2b_contracts_updated_at BEFORE UPDATE ON "feira.casa".b2b_contracts FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON "feira.casa".orders FOR EACH ROW EXECUTE PROCEDURE "feira.casa".update_updated_at_column();

-- 5. SEGURANÇA (RLS)
ALTER TABLE "feira.casa".profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feira.casa".expositors ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feira.casa".products ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feira.casa".orders ENABLE ROW LEVEL SECURITY;

-- Políticas Simplificadas (Exemplos)
CREATE POLICY "Profiles são visíveis por todos" ON "feira.casa".profiles FOR SELECT USING (true);
CREATE POLICY "Usuários editam próprio perfil" ON "feira.casa".profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Expositores são públicos" ON "feira.casa".expositors FOR SELECT USING (true);
CREATE POLICY "Produtos são públicos" ON "feira.casa".products FOR SELECT USING (true);

-- 6. DADOS INICIAIS (SEED)
INSERT INTO "feira.casa".categories (name, icon, slug) VALUES
('Frutas', 'Apple', 'frutas'),
('Legumes', 'Carrot', 'legumes'),
('Verduras', 'Leaf', 'verduras'),
('Ovos e Laticínios', 'Egg', 'ovos-laticinios'),
('Grãos e Temperos', 'Wheat', 'graos-temperos'),
('Padaria', 'Bread', 'padaria'),
('Peixaria', 'Fish', 'peixaria'),
('Açougue', 'Beef', 'acougue')
ON CONFLICT (slug) DO NOTHING;
