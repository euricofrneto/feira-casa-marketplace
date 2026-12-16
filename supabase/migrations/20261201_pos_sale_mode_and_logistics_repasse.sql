-- 2026-12-01: Adiciona colunas faltantes que o código já usa mas não existiam na tabela

-- 1. mktplace_feira_pos: sale_mode, periodicity, fair_type
--    Usadas em createPosWizardAction / savePosAction (pos_management.ts, pos.ts)
ALTER TABLE mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS sale_mode   TEXT,
  ADD COLUMN IF NOT EXISTS periodicity TEXT,
  ADD COLUMN IF NOT EXISTS fair_type   TEXT;

-- 2. mktplace_feira_user_orders: rastreamento de repasse para empresa de logística
--    Usadas em fetchLogisticsRepasseSummaryAction / markLogisticsRepassePaidAction (logistica.ts)
ALTER TABLE mktplace_feira_user_orders
  ADD COLUMN IF NOT EXISTS logistics_repasse_status TEXT
    DEFAULT 'pending' CHECK (logistics_repasse_status IN ('pending','paid','na')),
  ADD COLUMN IF NOT EXISTS logistics_repasse_paid_at TIMESTAMPTZ;

-- Pedidos sem entrega (retirada) → 'na' (not applicable)
UPDATE mktplace_feira_user_orders
  SET logistics_repasse_status = 'na'
  WHERE (delivery_method IS NULL OR delivery_method != 'delivery')
    AND logistics_repasse_status = 'pending';

-- Índice para busca de pendentes
CREATE INDEX IF NOT EXISTS idx_orders_logistics_repasse
  ON mktplace_feira_user_orders (logistics_repasse_status, created_at DESC)
  WHERE logistics_repasse_status = 'pending';
