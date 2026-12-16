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
