'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

export type AuditStatus = 'ok' | 'broken' | 'missing';

export type AuditItem = {
  id?: string;
  area: string;
  item: string;
  file_path?: string | null;
  status: AuditStatus;
  summary: string;
  fix_prompt?: string | null;
  fix_sql?: string | null;
  checked_at?: string;
  resolved_at?: string | null;
};

export async function fetchAuditItemsAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const [auditRes, orphanProdsRes, uncatMasterRes, emptyOrdersRes] = await Promise.all([
    supabaseAdmin
      .from(getTableName('system_audit'))
      .select('*')
      .order('status', { ascending: true })
      .order('area', { ascending: true }),
    supabaseAdmin
      .from('mktplace_feira_products')
      .select('id', { count: 'exact', head: true })
      .is('pos_id', null)
      .not('producer_id', 'is', null),
    supabaseAdmin
      .from('mktplace_feira_products')
      .select('id', { count: 'exact', head: true })
      .is('producer_id', null)
      .is('category_id', null),
    supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_items:mktplace_feira_order_items(id)')
      .gt('total_amount', 0)
      .limit(50),
  ]);

  if (auditRes.error) return { success: false, error: auditRes.error.message, data: [] };

  const liveItems: (AuditItem & { id: string })[] = [];
  const nowStr = new Date().toISOString();

  const orphanCount = orphanProdsRes.count ?? 0;
  liveItems.push({
    id: 'live-check-orphan-products',
    area: 'Catálogo & PDVs (Tempo Real)',
    item: 'Vínculo de produtos de feirantes a PDVs ativos (pos_id)',
    file_path: 'src/actions/pos.ts',
    status: orphanCount > 0 ? 'missing' : 'ok',
    summary: orphanCount > 0
      ? `${orphanCount} produto(s) de feirante(s) com cadastro pendente aguardando criação de PDV (pos_id = null).`
      : 'Todos os produtos de barracas ativas possuem pos_id vinculado.',
    checked_at: nowStr,
  });

  const uncatCount = uncatMasterRes.count ?? 0;
  liveItems.push({
    id: 'live-check-master-categories',
    area: 'Catálogo & PDVs (Tempo Real)',
    item: 'Classificação de categorias no Catálogo Master',
    file_path: 'src/app/admin/gestao/produtos/page.tsx',
    status: uncatCount > 0 ? 'missing' : 'ok',
    summary: uncatCount > 0
      ? `${uncatCount} item(ns) no Catálogo Master estão sem category_id vinculado.`
      : 'Todos os produtos do Catálogo Master possuem categoria atribuída.',
    checked_at: nowStr,
  });

  const ordersWithoutItems = ((emptyOrdersRes.data || []) as any[]).filter(
    o => !Array.isArray(o.order_items) || o.order_items.length === 0
  ).length;
  liveItems.push({
    id: 'live-check-orders-items',
    area: 'Pedidos & Financeiro (Tempo Real)',
    item: 'Integridade de itens em pedidos com valor > R$ 0,00',
    file_path: 'src/actions/logistica.ts',
    status: ordersWithoutItems > 0 ? 'missing' : 'ok',
    summary: ordersWithoutItems > 0
      ? `${ordersWithoutItems} pedido(s) legados sem linhas em mktplace_feira_order_items (resolvidos via fallback de repasses em fetchAdminAllOrdersAction).`
      : 'Todos os pedidos possuem itens vinculados diretamente.',
    checked_at: nowStr,
  });

  return { success: true, data: [...liveItems, ...(auditRes.data || [])] };
}

export async function saveAuditItemAction(item: AuditItem) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const payload = { ...item, updated_at: new Date().toISOString() };
  const query = item.id
    ? supabaseAdmin.from(getTableName('system_audit')).update(payload).eq('id', item.id)
    : supabaseAdmin.from(getTableName('system_audit')).insert(payload);

  const { error } = await query;
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function markAuditItemResolvedAction(id: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from(getTableName('system_audit'))
    .update({ status: 'ok', resolved_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function reopenAuditItemAction(id: string, status: 'broken' | 'missing') {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from(getTableName('system_audit'))
    .update({ status, resolved_at: null, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function deleteAuditItemAction(id: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from(getTableName('system_audit'))
    .delete()
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  return { success: true };
}
