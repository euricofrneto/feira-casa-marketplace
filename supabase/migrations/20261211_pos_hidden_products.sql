-- Tabela para produtos ocultos por POS.
-- O feirante cadastra produtos uma vez em "Meus Produtos" e oculta os que não vende em cada ponto.
CREATE TABLE IF NOT EXISTS public.mktplace_feira_pos_hidden_products (
  pos_id     UUID REFERENCES public.mktplace_feira_pos(id)      ON DELETE CASCADE,
  product_id UUID REFERENCES public.mktplace_feira_products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (pos_id, product_id)
);

ALTER TABLE public.mktplace_feira_pos_hidden_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "feirante gerencia ocultações do seu ponto"
  ON public.mktplace_feira_pos_hidden_products
  FOR ALL
  USING (
    pos_id IN (
      SELECT id FROM public.mktplace_feira_pos WHERE producer_id = auth.uid()
    )
  );
