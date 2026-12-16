-- Adiciona coluna separada para bairro no POS (antes era concatenado em address)
ALTER TABLE mktplace_feira_pos
  ADD COLUMN IF NOT EXISTS neighborhood TEXT;
