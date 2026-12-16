-- Tabela para gerenciar banners de anúncios e Marketing
CREATE TABLE IF NOT EXISTS mktplace_feira_ad_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo TEXT NOT NULL,
  subtitulo TEXT,
  cta TEXT,
  badge TEXT,
  badge_type TEXT,
  image_url TEXT NOT NULL,
  mobile_image_url TEXT,
  link_url TEXT,
  link_type TEXT DEFAULT 'url', -- 'url', 'loja', 'chef', 'external'
  target_id UUID, -- If 'loja' or 'chef', this holds the ID
  anunciante TEXT,
  anunciante_type TEXT,
  is_ad BOOLEAN DEFAULT false,
  ativo BOOLEAN DEFAULT true,
  ordem INTEGER DEFAULT 0,
  plataforma TEXT DEFAULT 'ambos',
  impressoes INTEGER DEFAULT 0,
  cliques INTEGER DEFAULT 0,
  package_id TEXT,
  vigencia_fim TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Tabela de logs do sistema
CREATE TABLE IF NOT EXISTS mktplace_feira_system_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID, -- User who performed the action (can be null)
  action TEXT NOT NULL, -- e.g. 'user_agreed_terms', 'user_registered', 'ad_purchased'
  entity_id UUID, -- The ID of the entity affected
  entity_type TEXT, -- e.g. 'user_agreements', 'ad_banners'
  details JSONB, -- Additional details
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Tabela para aceites de termos
CREATE TABLE IF NOT EXISTS mktplace_feira_user_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  agreement_type TEXT NOT NULL, -- 'terms_of_service', 'privacy_policy', 'vendor_contract', etc.
  version TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE mktplace_feira_ad_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public can view active banners" ON mktplace_feira_ad_banners;
CREATE POLICY "Public can view active banners" ON mktplace_feira_ad_banners FOR SELECT USING (ativo = true);
DROP POLICY IF EXISTS "Admin manages banners" ON mktplace_feira_ad_banners;
CREATE POLICY "Admin manages banners" ON mktplace_feira_ad_banners FOR ALL USING (public.is_admin());

ALTER TABLE mktplace_feira_system_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin reads logs" ON mktplace_feira_system_logs;
CREATE POLICY "Admin reads logs" ON mktplace_feira_system_logs FOR SELECT USING (public.is_admin());
DROP POLICY IF EXISTS "System can insert logs" ON mktplace_feira_system_logs;
CREATE POLICY "System can insert logs" ON mktplace_feira_system_logs FOR INSERT WITH CHECK (true);

ALTER TABLE mktplace_feira_user_agreements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "User sees own agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "User sees own agreements" ON mktplace_feira_user_agreements FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "User creates own agreements" ON mktplace_feira_user_agreements;
CREATE POLICY "User creates own agreements" ON mktplace_feira_user_agreements FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Optional: Initial data for banners based on ads-data.ts
INSERT INTO mktplace_feira_ad_banners (id, titulo, subtitulo, cta, badge, badge_type, image_url, mobile_image_url, link_url, link_type, plataforma, is_ad, ativo, ordem)
VALUES (
  gen_random_uuid(), 
  'O frescor da feira direto na sua porta.', 
  'Produtos colhidos hoje pelos melhores produtores locais da sua região. Entrega rápida e garantida.', 
  'Ver Ofertas', 
  'OFERTA DO DIA', 
  'oferta', 
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBzLm7uis6sOHCw4QvgNXiEz01JT2OXNeai8SlbBlK3yd8AoUIMZpqIJMJJuhMLChwdyJ6gq1i6SxElvlbf3UBQYI09fMy0Vy-sd3Znm0EziyOM_FheNCowsvbJRaY0Dz__ePE6emjpqPTAjEf6u6kgr1QWnJdqhWvz1sy8CMLANuMvHZT07qb28pEiXyMX9ODlII6bm51Paofijf4oGgq9kxXGoQ6a66poJA4sfD-NWZvlg9tQTb2FOrvKYbEmJ4RRpkU-6SoL0aI', 
  'https://lh3.googleusercontent.com/aida-public/AB6AXuBzLm7uis6sOHCw4QvgNXiEz01JT2OXNeai8SlbBlK3yd8AoUIMZpqIJMJJuhMLChwdyJ6gq1i6SxElvlbf3UBQYI09fMy0Vy-sd3Znm0EziyOM_FheNCowsvbJRaY0Dz__ePE6emjpqPTAjEf6u6kgr1QWnJdqhWvz1sy8CMLANuMvHZT07qb28pEiXyMX9ODlII6bm51Paofijf4oGgq9kxXGoQ6a66poJA4sfD-NWZvlg9tQTb2FOrvKYbEmJ4RRpkU-6SoL0aI',
  '/categories/ofertas-dia', 
  'url',
  'ambos', 
  false, 
  true, 
  0
) ON CONFLICT DO NOTHING;
