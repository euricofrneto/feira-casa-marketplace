'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin, requireUser } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';
import { notifyPlanLimitReached } from '@/lib/subscriptionAlerts';

function nextBillingDateFor(recurrence: string): string {
  const d = new Date();
  switch (recurrence) {
    case 'trimestral': d.setMonth(d.getMonth() + 3); break;
    case 'semestral': d.setMonth(d.getMonth() + 6); break;
    case 'anual': d.setFullYear(d.getFullYear() + 1); break;
    default: d.setMonth(d.getMonth() + 1); // mensal
  }
  return d.toISOString().slice(0, 10);
}

async function applyPlanToUser(userId: string, planId: string) {
  const { data: plan, error: planError } = await supabaseAdmin
    .from(getTableName('subscription_plans'))
    .select('id, name, price, recurrence')
    .eq('id', planId)
    .maybeSingle();
  if (planError) throw new Error(planError.message);
  if (!plan) throw new Error('Plano não encontrado.');

  const { data: partner } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('business_name, full_name')
    .eq('id', userId)
    .maybeSingle();

  const payload = {
    user_id: userId,
    plan_id: plan.id,
    vendor_name: partner?.business_name || partner?.full_name || null,
    status: 'ativo',
    billing_value: plan.price,
    next_billing_date: nextBillingDateFor(plan.recurrence),
    updated_at: new Date().toISOString(),
  };

  const { data: existing } = await supabaseAdmin
    .from(getTableName('subscriptions'))
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  const query = existing
    ? supabaseAdmin.from(getTableName('subscriptions')).update(payload).eq('id', existing.id)
    : supabaseAdmin.from(getTableName('subscriptions')).insert(payload);

  const { error } = await query;
  if (error) throw new Error(error.message);
  return plan;
}

export async function fetchSubscriptionsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .select('id, vendor_name, user_id, status, billing_value, next_billing_date, created_at, plan:plan_id(id, name)')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function updateSubscriptionStatusAction(id: string, status: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Confirmação manual de pagamento — pro caso do webhook/gateway automático
// falhar e a assinatura ficar presa em "inadimplente" mesmo o feirante tendo
// pago por fora. Diferente de updateSubscriptionStatusAction (que só troca o
// texto do status): aqui também avança next_billing_date pelo ciclo do
// plano, exatamente como um pagamento automático bem-sucedido faria.
export async function confirmSubscriptionPaymentAction(subscriptionId: string) {
  try {
    const admin = await requireAdmin();
    const { data: sub, error: subError } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .select('id, user_id, plan:plan_id(recurrence)')
      .eq('id', subscriptionId)
      .maybeSingle();
    if (subError) throw new Error(subError.message);
    if (!sub) throw new Error('Assinatura não encontrada.');

    const recurrence = (sub.plan as any)?.recurrence || 'mensal';
    const { error } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .update({
        status: 'ativo',
        next_billing_date: nextBillingDateFor(recurrence),
        updated_at: new Date().toISOString(),
      })
      .eq('id', subscriptionId);
    if (error) throw new Error(error.message);

    await logAuditAction({
      user_id: admin.id,
      action: 'confirm_subscription_payment_manual',
      module: 'assinaturas',
      details: { subscription_id: subscriptionId, target_user_id: sub.user_id },
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchMySubscriptionAction() {
  try {
    const user = await requireUser();
    const { data, error } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .select('id, status, billing_value, next_billing_date, plan:plan_id(id, name, price, recurrence, features, limits)')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data: data ?? null };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function changeSubscriptionPlanAction(planId: string) {
  try {
    const user = await requireUser();
    const plan = await applyPlanToUser(user.id, planId);
    await logAuditAction({ user_id: user.id, action: 'change_subscription_plan', module: 'assinaturas', details: { plan_id: plan.id, plan_name: plan.name } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function assignSubscriptionPlanAction(userId: string, planId: string) {
  try {
    const admin = await requireAdmin();
    const plan = await applyPlanToUser(userId, planId);
    await logAuditAction({ user_id: admin.id, action: 'assign_subscription_plan', module: 'assinaturas', details: { target_user_id: userId, plan_id: plan.id, plan_name: plan.name } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Compara `currentCount` (já calculado pelo chamador, ex: contagem de
 * produtos ou de PDVs de um produtor) contra o limite `limitKey` do plano
 * ativo do usuário. Sem assinatura ou sem essa chave definida em `limits` =
 * ilimitado (fail-open), para não travar contas que ainda não têm plano
 * atribuído. Em caso de erro de infra também libera (fail-open) — este check
 * é uma cortesia de produto, não uma trava de segurança.
 */
export async function checkPlanLimitAction(userId: string, limitKey: string, currentCount: number, limitLabel: string) {
  try {
    const { data: sub } = await supabaseAdmin
      .from(getTableName('subscriptions'))
      .select('plan:plan_id(limits)')
      .eq('user_id', userId)
      .eq('status', 'ativo')
      .maybeSingle();

    const max = (sub as any)?.plan?.limits?.[limitKey];
    if (max == null) return { success: true, allowed: true };

    const allowed = currentCount < Number(max);
    if (!allowed) {
      await notifyPlanLimitReached(userId, limitLabel);
    }
    return { success: true, allowed, current: currentCount, max: Number(max) };
  } catch (error: any) {
    return { success: true, allowed: true, error: error.message };
  }
}
