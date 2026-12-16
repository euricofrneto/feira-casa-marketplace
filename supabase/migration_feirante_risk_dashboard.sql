-- Migration: Gestão de Risco e Aprovação de Feirantes
-- Adiciona campos para controle de status financeiro, risco e ocultação de feirantes

DO $$ 
BEGIN

  -- 1. Motivo de Rejeição (rejection_reason)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='rejection_reason') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN rejection_reason TEXT;
  END IF;

  -- 2. Status Financeiro (financial_status)
  -- Pode ser 'adimplente' ou 'inadimplente'
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='financial_status') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN financial_status TEXT DEFAULT 'adimplente';
  END IF;

  -- 3. Oculto (is_hidden)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='is_hidden') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN is_hidden BOOLEAN DEFAULT false;
  END IF;

  -- 4. Nível de Risco (risk_level)
  -- Pode ser 'low', 'medium', 'high'
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='mktplace_feira_partners' AND column_name='risk_level') THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN risk_level TEXT DEFAULT 'low';
  END IF;

END $$;

SELECT 'Campos de Risco e Aprovação adicionados com sucesso à tabela mktplace_feira_partners!' AS status;
