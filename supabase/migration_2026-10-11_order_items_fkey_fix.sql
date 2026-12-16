-- O banco tem DUAS tabelas de pedido desde sempre: a legada
-- mktplace_feira_orders (criada por supabase/schema.sql, hoje vazia) e a
-- mktplace_feira_user_orders (criada por migration_account_tables.sql, é a
-- que src/actions/purchase.ts → createOrderAction realmente usa).
--
-- migration_account_tables.sql tentou criar mktplace_feira_order_items já
-- apontando pra user_orders, mas usou "CREATE TABLE IF NOT EXISTS" — como a
-- tabela já existia (criada antes por schema.sql, com FK pra
-- mktplace_feira_orders, a legada), o CREATE não fez nada e a FK antiga
-- ficou. Resultado: todo insert em order_items após um insert bem-sucedido
-- em user_orders falha com
-- "mktplace_feira_order_items_order_id_fkey" (o order_id aponta pra uma
-- tabela vazia que não é a usada pelo checkout).
--
-- Corrige apontando a FK pra tabela certa.

alter table public.mktplace_feira_order_items
  drop constraint if exists mktplace_feira_order_items_order_id_fkey;

alter table public.mktplace_feira_order_items
  add constraint mktplace_feira_order_items_order_id_fkey
  foreign key (order_id) references public.mktplace_feira_user_orders(id) on delete cascade;

notify pgrst, 'reload schema';
