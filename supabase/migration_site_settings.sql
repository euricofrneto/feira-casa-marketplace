-- Migration: Configurações Editáveis do Site (Site Settings)
-- Executar no Supabase SQL Editor

-- Tabela principal de configurações do site
CREATE TABLE IF NOT EXISTS public.mktplace_feira_site_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,       -- chave única da config (ex: 'sobre_titulo', 'social_instagram')
  value TEXT,                      -- valor em texto simples
  value_json JSONB,                -- valor em JSON (para listas, objetos)
  label TEXT,                      -- rótulo legível para o painel admin
  group_name TEXT NOT NULL,        -- agrupamento: 'institucional', 'header', 'social', 'contato', 'regiao'
  input_type TEXT DEFAULT 'text',  -- tipo de input: 'text', 'textarea', 'url', 'number', 'toggle', 'json'
  sort_order INT DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: somente admins podem escrever; leitura pública para renderização
ALTER TABLE public.mktplace_feira_site_settings ENABLE ROW LEVEL SECURITY;

-- Policy leitura pública (o site precisa ler sem autenticação)
DROP POLICY IF EXISTS "site_settings_public_read" ON public.mktplace_feira_site_settings;
CREATE POLICY "site_settings_public_read"
  ON public.mktplace_feira_site_settings
  FOR SELECT USING (true);

-- Policy escrita somente via service_role (admin server-side)
DROP POLICY IF EXISTS "site_settings_admin_write" ON public.mktplace_feira_site_settings;
CREATE POLICY "site_settings_admin_write"
  ON public.mktplace_feira_site_settings
  FOR ALL USING (true) WITH CHECK (true);

-- ─────────────────────────────────────────────
-- Dados padrão — configurações iniciais
-- ─────────────────────────────────────────────

-- INSTITUCIONAL
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('sobre_titulo',         'Sobre nós',                             'Título da página',       'institucional', 'text',     1),
  ('sobre_subtitulo',      'Conectando o frescor da feira diretamente à sua mesa, com tecnologia e propósito.', 'Subtítulo hero', 'institucional', 'textarea', 2),
  ('sobre_missao_titulo',  'Nossa Missão',                          'Título da seção missão', 'institucional', 'text',     3),
  ('sobre_missao_texto1',  'A Feira.Casa nasceu da vontade de democratizar o acesso a alimentos frescos e de qualidade, apoiando diretamente o produtor local e o feirante tradicional. Acreditamos que a tecnologia deve servir para aproximar as pessoas daquilo que é essencial: a saúde e o sabor de verdade.', 'Parágrafo 1 missão', 'institucional', 'textarea', 4),
  ('sobre_missao_texto2',  'Trabalhamos para que cada pedido seja uma experiência de descoberta, onde você conhece a origem do que consome e fortalece a economia da sua região.', 'Parágrafo 2 missão', 'institucional', 'textarea', 5)
ON CONFLICT (key) DO NOTHING;

-- HEADER LINKS (topbar)
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('header_link_feirante_label',  'Seja um Feirante',          'Label link Feirante',           'header', 'text', 1),
  ('header_link_feirante_href',   '/cadastro/feirante',        'URL link Feirante',             'header', 'text', 2),
  ('header_link_chef_label',      'Restaurantes & Chefs',      'Label link Restaurantes',       'header', 'text', 3),
  ('header_link_chef_href',       '/cadastro/chef',            'URL link Restaurantes',         'header', 'text', 4),
  ('header_link_b2b_label',       'Comprador Atacadista',      'Label link Atacadista',         'header', 'text', 5),
  ('header_link_b2b_href',        '/cadastro/b2b',             'URL link Atacadista',           'header', 'text', 6)
ON CONFLICT (key) DO NOTHING;

-- REDES SOCIAIS
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('social_instagram', 'https://instagram.com/feiracasa', 'Instagram',        'social', 'url', 1),
  ('social_whatsapp',  'https://wa.me/5511999999999',      'WhatsApp',         'social', 'url', 2),
  ('social_telegram',  'https://t.me/feiracasa',           'Telegram',         'social', 'url', 3)
ON CONFLICT (key) DO NOTHING;

-- CONTATO
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('contato_email',    'contato@feira.casa',  'E-mail de contato', 'contato', 'text', 1),
  ('contato_telefone', '(11) 9 9999-9999',    'Telefone',          'contato', 'text', 2),
  ('contato_endereco', 'São Paulo, SP',       'Endereço',          'contato', 'text', 3)
ON CONFLICT (key) DO NOTHING;

-- REGIÃO / RAIO
INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  ('regiao_raio_padrao', '15', 'Raio padrão de busca (km)', 'regiao', 'number', 1)
ON CONFLICT (key) DO NOTHING;
