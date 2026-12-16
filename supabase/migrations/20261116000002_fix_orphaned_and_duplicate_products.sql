-- =============================================================================
-- DIAGNÓSTICO E LIMPEZA: Produtos órfãos e duplicatas
-- Executar no SQL Editor do Supabase (read-only primeiro para confirmar)
-- =============================================================================

-- ── ETAPA 1: VER duplicatas (apenas leitura) ──────────────────────────────────
SELECT
  producer_id,
  lower(title)                                      AS titulo_normalizado,
  COUNT(*)                                          AS total_duplicatas,
  array_agg(id        ORDER BY updated_at DESC)    AS ids,
  array_agg(pos_id    ORDER BY updated_at DESC)    AS pos_ids,
  array_agg(price     ORDER BY updated_at DESC)    AS precos,
  array_agg(image_url ORDER BY updated_at DESC)    AS imagens,
  array_agg(updated_at ORDER BY updated_at DESC)   AS datas_atualizacao
FROM mktplace_feira_products
WHERE producer_id IS NOT NULL
GROUP BY producer_id, lower(title)
HAVING COUNT(*) > 1
ORDER BY total_duplicatas DESC, titulo_normalizado;

-- ── ETAPA 2: VER produtos desvinculados (pos_id = null) ────────────────────────
-- Estes são os "produtos fantasmas" — existem no banco mas não aparecem na barraca
SELECT
  p.id,
  p.title,
  p.price,
  p.image_url,
  p.pos_id,
  p.created_at,
  p.updated_at,
  pr.stall_name AS nome_barraca
FROM mktplace_feira_products   p
JOIN mktplace_feira_producers  pr ON pr.id = p.producer_id
WHERE p.pos_id IS NULL
  AND p.producer_id IS NOT NULL
ORDER BY p.updated_at DESC;

-- ── ETAPA 3: VER todos os produtos de "leite" (diagnóstico específico) ─────────
SELECT
  id, title, price, image_url, pos_id, producer_id,
  created_at, updated_at
FROM mktplace_feira_products
WHERE lower(title) LIKE '%leite%'
ORDER BY updated_at DESC;

-- =============================================================================
-- CORREÇÃO — descomente e ajuste os IDs após confirmar os resultados acima
-- =============================================================================

-- A) Relinkar produto desvinculado ao POS correto
-- (substitua <PRODUCT_ID> e <POS_ID> pelos valores do diagnóstico)
/*
UPDATE mktplace_feira_products
SET pos_id    = '<POS_ID>',
    updated_at = now()
WHERE id = '<PRODUCT_ID>'
  AND pos_id IS NULL;
*/

-- B) Remover duplicatas — mantém o mais recente com preço, deleta os demais
-- ATENÇÃO: revisar o SELECT de diagnóstico antes de executar o DELETE
/*
DELETE FROM mktplace_feira_products
WHERE id IN (
  SELECT unnest(ids[2:array_length(ids,1)])   -- mantém o primeiro (pos 1 = mais recente)
  FROM (
    SELECT
      array_agg(id ORDER BY
        CASE WHEN price > 0 THEN 0 ELSE 1 END,  -- preferir quem tem preço
        updated_at DESC
      ) AS ids
    FROM mktplace_feira_products
    WHERE producer_id IS NOT NULL
    GROUP BY producer_id, lower(title)
    HAVING COUNT(*) > 1
  ) dup
);
*/
