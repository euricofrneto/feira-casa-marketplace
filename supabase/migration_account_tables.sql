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
