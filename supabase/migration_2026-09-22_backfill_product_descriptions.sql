-- Backfill: produtos de feirantes cadastrados sem descrição (bug em
-- fetchProductSuggestionsAction que não selecionava description/category_id/
-- is_organic do catálogo master ao preencher o autocomplete — corrigido em
-- src/actions/pos.ts nesta mesma sessão). Não existe coluna de vínculo entre
-- a linha do feirante e a linha do catálogo master (producer_id IS NULL),
-- então o match é por título (case-insensitive, aparado de espaços).
--
-- Idempotente: só preenche o que está vazio, nunca sobrescreve dado que o
-- feirante já tenha definido manualmente. Seguro rodar mais de uma vez.

WITH master AS (
  SELECT DISTINCT ON (lower(trim(title)))
    id, title, description, category_id, is_organic
  FROM public.mktplace_feira_products
  WHERE producer_id IS NULL
  ORDER BY lower(trim(title)), created_at ASC
)
UPDATE public.mktplace_feira_products AS vendor_row
SET
  description = COALESCE(NULLIF(trim(vendor_row.description), ''), master.description),
  category_id = COALESCE(vendor_row.category_id, master.category_id),
  is_organic  = COALESCE(vendor_row.is_organic, master.is_organic)
FROM master
WHERE vendor_row.producer_id IS NOT NULL
  AND lower(trim(vendor_row.title)) = lower(trim(master.title))
  AND (
    vendor_row.description IS NULL OR trim(vendor_row.description) = ''
    OR vendor_row.category_id IS NULL
    OR vendor_row.is_organic IS NULL
  );

SELECT 'Backfill de descrição/categoria concluído.' AS status;
