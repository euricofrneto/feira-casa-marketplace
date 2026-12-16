-- Modelos de Implantação / Templates de Setup Automático
CREATE TABLE IF NOT EXISTS public.mktplace_feira_impl_templates (
  id          UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  name        TEXT    NOT NULL,
  category    TEXT    NOT NULL,
  items_count INTEGER NOT NULL DEFAULT 0,
  auto_config BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_impl_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "impl_tmpl_select_public" ON public.mktplace_feira_impl_templates
  FOR SELECT USING (true);
CREATE POLICY "impl_tmpl_write_service" ON public.mktplace_feira_impl_templates
  FOR ALL USING (auth.role() = 'service_role');
