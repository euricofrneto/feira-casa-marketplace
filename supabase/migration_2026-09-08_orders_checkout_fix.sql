-- supabase/migration_complete_purchase_system.sql foi escrito faz tempo com
-- o schema certo de pedidos (customer_id, delivery_method, subtotal,
-- total_amount, carrinho persistente etc.) mas NUNCA foi executado neste
-- banco — confirmado consultando a API REST diretamente: mktplace_feira_
-- user_orders/order_items ainda têm o schema antigo e mais simples de
-- migration_account_tables.sql, e mktplace_feira_carts/cart_items nem
-- existem. Isso significa que TODA finalização de compra real
-- (src/actions/purchase.ts → createOrderAction) falha desde sempre.
--
-- Em vez de rodar o DROP TABLE...CASCADE + CREATE do arquivo original (que
-- derrubaria a foreign key que mktplace_feira_order_seals já tem para
-- user_orders.id), esta migração reconcilia por ADD COLUMN — as tabelas
-- afetadas estão vazias (confirmado), então é seguro, e nenhuma constraint
-- existente é tocada.

-- ── 1. Taxonomia de display_id (UC/US/UR) ───────────────────────────────

create sequence if not exists seq_user_display_id start 1000000 increment 1;

create or replace function generate_display_id(prefix text) returns text as $$
begin
  return prefix || '-' || lpad(nextval('seq_user_display_id')::text, 8, '0');
end;
$$ language plpgsql;

alter table public.mktplace_feira_userb2c
  add column if not exists display_id text unique,
  add column if not exists user_type  text not null default 'UC';

update public.mktplace_feira_userb2c
set display_id = generate_display_id('UC')
where display_id is null;

create or replace function fn_assign_uc_display_id()
returns trigger as $$
begin
  if new.display_id is null then
    new.display_id := generate_display_id('UC');
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_assign_uc_display_id on public.mktplace_feira_userb2c;
create trigger trg_assign_uc_display_id
  before insert on public.mktplace_feira_userb2c
  for each row execute function fn_assign_uc_display_id();

alter table public.mktplace_feira_partners
  add column if not exists display_id text unique;

update public.mktplace_feira_partners
set display_id = generate_display_id(
  case when user_type in ('chef', 'restaurante') then 'UR' else 'US' end
)
where display_id is null;

create or replace function fn_assign_us_display_id()
returns trigger as $$
begin
  if new.display_id is null then
    new.display_id := generate_display_id(
      case when new.user_type in ('chef', 'restaurante') then 'UR' else 'US' end
    );
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_assign_us_display_id on public.mktplace_feira_partners;
create trigger trg_assign_us_display_id
  before insert on public.mktplace_feira_partners
  for each row execute function fn_assign_us_display_id();

-- ── 2. Carrinho persistente (não existia) ───────────────────────────────

