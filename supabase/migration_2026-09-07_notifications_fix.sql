-- src/lib/notify.ts grava {user_id, title, message, type, link, read} toda vez
-- que um pedido é criado/confirmado/selado, mas a coluna `link` nunca existiu
-- em mktplace_feira_notifications — o insert falhava em silêncio (o catch em
-- notify.ts existe de propósito, pra nunca quebrar o fluxo de pedido), então
-- NENHUMA notificação de pedido jamais chegou a um feirante ou cliente.
-- src/components/PortalTopbar.tsx também lê/grava uma coluna `archived` que
-- nunca existiu, então "Arquivar" no sino de notificações do portal sempre
-- falhava silenciosamente também.

alter table mktplace_feira_notifications
  add column if not exists link text,
  add column if not exists archived boolean not null default false;

-- Só existiam policies de SELECT e UPDATE (schema.sql) — sem DELETE, o botão
-- "Deletar" do sino de notificações (PortalTopbar.tsx) removia a linha da
-- tela mas nunca de fato apagava no banco; um refresh trazia a notificação
-- de volta.
drop policy if exists "Usuários deletam suas notificações" on mktplace_feira_notifications;
create policy "Usuários deletam suas notificações" on mktplace_feira_notifications
  for delete using (auth.uid() = user_id);

notify pgrst, 'reload schema';
