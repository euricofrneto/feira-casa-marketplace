'use server';
import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser } from '@/lib/auth';
import { ADJUSTMENT_REASONS } from '@/lib/stock';

export async function createStockAdjustmentAction(payload: {
  productId: string;
  posId?: string;
  quantity: number;
  reason: string;
  notes?: string;
}) {
  const user = await requireUser();
  const { productId, posId, quantity, reason, notes } = payload;

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { success: false as const, error: 'Informe uma quantidade inteira maior que zero.' };
  }
  if (!Object.keys(ADJUSTMENT_REASONS).includes(reason)) {
    return { success: false as const, error: 'Motivo inválido.' };
  }

  const { error } = await supabaseAdmin.rpc('register_stock_adjustment', {
    p_producer_id: user.id,
    p_product_id: productId,
    p_pos_id: posId || null,
    p_quantity: quantity,
    p_reason: reason,
    p_notes: notes || null,
  });

  if (error) return { success: false as const, error: error.message };
  return { success: true as const };
}

export async function fetchStockAdjustmentHistoryAction(productId?: string) {
  const user = await requireUser();
  let query = supabaseAdmin
    .from('mktplace_feira_stock_adjustments')
    .select('id, product_id, quantity, reason, notes, created_at, created_by')
    .eq('producer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);
  if (productId) query = query.eq('product_id', productId);
  const { data, error } = await query;
  if (error) return { success: false as const, error: error.message, data: [] };
  return { success: true as const, data: data ?? [] };
}

export async function createPosStockClosureAction(posId: string, items: { productId: string; quantity: number }[]) {
  const user = await requireUser();
  if (!posId || !Array.isArray(items) || items.length === 0) {
    return { success: false as const, error: 'Informe os produtos e as sobras do fechamento.' };
  }
  if (items.some(item => !item.productId || !Number.isInteger(item.quantity) || item.quantity < 0)) {
    return { success: false as const, error: 'Informe sobras em números inteiros iguais ou maiores que zero.' };
  }

  const { data, error } = await supabaseAdmin.rpc('register_pos_stock_closure', {
    p_producer_id: user.id,
    p_pos_id: posId,
    p_items: items.map(item => ({ product_id: item.productId, quantity: item.quantity })),
  });
  if (error) return { success: false as const, error: error.message };
  return { success: true as const, closureId: data as string };
}

export async function fetchPosStockClosuresAction(posId?: string) {
  const user = await requireUser();
  let query = supabaseAdmin
    .from('mktplace_feira_stock_closures')
    .select('id, pos_id, closed_at, total_leftover, items:mktplace_feira_stock_closure_items(product_title, quantity, unit)')
    .eq('producer_id', user.id)
    .order('closed_at', { ascending: false })
    .limit(50);
  if (posId) query = query.eq('pos_id', posId);
  const { data, error } = await query;
  if (error) return { success: false as const, error: error.message, data: [] };
  return { success: true as const, data: data ?? [] };
}

export async function fetchWasteMetricsAction() {
  const user = await requireUser();

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const { data: soldItems } = await supabaseAdmin
    .from('mktplace_feira_order_items')
    .select('quantity, order:order_id(status, created_at)')
    .eq('producer_id', user.id);

  let qtdVendidaMes = 0;
  for (const item of soldItems ?? []) {
    const o = item.order as any;
    if (!o || !['pago', 'entregue', 'enviado', 'em_separacao'].includes(o.status)) continue;
    if (new Date(o.created_at) < new Date(startOfMonth)) continue;
    qtdVendidaMes += Number(item.quantity) || 0;
  }

  const { data: adjustments } = await supabaseAdmin
    .from('mktplace_feira_stock_adjustments')
    .select('quantity, reason, created_at')
    .eq('producer_id', user.id)
    .gte('created_at', startOfMonth);

  let qtdPerdidaMes = 0;
  const byReason: Record<string, number> = {};
  for (const adj of adjustments ?? []) {
    if (!['perda', 'quebra', 'estragado'].includes(adj.reason)) continue;
    qtdPerdidaMes += Number(adj.quantity) || 0;
    byReason[adj.reason] = (byReason[adj.reason] || 0) + Number(adj.quantity);
  }

  const qtdTotal = qtdVendidaMes + qtdPerdidaMes;
  const desperdicioPct = qtdTotal > 0 ? (qtdPerdidaMes / qtdTotal) * 100 : 0;
  const aproveitamentoPct = 100 - desperdicioPct;

  const months: { label: string; pct: number; perdida: number; vendida: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const start = d.toISOString();
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).toISOString();
    const label = d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });

    const { data: mAdj } = await supabaseAdmin
      .from('mktplace_feira_stock_adjustments')
      .select('quantity, reason')
      .eq('producer_id', user.id)
      .gte('created_at', start)
      .lt('created_at', end);

    const mPerdida = (mAdj ?? []).filter(a => ['perda', 'quebra', 'estragado'].includes(a.reason)).reduce((s, a) => s + Number(a.quantity), 0);

    const { data: mItems } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('quantity, order:order_id(status, created_at)')
      .eq('producer_id', user.id);

    let mVendida = 0;
    for (const item of mItems ?? []) {
      const o = item.order as any;
      if (!o || !['pago', 'entregue', 'enviado', 'em_separacao'].includes(o.status)) continue;
      const created = new Date(o.created_at);
      if (created < new Date(start) || created >= new Date(end)) continue;
      mVendida += Number(item.quantity) || 0;
    }

    const mTotal = mVendida + mPerdida;
    months.push({ label, pct: mTotal > 0 ? (mPerdida / mTotal) * 100 : 0, perdida: mPerdida, vendida: mVendida });
  }

  return {
    success: true as const,
    qtdVendidaMes,
    qtdPerdidaMes,
    desperdicioPct: Math.round(desperdicioPct * 10) / 10,
    aproveitamentoPct: Math.round(aproveitamentoPct * 10) / 10,
    byReason,
    months,
    hasData: qtdPerdidaMes > 0,
  };
}

