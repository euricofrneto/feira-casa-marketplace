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
