-- Código curto de pedido: <código do feirante, 3 caracteres>-<nº da venda em base 36>
--   001-1, 001-2 ... 001-9, 001-A ... 001-Z, 001-10, 001-11 ...
-- O código do feirante é fixo (gerado 1x, base 36, 000..ZZZ) e o contador de
-- vendas é por feirante. Vira o order_number dos pedidos novos; pedidos
-- antigos (ORD-AAAAMMDD-NNNN) permanecem como estão.
-- Rodar no SQL Editor do Supabase. Idempotente.

-- ── Inteiro -> base 36 (0-9, A-Z), sem zeros à esquerda ──────────────────────
CREATE OR REPLACE FUNCTION public.mktplace_feira_to_base36(n BIGINT)
RETURNS TEXT AS $$
DECLARE
  digits CONSTANT TEXT := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  result TEXT := '';
  v      BIGINT := n;
BEGIN
  IF n IS NULL OR n < 0 THEN RETURN NULL; END IF;
  IF n = 0 THEN RETURN '0'; END IF;
  WHILE v > 0 LOOP
    result := substr(digits, (v % 36)::INT + 1, 1) || result;
    v := v / 36;
  END LOOP;
  RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ── Código fixo do feirante ──────────────────────────────────────────────────
ALTER TABLE public.mktplace_feira_producers ADD COLUMN IF NOT EXISTS public_code TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_producers_public_code ON public.mktplace_feira_producers (public_code);

CREATE SEQUENCE IF NOT EXISTS public.mktplace_feira_producer_code_seq START 1;

-- Feirantes já cadastrados, na ordem de criação.
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT id FROM public.mktplace_feira_producers WHERE public_code IS NULL ORDER BY created_at, id
  LOOP
    UPDATE public.mktplace_feira_producers
       SET public_code = lpad(public.mktplace_feira_to_base36(nextval('public.mktplace_feira_producer_code_seq')), 3, '0')
     WHERE id = r.id;
  END LOOP;
END $$;

-- ── Contador de vendas por prefixo ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_sale_counters (
  prefix  TEXT PRIMARY KEY,
  counter BIGINT NOT NULL DEFAULT 0
);
ALTER TABLE public.mktplace_feira_sale_counters ENABLE ROW LEVEL SECURITY;  -- sem policies: só service role

-- ── Próximo código de venda (atômico) ────────────────────────────────────────
-- p_producer nulo -> prefixo '000' (pedido sem feirante identificado).
CREATE OR REPLACE FUNCTION public.mktplace_feira_next_sale_code(p_producer UUID)
RETURNS TEXT AS $$
DECLARE
  v_prefix TEXT;
  v_n      BIGINT;
BEGIN
  IF p_producer IS NULL THEN
    v_prefix := '000';
  ELSE
    -- trava a linha do feirante: duas vendas simultâneas não geram o mesmo código
    SELECT public_code INTO v_prefix
      FROM public.mktplace_feira_producers WHERE id = p_producer FOR UPDATE;

    IF NOT FOUND THEN
      v_prefix := '000';
    ELSIF v_prefix IS NULL THEN
      v_prefix := lpad(public.mktplace_feira_to_base36(nextval('public.mktplace_feira_producer_code_seq')), 3, '0');
      UPDATE public.mktplace_feira_producers SET public_code = v_prefix WHERE id = p_producer;
    END IF;
  END IF;

  INSERT INTO public.mktplace_feira_sale_counters AS c (prefix, counter)
  VALUES (v_prefix, 1)
  ON CONFLICT (prefix) DO UPDATE SET counter = c.counter + 1
  RETURNING c.counter INTO v_n;

  RETURN v_prefix || '-' || public.mktplace_feira_to_base36(v_n);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.mktplace_feira_next_sale_code(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mktplace_feira_next_sale_code(UUID) TO service_role;
