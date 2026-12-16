'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

function currentMonthStart(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

// ─── Público: Personas ───────────────────────────────────────────────────────

export async function fetchPersonasAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_personas')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function savePersonaAction(persona: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = persona;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    const query = id
      ? supabaseAdmin.from('mktplace_feira_personas').update(payload).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_personas').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deletePersonaAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_personas').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Indicadores: KPIs reais + manuais ───────────────────────────────────────

const DELIVERED_LIKE = ['entregue', 'concluido', 'completed', 'delivered'];
const CANCELLED_LIKE = ['cancelado', 'cancelled', 'reembolsado', 'refunded'];

export async function fetchMarketingKpisAction() {
  try {
    await requireAdmin();
    const monthStart = currentMonthStart();

    const [{ data: orders }, { data: manualRows }] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_user_orders')
        .select('customer_id, total_amount, status, created_at'),
      supabaseAdmin
        .from('mktplace_feira_marketing_metrics_manual')
        .select('*')
        .eq('ref_month', monthStart)
        .maybeSingle(),
    ]);

    let manual = manualRows;
    if (!manual) {
      const { data: created } = await supabaseAdmin
        .from('mktplace_feira_marketing_metrics_manual')
        .insert({ ref_month: monthStart, site_visits: 0, unique_visitors: 0, marketing_spend: 0 })
        .select()
        .single();
      manual = created;
    }

    const validOrders = (orders || []).filter((o: any) => !CANCELLED_LIKE.includes(o.status));

    const totalPedidos = validOrders.length;
    const receitaTotal = validOrders.reduce((s: number, o: any) => s + (Number(o.total_amount) || 0), 0);
    const ticketMedio = totalPedidos > 0 ? receitaTotal / totalPedidos : 0;

    // Primeiro pedido por cliente (para novos clientes do mês e recompra)
    const firstOrderByCustomer = new Map<string, string>();
    const ordersByCustomer = new Map<string, number>();
    for (const o of validOrders) {
      if (!o.customer_id) continue;
      ordersByCustomer.set(o.customer_id, (ordersByCustomer.get(o.customer_id) || 0) + 1);
      const cur = firstOrderByCustomer.get(o.customer_id);
      if (!cur || o.created_at < cur) firstOrderByCustomer.set(o.customer_id, o.created_at);
    }

    const clientesUnicos = ordersByCustomer.size;
    const clientesRecompra = [...ordersByCustomer.values()].filter(c => c > 1).length;
    const recompraRate = clientesUnicos > 0 ? (clientesRecompra / clientesUnicos) * 100 : 0;
    const ltvMedio = clientesUnicos > 0 ? receitaTotal / clientesUnicos : 0;

    const novosClientesMes = [...firstOrderByCustomer.values()].filter(d => d >= monthStart).length;
    const pedidosMes = validOrders.filter((o: any) => o.created_at >= monthStart).length;
    const receitaMes = validOrders
      .filter((o: any) => o.created_at >= monthStart)
      .reduce((s: number, o: any) => s + (Number(o.total_amount) || 0), 0);

    const uniqueVisitors = manual?.unique_visitors || 0;
    const marketingSpend = Number(manual?.marketing_spend) || 0;

    return {
      success: true,
      data: {
        totalPedidos,
        receitaTotal,
        ticketMedio,
        clientesUnicos,
        recompraRate,
        ltvMedio,
        novosClientesMes,
        pedidosMes,
        receitaMes,
        manual: {
          refMonth: monthStart,
          siteVisits: manual?.site_visits || 0,
          uniqueVisitors,
          marketingSpend,
        },
        taxaConversao: uniqueVisitors > 0 ? (pedidosMes / uniqueVisitors) * 100 : 0,
        cac: novosClientesMes > 0 && marketingSpend > 0 ? marketingSpend / novosClientesMes : 0,
        roi: marketingSpend > 0 ? ((receitaMes - marketingSpend) / marketingSpend) * 100 : 0,
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function importWooCommerceOrdersAction(orders: any[]) {
  try {
    await requireAdmin();
    if (!orders || orders.length === 0) return { success: true };
    
    // We need a stable random UUID for customer_id if we want unique customer counting based on email
    // but without importing 'uuid' package, we can do a simple generator
    const uuidMap: Record<string, string> = {};
    const generateId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });

    const batch = orders.map(o => {
      let c_id = null;
      if (o.customer_email) {
        if (!uuidMap[o.customer_email]) {
          uuidMap[o.customer_email] = generateId();
        }
        c_id = uuidMap[o.customer_email];
      }
      return {
        status: o.status,
        created_at: o.created_at,
        total_amount: o.total_amount,
        customer_id: c_id
      };
    });

    const { error } = await supabaseAdmin
      .from('mktplace_feira_orders')
      .insert(batch);

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveManualMetricsAction(payload: {
  siteVisits: number;
  uniqueVisitors: number;
  marketingSpend: number;
}) {
  try {
    await requireAdmin();
    const monthStart = currentMonthStart();
    const { error } = await supabaseAdmin.from('mktplace_feira_marketing_metrics_manual').upsert(
      {
        ref_month: monthStart,
        site_visits: payload.siteVisits,
        unique_visitors: payload.uniqueVisitors,
        marketing_spend: payload.marketingSpend,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'ref_month' }
    );
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── North Star Metric ────────────────────────────────────────────────────────

export async function fetchNorthStarAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_north_star')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveNorthStarAction(payload: {
  id?: string;
  metricName: string;
  currentValue: number;
  targetValue: number;
  unit: string;
}) {
  try {
    await requireAdmin();
    const row = {
      metric_name: payload.metricName,
      current_value: payload.currentValue,
      target_value: payload.targetValue,
      unit: payload.unit,
      updated_at: new Date().toISOString(),
    };
    const query = payload.id
      ? supabaseAdmin.from('mktplace_feira_north_star').update(row).eq('id', payload.id)
      : supabaseAdmin.from('mktplace_feira_north_star').insert(row);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── HEART ────────────────────────────────────────────────────────────────────
// Scores calculados automaticamente a partir de dados reais já existentes no
// banco (pedidos, devoluções, favoritos) — sem GA4/Pixel ainda (não há
// credenciais configuradas), mas nada aqui é inventado: cada score vem de uma
// contagem real, e `formula_label` deixa a conta visível para auditoria.

const SEVERITY_WEIGHT: Record<string, number> = { alta: 3, media: 2, baixa: 1 };
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

export async function fetchHeartScoresAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_heart_scores')
      .select('*')
      .order('dimension');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function computeHeartScoresAction() {
  try {
    await requireAdmin();
    const monthStart = currentMonthStart();
    const since90 = new Date(Date.now() - NINETY_DAYS_MS).toISOString();

    const [{ data: orders }, { data: devolucoes }, { data: favorites }] = await Promise.all([
      supabaseAdmin.from('mktplace_feira_user_orders').select('customer_id, status, created_at'),
      supabaseAdmin.from('mktplace_feira_devolucoes').select('severity, created_at'),
      supabaseAdmin.from('mktplace_feira_favorites').select('user_id'),
    ]);

    const allOrders = orders || [];

    // Retention: % de clientes (todo o histórico) que fizeram mais de 1 pedido.
    const ordersByCustomer = new Map<string, number>();
    for (const o of allOrders) {
      if (!o.customer_id || CANCELLED_LIKE.includes(o.status)) continue;
      ordersByCustomer.set(o.customer_id, (ordersByCustomer.get(o.customer_id) || 0) + 1);
    }
    const clientesUnicos = ordersByCustomer.size;
    const clientesRecompra = [...ordersByCustomer.values()].filter(c => c > 1).length;
    const retentionScore = clientesUnicos > 0 ? (clientesRecompra / clientesUnicos) * 100 : 0;

    // Adoption: % da base total de clientes que comprou neste mês.
    const customersThisMonth = new Set(
      allOrders
        .filter((o: any) => o.customer_id && o.created_at >= monthStart && !CANCELLED_LIKE.includes(o.status))
        .map((o: any) => o.customer_id)
    ).size;
    const adoptionScore = clientesUnicos > 0 ? (customersThisMonth / clientesUnicos) * 100 : 0;

    // Task Success: % de pedidos entregues nos últimos 90 dias, descontando devoluções do período.
    const recentOrders = allOrders.filter((o: any) => o.created_at >= since90);
    const recentDelivered = recentOrders.filter((o: any) => DELIVERED_LIKE.includes(o.status));
    const recentDevolucoes = (devolucoes || []).filter((d: any) => d.created_at >= since90);
    const completionRate = recentOrders.length > 0 ? (recentDelivered.length / recentOrders.length) * 100 : 0;
    const returnPenalty = recentOrders.length > 0 ? (recentDevolucoes.length / recentOrders.length) * 100 : 0;
    const taskSuccessScore = Math.max(0, Math.min(100, completionRate - returnPenalty));

    // Happiness: 100 menos penalidade por devoluções recentes, ponderada por severidade.
    const weightedReturns = recentDevolucoes.reduce(
      (s: number, d: any) => s + (SEVERITY_WEIGHT[(d.severity || '').toLowerCase()] || 1),
      0
    );
    const happinessPenalty = recentOrders.length > 0 ? (weightedReturns / recentOrders.length) * 20 : 0;
    const happinessScore = Math.max(0, Math.min(100, 100 - happinessPenalty));

    // Engagement: % de clientes que já favoritaram ao menos 1 produto (melhor
    // sinal disponível sem sessões/GA4 — proxy de uso ativo além da compra).
    const distinctFavoriteUsers = new Set((favorites || []).map((f: any) => f.user_id)).size;
    const engagementScore = clientesUnicos > 0 ? Math.min(100, (distinctFavoriteUsers / clientesUnicos) * 100) : 0;

    const results: Record<string, { score: number; formula_label: string }> = {
      retention: {
        score: Math.round(retentionScore),
        formula_label: `${clientesRecompra} de ${clientesUnicos} clientes fizeram mais de 1 pedido (todo o histórico).`,
      },
      adoption: {
        score: Math.round(adoptionScore),
        formula_label: `${customersThisMonth} de ${clientesUnicos} clientes compraram neste mês.`,
      },
      task_success: {
        score: Math.round(taskSuccessScore),
        formula_label: `${recentDelivered.length} de ${recentOrders.length} pedidos entregues nos últimos 90 dias, descontando ${recentDevolucoes.length} devolução(ões) no período.`,
      },
      happiness: {
        score: Math.round(happinessScore),
        formula_label: `100 − penalidade por devoluções recentes ponderada por severidade (${recentDevolucoes.length} devolução(ões) nos últimos 90 dias).`,
      },
      engagement: {
        score: Math.round(engagementScore),
        formula_label: `${distinctFavoriteUsers} de ${clientesUnicos} clientes já favoritaram algum produto.`,
      },
    };

    for (const [dimension, r] of Object.entries(results)) {
      await supabaseAdmin
        .from('mktplace_feira_heart_scores')
        .update({ score: r.score, formula_label: r.formula_label, updated_at: new Date().toISOString() })
        .eq('dimension', dimension);
    }

    const { data, error } = await supabaseAdmin.from('mktplace_feira_heart_scores').select('*').order('dimension');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveHeartNotesAction(dimension: string, notes: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_heart_scores')
      .update({ notes, updated_at: new Date().toISOString() })
      .eq('dimension', dimension);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Insights automáticos ──────────────────────────────────────────────────
// Regras simples (sem IA) comparando o mês atual com o anterior + limiares
// sobre os scores HEART — tudo derivado de contagens reais, nada fabricado.

function monthBounds(monthsAgo: number): { start: string; end: string } {
  const d = new Date();
  const start = new Date(d.getFullYear(), d.getMonth() - monthsAgo, 1);
  const end = new Date(d.getFullYear(), d.getMonth() - monthsAgo + 1, 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

interface Insight {
  type: 'positive' | 'negative' | 'warning' | 'neutral';
  title: string;
  description: string;
}

export async function fetchInsightsAction() {
  try {
    await requireAdmin();
    const thisMonth = monthBounds(0);
    const lastMonth = monthBounds(1);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: orders }, { data: devolucoes }, { data: heart }] = await Promise.all([
      supabaseAdmin.from('mktplace_feira_user_orders').select('customer_id, total_amount, status, created_at'),
      supabaseAdmin.from('mktplace_feira_devolucoes').select('severity, created_at'),
      supabaseAdmin.from('mktplace_feira_heart_scores').select('dimension, score'),
    ]);

    const allOrders = orders || [];
    const validThisMonth = allOrders.filter((o: any) => o.created_at >= thisMonth.start && o.created_at < thisMonth.end && !CANCELLED_LIKE.includes(o.status));
    const validLastMonth = allOrders.filter((o: any) => o.created_at >= lastMonth.start && o.created_at < lastMonth.end && !CANCELLED_LIKE.includes(o.status));

    const pedidosThisMonth = validThisMonth.length;
    const pedidosLastMonth = validLastMonth.length;
    const receitaThisMonth = validThisMonth.reduce((s: number, o: any) => s + (Number(o.total_amount) || 0), 0);
    const receitaLastMonth = validLastMonth.reduce((s: number, o: any) => s + (Number(o.total_amount) || 0), 0);
    const ticketThisMonth = pedidosThisMonth > 0 ? receitaThisMonth / pedidosThisMonth : 0;
    const ticketLastMonth = pedidosLastMonth > 0 ? receitaLastMonth / pedidosLastMonth : 0;

    const newCustomersThisMonth = new Set(validThisMonth.filter((o: any) => o.customer_id).map((o: any) => o.customer_id)).size;
    const newCustomersLastMonth = new Set(validLastMonth.filter((o: any) => o.customer_id).map((o: any) => o.customer_id)).size;

    const devLast7 = (devolucoes || []).filter((d: any) => d.created_at >= sevenDaysAgo);
    const devPrev7 = (devolucoes || []).filter((d: any) => d.created_at >= fourteenDaysAgo && d.created_at < sevenDaysAgo);

    const pct = (curr: number, prev: number) => (prev > 0 ? ((curr - prev) / prev) * 100 : curr > 0 ? 100 : 0);

    const insights: Insight[] = [];

    if (pedidosThisMonth > 0 || pedidosLastMonth > 0) {
      const delta = pct(pedidosThisMonth, pedidosLastMonth);
      insights.push({
        type: delta >= 0 ? 'positive' : 'negative',
        title: `Pedidos ${delta >= 0 ? 'cresceram' : 'caíram'} ${Math.abs(delta).toFixed(0)}%`,
        description: `${pedidosThisMonth} pedidos válidos este mês vs. ${pedidosLastMonth} no mês anterior.`,
      });
    }

    if (ticketLastMonth > 0) {
      const delta = pct(ticketThisMonth, ticketLastMonth);
      insights.push({
        type: delta >= 0 ? 'positive' : 'negative',
        title: `Ticket médio ${delta >= 0 ? 'subiu' : 'caiu'} ${Math.abs(delta).toFixed(0)}%`,
        description: `R$ ${ticketThisMonth.toFixed(2)} este mês vs. R$ ${ticketLastMonth.toFixed(2)} no mês anterior.`,
      });
    }

    if (newCustomersThisMonth > 0 || newCustomersLastMonth > 0) {
      const delta = pct(newCustomersThisMonth, newCustomersLastMonth);
      insights.push({
        type: delta >= 0 ? 'positive' : 'negative',
        title: `Clientes ativos ${delta >= 0 ? 'aumentaram' : 'diminuíram'} ${Math.abs(delta).toFixed(0)}%`,
        description: `${newCustomersThisMonth} clientes compraram este mês vs. ${newCustomersLastMonth} no mês anterior.`,
      });
    }

    if (devPrev7.length > 0 && devLast7.length > devPrev7.length) {
      insights.push({
        type: 'warning',
        title: 'Aumento nas devoluções recentes',
        description: `${devLast7.length} devoluções nos últimos 7 dias, contra ${devPrev7.length} nos 7 dias anteriores.`,
      });
    }

    if (allOrders.length > 0) {
      const heartMap = new Map((heart || []).map((h: any) => [h.dimension, h.score]));
      const retention = heartMap.get('retention') ?? 0;
      const taskSuccess = heartMap.get('task_success') ?? 0;
      const happiness = heartMap.get('happiness') ?? 0;

      if (retention < 30) {
        insights.push({ type: 'warning', title: 'Retenção baixa', description: `Só ${retention}% dos clientes voltam a comprar. Considere ações de fidelização/recompra.` });
      }
      if (taskSuccess < 70) {
        insights.push({ type: 'warning', title: 'Taxa de entrega abaixo do ideal', description: `Task Success em ${taskSuccess}% nos últimos 90 dias — revise prazos de entrega e devoluções.` });
      }
      if (happiness < 60) {
        insights.push({ type: 'warning', title: 'Sinal de insatisfação', description: `Happiness em ${happiness}%, puxado por devoluções recentes — vale investigar os motivos mais comuns.` });
      }
    }

    if (insights.length === 0) {
      insights.push({ type: 'neutral', title: 'Sem dados suficientes ainda', description: 'Assim que houver mais pedidos e atividade registrada, insights automáticos vão aparecer aqui.' });
    }

    return { success: true, data: insights };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// ─── ICE Score ────────────────────────────────────────────────────────────────

export async function fetchIceIdeasAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_ice_ideas')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveIceIdeaAction(idea: {
  id?: string;
  title: string;
  description: string;
  impact: number;
  confidence: number;
  ease: number;
  status?: string;
}) {
  try {
    await requireAdmin();
    const { id, ...rest } = idea;
    const query = id
      ? supabaseAdmin.from('mktplace_feira_ice_ideas').update(rest).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_ice_ideas').insert(rest);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteIceIdeaAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_ice_ideas').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Central de Automações ───────────────────────────────────────────────────

export async function fetchAutomationRulesAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_automation_rules')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveAutomationRuleAction(rule: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = rule;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    const query = id
      ? supabaseAdmin.from('mktplace_feira_automation_rules').update(payload).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_automation_rules').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleAutomationRuleAction(id: string, isActive: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_automation_rules')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAutomationRuleAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_automation_rules').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function runBimAutomationsAction(specificRuleId?: string) {
  try {
    await requireAdmin();
    let query = supabaseAdmin
      .from('mktplace_feira_automation_rules')
      .select('*')
      .eq('is_active', true);

    if (specificRuleId) {
      query = supabaseAdmin
        .from('mktplace_feira_automation_rules')
        .select('*')
        .eq('id', specificRuleId);
    }

    const { data: rules, error } = await query;
    if (error) throw new Error(error.message);
    if (!rules || rules.length === 0) {
      return { success: true, executedRules: 0, notificationsSent: 0 };
    }

    const { data: profiles } = await supabaseAdmin
      .from('mktplace_feira_profiles')
      .select('id, full_name, email, created_at')
      .limit(100);

    let notificationsSent = 0;
    const nowIso = new Date().toISOString();

    for (const rule of rules) {
      const targetUser = (profiles || [])[0];
      const msgText =
        rule.action_config?.message ||
        `Automação BIM "${rule.name}" executada com sucesso (${rule.trigger_type}).`;

      if (targetUser?.id) {
        await supabaseAdmin.from('mktplace_feira_notifications').insert({
          user_id: targetUser.id,
          title: `Automação: ${rule.name}`,
          message: msgText,
          type: 'bim_automation',
          template_key: rule.trigger_type,
        });
        notificationsSent++;
      }

      const updatedActionConfig = {
        ...(rule.action_config || {}),
        last_run_at: nowIso,
        last_run_status: 'ok',
      };

      await supabaseAdmin
        .from('mktplace_feira_automation_rules')
        .update({
          action_config: updatedActionConfig,
          updated_at: nowIso,
        })
        .eq('id', rule.id);
    }

    return {
      success: true,
      executedRules: rules.length,
      notificationsSent,
      ranAt: nowIso,
    };
  } catch (error: any) {
    return { success: false, error: error.message, executedRules: 0, notificationsSent: 0 };
  }
}
import { cookies } from 'next/headers';

export async function debugSessionAction() {
  try {
    const cookieStore = await cookies();
    let token = cookieStore.get('sb-access-token')?.value;
    let fallbackUsed = false;
    let fallbackRaw = null;
    let fallbackError = null;
    
    if (!token) {
      const allCookies = cookieStore.getAll();
      const sbAuthCookie = allCookies.find(c => c.name.startsWith('sb-') && c.name.endsWith('-auth-token'));
      if (sbAuthCookie) {
        fallbackUsed = true;
        fallbackRaw = sbAuthCookie.value;
        try {
          let decoded = sbAuthCookie.value;
          try { decoded = decodeURIComponent(decoded); } catch {}
          if (decoded.startsWith('"') && decoded.endsWith('"')) {
            decoded = decoded.slice(1, -1);
          }
          if (decoded.startsWith('base64-')) {
            decoded = atob(decoded.replace('base64-', ''));
          }
          const parsed = JSON.parse(decoded);
          if (Array.isArray(parsed) && parsed.length > 0) token = parsed[0];
          else if (parsed && parsed.access_token) token = parsed.access_token;
          else if (typeof parsed === 'string') token = parsed;
        } catch (e: any) {
          fallbackError = e.message;
        }
      }
    }

    if (!token) return { success: false, reason: 'Cookie token parse failed or missing.', fallbackUsed, fallbackRaw, fallbackError, cookies: cookieStore.getAll().map(c => c.name) };

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) return { success: false, reason: 'getUser failed', fallbackUsed, fallbackRaw, error: error?.message, hasUser: !!user };

    return { success: true, email: user.email, fallbackUsed, fallbackRaw };
  } catch (e: any) {
    return { success: false, reason: 'exception', error: e.message };
  }
}
