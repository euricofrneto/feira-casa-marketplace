'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function getEvoCfg() {
  const { data } = await supabaseAdmin
    .from(getTableName('whatsapp_config'))
    .select('api_url, instance_token, instance_name, id')
    .limit(1)
    .maybeSingle();
  return data;
}

async function evoSend(phone: string, text: string) {
  const cfg = await getEvoCfg();
  if (!cfg?.api_url || !cfg?.instance_name) throw new Error('Evolution API não configurada. Preencha a URL, chave e instância nas configurações.');
  const url = `${cfg.api_url.replace(/\/$/, '')}/message/sendText/${cfg.instance_name}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cfg.instance_token ?? '' },
    body: JSON.stringify({ number: phone.replace(/\D/g, ''), text, delay: 1000 }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message ?? json?.error ?? `Erro ${res.status} na Evolution API`);
  return json;
}

// ─── Config da Evolution API ─────────────────────────────────────────────────

export async function getEvolutionConfigAction() {
  await requireAdmin();
  const { data } = await supabaseAdmin
    .from(getTableName('whatsapp_config'))
    .select('id, api_url, instance_token, instance_name')
    .limit(1)
    .maybeSingle();
  return { success: true, config: data };
}

export async function saveEvolutionConfigAction(cfg: { api_url: string; instance_token: string; instance_name: string }) {
  await requireAdmin();
  const { data: existing } = await supabaseAdmin
    .from(getTableName('whatsapp_config'))
    .select('id').limit(1).maybeSingle();

  const payload = { api_url: cfg.api_url.trim(), instance_token: cfg.instance_token.trim(), instance_name: cfg.instance_name.trim(), updated_at: new Date().toISOString() };

  const query = existing?.id
    ? supabaseAdmin.from(getTableName('whatsapp_config')).update(payload).eq('id', existing.id)
    : supabaseAdmin.from(getTableName('whatsapp_config')).insert(payload);

  const { error } = await query;
  if (error) throw new Error(error.message);
  return { success: true };
}

export async function testEvolutionConnectionAction() {
  await requireAdmin();
  const cfg = await getEvoCfg();
  if (!cfg?.api_url || !cfg?.instance_name) return { success: false, error: 'Configuração incompleta.' };
  try {
    const url = `${cfg.api_url.replace(/\/$/, '')}/instance/connectionState/${cfg.instance_name}`;
    const res = await fetch(url, { headers: { apikey: cfg.instance_token ?? '' } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { success: false, error: json?.message ?? `Erro ${res.status}` };
    const state = json?.instance?.state ?? json?.state ?? 'unknown';
    return { success: true, state };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function sendTestMessageAction(phone: string, message: string) {
  await requireAdmin();
  try {
    await evoSend(phone, message);
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

// ─── Configs de automação (salvo em automation_rules) ─────────────────────────

const AUTO_TYPES = ['carrinho_abandonado', 'recomendacoes_consumo', 'lembrete_feira'] as const;
type AutoType = typeof AUTO_TYPES[number];

export async function getMarketingAutomationsAction() {
  await requireAdmin();
  const { data } = await supabaseAdmin
    .from('mktplace_feira_automation_rules')
    .select('*')
    .in('trigger_type', AUTO_TYPES as unknown as string[])
    .eq('action_type', 'whatsapp');
  return { success: true, rules: data ?? [] };
}

export async function saveMarketingAutomationAction(rule: {
  id?: string;
  trigger_type: AutoType;
  trigger_config: Record<string, any>;
  action_config: { message: string };
  is_active: boolean;
}) {
  await requireAdmin();
  const payload = {
    name: {
      carrinho_abandonado: 'Abandono de Carrinho',
      recomendacoes_consumo: 'Indicações por Consumo',
      lembrete_feira: 'Lembrete de Feira',
    }[rule.trigger_type],
    trigger_type: rule.trigger_type,
    trigger_config: rule.trigger_config,
    action_type: 'whatsapp',
    action_config: rule.action_config,
    is_active: rule.is_active,
    updated_at: new Date().toISOString(),
  };
  const query = rule.id
    ? supabaseAdmin.from('mktplace_feira_automation_rules').update(payload).eq('id', rule.id)
    : supabaseAdmin.from('mktplace_feira_automation_rules').insert(payload);
  const { error } = await query;
  if (error) throw new Error(error.message);
  return { success: true };
}

// ─── Substitui variáveis do template ─────────────────────────────────────────
function fillTemplate(template: string, vars: Record<string, string>) {
  return Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{{${k}}}`, v), template);
}

