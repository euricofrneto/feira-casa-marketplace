'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

export type InsightKind = 'nps' | 'churn' | 'opportunity' | 'feature_request' | 'insight';

export async function fetchInsightsAction(kind: InsightKind) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_crm_insights')
    .select('*')
    .eq('kind', kind)
    .order('created_at', { ascending: false });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data || [] };
}

export async function saveInsightAction(kind: InsightKind, data: Record<string, any>) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_crm_insights')
    .insert({ kind, data });

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteInsightAction(id: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_crm_insights')
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}
