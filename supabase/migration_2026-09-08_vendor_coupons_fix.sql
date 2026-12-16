-- mktplace_feira_coupons (schema.sql) foi desenhada como uma tabela de
-- cupons GLOBAIS (sem dono) — id, code, discount_type, value, min_purchase,
-- active, expires_at. Mas o código de "Cupons de Desconto" do feirante
-- (src/actions/feirante_pages.ts, src/app/portal/feirante/divulgar/
-- produtos/page.tsx) e o de aplicar cupom no checkout (src/actions/
-- purchase.ts) foram escritos assumindo um schema mais rico — com dono
-- (producer_id) e controle de uso (max_uses/uses_count) — que nunca foi
-- migrado, e além disso usando nomes de coluna errados (discount_value,
-- min_order, is_active) que nunca bateram com o schema real. Resultado:
-- criar cupom como feirante falhava com "column ... does not exist", e
-- aplicar cupom no checkout também falhava silenciosamente (erro engolido
-- sem checar).
--
-- Esta migração só ACRESCENTA o que realmente faltava (dono + limite de
-- uso); os nomes de coluna errados foram corrigidos no código para usar os
-- que já existem de verdade (value, min_purchase, active).

alter table mktplace_feira_coupons
  add column if not exists producer_id uuid references mktplace_feira_producers(id) on delete cascade,
  add column if not exists max_uses integer,
  add column if not exists uses_count integer not null default 0;

create index if not exists idx_coupons_producer on mktplace_feira_coupons (producer_id);

notify pgrst, 'reload schema';
