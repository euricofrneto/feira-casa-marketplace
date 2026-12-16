-- Unificar a tabela de feiras para ser a única fonte de verdade
ALTER TABLE public.mktplace_feira_fairs
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'Feira Livre',
  ADD COLUMN IF NOT EXISTS modality TEXT DEFAULT 'Varejo',
  ADD COLUMN IF NOT EXISTS periodicity TEXT DEFAULT 'Semanal',
  ADD COLUMN IF NOT EXISTS how_to_get_there TEXT,
  ADD COLUMN IF NOT EXISTS history TEXT,
  ADD COLUMN IF NOT EXISTS complement TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Ativo',
  -- Wizard step 2: freight config
  ADD COLUMN IF NOT EXISTS freight_mode TEXT DEFAULT 'distance',
  ADD COLUMN IF NOT EXISTS freight_bands JSONB DEFAULT '[]',
  -- Wizard step 3: fleet & logistics
  ADD COLUMN IF NOT EXISTS fleet_types TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS logistics_api TEXT DEFAULT 'PicknGo (Integração Direta)',
  -- Per-day schedule (JSONB map: { "segunda": { "enabled": true, "open": "07:00", "close": "13:00" }, ... })
  ADD COLUMN IF NOT EXISTS operating_schedule JSONB DEFAULT '{}';
