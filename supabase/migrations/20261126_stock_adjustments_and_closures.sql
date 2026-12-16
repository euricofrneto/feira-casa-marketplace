-- Ajustes de estoque e fechamento de feira. Não altera pedidos, pagamentos ou produtos existentes.
ALTER TABLE public.mktplace_feira_stock_adjustments
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.mktplace_feira_stock_adjustments
SET created_by = producer_id
WHERE created_by IS NULL;

CREATE TABLE IF NOT EXISTS public.mktplace_feira_stock_closures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pos_id UUID NOT NULL REFERENCES public.mktplace_feira_pos(id) ON DELETE CASCADE,
  closed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  total_leftover NUMERIC NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.mktplace_feira_stock_closure_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  closure_id UUID NOT NULL REFERENCES public.mktplace_feira_stock_closures(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.mktplace_feira_products(id) ON DELETE SET NULL,
  product_title TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit TEXT
);

CREATE INDEX IF NOT EXISTS idx_stock_closures_producer_date
  ON public.mktplace_feira_stock_closures (producer_id, closed_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_closure_items_closure
  ON public.mktplace_feira_stock_closure_items (closure_id);

ALTER TABLE public.mktplace_feira_stock_closures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mktplace_feira_stock_closure_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "feirante_own_stock_closures" ON public.mktplace_feira_stock_closures;
CREATE POLICY "feirante_own_stock_closures" ON public.mktplace_feira_stock_closures
  FOR SELECT USING (auth.uid() = producer_id);
DROP POLICY IF EXISTS "feirante_own_stock_closure_items" ON public.mktplace_feira_stock_closure_items;
CREATE POLICY "feirante_own_stock_closure_items" ON public.mktplace_feira_stock_closure_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.mktplace_feira_stock_closures c
      WHERE c.id = closure_id AND c.producer_id = auth.uid()
    )
  );

-- Operação transacional: valida dono, impede estoque negativo e grava o histórico.
CREATE OR REPLACE FUNCTION public.register_stock_adjustment(
  p_producer_id UUID,
  p_product_id UUID,
  p_pos_id UUID,
  p_quantity NUMERIC,
  p_reason TEXT,
  p_notes TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_stock NUMERIC;
  v_delta NUMERIC;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity <> trunc(p_quantity) THEN
    RAISE EXCEPTION 'Informe uma quantidade inteira maior que zero.';
  END IF;
  IF p_reason NOT IN ('perda','quebra','estragado','doacao','consumo_proprio','sobra_feira','outros') THEN
    RAISE EXCEPTION 'Motivo de ajuste inválido.';
  END IF;

  SELECT COALESCE(stock, 0) INTO v_stock
  FROM mktplace_feira_products
  WHERE id = p_product_id AND producer_id = p_producer_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado.'; END IF;

  -- Perdas e doações retiram unidades; sobra registrada como entrada acrescenta unidades.
  v_delta := CASE WHEN p_reason = 'sobra_feira' THEN p_quantity ELSE -p_quantity END;
  IF v_stock + v_delta < 0 THEN
    RAISE EXCEPTION 'Estoque insuficiente. Estoque atual: %.', v_stock;
  END IF;

  UPDATE mktplace_feira_products
  SET stock = (v_stock + v_delta)::INTEGER, updated_at = now()
  WHERE id = p_product_id AND producer_id = p_producer_id;

  INSERT INTO mktplace_feira_stock_adjustments
    (producer_id, created_by, product_id, pos_id, quantity, reason, notes)
  VALUES
    (p_producer_id, p_producer_id, p_product_id, p_pos_id, p_quantity, p_reason, NULLIF(trim(p_notes), ''));
END;
$$;

-- Fechamento transacional: grava a fotografia das sobras e sincroniza o estoque
-- com a contagem física informada pelo feirante ao fim da feira.
CREATE OR REPLACE FUNCTION public.register_pos_stock_closure(
  p_producer_id UUID,
  p_pos_id UUID,
  p_items JSONB
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_closure_id UUID;
  v_item JSONB;
  v_product RECORD;
  v_quantity NUMERIC;
  v_total NUMERIC := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM mktplace_feira_pos
    WHERE id = p_pos_id AND producer_id = p_producer_id
  ) THEN
    RAISE EXCEPTION 'Ponto de venda não encontrado.';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Informe os produtos do fechamento.';
  END IF;

  INSERT INTO mktplace_feira_stock_closures (producer_id, pos_id, closed_by)
  VALUES (p_producer_id, p_pos_id, p_producer_id)
  RETURNING id INTO v_closure_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_quantity := COALESCE((v_item->>'quantity')::NUMERIC, 0);
    IF v_quantity < 0 OR v_quantity <> trunc(v_quantity) THEN RAISE EXCEPTION 'Informe uma sobra inteira igual ou maior que zero.'; END IF;

    SELECT id, title, unit INTO v_product
    FROM mktplace_feira_products
    WHERE id = (v_item->>'product_id')::UUID
      AND producer_id = p_producer_id
      AND pos_id = p_pos_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto inválido para este ponto de venda.'; END IF;

    UPDATE mktplace_feira_products
    SET stock = v_quantity::INTEGER, updated_at = now()
    WHERE id = v_product.id;

    INSERT INTO mktplace_feira_stock_closure_items
      (closure_id, product_id, product_title, quantity, unit)
    VALUES
      (v_closure_id, v_product.id, v_product.title, v_quantity, v_product.unit);
    v_total := v_total + v_quantity;
  END LOOP;

  UPDATE mktplace_feira_stock_closures
  SET total_leftover = v_total
  WHERE id = v_closure_id;
  RETURN v_closure_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_stock_adjustment(UUID, UUID, UUID, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.register_pos_stock_closure(UUID, UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_stock_adjustment(UUID, UUID, UUID, NUMERIC, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.register_pos_stock_closure(UUID, UUID, JSONB) TO service_role;
