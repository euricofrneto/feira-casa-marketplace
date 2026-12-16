-- Create Accounting Tables

CREATE TABLE IF NOT EXISTS public.mktplace_feira_chart_of_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    level INTEGER NOT NULL,
    current_balance NUMERIC(10,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entry_date DATE NOT NULL,
    debit_account VARCHAR(255) NOT NULL,
    credit_account VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    amount NUMERIC(10,2) NOT NULL,
    entry_type VARCHAR(50) NOT NULL CHECK (entry_type IN ('receita', 'despesa', 'transferencia')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_chart_of_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_journal_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_all_chart_of_accounts" ON public.mktplace_feira_chart_of_accounts
    FOR ALL USING (true);

CREATE POLICY "admin_all_journal_entries" ON public.mktplace_feira_journal_entries
    FOR ALL USING (true);

-- Insert Default Chart of Accounts if empty
INSERT INTO public.mktplace_feira_chart_of_accounts (code, name, level, current_balance)
VALUES 
    ('1', 'ATIVO', 0, 0),
    ('1.1', 'Ativo Circulante', 1, 0),
    ('1.1.1', 'Caixa e Equivalentes', 2, 0),
    ('1.1.2', 'Contas a Receber', 2, 0),
    ('1.2', 'Ativo Não Circulante', 1, 0),
    ('1.2.1', 'Imobilizado', 2, 0),
    ('2', 'PASSIVO', 0, 0),
    ('2.1', 'Passivo Circulante', 1, 0),
    ('2.1.1', 'Contas a Pagar', 2, 0),
    ('2.1.2', 'Obrigações Fiscais', 2, 0),
    ('3', 'PATRIMÔNIO LÍQUIDO', 0, 0),
    ('3.1', 'Capital Social', 1, 0),
    ('3.2', 'Resultado do Exercício', 1, 0)
ON CONFLICT (code) DO NOTHING;
