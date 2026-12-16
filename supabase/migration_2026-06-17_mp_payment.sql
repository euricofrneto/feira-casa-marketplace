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
