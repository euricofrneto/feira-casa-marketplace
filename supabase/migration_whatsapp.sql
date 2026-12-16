-- WhatsApp Integration Config (Evolution GO API)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  instance_name TEXT NOT NULL DEFAULT 'feira-casa',
  instance_id TEXT DEFAULT '',
  api_url TEXT NOT NULL DEFAULT 'http://localhost:4000',
  admin_token TEXT NOT NULL DEFAULT '',
  instance_token TEXT NOT NULL DEFAULT '',
  phone_number TEXT,
  is_connected BOOLEAN DEFAULT false,
  webhook_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Migrate existing rows: rename api_key -> instance_token (idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'mktplace_feira_whatsapp_config'
      AND column_name = 'api_key'
  ) THEN
    ALTER TABLE public.mktplace_feira_whatsapp_config
      ADD COLUMN IF NOT EXISTS instance_token TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS admin_token TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS instance_id TEXT DEFAULT '';
    UPDATE public.mktplace_feira_whatsapp_config SET instance_token = api_key WHERE instance_token = '';
    ALTER TABLE public.mktplace_feira_whatsapp_config DROP COLUMN IF EXISTS api_key;
  END IF;
END $$;

ALTER TABLE public.mktplace_feira_whatsapp_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Somente admin acessa config WA" ON public.mktplace_feira_whatsapp_config;
CREATE POLICY "Somente admin acessa config WA" ON public.mktplace_feira_whatsapp_config
  FOR ALL USING (public.is_admin());

-- WhatsApp Message Templates
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_templates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  event_type TEXT NOT NULL, -- 'order_confirmed','order_preparing','order_shipped','order_delivered','order_cancelled','tracking_link'
  message TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(event_type)
);

ALTER TABLE public.mktplace_feira_whatsapp_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Somente admin acessa templates WA" ON public.mktplace_feira_whatsapp_templates;
CREATE POLICY "Somente admin acessa templates WA" ON public.mktplace_feira_whatsapp_templates
  FOR ALL USING (public.is_admin());

-- WhatsApp Message Log
CREATE TABLE IF NOT EXISTS public.mktplace_feira_whatsapp_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  event_type TEXT,
  order_id TEXT,
  status TEXT DEFAULT 'sent', -- 'sent','failed','delivered'
  error_message TEXT,
  sent_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_whatsapp_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin vê logs WA" ON public.mktplace_feira_whatsapp_logs;
CREATE POLICY "Admin vê logs WA" ON public.mktplace_feira_whatsapp_logs
  FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "Sistema insere logs WA" ON public.mktplace_feira_whatsapp_logs;
CREATE POLICY "Sistema insere logs WA" ON public.mktplace_feira_whatsapp_logs
  FOR INSERT WITH CHECK (true);

-- Default message templates
INSERT INTO public.mktplace_feira_whatsapp_templates (name, event_type, message) VALUES
  ('Pedido Confirmado', 'order_confirmed', '✅ *Pedido Confirmado!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* foi confirmado e está sendo preparado.\n\n💰 Total: R$ {{total}}\n📍 Entrega em: {{address}}\n\nObrigado por comprar na *Feira.Casa*! 🌿'),
  ('Pedido em Preparo', 'order_preparing', '🛒 *Pedido em Preparo!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* está sendo separado com carinho pelos nossos feirantes.\n\nVocê receberá uma nova mensagem quando sair para entrega. 📦'),
  ('Saiu para Entrega', 'order_shipped', '🚴 *Saiu para Entrega!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* saiu para entrega!\n\n📍 Acompanhe em tempo real: {{tracking_link}}\n\nPrevisão de chegada: 30-45 minutos. 🕐'),
  ('Pedido Entregue', 'order_delivered', '🎉 *Pedido Entregue!*\n\nOlá, {{customer_name}}! Seu pedido *#{{order_number}}* foi entregue com sucesso!\n\nEsperamos que você aproveite os produtos fresquinhos da feira! 🥬🍎\n\nAvalie sua experiência: {{review_link}}'),
  ('Pedido Cancelado', 'order_cancelled', '❌ *Pedido Cancelado*\n\nOlá, {{customer_name}}. Seu pedido *#{{order_number}}* foi cancelado.\n\nMotivo: {{reason}}\n\nQualquer dúvida, entre em contato conosco. 💬'),
  ('Link de Rastreamento', 'tracking_link', '📍 *Rastreie seu Pedido*\n\nOlá, {{customer_name}}! Aqui está o link para rastrear seu entregador em tempo real:\n\n🗺️ {{tracking_link}}\n\nPedido: *#{{order_number}}*')
ON CONFLICT (event_type) DO NOTHING;
