-- Migration for Admin Modules (Finance, CRM, Logistics, Chef Gourmet)
-- ---------------------------------------------------------------------

-- 1. Tabelas Financeiras
CREATE TABLE IF NOT EXISTS public.mktplace_feira_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(50) NOT NULL, -- 'receita', 'despesa', 'repasse'
    valor NUMERIC(10, 2) NOT NULL,
    descricao TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'concluido', -- 'concluido', 'pendente', 'cancelado'
    data_transacao TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    metodo_pagamento VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_contas_pagar_receber (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo VARCHAR(50) NOT NULL, -- 'pagar', 'receber'
    descricao TEXT NOT NULL,
    valor NUMERIC(10, 2) NOT NULL,
    vencimento DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'pendente', -- 'pendente', 'pago', 'vencido'
    categoria VARCHAR(100),
    data_pagamento DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_accounting_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    data_lancamento DATE NOT NULL,
    conta_contabil VARCHAR(100) NOT NULL,
    tipo VARCHAR(50) NOT NULL, -- 'debito', 'credito'
    valor NUMERIC(10, 2) NOT NULL,
    descricao TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Tabela CRM & Expansão
CREATE TABLE IF NOT EXISTS public.mktplace_feira_crm_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome_contato VARCHAR(255) NOT NULL,
    empresa VARCHAR(255),
    email VARCHAR(255),
    telefone VARCHAR(50),
    tipo_lead VARCHAR(50) NOT NULL, -- 'feirante', 'restaurante', 'franqueado'
    status VARCHAR(50) DEFAULT 'novo', -- 'novo', 'em_contato', 'proposta', 'ganho', 'perdido'
    origem VARCHAR(100),
    notas JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Tabela de Logística (Regras de Frete)
CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_freight_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    regiao_cep_inicio VARCHAR(20),
    regiao_cep_fim VARCHAR(20),
    cidade VARCHAR(100),
    estado VARCHAR(2),
    valor_fixo NUMERIC(10, 2),
    valor_por_km NUMERIC(10, 2),
    prazo_estimado_horas INT,
    tipo_veiculo VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(cidade, estado, tipo_veiculo)
);

-- 4. Tabelas Chef Gourmet
CREATE TABLE IF NOT EXISTS public.mktplace_feira_chef_gourmet_menu (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chef_id UUID REFERENCES public.mktplace_feira_profiles(id) ON DELETE SET NULL,
    nome_prato VARCHAR(255) NOT NULL,
    descricao TEXT,
    preco NUMERIC(10, 2) NOT NULL,
    categoria VARCHAR(100), -- 'entrada', 'prato_principal', 'sobremesa'
    ingredientes JSONB DEFAULT '[]'::jsonb,
    imagem_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_chef_gourmet_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prato_id UUID REFERENCES public.mktplace_feira_chef_gourmet_menu(id) ON DELETE CASCADE,
    cliente_id UUID REFERENCES public.mktplace_feira_profiles(id) ON DELETE SET NULL,
    quantidade INT NOT NULL DEFAULT 1,
    valor_total NUMERIC(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'pendente', -- 'pendente', 'preparando', 'entregue', 'cancelado'
    observacoes TEXT,
    data_pedido TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS (Security) -- Allowing access to authenticated users for now, can be restricted to admin role later
ALTER TABLE public.mktplace_feira_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_contas_pagar_receber ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_accounting_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_logistics_freight_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_chef_gourmet_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_chef_gourmet_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_transactions FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_contas_pagar_receber FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_accounting_entries FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_crm_leads FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_logistics_freight_rules FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_chef_gourmet_menu FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "Enable all for authenticated admins" ON public.mktplace_feira_chef_gourmet_orders FOR ALL USING (auth.role() = 'authenticated');
