CREATE TABLE IF NOT EXISTS public.mktplace_feira_recipes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chef_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  category      TEXT NOT NULL DEFAULT 'Prato Principal',
  image_url     TEXT,
  time_minutes  INTEGER NOT NULL DEFAULT 30,
  serves        INTEGER NOT NULL DEFAULT 2,
  difficulty    TEXT NOT NULL DEFAULT 'Fácil' CHECK (difficulty IN ('Fácil', 'Médio', 'Difícil')),
  rating        NUMERIC(3,1) NOT NULL DEFAULT 0,
  views         INTEGER NOT NULL DEFAULT 0,
  likes         INTEGER NOT NULL DEFAULT 0,
  tags          TEXT[] NOT NULL DEFAULT '{}',
  description   TEXT NOT NULL DEFAULT '',
  featured      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE public.mktplace_feira_recipes ENABLE ROW LEVEL SECURITY;

-- Chefs can read/write their own recipes
CREATE POLICY "chef_own_recipes" ON public.mktplace_feira_recipes
  FOR ALL USING (chef_id = auth.uid());

-- Public can read all recipes
CREATE POLICY "public_read_recipes" ON public.mktplace_feira_recipes
  FOR SELECT USING (TRUE);
