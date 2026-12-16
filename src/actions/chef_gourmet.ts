'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

function monthStart(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
}

function dayStart(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export async function fetchChefGourmetDashboardAction() {
  try {
    await requireAdmin();

    const [{ data: orders }, { data: menu }] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_chef_gourmet_orders')
        .select('id, quantidade, valor_total, status, data_pedido, cliente:cliente_id(full_name), prato:prato_id(nome_prato, chef_id, chef:chef_id(full_name))')
        .order('data_pedido', { ascending: false }),
      supabaseAdmin
        .from('mktplace_feira_chef_gourmet_menu')
        .select('id, chef_id, is_active, chef:chef_id(full_name)'),
    ]);

    const allOrders = orders || [];
    const allMenu = menu || [];
    const today = dayStart();
    const monthAgo = monthStart();

    const pedidosHoje = allOrders.filter((o: any) => o.data_pedido >= today).length;
    const faturamentoMensal = allOrders
      .filter((o: any) => o.data_pedido >= monthAgo && o.status !== 'cancelado')
      .reduce((s: number, o: any) => s + (Number(o.valor_total) || 0), 0);
    const chefsAtivos = new Set(allMenu.filter((m: any) => m.is_active).map((m: any) => m.chef_id)).size;
    const pratosAtivos = allMenu.filter((m: any) => m.is_active).length;

    const pedidosRecentes = allOrders.slice(0, 5).map((o: any) => ({
      id: o.id,
      prato: o.prato?.nome_prato || 'Prato',
      cliente: o.cliente?.full_name || 'Cliente',
      valor: Number(o.valor_total) || 0,
      status: o.status,
      dataPedido: o.data_pedido,
    }));

    const pedidosPorChef = new Map<string, { nome: string; pedidosHoje: number }>();
    for (const o of allOrders as any[]) {
      const chefId = o.prato?.chef_id;
      const chefNome = o.prato?.chef?.full_name;
      if (!chefId || !chefNome) continue;
      if (!pedidosPorChef.has(chefId)) pedidosPorChef.set(chefId, { nome: chefNome, pedidosHoje: 0 });
      if (o.data_pedido >= today) pedidosPorChef.get(chefId)!.pedidosHoje += 1;
    }
    const chefsDestaque = [...pedidosPorChef.values()].sort((a, b) => b.pedidosHoje - a.pedidosHoje).slice(0, 5);

    return {
      success: true,
      data: { pedidosHoje, faturamentoMensal, chefsAtivos, pratosAtivos, pedidosRecentes, chefsDestaque },
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Chefs (para seleção em formulários) ──────────────────────────────────────

export async function fetchChefsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, full_name, business_name')
      .eq('user_type', 'chef')
      .order('full_name', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// ─── Menu ─────────────────────────────────────────────────────────────────────

export async function fetchChefMenuAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_chef_gourmet_menu')
      .select('*, chef:chef_id(full_name)')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveChefMenuItemAction(item: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, chef: _chef, ...rest } = item;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    const query = id
      ? supabaseAdmin.from('mktplace_feira_chef_gourmet_menu').update(payload).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_chef_gourmet_menu').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteChefMenuItemAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_chef_gourmet_menu').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Pedidos ──────────────────────────────────────────────────────────────────

export async function fetchChefOrdersAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_chef_gourmet_orders')
      .select('*, cliente:cliente_id(full_name), prato:prato_id(nome_prato, chef:chef_id(full_name))')
      .order('data_pedido', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function updateChefOrderStatusAction(id: string, status: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_chef_gourmet_orders')
      .update({ status })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
