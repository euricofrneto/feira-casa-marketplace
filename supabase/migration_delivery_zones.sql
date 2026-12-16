-- Migration: Criar tabela de zonas de entrega (schema public)
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade      TEXT        NOT NULL,
  estado      CHAR(2)     NOT NULL,
  cep         TEXT        NOT NULL,
  tipos_frete TEXT[]      NOT NULL DEFAULT '{}',
  parceiro    TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'ativa',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT delivery_zones_cidade_estado_unique UNIQUE (cidade, estado)
);

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all" ON public.delivery_zones;
CREATE POLICY "allow_all" ON public.delivery_zones
  FOR ALL USING (true) WITH CHECK (true);
