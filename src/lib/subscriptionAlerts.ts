import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

/**
 * Registra o alerta de limite de plano atingido (mesma tabela e mesmos tipos
 * usados pelo alerta automático diário de vencimento, ver
 * supabase/migration_subscription_limits.sql `check_subscription_expirations()`),
 * para que o AlertToastListener no portal do feirante trate os dois casos de
 * forma uniforme.
 */
export async function notifyPlanLimitReached(userId: string, limitLabel: string) {
  await supabaseAdmin.from(getTableName('notifications')).insert({
    user_id: userId,
    title: 'Limite do plano atingido',
    message: `Você atingiu o limite de ${limitLabel} do seu plano atual. Faça upgrade para continuar.`,
    type: 'plan_limit_reached',
  });
}
