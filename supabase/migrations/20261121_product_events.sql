-- Tabela de eventos de produto para inteligência de mercado
-- Alimentada pelo GTM/dataLayer via /api/events/track
-- Usada pelo painel em /admin/bim/mercado

CREATE TABLE IF NOT EXISTS public.mktplace_feira_product_events (
  id          uuid          DEFAULT gen_random_uuid() PRIMARY KEY,
  event_type  text          NOT NULL,       -- view_item | add_to_cart | remove_from_cart | begin_checkout | purchase
  product_id  uuid          REFERENCES mktplace_feira_recipes(id) ON DELETE SET NULL,
  product_name text,                        -- cópia denormalizada do título (sobrevive a remoção do produto)
  producer_id  uuid          REFERENCES mktplace_feira_producers(id) ON DELETE SET NULL,
  quantity    integer       DEFAULT 1,
  price       numeric(10,2),               -- preço unitário
  value       numeric(10,2),               -- quantity * price
  order_id    uuid,                         -- preenchido só em 'purchase'
  session_id  text,                         -- ID anônimo de sessão (sessionStorage)
  created_at  timestamptz   DEFAULT now()
);

-- Índices para as queries do painel de mercado
CREATE INDEX IF NOT EXISTS idx_pfe_event_type   ON mktplace_feira_product_events(event_type);
CREATE INDEX IF NOT EXISTS idx_pfe_product       ON mktplace_feira_product_events(product_id);
CREATE INDEX IF NOT EXISTS idx_pfe_producer      ON mktplace_feira_product_events(producer_id);
CREATE INDEX IF NOT EXISTS idx_pfe_created_at    ON mktplace_feira_product_events(created_at DESC);

-- RLS: apenas service-role (supabaseAdmin) grava; leitura bloqueada para anon/authenticated
ALTER TABLE mktplace_feira_product_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all" ON mktplace_feira_product_events
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ─────────────────────────────────────────────────────────────────
-- QUERIES ÚTEIS PARA O PAINEL (rodar no Supabase SQL Editor)
-- ─────────────────────────────────────────────────────────────────

-- 1. Top 20 produtos mais visualizados (últimos 30 dias)
/*
SELECT
  product_id,
  product_name,
  COUNT(*) FILTER (WHERE event_type = 'view_item')   AS views,
  COUNT(*) FILTER (WHERE event_type = 'add_to_cart') AS carts,
  COUNT(*) FILTER (WHERE event_type = 'purchase')    AS purchases,
  SUM(value) FILTER (WHERE event_type = 'purchase')  AS revenue,
  ROUND(
    COUNT(*) FILTER (WHERE event_type = 'purchase')::numeric
    / NULLIF(COUNT(*) FILTER (WHERE event_type = 'add_to_cart'), 0) * 100,
    1
  ) AS conversion_pct
FROM mktplace_feira_product_events
WHERE created_at >= now() - interval '30 days'
  AND product_id IS NOT NULL
GROUP BY product_id, product_name
ORDER BY views DESC
LIMIT 20;
*/

-- 2. Top feirantes por receita (últimos 30 dias)
/*
SELECT
  e.producer_id,
  p.stall_name AS feirante,
  COUNT(*) FILTER (WHERE e.event_type = 'view_item')   AS views,
  COUNT(*) FILTER (WHERE e.event_type = 'add_to_cart') AS carts,
  COUNT(*) FILTER (WHERE e.event_type = 'purchase')    AS purchases,
  COALESCE(SUM(e.value) FILTER (WHERE e.event_type = 'purchase'), 0) AS receita
FROM mktplace_feira_product_events e
LEFT JOIN mktplace_feira_producers p ON p.id = e.producer_id
WHERE e.created_at >= now() - interval '30 days'
  AND e.producer_id IS NOT NULL
GROUP BY e.producer_id, p.stall_name
ORDER BY receita DESC
LIMIT 20;
*/

-- 3. Produtos que entram no carrinho mas nunca são comprados (oportunidade de price/UX fix)
/*
SELECT
  product_id,
  product_name,
  COUNT(*) FILTER (WHERE event_type = 'add_to_cart') AS carts,
  COUNT(*) FILTER (WHERE event_type = 'purchase')    AS purchases,
  ROUND(
    (1 - COUNT(*) FILTER (WHERE event_type = 'purchase')::numeric
        / NULLIF(COUNT(*) FILTER (WHERE event_type = 'add_to_cart'), 0)) * 100,
    1
  ) AS abandono_pct
FROM mktplace_feira_product_events
WHERE created_at >= now() - interval '30 days'
  AND product_id IS NOT NULL
GROUP BY product_id, product_name
HAVING COUNT(*) FILTER (WHERE event_type = 'add_to_cart') >= 3
ORDER BY abandono_pct DESC
LIMIT 20;
*/

-- 4. Funil geral (últimos 7 dias)
/*
SELECT
  event_type,
  COUNT(*)       AS total_eventos,
  COUNT(DISTINCT session_id) AS sessoes_unicas
FROM mktplace_feira_product_events
WHERE created_at >= now() - interval '7 days'
GROUP BY event_type
ORDER BY total_eventos DESC;
*/

-- 5. Volume de eventos por dia (últimos 30 dias) — para gráfico de tendência
/*
SELECT
  date_trunc('day', created_at) AS dia,
  event_type,
  COUNT(*) AS total
FROM mktplace_feira_product_events
WHERE created_at >= now() - interval '30 days'
GROUP BY dia, event_type
ORDER BY dia, event_type;
*/
