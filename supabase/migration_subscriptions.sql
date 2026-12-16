-- ─────────────────────────────────────────────
-- Planos de Assinatura
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.mktplace_feira_subscription_plans (
  id               UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  name             TEXT        NOT NULL,
  target_profile   TEXT        NOT NULL DEFAULT 'feirante',
  price            NUMERIC(10,2) NOT NULL DEFAULT 0,
  recurrence       TEXT        NOT NULL DEFAULT 'mensal',
  grace_period_days INTEGER    NOT NULL DEFAULT 0,
  features         TEXT[]      NOT NULL DEFAULT '{}',
  is_active        BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_subscription_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans_select_public" ON public.mktplace_feira_subscription_plans;
CREATE POLICY "plans_select_public" ON public.mktplace_feira_subscription_plans
  FOR SELECT USING (true);
DROP POLICY IF EXISTS "plans_write_service" ON public.mktplace_feira_subscription_plans;
CREATE POLICY "plans_write_service" ON public.mktplace_feira_subscription_plans
  FOR ALL USING (auth.role() = 'service_role');

-- ─────────────────────────────────────────────
-- Assinaturas dos Feirantes
-- ─────────────────────────────────────────────
-- mktplace_feira_subscriptions já existe desde supabase/schema.sql, com um
-- desenho antigo (producer_id/plan_type/amount/stripe_subscription_id, de um
-- fluxo Stripe que nunca chegou a ser usado). CREATE TABLE IF NOT EXISTS vira
-- no-op nessa tabela já existente — por isso agregamos as colunas do novo
-- desenho via ADD COLUMN IF NOT EXISTS em vez de assumir que o CREATE TABLE
-- abaixo vai rodar. Isso deixa o script correto tanto num banco novo (onde o
-- CREATE TABLE cria a base e o ALTER completa o resto) quanto neste banco
-- (onde só o ALTER roda). Nenhuma coluna/dado antigo é removido.
CREATE TABLE IF NOT EXISTS public.mktplace_feira_subscriptions (
  id               UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  status           TEXT        NOT NULL DEFAULT 'ativo',  -- ativo | inadimplente | cancelado | trial
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_subscriptions
  ADD COLUMN IF NOT EXISTS user_id           UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS plan_id           UUID REFERENCES public.mktplace_feira_subscription_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS vendor_name       TEXT,                          -- snapshot denormalizado
  ADD COLUMN IF NOT EXISTS billing_value     NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_billing_date DATE,
  ADD COLUMN IF NOT EXISTS updated_at        TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.mktplace_feira_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subs_select_service" ON public.mktplace_feira_subscriptions;
CREATE POLICY "subs_select_service" ON public.mktplace_feira_subscriptions
  FOR SELECT USING (auth.role() = 'service_role');
DROP POLICY IF EXISTS "subs_write_service" ON public.mktplace_feira_subscriptions;
CREATE POLICY "subs_write_service"  ON public.mktplace_feira_subscriptions
  FOR ALL   USING (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_subs_user_id  ON public.mktplace_feira_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_plan_id  ON public.mktplace_feira_subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_subs_status   ON public.mktplace_feira_subscriptions(status);
