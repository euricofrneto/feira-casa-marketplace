-- Suporte para a limpeza de mock/placeholder no painel admin.

-- admin/b2b/credito/page.tsx já lê/escreve estas colunas há tempos, mas
-- nenhuma migração jamais as criou — a tela falha silenciosamente hoje.
-- 'pendente'/'aprovado'/'reprovado' (não 'pending'/'approved') para casar com
-- os valores que admin/b2b/credito/page.tsx já lê e grava.
ALTER TABLE mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS credit_status TEXT DEFAULT 'pendente';

-- admin/usuarios/permissoes/page.tsx (fetchVendorsForRoleAction/unlinkVendorRoleAction
-- em src/actions/admin_roles.ts) e admin/perfis/franqueado-delivery/page.tsx já
-- leem/gravam mktplace_feira_partners.role_id — coluna que nenhuma migração
-- jamais criou, fazendo essas telas falharem silenciosamente.
ALTER TABLE mktplace_feira_partners
  ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES mktplace_feira_roles(id) ON DELETE SET NULL;

-- admin/financeiro/contas/page.tsx sempre exibiu "Não informado" no lugar do
-- devedor/credor porque a tabela nunca teve uma coluna para isso.
ALTER TABLE mktplace_feira_contas_pagar_receber
  ADD COLUMN IF NOT EXISTS parte TEXT;

-- admin/logistica/delivery/page.tsx
CREATE TABLE IF NOT EXISTS mktplace_feira_couriers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  telefone TEXT,
  veiculo TEXT,
  status TEXT DEFAULT 'ativo', -- ativo | inativo | em_entrega
  avaliacao NUMERIC(2,1) DEFAULT 5.0,
  entregas_realizadas INTEGER DEFAULT 0,
  ganhos_mes NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- admin/financeiro/gastos/page.tsx
CREATE TABLE IF NOT EXISTS mktplace_feira_cost_centers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL,
  categoria TEXT,
  periodo TEXT NOT NULL, -- 'YYYY-MM'
  orcamento NUMERIC(10,2) DEFAULT 0,
  gasto_atual NUMERIC(10,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE mktplace_feira_couriers ENABLE ROW LEVEL SECURITY;
ALTER TABLE mktplace_feira_cost_centers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin gerencia couriers" ON mktplace_feira_couriers;
CREATE POLICY "Admin gerencia couriers" ON mktplace_feira_couriers FOR ALL USING (public.is_admin());

DROP POLICY IF EXISTS "Admin gerencia cost centers" ON mktplace_feira_cost_centers;
CREATE POLICY "Admin gerencia cost centers" ON mktplace_feira_cost_centers FOR ALL USING (public.is_admin());
