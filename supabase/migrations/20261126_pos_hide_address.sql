-- Privacidade de endereço residencial: produtores podem ocultar o endereço
-- exato do mapa público, exibindo apenas bairro/cidade/UF.
ALTER TABLE mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS hide_exact_address BOOLEAN DEFAULT false;
