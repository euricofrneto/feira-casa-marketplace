-- Script de Migração: Campos de Aprovação de Pontos de Venda (PDV)
-- Este script adiciona os campos necessários para que cada PDV passe por aprovação independentemente

ALTER TABLE public.mktplace_feira_pos
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS document_status TEXT DEFAULT 'Pendente',
ADD COLUMN IF NOT EXISTS cnpj TEXT;

-- Criação de um index para otimizar busca de status
CREATE INDEX IF NOT EXISTS idx_pos_status ON public.mktplace_feira_pos(status);

SELECT 'Campos de aprovação adicionados ao mktplace_feira_pos com sucesso!' AS status;
