-- Script de Migração: Campos de Localização para Lojas Físicas
-- Adiciona endereço e coordenadas (lat/lng) na tabela mktplace_feira_pos

DO $$ 
BEGIN
  -- Endereço
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='address') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN address TEXT;
  END IF;

  -- Cidade
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='city') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN city TEXT;
  END IF;

  -- Estado (UF)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='state') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN state TEXT;
  END IF;

  -- CEP
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='zip_code') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN zip_code TEXT;
  END IF;

  -- Latitude
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='lat') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN lat DOUBLE PRECISION;
  END IF;

  -- Longitude
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_pos' AND column_name='lng') THEN
    ALTER TABLE public.mktplace_feira_pos ADD COLUMN lng DOUBLE PRECISION;
  END IF;
END $$;

SELECT 'Campos de localização adicionados com sucesso à tabela mktplace_feira_pos!' AS status;
