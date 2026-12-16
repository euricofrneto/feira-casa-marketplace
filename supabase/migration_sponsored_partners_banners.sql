-- ═══════════════════════════════════════════════════════════════════════════
-- MIGRATION: Adiciona coluna is_sponsored para Feirantes em Destaque
-- ═══════════════════════════════════════════════════════════════════════════

-- Adiciona a coluna se ela não existir
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_partners' AND column_name='is_sponsored'
  ) THEN
    ALTER TABLE public.mktplace_feira_partners ADD COLUMN is_sponsored BOOLEAN DEFAULT false;
  END IF;
END $$;

-- Se o sistema ainda usar mktplace_feira_producers por compatibilidade em algumas views
DO $$ 
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_name='mktplace_feira_producers'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name='mktplace_feira_producers' AND column_name='is_sponsored'
  ) THEN
    ALTER TABLE public.mktplace_feira_producers ADD COLUMN is_sponsored BOOLEAN DEFAULT false;
  END IF;
END $$;