// Top produtos: vendas + perdas + taxa de desperdício por produto
export async function fetchTopProductsWasteAction(posId?: string) {
  const user = await requireUser();

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  // Sold quantities per product this month
  const soldQuery = supabaseAdmin
    .from('mktplace_feira_order_items')
    .select('product_id, product_title, quantity, order:order_id(status, created_at)')
    .eq('producer_id', user.id);

  const { data: soldItems } = await soldQuery;

  const soldMap: Record<string, { title: string; qty: number }> = {};
  for (const item of soldItems ?? []) {
    const o = item.order as any;
    if (!o || !['pago', 'entregue', 'enviado', 'em_separacao'].includes(o.status)) continue;
    if (new Date(o.created_at) < new Date(startOfMonth)) continue;
    if (!soldMap[item.product_id]) soldMap[item.product_id] = { title: item.product_title, qty: 0 };
    soldMap[item.product_id].qty += Number(item.quantity) || 0;
  }

  // Lost quantities per product this month
  let adjQuery = supabaseAdmin
    .from('mktplace_feira_stock_adjustments')
    .select('product_id, quantity, reason')
    .eq('producer_id', user.id)
    .gte('created_at', startOfMonth);
  if (posId) adjQuery = adjQuery.eq('pos_id', posId);

  const { data: adjustments } = await adjQuery;

  const lostMap: Record<string, number> = {};
  for (const adj of adjustments ?? []) {
    if (!['perda', 'quebra', 'estragado'].includes(adj.reason)) continue;
    lostMap[adj.product_id] = (lostMap[adj.product_id] || 0) + Number(adj.quantity);
  }

  // Merge: get all product_ids that appear in either
  const allIds = new Set([...Object.keys(soldMap), ...Object.keys(lostMap)]);

  // Fetch product titles for lost-only products
  const lostOnlyIds = [...allIds].filter(id => !soldMap[id]);
  const productTitles: Record<string, string> = {};
  if (lostOnlyIds.length > 0) {
    const { data: prods } = await supabaseAdmin
      .from('mktplace_feira_products')
      .select('id, title')
      .in('id', lostOnlyIds);
    for (const p of prods ?? []) productTitles[p.id] = p.title;
  }

  const rows = [...allIds].map(id => {
    const vendida = soldMap[id]?.qty ?? 0;
    const perdida = lostMap[id] ?? 0;
    const total = vendida + perdida;
    const pct = total > 0 ? Math.round((perdida / total) * 100 * 10) / 10 : 0;
    return {
      product_id: id,
      title: soldMap[id]?.title ?? productTitles[id] ?? 'Produto',
      vendida,
      perdida,
      desperdicioPct: pct,
    };
  });

  // Sort by perdida desc, then by vendida desc
  rows.sort((a, b) => b.perdida - a.perdida || b.vendida - a.vendida);

  return { success: true as const, data: rows.slice(0, 20) };
}

// Products with stock > 0 for a given POS (for "fechar feira" flow)
export async function fetchPosProductsForCloseAction(posId: string) {
  const user = await requireUser();

  const { data: pos } = await supabaseAdmin
    .from('mktplace_feira_pos')
    .select('id, name')
    .eq('id', posId)
    .eq('producer_id', user.id)
    .maybeSingle();

  if (!pos) return { success: false as const, error: 'Ponto de venda não encontrado.' };

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_products')
    .select('id, title, unit, stock, image_url, freshness_category, shelf_life_days')
    .eq('pos_id', posId)
    .eq('producer_id', user.id)
    .eq('is_active', true)
    .order('freshness_category') // fresh first
    .order('title');

  if (error) return { success: false as const, error: error.message };
  return { success: true as const, posName: pos.name, data: data ?? [] };
}

export async function fetchAdminWasteMetricsAction() {
  const { data: adjustments } = await supabaseAdmin
    .from('mktplace_feira_stock_adjustments')
    .select('quantity, reason, created_at, producer_id');

  const { data: orders } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('total_amount, status, customer_id')
    .in('status', ['pago', 'entregue', 'enviado']);

  const totalPerdidaKg = (adjustments ?? []).filter(a => ['perda', 'quebra', 'estragado'].includes(a.reason)).reduce((s, a) => s + Number(a.quantity), 0);
  const totalRepassadoR = (orders ?? []).reduce((s, o) => s + Number(o.total_amount), 0);

  const { count: totalFeirantes } = await supabaseAdmin
    .from('mktplace_feira_partners')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'approved');

  return {
    success: true as const,
    totalPerdidaKg: Math.round(totalPerdidaKg * 10) / 10,
    totalRepassadoR,
    totalFeirantes: totalFeirantes ?? 0,
    totalAdjustments: adjustments?.length ?? 0,
  };
}
