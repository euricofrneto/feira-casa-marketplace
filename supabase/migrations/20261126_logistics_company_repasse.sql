-- Rastreamento de repasse para a empresa de logística por pedido.
-- delivery_cost (já existente) = custo real com a empresa logística
-- logistics_repasse_status    = controle de quando foi efetivamente repassado

ALTER TABLE mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS logistics_repasse_status TEXT
    DEFAULT 'pending'
    CHECK (logistics_repasse_status IN ('pending','paid','na')),
  ADD COLUMN IF NOT EXISTS logistics_repasse_paid_at TIMESTAMPTZ;

-- Pedidos já existentes sem entrega ou sem frete → não aplicável
UPDATE mktplace_feira_user_orders
  SET logistics_repasse_status = 'na'
  WHERE delivery_method IS DISTINCT FROM 'delivery'
     OR COALESCE(delivery_fee, 0) = 0;

-- Índice para busca rápida de pendentes
CREATE INDEX IF NOT EXISTS idx_orders_logistics_repasse
  ON mktplace_feira_user_orders (logistics_repasse_status, created_at DESC)
  WHERE logistics_repasse_status = 'pending';
