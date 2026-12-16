'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';
import { DEFAULT_FRANQUEADO_CONFIG, type FranqueadoConfig } from '@/lib/franqueado_config';

export async function fetchEmailLogsAction(limit = 100): Promise<{ success: boolean; data?: any[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_email_logs')
    .select('*')
    .order('sent_at', { ascending: false })
    .limit(limit);

  if (error) return { success: false, error: error.message };
  return { success: true, data: data ?? [] };
}

// Dashboard de métricas em Admin > Comunicação > E-mail & SMTP > Métricas.
// Dado real disponível hoje: volume/sucesso de envio de e-mail por template
// (mktplace_feira_email_logs.template_key, agora preenchido em todo envio
// real — ver src/lib/email.ts) e volume de notificações in-app geradas por
// tipo (mktplace_feira_notifications.template_key). Não inclui taxa de
// abertura/clique: isso exigiria pixel de rastreio e redirecionamento de
// link, infraestrutura que não existe ainda.
export async function fetchCommunicationMetricsAction(): Promise<{
  success: boolean;
  error?: string;
  emailByTemplate?: { template_key: string; sent: number; failed: number }[];
  notificationsByTemplate?: { template_key: string; count: number }[];
}> {
  try {
    await requireAdmin();

    const { data: logs, error: logsError } = await supabaseAdmin
      .from('mktplace_feira_email_logs')
      .select('template_key, status')
      .order('sent_at', { ascending: false })
      .limit(2000);
    if (logsError) throw new Error(logsError.message);

    const emailMap = new Map<string, { sent: number; failed: number }>();
    for (const row of logs || []) {
      const key = row.template_key || 'manual_teste';
      if (!emailMap.has(key)) emailMap.set(key, { sent: 0, failed: 0 });
      const entry = emailMap.get(key)!;
      if (row.status === 'sent') entry.sent++;
      else entry.failed++;
    }
    const emailByTemplate = Array.from(emailMap.entries()).map(([template_key, v]) => ({ template_key, ...v }));

    const { data: notifs, error: notifsError } = await supabaseAdmin
      .from(getTableName('notifications'))
      .select('template_key')
      .not('template_key', 'is', null)
      .limit(5000);
    if (notifsError) throw new Error(notifsError.message);

    const notifMap = new Map<string, number>();
    for (const row of notifs || []) {
      const key = row.template_key || 'outro';
      notifMap.set(key, (notifMap.get(key) || 0) + 1);
    }
    const notificationsByTemplate = Array.from(notifMap.entries()).map(([template_key, count]) => ({ template_key, count }));

    return { success: true, emailByTemplate, notificationsByTemplate };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getAdminSettingAction(key: string): Promise<{ success: boolean; value?: any; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();

  if (error) return { success: false, error: error.message };
  return { success: true, value: data?.value ?? null };
}

export async function saveAdminSettingAction(
  key: string,
  value: any
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Configurações Globais de Franquia ───
// Tipo e valor padrão vivem em src/lib/franqueado_config.ts — um arquivo
// 'use server' não pode exportar objetos, só funções async.

const FRANQUEADO_CONFIG_KEY = 'franqueados_config';

export async function fetchFranqueadoConfigAction() {
  const res = await getAdminSettingAction(FRANQUEADO_CONFIG_KEY);
  if (!res.success) return res;
  return { success: true, value: { ...DEFAULT_FRANQUEADO_CONFIG, ...(res.value || {}) } };
}

export async function saveFranqueadoConfigAction(config: FranqueadoConfig) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const res = await saveAdminSettingAction(FRANQUEADO_CONFIG_KEY, config);
  if (!res.success) return res;

  await logAuditAction({
    user_id: admin.id,
    action: 'UPDATE_FRANQUEADO_CONFIG',
    module: 'FRANQUEADOS',
    details: config,
  });

  return { success: true };
}

export async function resetFranqueadoConfigAction() {
  return saveFranqueadoConfigAction(DEFAULT_FRANQUEADO_CONFIG);
}

export async function fetchFranqueadoConfigHistoryAction(limit = 5) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from(getTableName('audit_logs'))
    .select('*')
    .eq('module', 'FRANQUEADOS')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data || [] };
}