// ─── Disparo: Abandono de Carrinho ───────────────────────────────────────────
// Busca clientes com itens no carrinho adicionados há mais de X horas
// e sem pedido concluído nas últimas 24h.
export async function triggerCarrinhoAbandonadoAction(rule: { trigger_config: { hours?: number }; action_config: { message: string } }) {
  await requireAdmin();

  const hoursAgo = rule.trigger_config.hours ?? 2;
  const cutoff = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
  const recentOrder = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  // Clientes com carrinho abandonado
  const { data: carts } = await supabaseAdmin
    .from(getTableName('carts'))
    .select('user_id, updated_at, items')
    .lte('updated_at', cutoff)
    .not('items', 'is', null);

  if (!carts?.length) return { success: true, sent: 0, skipped: 0 };

  const userIds = [...new Set(carts.map((c: any) => c.user_id).filter(Boolean))];

  // Clientes que já fizeram pedido recentemente (não enviar)
  const { data: recentOrders } = await supabaseAdmin
    .from(getTableName('user_orders'))
    .select('customer_id')
    .in('customer_id', userIds)
    .gte('created_at', recentOrder);
  const skipSet = new Set((recentOrders ?? []).map((o: any) => o.customer_id));

  // Busca dados dos clientes
  const { data: customers } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, full_name, phone')
    .in('id', userIds)
    .not('phone', 'is', null);

  let sent = 0; let skipped = 0;
  for (const c of customers ?? []) {
    if (skipSet.has(c.id) || !c.phone) { skipped++; continue; }
    const msg = fillTemplate(rule.action_config.message, { nome: c.full_name ?? 'Cliente' });
    try { await evoSend(c.phone, msg); sent++; } catch { skipped++; }
  }

  // Log resultado
  await supabaseAdmin.from('mktplace_feira_automation_rules')
    .update({ last_run_at: new Date().toISOString(), last_run_result: { sent, skipped } })
    .eq('trigger_type', 'carrinho_abandonado').eq('action_type', 'whatsapp');

  return { success: true, sent, skipped };
}

// ─── Disparo: Indicações por Mapeamento de Consumo ───────────────────────────
// Busca os produtos mais comprados por categoria de cada cliente e envia sugestão.
export async function triggerRecomendacoesAction(rule: { trigger_config: { days_since_last?: number; top_n?: number }; action_config: { message: string } }) {
  await requireAdmin();

  const daysSince = rule.trigger_config.days_since_last ?? 30;
  const topN = rule.trigger_config.top_n ?? 3;
  const since = new Date(Date.now() - daysSince * 24 * 3600 * 1000).toISOString();

  // Clientes que compraram nesse período e têm telefone
  const { data: orders } = await supabaseAdmin
    .from(getTableName('user_orders'))
    .select('customer_id, mktplace_feira_order_items(product_title)')
    .gte('created_at', since)
    .in('status', ['entregue', 'confirmado', 'pago', 'completed']);

  if (!orders?.length) return { success: true, sent: 0, skipped: 0 };

  // Agrupar produtos mais pedidos por cliente
  const byCustomer = new Map<string, string[]>();
  for (const o of orders as any[]) {
    if (!o.customer_id) continue;
    const titles = (o.mktplace_feira_order_items ?? []).map((i: any) => i.product_title).filter(Boolean);
    if (!byCustomer.has(o.customer_id)) byCustomer.set(o.customer_id, []);
    byCustomer.get(o.customer_id)!.push(...titles);
  }

  const custIds = [...byCustomer.keys()];
  const { data: customers } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, full_name, phone')
    .in('id', custIds)
    .not('phone', 'is', null);

  // Produtos mais vendidos globalmente para sugestão
  const { data: topProducts } = await supabaseAdmin
    .from(getTableName('products'))
    .select('title')
    .eq('is_active', true)
    .limit(topN);
  const topList = (topProducts ?? []).map((p: any) => p.title).join(', ');

  let sent = 0; let skipped = 0;
  for (const c of customers ?? []) {
    if (!c.phone) { skipped++; continue; }
    const past = [...new Set(byCustomer.get(c.id) ?? [])].slice(0, 2).join(', ');
    const msg = fillTemplate(rule.action_config.message, {
      nome: c.full_name ?? 'Cliente',
      produtos_passados: past || 'seus pedidos anteriores',
      sugestoes: topList || 'novidades da feira',
    });
    try { await evoSend(c.phone, msg); sent++; } catch { skipped++; }
  }

  await supabaseAdmin.from('mktplace_feira_automation_rules')
    .update({ last_run_at: new Date().toISOString(), last_run_result: { sent, skipped } })
    .eq('trigger_type', 'recomendacoes_consumo').eq('action_type', 'whatsapp');

  return { success: true, sent, skipped };
}

