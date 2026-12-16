-- Painel unificado do comprador (/account): feirantes favoritos e lista de compras.
-- Favoritos de PRODUTO já existem em mktplace_feira_favorites (migration_favorites.sql).
-- Rodar no SQL Editor do Supabase. Idempotente.

-- ── Feirantes favoritos ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_favorite_producers (
  id          UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     UUID    NOT NULL,                       -- auth.users.id (comprador)
  producer_id UUID    NOT NULL REFERENCES public.mktplace_feira_producers(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, producer_id)
);

ALTER TABLE public.mktplace_feira_favorite_producers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "favorite_producers_owner" ON public.mktplace_feira_favorite_producers;
CREATE POLICY "favorite_producers_owner" ON public.mktplace_feira_favorite_producers
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_fav_producers_user     ON public.mktplace_feira_favorite_producers (user_id);
CREATE INDEX IF NOT EXISTS idx_fav_producers_producer ON public.mktplace_feira_favorite_producers (producer_id);

-- ── Lista de compras ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_shopping_lists (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID    NOT NULL,
  name       TEXT    NOT NULL DEFAULT 'Minha lista',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Item da lista: ligado a um produto do catálogo OU texto livre ("ovos caipira").
CREATE TABLE IF NOT EXISTS public.mktplace_feira_shopping_list_items (
  id         UUID    DEFAULT gen_random_uuid() PRIMARY KEY,
  list_id    UUID    NOT NULL REFERENCES public.mktplace_feira_shopping_lists(id) ON DELETE CASCADE,
  product_id UUID    REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  title      TEXT    NOT NULL,
  quantity   INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  checked    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_shopping_lists      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_shopping_list_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shopping_lists_owner" ON public.mktplace_feira_shopping_lists;
CREATE POLICY "shopping_lists_owner" ON public.mktplace_feira_shopping_lists
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "shopping_list_items_owner" ON public.mktplace_feira_shopping_list_items;
CREATE POLICY "shopping_list_items_owner" ON public.mktplace_feira_shopping_list_items
  FOR ALL USING (EXISTS (
    SELECT 1 FROM public.mktplace_feira_shopping_lists l
    WHERE l.id = list_id AND l.user_id = auth.uid()
  ));

CREATE INDEX IF NOT EXISTS idx_shopping_lists_user      ON public.mktplace_feira_shopping_lists (user_id);
CREATE INDEX IF NOT EXISTS idx_shopping_list_items_list ON public.mktplace_feira_shopping_list_items (list_id);
