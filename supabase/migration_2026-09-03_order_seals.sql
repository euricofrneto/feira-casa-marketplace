-- ═══════════════════════════════════════════════════════════════════════════
-- FEIRA.CASA — Lacres de Segurança (Anti-Violação) por pedido
-- PRD: "Ecossistema de Feira Livre Digital & Despacho Autônomo com IA"
-- Fase 1: registro manual de lacres + gate de despacho. OCR/câmera em tempo
-- real (RF-03.1/RF-03.2 lado direito) ficam para uma fase seguinte — não são
-- criados aqui.
--
-- Rode no SQL Editor do Supabase do projeto.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.mktplace_feira_order_seals (
  id          UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id    UUID        NOT NULL REFERENCES public.mktplace_feira_user_orders(id) ON DELETE CASCADE,
  seal_code   TEXT        NOT NULL,
  label       TEXT,                                   -- ex: "Sacola 01", "Lacre Hortifrúti 02"
  photo_url   TEXT,                                    -- foto da sacola/lacre, se anexada
  created_by  UUID        NOT NULL,                    -- auth.uid() do feirante que registrou
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_seals_order_id ON public.mktplace_feira_order_seals(order_id);

ALTER TABLE public.mktplace_feira_order_seals ENABLE ROW LEVEL SECURITY;

-- Produtor dono do pedido (via order_items.producer_id) pode ler e inserir
-- os lacres do próprio pedido.
DROP POLICY IF EXISTS "order_seals_producer_select" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_select" ON public.mktplace_feira_order_seals
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mktplace_feira_order_items oi
      WHERE oi.order_id = mktplace_feira_order_seals.order_id
        AND oi.producer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_seals_producer_insert" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_insert" ON public.mktplace_feira_order_seals
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.mktplace_feira_order_items oi
      WHERE oi.order_id = mktplace_feira_order_seals.order_id
        AND oi.producer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_seals_producer_delete" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_producer_delete" ON public.mktplace_feira_order_seals
  FOR DELETE TO authenticated
  USING (created_by = auth.uid());

-- Cliente dono do pedido pode ver os lacres do próprio pedido (conferência
-- na entrega — RF-04).
DROP POLICY IF EXISTS "order_seals_customer_select" ON public.mktplace_feira_order_seals;
CREATE POLICY "order_seals_customer_select" ON public.mktplace_feira_order_seals
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mktplace_feira_user_orders o
      WHERE o.id = mktplace_feira_order_seals.order_id
        AND o.user_id = auth.uid()
    )
  );

-- Sem policy para "anon" em nenhum comando => bloqueado por padrão.
-- Admin sempre passa pelo service role (supabaseAdmin), que ignora RLS.
