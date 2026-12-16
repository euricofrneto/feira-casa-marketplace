-- Migration: Logística - Webhooks (API Push Integration)
-- Executar no Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_webhooks (
  id              UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint_url    TEXT        NOT NULL,
  auth_token      TEXT        NOT NULL,
  is_active       BOOLEAN     DEFAULT true,
  events          JSONB       DEFAULT '[]', -- Ex: ["route.created", "route.updated", "delivery.completed", "delivery.failed"]
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_logistics_webhooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_webhooks" ON public.mktplace_feira_logistics_webhooks
  FOR ALL USING (true) WITH CHECK (true);