create table if not exists public.mktplace_feira_carts (
  id         uuid    default gen_random_uuid() primary key,
  user_id    uuid    not null,
  session_id text,
  status     text    not null default 'active',
  coupon_code text,
  discount_amount numeric(10,2) default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.mktplace_feira_cart_items (
  id             uuid    default gen_random_uuid() primary key,
  cart_id        uuid    not null references public.mktplace_feira_carts(id) on delete cascade,
  product_id     uuid    not null references public.mktplace_feira_products(id) on delete cascade,
  quantity       integer not null default 1,
  unit_price     numeric(10,2) not null,
  variation_data jsonb   default '{}',
  notes          text,
  created_at     timestamptz default now(),
  unique (cart_id, product_id)
);

alter table public.mktplace_feira_carts      enable row level security;
alter table public.mktplace_feira_cart_items enable row level security;

drop policy if exists "cart_owner" on public.mktplace_feira_carts;
create policy "cart_owner" on public.mktplace_feira_carts
  for all using (user_id = auth.uid());

drop policy if exists "cart_items_owner" on public.mktplace_feira_cart_items;
create policy "cart_items_owner" on public.mktplace_feira_cart_items
  for all using (
    cart_id in (select id from public.mktplace_feira_carts where user_id = auth.uid())
  );

-- ── 3. Reconcilia mktplace_feira_user_orders com o schema real de checkout ──

alter table public.mktplace_feira_user_orders
  add column if not exists customer_id         uuid,
  add column if not exists customer_display_id  text,
  add column if not exists cart_id              uuid references public.mktplace_feira_carts(id),
  add column if not exists delivery_method      text default 'delivery',
  add column if not exists delivery_address     jsonb default '{}',
  add column if not exists delivery_fee         numeric(10,2) default 0,
  add column if not exists scheduled_date       date,
  add column if not exists scheduled_time       text,
  add column if not exists subtotal             numeric(10,2),
  add column if not exists discount_amount      numeric(10,2) default 0,
  add column if not exists coupon_code          text,
  add column if not exists service_fee          numeric(10,2) default 0,
  add column if not exists total_amount         numeric(10,2),
  add column if not exists payment_gateway      text,
  add column if not exists gateway_payment_id   text,
  add column if not exists gateway_status       text,
  add column if not exists paid_at              timestamptz,
  add column if not exists cancellation_reason  text,
  add column if not exists ip_address           text,
  add column if not exists user_agent           text;

-- Tabela está vazia (confirmado) — seguro exigir NOT NULL nas colunas que
-- o checkout sempre preenche.
alter table public.mktplace_feira_user_orders
  alter column customer_id set not null,
  alter column subtotal set not null,
  alter column total_amount set not null;

create or replace function generate_order_number() returns text as $$
declare
  today text := to_char(now(), 'YYYYMMDD');
  seq   bigint;
begin
  select count(*)+1 into seq
  from public.mktplace_feira_user_orders
  where created_at::date = now()::date;
  return 'ORD-' || today || '-' || lpad(seq::text, 4, '0');
end;
$$ language plpgsql;

create or replace function fn_set_order_number()
returns trigger as $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number := generate_order_number();
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_set_order_number on public.mktplace_feira_user_orders;
create trigger trg_set_order_number
  before insert on public.mktplace_feira_user_orders
  for each row execute function fn_set_order_number();

alter table public.mktplace_feira_user_orders enable row level security;
alter table public.mktplace_feira_order_items enable row level security;

-- Policy adicional por customer_id — as policies antigas por user_id
-- (migration_account_tables.sql) continuam valendo; RLS combina múltiplas
-- policies de SELECT com OR, então isso não quebra nada existente.
drop policy if exists "order_owner_read" on public.mktplace_feira_user_orders;
create policy "order_owner_read" on public.mktplace_feira_user_orders
  for select using (customer_id = auth.uid());

create index if not exists idx_orders_customer on public.mktplace_feira_user_orders (customer_id);
create index if not exists idx_orders_status   on public.mktplace_feira_user_orders (status);
create index if not exists idx_orders_created  on public.mktplace_feira_user_orders (created_at desc);

-- ── 4. Reconcilia mktplace_feira_order_items ─────────────────────────────

alter table public.mktplace_feira_order_items
  add column if not exists product_title  text,
  add column if not exists product_image  text,
  add column if not exists unit_price     numeric(10,2),
  add column if not exists total_price    numeric(10,2),
  add column if not exists variation_data jsonb default '{}',
  add column if not exists created_at     timestamptz default now();

alter table public.mktplace_feira_order_items
  alter column product_title set not null,
  alter column unit_price set not null,
  alter column total_price set not null;

drop policy if exists "order_items_owner_read" on public.mktplace_feira_order_items;
create policy "order_items_owner_read" on public.mktplace_feira_order_items
  for select using (
    order_id in (select id from public.mktplace_feira_user_orders where customer_id = auth.uid())
  );

create index if not exists idx_order_items_producer on public.mktplace_feira_order_items (producer_id);

notify pgrst, 'reload schema';
