'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin, requireUser } from '@/lib/auth';

export async function fetchSubscriptionPlansAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('subscription_plans'))
      .select('*')
      .order('price', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// Planos que o usuário logado pode contratar no portal (ex.: feirante em
// /portal/feirante/subscription). fetchSubscriptionPlansAction é do painel
// admin (exige requireAdmin) e devolve todos os planos, inclusive inativos.
export async function fetchAvailablePlansAction(targetProfile: string) {
  try {
    await requireUser();
    if (!/^[a-z_]{2,30}$/.test(targetProfile)) throw new Error('Perfil inválido.');
    const { data, error } = await supabaseAdmin
      .from(getTableName('subscription_plans'))
      .select('*')
      .eq('is_active', true)
      .eq('target_profile', targetProfile)
      .order('price', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveSubscriptionPlanAction(payload: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = payload;
    const query = id
      ? supabaseAdmin.from(getTableName('subscription_plans')).update(rest).eq('id', id)
      : supabaseAdmin.from(getTableName('subscription_plans')).insert(rest);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
