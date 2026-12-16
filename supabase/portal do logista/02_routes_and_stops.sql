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
