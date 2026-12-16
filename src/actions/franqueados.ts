'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

export async function fetchFranchiseeLeadsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_franchisee_leads')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveFranchiseeLeadAction(lead: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = lead;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    const query = id
      ? supabaseAdmin.from('mktplace_feira_franchisee_leads').update(payload).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_franchisee_leads').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function advanceFranchiseeStageAction(id: string, etapa: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_franchisee_leads')
      .update({ etapa, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteFranchiseeLeadAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_franchisee_leads').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchFranchiseTerritoriesAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_franchise_territories')
      .select('*, responsavel:responsavel_lead_id(nome)')
      .order('nome');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// --- Ações abaixo: extraídas de páginas 'use client' que chamavam
// supabaseAdmin diretamente no navegador (aprovacao/page.tsx,
// metricas/page.tsx, franqueados/page.tsx, perfis/franqueado-delivery/
// page.tsx). Sem 'use server' essas chamadas eram empacotadas no bundle do
// cliente, onde a service-role key nunca existe.

const FRANQUEADO_TYPES = ['franqueado', 'franqueada'];

export async function fetchPendingFranqueadosAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, email, full_name, business_name, specialty, user_type, status, avatar_url, phone, cpf_cnpj, created_at')
    .in('user_type', FRANQUEADO_TYPES)
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateFranqueadoStatusAction(id: string, status: 'approved' | 'rejected') {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from(getTableName('partners'))
    .update({ status })
    .eq('id', id);

  if (error) throw new Error(error.message);
  return { success: true };
}

export async function fetchDeliveryZonesForMetricsAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('delivery_zones'))
    .select('estado, status, parceiro');

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchFranqueadosAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, full_name, business_name, email, phone, user_type, status, created_at')
    .in('user_type', FRANQUEADO_TYPES)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchFranqueadoRoleStatsAction(roleId: string) {
  try {
    await requireAdmin();
    const [{ count, error: countError }, { data: logData, error: logError }] = await Promise.all([
      supabaseAdmin.from(getTableName('partners')).select('id', { count: 'exact', head: true }).eq('role_id', roleId),
      supabaseAdmin.from(getTableName('audit_logs')).select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    if (countError) throw new Error(countError.message);
    if (logError) throw new Error(logError.message);

    return { success: true, data: { userCount: count ?? 0, logs: logData ?? [] } };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
