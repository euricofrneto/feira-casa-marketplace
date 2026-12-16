-- WhatsApp Business: API oficial (Meta) + não oficial (EvoGo/Evolution API),
-- conversas reais (inbound+outbound), grupos (EvoGo) e insights/feedback.
-- Ver plano: WhatsApp Business — API Oficial (Meta) + Não Oficial (EvoGo),
-- Conversas, Grupos e Insights.
-- Config da API oficial da Meta (separada de mktplace_feira_whatsapp_config,
-- que é do EvoGo — modelos de autenticação completamente diferentes).
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_official_config (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  waba_id TEXT,
  phone_number_id TEXT,
  access_token TEXT,          -- token permanente do system user (Meta)
  app_secret TEXT,            -- para validar assinatura do webhook (X-Hub-Signature-256)
  webhook_verify_token TEXT,  -- token que a Meta devolve no handshake GET
  display_phone_number TEXT,
  is_active BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Contato único por telefone — agnóstico de canal, a mesma pessoa pode
-- escrever pelo número oficial ou pelo EvoGo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_contacts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT,
  linked_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Uma conversa por (contato, canal) — tratamos os dois números como linhas
-- de negócio separadas, mesmo que seja a mesma pessoa escrevendo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id UUID NOT NULL REFERENCES mktplace_feira_whatsapp_contacts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'evolution' | 'official'
  status TEXT DEFAULT 'aberta', -- aberta | fechada
  last_customer_message_at TIMESTAMPTZ, -- base da janela de 24h da API oficial
  last_message_at TIMESTAMPTZ,
  unread_count INTEGER DEFAULT 0,
  feedback_tag TEXT, -- null | 'elogio' | 'reclamacao' | 'sugestao'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (contact_id, provider)
);

CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES mktplace_feira_whatsapp_conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL, -- 'inbound' | 'outbound'
  provider TEXT NOT NULL,
  body TEXT,
  media_url TEXT,
  status TEXT DEFAULT 'sent', -- sent | delivered | read | failed
  provider_message_id TEXT, -- id externo (dedupe + atualização de status)
  sentiment TEXT, -- null | 'positivo' | 'neutro' | 'negativo' (IA, opcional)
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wa_messages_conversation ON mktplace_feira_whatsapp_messages(conversation_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_wa_messages_provider_dedupe
  ON mktplace_feira_whatsapp_messages(provider, provider_message_id) WHERE provider_message_id IS NOT NULL;

-- Grupos — só EvoGo, a API oficial da Meta não expõe nenhuma operação de grupo.
CREATE TABLE IF NOT EXISTS mktplace_feira_whatsapp_groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  evo_group_id TEXT UNIQUE, -- id retornado pelo Evolution API (ex: xxxx@g.us)
  name TEXT NOT NULL,
  description TEXT,
  participants JSONB DEFAULT '[]'::jsonb, -- [{phone, is_admin}]
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_whatsapp_official_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_whatsapp_groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia config oficial" ON mktplace_feira_whatsapp_official_config;
CREATE POLICY "Admin gerencia config oficial" ON mktplace_feira_whatsapp_official_config FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia contatos" ON mktplace_feira_whatsapp_contacts;
CREATE POLICY "Admin gerencia contatos" ON mktplace_feira_whatsapp_contacts FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia conversas" ON mktplace_feira_whatsapp_conversations;
CREATE POLICY "Admin gerencia conversas" ON mktplace_feira_whatsapp_conversations FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia mensagens" ON mktplace_feira_whatsapp_messages;
CREATE POLICY "Admin gerencia mensagens" ON mktplace_feira_whatsapp_messages FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia grupos" ON mktplace_feira_whatsapp_groups;
CREATE POLICY "Admin gerencia grupos" ON mktplace_feira_whatsapp_groups FOR ALL USING (public.is_admin());

-- As 4 tabelas de conversas/contatos/mensagens são escritas pelos webhooks
-- (src/app/api/webhooks/whatsapp-evolution e whatsapp-official), que usam a
-- service-role key (supabaseAdmin) e portanto bypassam RLS normalmente — não
-- precisam de policy de INSERT separada para "anon"/"service_role", igual ao
-- padrão já usado em mktplace_feira_whatsapp_logs para o service role.
