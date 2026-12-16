-- Limites estruturados por plano de assinatura + alertas automáticos de
-- vencimento. Ver plano em: Planos de Assinatura com Limites Estruturados.

-- 1. Limites estruturados (JSONB, mesmo padrão de mktplace_feira_roles.permissions
-- e mktplace_feira_automation_rules.trigger_config — chaves opcionais, ausência = ilimitado).
-- Chaves usadas: max_stalls, max_items, max_featured_banners,
-- max_weekly_featured_products, max_main_banners, main_banner_rotation_days,
-- commission_rate, commission_flat_fee.
ALTER TABLE mktplace_feira_subscription_plans
  ADD COLUMN IF NOT EXISTS limits JSONB DEFAULT '{}'::jsonb;

-- 2. Seed dos 2 planos citados pelo usuário (não duplica se um plano com esse
-- nome já existir — a tabela não tem UNIQUE em `name`, então usamos
-- WHERE NOT EXISTS em vez de ON CONFLICT).
INSERT INTO mktplace_feira_subscription_plans (name, target_profile, price, recurrence, features, limits, is_active)
SELECT 'Freemium', 'feirante', 0, 'mensal',
       ARRAY['1 barraca', '20 itens cadastrados', 'Taxa de 15% + taxa de gateway'],
       '{"max_stalls":1,"max_items":20,"commission_rate":15.0}'::jsonb, true
WHERE NOT EXISTS (SELECT 1 FROM mktplace_feira_subscription_plans WHERE name = 'Freemium');

INSERT INTO mktplace_feira_subscription_plans (name, target_profile, price, recurrence, features, limits, is_active)
SELECT 'Padrão', 'feirante', 149.90, 'mensal',
       ARRAY['50 itens na loja', '5 banners destaque', '20 produtos destaque semanal', '2 banners principais (7 dias cada)', 'Taxa de 10%'],
       '{"max_items":50,"max_featured_banners":5,"max_weekly_featured_products":20,"max_main_banners":2,"main_banner_rotation_days":7,"commission_rate":10.0}'::jsonb, true
WHERE NOT EXISTS (SELECT 1 FROM mktplace_feira_subscription_plans WHERE name = 'Padrão');

-- 3. Alerta automático diário de vencimento — reaproveita mktplace_feira_notifications,
-- só padroniza os `type` usados por este recurso: 'plan_expiring_soon' | 'plan_overdue'
-- (o bloqueio de limite em tempo real usa 'plan_limit_reached', gravado pelas
-- Server Actions em src/lib/subscriptionAlerts.ts, não por esta function).
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.check_subscription_expirations()
RETURNS void AS $$
BEGIN
  INSERT INTO mktplace_feira_notifications (user_id, title, message, type)
  SELECT s.user_id,
         CASE WHEN s.next_billing_date < CURRENT_DATE THEN 'Assinatura vencida'
              ELSE 'Assinatura vencendo em breve' END,
         CASE WHEN s.next_billing_date < CURRENT_DATE
              THEN 'Sua assinatura venceu em ' || to_char(s.next_billing_date, 'DD/MM/YYYY') || '. Regularize para não perder os benefícios do seu plano.'
              ELSE 'Sua assinatura vence em ' || to_char(s.next_billing_date, 'DD/MM/YYYY') || '.' END,
         CASE WHEN s.next_billing_date < CURRENT_DATE THEN 'plan_overdue' ELSE 'plan_expiring_soon' END
  FROM mktplace_feira_subscriptions s
  WHERE s.status IN ('ativo', 'trial')
    AND s.user_id IS NOT NULL
    AND (s.next_billing_date = CURRENT_DATE + INTERVAL '5 days'
         OR s.next_billing_date = CURRENT_DATE + INTERVAL '3 days'
         OR s.next_billing_date = CURRENT_DATE + INTERVAL '1 day'
         OR s.next_billing_date = CURRENT_DATE - INTERVAL '1 day')
    AND NOT EXISTS (
      SELECT 1 FROM mktplace_feira_notifications n
      WHERE n.user_id = s.user_id
        AND n.type IN ('plan_expiring_soon', 'plan_overdue')
        AND n.created_at::date = CURRENT_DATE
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- cron.schedule não é idempotente por nome duplicado — remove um agendamento
-- anterior com o mesmo nome antes de recriar, para poder rodar esta migração
-- mais de uma vez sem acumular jobs duplicados.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'check-subscription-expirations') THEN
    PERFORM cron.unschedule('check-subscription-expirations');
  END IF;
END $$;

SELECT cron.schedule(
  'check-subscription-expirations',
  '0 9 * * *', -- todo dia às 9h (horário do servidor Postgres)
  $$SELECT public.check_subscription_expirations();$$
);
