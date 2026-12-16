'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireUser } from '@/lib/auth';
import { brDayLabel } from '@/lib/brTime';
import { PAID_ORDER_STATUSES } from '@/lib/orderStatus';

// requireUser() cobre o fallback pro cookie padrão do Supabase
// (sb-[project]-auth-token) quando sb-access-token não existe — a leitura
// manual que existia aqui antes não tinha esse fallback, então bastava a
// sessão não ter exatamente o cookie "sb-access-token" setado pra todas as
// 22 actions deste arquivo que dependem disso (gráfico de vendas, pedidos
// recentes, devoluções etc.) caírem no catch e devolverem dados vazios.
async function getSecureUserId() {
  const user = await requireUser();
  return user.id;
}

// --- Returns Page Actions ---

export async function fetchReturnsDashboardAction() {
  try {
    const userId = await getSecureUserId();
    const { data: pos } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .select('id')
      .eq('producer_id', userId);

    const posIds = pos?.map(p => p.id) || [];
    if (posIds.length === 0) return { success: true, returns: [] };

    const { data } = await supabaseAdmin
      .from('mktplace_feira_devolucoes')
      .select(`
        *,
        order:order_id ( order_number, user_id ),
        pos:pos_id ( name )
      `)
      .in('pos_id', posIds)
      .order('created_at', { ascending: false });

    return { success: true, returns: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateReturnStatusAction(returnId: string, status: string, feedback: string) {
  try {
    const { error } = await supabaseAdmin.from('mktplace_feira_devolucoes').update({
      status, seller_feedback: feedback, updated_at: new Date().toISOString()
    }).eq('id', returnId);
    
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function replyToReturnAction(returnId: string, updatedMessages: any[]) {
  try {
    const { error } = await supabaseAdmin.from('mktplace_feira_devolucoes').update({
      messages: updatedMessages, updated_at: new Date().toISOString()
    }).eq('id', returnId);
    
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// --- Fairs Page Actions ---

export async function fetchFairsDashboardAction() {
  try {
    const userId = await getSecureUserId();
    const { data: allFairs } = await supabaseAdmin
      .from(getTableName('fairs'))
      .select('*')
      .order('name');

    const { data: partnerFairs } = await supabaseAdmin
      .from('mktplace_feira_partner_fairs')
      .select('fair_id')
      .eq('partner_id', userId);

    return { success: true, allFairs: allFairs || [], partnerFairs: (partnerFairs || []).map((pf: any) => pf.fair_id) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleFairPresenceAction(fairId: string, isPresent: boolean) {
  try {
    const userId = await getSecureUserId();
    if (isPresent) {
      const { error } = await supabaseAdmin
        .from('mktplace_feira_partner_fairs')
        .delete()
        .eq('partner_id', userId)
        .eq('fair_id', fairId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin
        .from('mktplace_feira_partner_fairs')
        .insert({ partner_id: userId, fair_id: fairId });
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// --- Divulgar Produtos Page Actions ---

export async function fetchDivulgationDashboardAction() {
  try {
    const userId = await getSecureUserId();
    const { data: prods } = await supabaseAdmin
      .from(getTableName('products'))
      .select('*')
      .eq('producer_id', userId)
      .order('created_at', { ascending: false });

    const { data: cpData } = await supabaseAdmin
      .from(getTableName('coupons'))
      .select('*')
      .eq('producer_id', userId)
      .order('created_at', { ascending: false });

    // Traduz de volta os nomes reais das colunas (value/min_purchase/active)
    // pros nomes que o formulário do feirante usa (discount_value/min_order/
    // is_active) — ver mapCouponPayload acima pro sentido inverso.
    const coupons = (cpData || []).map((c: any) => ({
      ...c,
      discount_value: c.value,
      min_order: c.min_purchase,
      is_active: c.active,
    }));

    return { success: true, products: prods || [], coupons };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateDivulgationProductAction(productId: string, updates: any) {
  try {
    const userId = await getSecureUserId();
    const { error } = await supabaseAdmin.from(getTableName('products')).update(updates).eq('id', productId).eq('producer_id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// payload chega do formulário do feirante (src/app/portal/feirante/divulgar/
// produtos/page.tsx) com os nomes "de negócio" (code, discount_type,
// discount_value, min_order, max_uses, expires_at, is_active) — traduzidos
// aqui pros nomes reais das colunas em mktplace_feira_coupons (value,
// min_purchase, active), que são diferentes por causa do schema original
// (schema.sql) ter sido pensado pra cupom global, sem dono.
function mapCouponPayload(payload: any) {
  const mapped: Record<string, any> = { code: payload.code, discount_type: payload.discount_type };
  if (payload.discount_value !== undefined) mapped.value = payload.discount_value;
  if (payload.min_order !== undefined) mapped.min_purchase = payload.min_order;
  if (payload.max_uses !== undefined) mapped.max_uses = payload.max_uses;
  if (payload.uses_count !== undefined) mapped.uses_count = payload.uses_count;
  if (payload.expires_at !== undefined) mapped.expires_at = payload.expires_at;
  if (payload.is_active !== undefined) mapped.active = payload.is_active;
  return mapped;
}

export async function saveCouponAction(payload: any) {
  try {
    const userId = await getSecureUserId();
    if (payload.id) {
      const { error } = await supabaseAdmin.from(getTableName('coupons'))
        .update(mapCouponPayload(payload))
        .eq('id', payload.id).eq('producer_id', userId);
      if (error) throw new Error(error.message);
    } else {
      const insertPayload = { ...mapCouponPayload(payload), producer_id: userId };
      const { error } = await supabaseAdmin.from(getTableName('coupons')).insert(insertPayload);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleCouponActiveAction(couponId: string, isActive: boolean) {
  try {
    const userId = await getSecureUserId();
    const { error } = await supabaseAdmin.from(getTableName('coupons')).update({ active: !isActive }).eq('id', couponId).eq('producer_id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCouponAction(couponId: string) {
  try {
    const userId = await getSecureUserId();
    const { error } = await supabaseAdmin.from(getTableName('coupons')).delete().eq('id', couponId).eq('producer_id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// --- Ads Actions ---

export async function fetchAdsAction() {
  try {
    const userId = await getSecureUserId();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .select('*')
      .eq('producer_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, ads: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, ads: [] };
  }
}

export async function createAdAction(form: {
  title: string;
  subtitle?: string;
  cta?: string;
  linkType: 'loja' | 'url';
  url?: string;
  imageUrlWeb?: string;
  imageUrlMobile?: string;
  platform: 'web' | 'mobile' | 'ambos';
  packageId?: string | null;
}) {
  try {
    const userId = await getSecureUserId();

    const { error } = await supabaseAdmin.from('mktplace_feira_ads').insert({
      producer_id: userId,
      title: form.title,
      subtitle: form.subtitle || null,
      cta: form.cta || null,
      image_url: form.imageUrlWeb || null,
      mobile_image_url: form.imageUrlMobile || null,
      link_type: form.linkType,
      target_id: form.linkType === 'loja' ? userId : null,
      platform: form.platform,
      package_id: form.packageId || null,
      status: 'Em Análise',
    });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateAdAction(adId: string, form: {
  title: string;
  subtitle?: string;
  cta?: string;
  imageUrlWeb?: string;
  imageUrlMobile?: string;
}) {
  try {
    const userId = await getSecureUserId();
    // Não toca em link_type/target_id: "URL Livre" nunca teve coluna própria
    // pra guardar a URL (bug pré-existente em createAdAction — form.url é
    // coletado e nunca salvo), então editar aqui não pode fingir que
    // atualiza um destino que na prática nunca foi persistido.
    const { error } = await supabaseAdmin.from('mktplace_feira_ads').update({
      title: form.title,
      subtitle: form.subtitle || null,
      cta: form.cta || null,
      image_url: form.imageUrlWeb || null,
      mobile_image_url: form.imageUrlMobile || null,
      // Qualquer edição volta pra análise — o admin aprovou a versão
      // anterior, não esta; evita um feirante trocar a arte de um banner já
      // aprovado sem ninguém revisar de novo.
      status: 'Em Análise',
      note: null,
    }).eq('id', adId).eq('producer_id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAdAction(adId: string) {
  try {
    const userId = await getSecureUserId();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .delete()
      .eq('id', adId)
      .eq('producer_id', userId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// --- Financial / Chart Actions ---

function formatDay(date: Date): string {
  return brDayLabel(date); // dia no horário de Brasília, não no fuso do servidor
}

export async function fetchReportBalanceAction() {
  try {
    const userId = await getSecureUserId();

    const [{ data: items }, { data: withdrawals }] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_order_items')
        .select('quantity, unit_price, order:order_id(status)')
        .eq('producer_id', userId),
      supabaseAdmin
        .from('mktplace_feira_withdrawals')
        .select('amount, status')
        .eq('producer_id', userId),
    ]);

    const DELIVERED = ['entregue', 'concluido', 'completed', 'delivered'];
    let gross = 0;
    for (const item of items || []) {
      const status = (item.order as any)?.status;
      if (DELIVERED.includes(status)) {
        gross += (item.quantity || 1) * (item.unit_price || 0);
      }
    }
    const net = gross * 0.90; // 10% platform fee

    const PAID_W = ['aprovado', 'approved', 'pago', 'paid', 'concluido'];
    const PENDING_W = ['pendente', 'pending'];
    const withdrawn = (withdrawals || []).reduce(
      (s: number, w: any) => s + ((PAID_W.includes(w.status) || PENDING_W.includes(w.status)) ? parseFloat(w.amount || '0') : 0),
      0
    );

    const balance = Math.max(0, net - withdrawn);
    return { success: true, balance, gross, net, withdrawn };
  } catch (error: any) {
    return { success: false, error: error.message, balance: 0, gross: 0, net: 0, withdrawn: 0 };
  }
}

export async function fetchWithdrawalHistoryAction() {
  try {
    const userId = await getSecureUserId();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_withdrawals')
      .select('*')
      .eq('producer_id', userId)
      .order('requested_at', { ascending: false });

    if (error) throw new Error(error.message);
    return { success: true, withdrawals: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, withdrawals: [] };
  }
}

export async function requestWithdrawalAction(amount: number, pixKey: string) {
  try {
    const userId = await getSecureUserId();

    if (!pixKey || !pixKey.trim()) throw new Error('Chave PIX obrigatória');
    if (!amount || amount <= 0) throw new Error('Valor inválido');

    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('quantity, unit_price, order:order_id(status)')
      .eq('producer_id', userId);

    const { data: withdrawals } = await supabaseAdmin
      .from('mktplace_feira_withdrawals')
      .select('amount, status')
      .eq('producer_id', userId);

    const DELIVERED = ['entregue', 'concluido', 'completed', 'delivered'];
    let gross = 0;
    for (const item of items || []) {
      const status = (item.order as any)?.status;
      if (DELIVERED.includes(status)) {
        gross += (item.quantity || 1) * (item.unit_price || 0);
      }
    }
    const net = gross * 0.90;

    const PAID_W = ['aprovado', 'approved', 'pago', 'paid', 'concluido'];
    const PENDING_W = ['pendente', 'pending'];
    const alreadyReserved = (withdrawals || []).reduce(
      (s: number, w: any) => s + (PAID_W.includes(w.status) || PENDING_W.includes(w.status) ? parseFloat(w.amount || '0') : 0),
      0
    );

    const availableBalance = net - alreadyReserved;
    if (amount > availableBalance) throw new Error('Saldo insuficiente para este saque.');

    const { error } = await supabaseAdmin.from('mktplace_feira_withdrawals').insert({
      producer_id: userId,
      amount,
      pix_key: pixKey,
      status: 'pendente',
    });

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchReportFutureEarningsAction() {
  try {
    const userId = await getSecureUserId();

    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('quantity, unit_price, order:order_id(status)')
      .eq('producer_id', userId);

    const SETTLED_OR_CANCELLED = ['entregue', 'concluido', 'completed', 'delivered', 'cancelado', 'cancelled'];
    let gross = 0;
    for (const item of items || []) {
      const status = (item.order as any)?.status;
      if (!SETTLED_OR_CANCELLED.includes(status)) {
        gross += (item.quantity || 1) * (item.unit_price || 0);
      }
    }
    const futureEarnings = gross * 0.90; // mesma taxa de 10% usada no saldo real

    return { success: true, futureEarnings };
  } catch (error: any) {
    return { success: false, error: error.message, futureEarnings: 0 };
  }
}

export async function fetchReportChartAction(days: number) {
  try {
    const userId = await getSecureUserId();
    const since = new Date();
    since.setDate(since.getDate() - days);

    const [{ data: items }, { data: withdrawals }] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_order_items')
        .select('quantity, unit_price, order:order_id(status, created_at)')
        .eq('producer_id', userId),
      supabaseAdmin
        .from('mktplace_feira_withdrawals')
        .select('amount, status, requested_at')
        .eq('producer_id', userId),
    ]);

    const DELIVERED = ['entregue', 'concluido', 'completed', 'delivered'];
    const PAID_W = ['aprovado', 'approved', 'pago', 'paid', 'concluido'];

    // Aggregate daily entries & exits, and compute cumulative balance before the period
    const dailyEntradas: Record<string, number> = {};
    const dailySaidas: Record<string, number> = {};
    let preBalance = 0;

    for (const item of items || []) {
      const order = item.order as any;
      if (!order?.created_at || !DELIVERED.includes(order.status)) continue;
      const d = new Date(order.created_at);
      const val = (item.quantity || 1) * (item.unit_price || 0) * 0.90;
      if (d < since) {
        preBalance += val;
      } else {
        const key = formatDay(d);
        dailyEntradas[key] = (dailyEntradas[key] || 0) + val;
      }
    }

    for (const w of withdrawals || []) {
      if (!w.requested_at || !PAID_W.includes(w.status)) continue;
      const d = new Date(w.requested_at);
      const val = parseFloat(w.amount || '0');
      if (d < since) {
        preBalance -= val;
      } else {
        const key = formatDay(d);
        dailySaidas[key] = (dailySaidas[key] || 0) + val;
      }
    }

    let running = Math.max(0, preBalance);
    const data = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = formatDay(d);
      const entradas = dailyEntradas[key] || 0;
      const saidas = dailySaidas[key] || 0;
      running = Math.max(0, running + entradas - saidas);
      data.push({ date: key, entradas, saidas, saldoAcumulado: running });
    }

    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function fetchSalesChartAction(days: number) {
  try {
    const userId = await getSecureUserId();
    const since = new Date();
    since.setDate(since.getDate() - days);

    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('quantity, unit_price, order:order_id(id, status, created_at)')
      .eq('producer_id', userId);

    const dailyVendas: Record<string, number> = {};
    const dailyPedidos: Record<string, Set<string>> = {};

    for (const item of items || []) {
      const order = item.order as any;
      if (!order?.created_at) continue;
      // Gráfico de vendas: só pedidos pagos (não conta aguardando_pagamento nem cancelado).
      if (!PAID_ORDER_STATUSES.includes(order.status)) continue;
      const d = new Date(order.created_at);
      if (d < since) continue;
      const key = formatDay(d);
      dailyVendas[key] = (dailyVendas[key] || 0) + (item.quantity || 1) * (item.unit_price || 0);
      if (!dailyPedidos[key]) dailyPedidos[key] = new Set();
      if (order.id) dailyPedidos[key].add(order.id);
    }

    const data = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = formatDay(d);
      data.push({
        name: key,
        vendas: Math.round((dailyVendas[key] || 0) * 100) / 100,
        pedidos: dailyPedidos[key]?.size || 0,
        visitantes: 0,
      });
    }

    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function fetchRecentOrdersAction(limit: number = 3) {
  try {
    const userId = await getSecureUserId();

    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('quantity, unit_price, order:order_id(id, order_number, status, created_at)')
      .eq('producer_id', userId);

    // Aggregate totals by order
    const orderMap = new Map<string, { order_number: string | null; status: string; created_at: string; total: number }>();
    for (const item of items || []) {
      const order = item.order as any;
      if (!order?.id) continue;
      if (!orderMap.has(order.id)) {
        orderMap.set(order.id, {
          order_number: order.order_number || null,
          status: order.status,
          created_at: order.created_at,
          total: 0,
        });
      }
      orderMap.get(order.id)!.total += (item.quantity || 1) * (item.unit_price || 0);
    }

    const orders = Array.from(orderMap.values())
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, limit);

    return { success: true, orders };
  } catch (error: any) {
    return { success: false, error: error.message, orders: [] };
  }
}

// --- Perfil (Configurações da Conta) Actions ---

export async function fetchOwnFeiranteProfileAction() {
  try {
    const userId = await getSecureUserId();
    const [partnerRes, producerRes, posRes] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_partners')
        .select('*')
        .eq('id', userId)
        .maybeSingle(),
      supabaseAdmin
        .from('mktplace_feira_producers')
        .select('banner_url, stall_name')
        .eq('id', userId)
        .maybeSingle(),
      supabaseAdmin
        .from('mktplace_feira_pos')
        .select('banner_url')
        .eq('producer_id', userId)
        .not('banner_url', 'is', null)
        .limit(1)
        .maybeSingle(),
    ]);

    if (partnerRes.error) throw new Error(partnerRes.error.message);
    const profile = partnerRes.data
      ? {
          ...partnerRes.data,
          banner_url:
            partnerRes.data.banner_url ||
            producerRes.data?.banner_url ||
            posRes.data?.banner_url ||
            '',
        }
      : null;

    return { success: true, profile };
  } catch (error: any) {
    return { success: false, error: error.message, profile: null };
  }
}

export async function updateOwnFeiranteProfileAction(payload: Record<string, any>) {
  try {
    const userId = await getSecureUserId();

    const allowedKeys = [
      'full_name', 'cpf_cnpj', 'phone',
      'zipcode', 'street', 'number', 'complement', 'neighborhood', 'city', 'state',
      'pix_type', 'pix_key',
      'accountant_email', 'accountant_phone',
      'business_name', 'stall_name', 'specialty',
      'avatar_url', 'banner_url',
    ];

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    for (const key of allowedKeys) {
      if (key in payload) updates[key] = payload[key] || null;
    }

    const { error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .update(updates)
      .eq('id', userId);

    if (error) throw new Error(error.message);

    // Sincroniza banner_url também em mktplace_feira_producers e mktplace_feira_pos
    if ('banner_url' in payload) {
      const bannerVal = payload.banner_url || null;
      await Promise.all([
        supabaseAdmin
          .from('mktplace_feira_producers')
          .update({ banner_url: bannerVal })
          .eq('id', userId),
        supabaseAdmin
          .from('mktplace_feira_pos')
          .update({ banner_url: bannerVal })
          .eq('producer_id', userId),
      ]);
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