// ─── Disparo: Lembrete de Feira ───────────────────────────────────────────────
// Encontra feiras com o dia de operação nos próximos X dias e envia aviso
// a clientes que já compraram de feirantes dessas feiras.
export async function triggerLembreteFeirasAction(rule: { trigger_config: { days_ahead?: number }; action_config: { message: string } }) {
  await requireAdmin();

  const daysAhead = rule.trigger_config.days_ahead ?? 2;
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + daysAhead);
  const dayName = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][targetDate.getDay()];

  // Feiras ativas que operam no dia alvo
  const { data: fairs } = await supabaseAdmin
    .from(getTableName('fairs'))
    .select('id, name, city, state, operating_days')
    .eq('is_active', true);

  const upcoming = (fairs ?? []).filter((f: any) => {
    const days: string[] = f.operating_days ?? [];
    return days.some((d: string) => d.toLowerCase() === dayName);
  });

  if (!upcoming.length) return { success: true, sent: 0, skipped: 0, message: 'Nenhuma feira encontrada para o dia alvo.' };

  const fairIds = upcoming.map((f: any) => f.id);

  // Produtores nestas feiras
  const { data: posFairs } = await supabaseAdmin
    .from(getTableName('pos_fairs'))
    .select('pos_id, fair_id')
    .in('fair_id', fairIds);

  const posIds = [...new Set((posFairs ?? []).map((pf: any) => pf.pos_id))];
  if (!posIds.length) return { success: true, sent: 0, skipped: 0 };

  const { data: posRows } = await supabaseAdmin
    .from(getTableName('pos'))
    .select('id, producer_id')
    .in('id', posIds);

  const producerIds = [...new Set((posRows ?? []).map((p: any) => p.producer_id).filter(Boolean))];

  // Clientes que já compraram desses produtores
  const { data: items } = await supabaseAdmin
    .from(getTableName('order_items'))
    .select('order_id, producer_id')
    .in('producer_id', producerIds);

  const orderIds = [...new Set((items ?? []).map((i: any) => i.order_id).filter(Boolean))];
  const { data: orders } = await supabaseAdmin
    .from(getTableName('user_orders'))
    .select('customer_id')
    .in('id', orderIds);

  const custIds = [...new Set((orders ?? []).map((o: any) => o.customer_id).filter(Boolean))];
  const { data: customers } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, full_name, phone')
    .in('id', custIds)
    .not('phone', 'is', null);

  const fairList = upcoming.map((f: any) => `${f.name} — ${f.city}/${f.state}`).join('\n');
  const dateStr = targetDate.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });

  let sent = 0; let skipped = 0;
  for (const c of customers ?? []) {
    if (!c.phone) { skipped++; continue; }
    const msg = fillTemplate(rule.action_config.message, {
      nome: c.full_name ?? 'Cliente',
      feiras: fairList,
      data: dateStr,
    });
    try { await evoSend(c.phone, msg); sent++; } catch { skipped++; }
  }

  await supabaseAdmin.from('mktplace_feira_automation_rules')
    .update({ last_run_at: new Date().toISOString(), last_run_result: { sent, skipped } })
    .eq('trigger_type', 'lembrete_feira').eq('action_type', 'whatsapp');

  return { success: true, sent, skipped };
}
