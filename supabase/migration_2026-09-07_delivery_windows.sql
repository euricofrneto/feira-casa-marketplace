-- src/actions/delivery_windows.ts já existia (fetchZoneDeliveryWindows,
-- saveZoneDeliveryWindow, fetchPosDeliveryWindows, savePosDeliveryWindow
-- etc.) mas as DUAS tabelas que ele lê/grava nunca foram criadas no banco —
-- toda vez que o admin configurava corte/início/fim de entrega em Gestão de
-- Rotas, o insert falhava em silêncio (o código não checava o retorno), e a
-- tela de "Horários e Entregas" do feirante sempre mostrava vazio porque as
-- linhas nunca existiram de verdade.

create table if not exists mktplace_feira_zone_delivery_windows (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references mktplace_feira_delivery_zones(id) on delete cascade,
  cutoff_day text not null,
  cutoff_time text not null,
  window_day text not null,
  window_start text not null,
  window_end text not null,
  method text not null default 'Todos',
  interval_min integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (zone_id, window_day)
);

create table if not exists mktplace_feira_pos_delivery_windows (
  id uuid primary key default gen_random_uuid(),
  pos_id uuid not null references mktplace_feira_pos(id) on delete cascade,
  cutoff_day text not null,
  cutoff_time text not null,
  window_day text not null,
  window_start text not null,
  window_end text not null,
  method text not null default 'Todos',
  interval_min integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pos_id, window_day)
);

alter table mktplace_feira_zone_delivery_windows enable row level security;
alter table mktplace_feira_pos_delivery_windows enable row level security;

-- Só o service-role (usado internamente por delivery_windows.ts, sempre
-- server-side) toca essas tabelas — nem anon nem authenticated têm policy
-- nenhuma aqui de propósito, então RLS bloqueia qualquer acesso direto via
-- API pública/chave anônima.

notify pgrst, 'reload schema';
