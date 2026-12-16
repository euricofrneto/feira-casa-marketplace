-- Migration: Criar tabela de configurações logísticas por cidade
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_configs (
  id            UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  cidade        TEXT        NOT NULL,
  estado        TEXT        NOT NULL,
  cep           TEXT,
  rain_tax      NUMERIC     DEFAULT 0,
  weekend_tax   NUMERIC     DEFAULT 0,
  fairs         JSONB       DEFAULT '[]',
  distance_tiers JSONB      DEFAULT '[]',
  fleet         JSONB       DEFAULT '[]',
  updated_at    TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT mktplace_feira_logistics_configs_cidade_estado_unique UNIQUE (cidade, estado)
);

ALTER TABLE public.mktplace_feira_logistics_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all" ON public.mktplace_feira_logistics_configs
  FOR ALL USING (true) WITH CHECK (true);
