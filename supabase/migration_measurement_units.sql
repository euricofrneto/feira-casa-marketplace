-- Script de Migração: Unidades de Medida Dinâmicas
-- Cria uma tabela para gerenciar as unidades de medida ("kg", "unidade", etc.)
-- para uso dinâmico em todo o sistema.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_measurement_units (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    abbreviation TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ativar RLS
ALTER TABLE public.mktplace_feira_measurement_units ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS
-- Todo mundo pode ler as unidades
DROP POLICY IF EXISTS "Qualquer um pode ler unidades" ON public.mktplace_feira_measurement_units;
CREATE POLICY "Qualquer um pode ler unidades" ON public.mktplace_feira_measurement_units FOR SELECT USING (true);

-- Apenas admins poderiam inserir/atualizar (para simplificar, no momento vamos deixar aberto para uso se necessário, 
-- mas num app de produção travaríamos com verificação de role)
DROP POLICY IF EXISTS "Todos podem gerenciar unidades temporariamente" ON public.mktplace_feira_measurement_units;
CREATE POLICY "Todos podem gerenciar unidades temporariamente" ON public.mktplace_feira_measurement_units FOR ALL USING (true);

-- Trigger de Updated At
DROP TRIGGER IF EXISTS update_mktplace_feira_measurement_units_updated_at ON public.mktplace_feira_measurement_units;
CREATE TRIGGER update_mktplace_feira_measurement_units_updated_at
BEFORE UPDATE ON public.mktplace_feira_measurement_units
FOR EACH ROW
EXECUTE PROCEDURE public.update_updated_at_column();

-- Insert Initial Seed Data (Apenas se a tabela estiver vazia)
INSERT INTO public.mktplace_feira_measurement_units (name, abbreviation)
SELECT * FROM (VALUES
    ('Unidade', 'unidade'),
    ('Quilo', 'kg'),
    ('Maço', 'maço'),
    ('Bandeja', 'bandeja'),
    ('Grama', 'g'),
    ('Miligrama', 'mg'),
    ('Litro', 'lt'),
    ('Mililitro', 'ml')
) AS v(name, abbreviation)
WHERE NOT EXISTS (
    SELECT 1 FROM public.mktplace_feira_measurement_units
);
