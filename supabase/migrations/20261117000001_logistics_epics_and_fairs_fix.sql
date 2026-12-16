-- =============================================================================
-- Migration: Correção de Feiras Ativas + Épicos 1, 2 e 3 de Logística
-- =============================================================================

-- 1. Ativar feiras cujo status comercial é 'Ativo'
UPDATE public.mktplace_feira_fairs
SET is_active = true,
    updated_at = now()
WHERE status = 'Ativo'
  AND is_active = false;

-- 2. Adicionar role 'courier' ao enum user_role e colunas em mktplace_feira_couriers
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'courier';

ALTER TABLE public.mktplace_feira_couriers
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS cidade text DEFAULT 'Brasília',
  ADD COLUMN IF NOT EXISTS estado text DEFAULT 'DF',
  ADD COLUMN IF NOT EXISTS delivery_zone_id uuid REFERENCES public.mktplace_feira_delivery_zones(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3. Tabelas de frota, motoristas, rotas diárias, paradas e payouts
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_zone_id uuid REFERENCES public.mktplace_feira_delivery_zones(id) ON DELETE CASCADE,
  name text NOT NULL,
  vehicle_type text NOT NULL DEFAULT 'moto',
  plate text,
  capacity_kg numeric(10,2) DEFAULT 30,
  status text NOT NULL DEFAULT 'ativo',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid REFERENCES public.mktplace_feira_couriers(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  vehicle_id uuid REFERENCES public.mktplace_feira_logistics_vehicles(id) ON DELETE SET NULL,
  delivery_zone_id uuid REFERENCES public.mktplace_feira_delivery_zones(id) ON DELETE SET NULL,
  name text NOT NULL,
  phone text,
  city text,
  state text,
  status text NOT NULL DEFAULT 'ativo',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_zone_id uuid REFERENCES public.mktplace_feira_delivery_zones(id) ON DELETE SET NULL,
  driver_id uuid REFERENCES public.mktplace_feira_logistics_drivers(id) ON DELETE SET NULL,
  courier_id uuid REFERENCES public.mktplace_feira_couriers(id) ON DELETE SET NULL,
  vehicle_id uuid REFERENCES public.mktplace_feira_logistics_vehicles(id) ON DELETE SET NULL,
  city text NOT NULL,
  state text NOT NULL DEFAULT 'DF',
  route_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'planejada',
  total_stops integer NOT NULL DEFAULT 0,
  completed_stops integer NOT NULL DEFAULT 0,
  total_distance_km numeric(10,2) DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_route_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES public.mktplace_feira_logistics_routes(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.mktplace_feira_user_orders(id) ON DELETE SET NULL,
  stop_order integer NOT NULL DEFAULT 1,
  customer_name text,
  address text,
  lat double precision,
  lng double precision,
  status text NOT NULL DEFAULT 'pendente',
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.mktplace_feira_logistics_route_stops
  DROP CONSTRAINT IF EXISTS logistics_route_stops_order_id_fkey,
  DROP CONSTRAINT IF EXISTS mktplace_feira_logistics_route_stops_order_id_fkey;

ALTER TABLE public.mktplace_feira_logistics_route_stops
  ADD CONSTRAINT mktplace_feira_logistics_route_stops_order_id_fkey
  FOREIGN KEY (order_id) REFERENCES public.mktplace_feira_user_orders(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES public.mktplace_feira_couriers(id) ON DELETE CASCADE,
  period_start date NOT NULL DEFAULT (CURRENT_DATE - INTERVAL '7 days')::date,
  period_end date NOT NULL DEFAULT CURRENT_DATE,
  deliveries_count integer NOT NULL DEFAULT 0,
  rate_per_delivery numeric(10,2) NOT NULL DEFAULT 12.00,
  total_amount numeric(10,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pendente',
  paid_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.mktplace_feira_logistics_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_route_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_payouts ENABLE ROW LEVEL SECURITY;
