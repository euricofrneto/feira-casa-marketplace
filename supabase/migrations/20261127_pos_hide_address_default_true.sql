-- Lojas físicas mostram apenas Bairro + Cidade por padrão.
-- O endereço completo só aparece após confirmação do pedido (retirada)
-- ou é passado diretamente à empresa logística (entrega).

-- 1. Muda o DEFAULT para true: novos PDVs de loja física são protegidos por padrão
ALTER TABLE mktplace_feira_pos
  ALTER COLUMN hide_exact_address SET DEFAULT true;

-- 2. Aplica a proteção em todos os PDVs de loja física já existentes
UPDATE mktplace_feira_pos
  SET hide_exact_address = true
  WHERE type = 'loja_fisica'
    AND (hide_exact_address IS NULL OR hide_exact_address = false);
