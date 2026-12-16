'use server';
import 'server-only';

// Camada de Server Actions para as leituras/escritas do módulo Financeiro.
// Mesmo motivo dos demais arquivos em src/actions/*: várias telas 'use client'
// chamavam supabaseAdmin.from(...) diretamente, o que empacota a chamada para
// o bundle do navegador. Lá `process.env.SUPABASE_SERVICE_ROLE_KEY` nunca
// existe, então supabaseAdmin caía de volta para a chave anônima e ficava
// sujeito a RLS (ou pior, o service key real vazava para quem inspecionasse
// o bundle, caso a env estivesse definida como NEXT_PUBLIC_*). Este arquivo
// garante que toda leitura/escrita do Financeiro rode no servidor, atrás de
// requireAdmin().

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// ---------------------------------------------------------------------------
// admin/configuracoes/financeiro/page.tsx
// ---------------------------------------------------------------------------

export async function fetchFinanceiroConfigAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('site_settings'))
    .select('value')
    .eq('key', 'financeiro_config')
    .single();

  if (error && error.code !== 'PGRST116') {
    return { success: false as const, error: error.message };
  }

  return { success: true as const, data: data?.value ?? null };
}

export async function saveFinanceiroConfigAction(config: any) {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from(getTableName('site_settings'))
    .upsert(
      {
        key: 'financeiro_config',
        value: JSON.stringify(config),
        group_name: 'financeiro',
      },
      { onConflict: 'key' }
    );

  if (error) return { success: false as const, error: error.message };

  // Sincronizar taxaComissao com feirante_config em admin_settings para manter fonte única
  if (config && typeof config.taxaComissao === 'number') {
    const { data: existing } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', 'feirante_config')
      .maybeSingle();
    const currentVal = (existing?.value && typeof existing.value === 'object') ? existing.value : {};
    await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .upsert(
        {
          key: 'feirante_config',
          value: { ...currentVal, comissaoVarejo: config.taxaComissao },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      );
  }

  return { success: true as const };
}

// ---------------------------------------------------------------------------
// admin/financeiro/contabil/page.tsx
// ---------------------------------------------------------------------------

export async function fetchContabilDataAction() {
  await requireAdmin();

  const [entriesRes, chartRes, ordersRes, payoutsRes] = await Promise.all([
    supabaseAdmin.from(getTableName('accounting_entries')).select('*').order('data_lancamento', { ascending: false }),
    supabaseAdmin.from(getTableName('chart_of_accounts')).select('*').order('code', { ascending: true }),
    supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, total_amount, subtotal, delivery_fee, service_fee, status, created_at')
      .neq('status', 'cancelado')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('mktplace_feira_seller_payouts')
      .select('id, order_id, gross_amount, platform_fee, net_amount, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (entriesRes.error) return { success: false as const, error: entriesRes.error.message };
  if (chartRes.error) return { success: false as const, error: chartRes.error.message };

  let entries = entriesRes.data || [];
  if (entries.length === 0 && (ordersRes.data?.length || 0) > 0) {
    const derived: any[] = [];
    for (const o of ordersRes.data || []) {
      const val = Number(o.total_amount || o.subtotal || 0);
      if (val <= 0) continue;
      derived.push({
        id: `ord-${o.id}`,
        data_lancamento: String(o.created_at).slice(0, 10),
        conta_contabil: '3.1.1 - Receita Bruta de Vendas (GMV)',
        tipo: 'receita',
        valor: val,
        descricao: `Pedido ${o.order_number || o.id.slice(0, 8)}`,
        created_at: o.created_at,
      });
    }
    for (const p of payoutsRes.data || []) {
      const net = Number(p.net_amount || 0);
      if (net <= 0) continue;
      derived.push({
        id: `pay-${p.id}`,
        data_lancamento: String(p.created_at).slice(0, 10),
        conta_contabil: '4.1.2 - Repasses a Feirantes Parceiros',
        tipo: 'despesa',
        valor: net,
        descricao: `Repasse de venda (${p.status === 'paid' ? 'Liquidado' : 'Programado'})`,
        created_at: p.created_at,
      });
    }
    entries = derived;
  }

  return {
    success: true as const,
    data: {
      entries,
      chartOfAccounts: chartRes.data || [],
    },
  };
}

// ---------------------------------------------------------------------------
// admin/financeiro/contas/page.tsx
// ---------------------------------------------------------------------------

export async function fetchContasAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('contas_pagar_receber'))
    .select('*')
    .order('vencimento', { ascending: true });

  if (error) return { success: false as const, error: error.message };
  return { success: true as const, data: data || [] };
}

// ---------------------------------------------------------------------------
// admin/financeiro/page.tsx (dashboard)
// ---------------------------------------------------------------------------

export async function fetchFinanceiroDashboardAction() {
  await requireAdmin();

  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();

  const [partnersRes, productsRes, fairsRes, subsRes, txRes, ordersRes, ordersMonthRes] = await Promise.all([
    supabaseAdmin
      .from(getTableName('partners'))
      .select('id, status', { count: 'exact' }),
    supabaseAdmin
      .from(getTableName('products'))
      .select('id', { count: 'exact' })
      .eq('is_active', true),
    supabaseAdmin
      .from(getTableName('fairs'))
      .select('id', { count: 'exact' })
      .eq('is_active', true),
    supabaseAdmin
      .from('mktplace_feira_subscriptions')
      .select('id, status, billing_value', { count: 'exact' }),
    supabaseAdmin
      .from(getTableName('transactions'))
      .select('id, descricao, valor, tipo, status, data_transacao')
      .order('data_transacao', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, status, total_amount, service_fee, payment_method, created_at')
      .order('created_at', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, status, total_amount, service_fee')
      .gte('created_at', startOfMonth),
  ]);

  if (partnersRes.error) return { success: false as const, error: partnersRes.error.message };
  if (productsRes.error) return { success: false as const, error: productsRes.error.message };
  if (fairsRes.error) return { success: false as const, error: fairsRes.error.message };
  if (txRes.error) return { success: false as const, error: txRes.error.message };

  return {
    success: true as const,
    data: {
      partners: partnersRes.data ?? [],
      totalPartners: partnersRes.count ?? (partnersRes.data ?? []).length,
      totalProducts: productsRes.count ?? 0,
      activeFairs: fairsRes.count ?? 0,
      subscriptions: subsRes.error ? null : (subsRes.data ?? []),
      transactions: txRes.data ?? [],
      orders: ordersRes.data ?? [],
      ordersThisMonth: ordersMonthRes.data ?? [],
    },
  };
}

// ---------------------------------------------------------------------------
// admin/b2b/credito/page.tsx
// ---------------------------------------------------------------------------

export async function fetchB2BPartnersAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('*')
    .eq('user_type', 'b2b')
    .order('created_at', { ascending: false });

  if (error) return { success: false as const, error: error.message };
  return { success: true as const, data: data || [] };
}

export async function approveB2BCreditAction(partnerId: string, newLimit: number) {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from(getTableName('partners'))
    .update({ credit_limit: newLimit, credit_status: 'aprovado' } as Record<string, unknown>)
    .eq('id', partnerId);

  if (error) return { success: false as const, error: error.message };
  return { success: true as const };
}

export async function rejectB2BCreditAction(partnerId: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from(getTableName('partners'))
    .update({ credit_status: 'reprovado' } as Record<string, unknown>)
    .eq('id', partnerId);

  if (error) return { success: false as const, error: error.message };
  return { success: true as const };
}

export async function upsertContaAction(data: Record<string, any>) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data: result, error } = await supabaseAdmin
    .from(getTableName('contas_pagar_receber'))
    .upsert(data, { onConflict: 'id' })
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  return { success: true, data: result };
}
