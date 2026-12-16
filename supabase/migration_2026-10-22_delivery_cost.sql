-- Custo real da entrega por pedido (o que a empresa de logística cobra de nós:
-- corrida + taxa administrativa). Preenchido pelo admin em Logística > Pedidos.
-- Resultado do frete = frete cobrado do cliente - delivery_cost.
-- Rodar no SQL Editor do Supabase. Idempotente.
ALTER TABLE public.mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS delivery_cost NUMERIC(10,2) CHECK (delivery_cost IS NULL OR delivery_cost >= 0),
  ADD COLUMN IF NOT EXISTS delivery_cost_updated_at TIMESTAMPTZ;
