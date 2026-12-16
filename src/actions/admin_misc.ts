'use server';
import 'server-only';

// Camada de Server Actions para diversas telas administrativas que liam/gravavam
// direto via `supabaseAdmin` (service-role) dentro de componentes 'use client'.
// Assim como em src/actions/logistics_zone.ts, esse padrão faz o Next.js
// empacotar a chamada para o navegador, onde SUPABASE_SERVICE_ROLE_KEY nunca
// existe — o cliente caía de volta para a chave anônima e ficava sujeito a
// RLS (ou, pior, se a key existisse no bundle, vazaria a service-role para o
// cliente). Este arquivo garante que a leitura/escrita real rode no servidor,
// atrás de `requireAdmin()`.

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { fetchAuditLogs, fetchRoles } from '@/lib/database';
import { getAdminSettingAction } from '@/actions/admin_settings';
import { logAuditAction } from '@/actions/admin_roles';

// ─────────────────────────────────────────────────────────────────────────
// admin/marketing/promocoes/page.tsx
// ─────────────────────────────────────────────────────────────────────────
// mktplace_feira_coupons é a mesma tabela usada pelos cupons de feirante
// (src/actions/feirante_pages.ts), mas aqui filtrada por producer_id IS NULL
// — cupons "globais" da plataforma, sem dono, criados pelo admin. A página
// antes era 100% mock (initialPromos hardcoded, handleSubmit só fechava o
// modal sem gravar nada) — por isso "criar cupom" nunca funcionou de verdade.
//
// Os "tipos" de promoção do mock antigo (Frete Grátis, Destaque, B2B) foram
// removidos do formulário: nenhum deles tem lógica real de aplicação em
// lugar nenhum do checkout (src/actions/purchase.ts::applyCouponAction só
// entende discount_type 'percent'/'fixed') — manter esses no ar seria só
// recriar o mesmo bug que este card pede pra corrigir. Só ficam os campos
// que a coluna real da tabela suporta e que o checkout de fato aplica.

export type AdminCouponPayload = {
  id?: string;
  code: string;
  description?: string | null;
  discount_type: 'percent' | 'fixed';
  value: number;
  min_purchase?: number | null;
  max_uses?: number | null;
  expires_at?: string | null;
  active?: boolean;
};

export async function fetchAdminCouponsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('coupons'))
      .select('*')
      .is('producer_id', null)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveAdminCouponAction(payload: AdminCouponPayload) {
  try {
    await requireAdmin();
    if (!payload.code?.trim()) throw new Error('Código do cupom é obrigatório.');
    if (!payload.value || payload.value <= 0) throw new Error('Informe um valor de desconto maior que zero.');

    const row = {
      code: payload.code.trim().toUpperCase(),
      description: payload.description?.trim() || null,
      discount_type: payload.discount_type,
      value: payload.value,
      min_purchase: payload.min_purchase || null,
      max_uses: payload.max_uses || null,
      expires_at: payload.expires_at || null,
      producer_id: null,
    };

    if (payload.id) {
      const { error } = await supabaseAdmin.from(getTableName('coupons')).update(row).eq('id', payload.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from(getTableName('coupons')).insert({ ...row, active: true, uses_count: 0 });
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAdminCouponAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('coupons')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleAdminCouponActiveAction(id: string, currentlyActive: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('coupons')).update({ active: !currentlyActive }).eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// admin/marketing/comunicacao/components/TabEnvioLote.tsx
// ─────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────
// Sino de notificações do admin (src/app/admin/layout.tsx) — era um array
// fixo no código (sempre as mesmas 4 notificações fake). Em vez de criar uma
// tabela nova só pra isso, calcula ao vivo a partir de dado real que já
// existe: feirantes pendentes de aprovação, produtos com estoque baixo e
// zonas de entrega sem integração logística configurada — nunca fica "vazio
// por engano" nem mostra um evento que não aconteceu de verdade.
// ─────────────────────────────────────────────────────────────────────────

export type AdminNotification = {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  href: string;
  createdAt: string | null;
};

const LOW_STOCK_THRESHOLD = 5;

export async function fetchAdminNotificationsAction(): Promise<{ success: true; data: AdminNotification[] } | { success: false; error: string }> {
  try {
    await requireAdmin();

    const [pendingRes, lowStockRes, mappingRes, zonesRes] = await Promise.all([
      supabaseAdmin
        .from(getTableName('partners'))
        .select('id, full_name, business_name, email, phone, created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(5),
      supabaseAdmin
        .from(getTableName('products'))
        .select('id, title, stock')
        .eq('is_active', true)
        .lte('stock', LOW_STOCK_THRESHOLD)
        .order('stock', { ascending: true })
        .limit(5),
      getAdminSettingAction('logistics_regional_mapping'),
      supabaseAdmin
        .from(getTableName('delivery_zones'))
        .select('cidade, estado'),
    ]);

    if (pendingRes.error) throw new Error(pendingRes.error.message);
    if (lowStockRes.error) throw new Error(lowStockRes.error.message);
    if (zonesRes.error) throw new Error(zonesRes.error.message);

    const notifications: AdminNotification[] = [];

    // Retorna um nome legível: ignora strings que parecem hashes/IDs
    // (só alfanumérico, sem espaço, >15 chars) e cai para email como fallback.
    function partnerLabel(p: { full_name?: string | null; business_name?: string | null; email?: string | null; phone?: string | null }): string {
      const looksLikeId = (s: string) => s.length > 15 && !/\s/.test(s) && /^[A-Za-z0-9+/=_-]+$/.test(s);
      const name = [p.full_name?.trim(), p.business_name?.trim()].find(n => n && !looksLikeId(n));
      return name || p.email || p.phone || 'Um feirante';
    }

    for (const p of pendingRes.data ?? []) {
      const who = partnerLabel(p);
      notifications.push({
        id: `pending_${p.id}`,
        title: 'Feirante aguardando aprovação',
        message: `${who} solicitou cadastro e ainda não foi aprovado.`,
        type: 'info',
        href: '/admin/gestao/feirantes',
        createdAt: p.created_at,
      });
    }

    for (const prod of lowStockRes.data ?? []) {
      notifications.push({
        id: `stock_${prod.id}`,
        title: `Estoque baixo: ${prod.title}`,
        message: `Restam ${prod.stock} unidade${prod.stock === 1 ? '' : 's'} — abaixo do nível de segurança (${LOW_STOCK_THRESHOLD}).`,
        type: 'warning',
        href: '/admin/gestao/produtos',
        createdAt: null,
      });
    }

    // Zonas cadastradas em Gestão de Rotas cujo mapeamento no Hub de
    // Integrações Regionais ainda não está "Operacional" (ou nem existe).
    const mapping: { city: string; status: string }[] = Array.isArray(mappingRes.value) ? mappingRes.value : [];
    const operationalCities = new Set(mapping.filter((m) => m.status === 'Operacional').map((m) => m.city));
    const uniqueZoneCities = Array.from(new Set((zonesRes.data ?? []).map((z) => `${z.cidade} - ${z.estado}`)));
    const unconfigured = uniqueZoneCities.filter((c) => !operationalCities.has(c));
    for (const city of unconfigured.slice(0, 5)) {
      notifications.push({
        id: `integration_${city}`,
        title: 'Integração de frete pendente',
        message: `${city} tem zona de entrega cadastrada mas nenhum parceiro logístico ativo no Hub de Integrações.`,
        type: 'error',
        href: '/admin/logistica/integracoes',
        createdAt: null,
      });
    }

    return { success: true, data: notifications };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao carregar notificações.' };
  }
}

export async function fetchNotificationsHistoryAction() {
  await requireAdmin();
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('notifications'))
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return { success: true, data: data ?? [] };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao carregar histórico' };
  }
}

export async function fetchAccessRolesAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from(getTableName('roles'))
    .select('id, name, color')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error || !data) return { success: false, error: error?.message, data: [] };
  return { success: true, data };
}

export async function fetchUserIdsByRoleAction(roleId: string): Promise<string[]> {
  await requireAdmin();
  const [adminsRes, partnersRes, profilesRes] = await Promise.all([
    supabaseAdmin.from(getTableName('admins')).select('id').eq('role_id', roleId),
    supabaseAdmin.from(getTableName('partners')).select('id').eq('role_id', roleId),
    supabaseAdmin.from(getTableName('profiles')).select('id').eq('role_id', roleId),
  ]);
  const ids = new Set<string>();
  [adminsRes, partnersRes, profilesRes].forEach((res) => {
    (res.data ?? []).forEach((row: { id: string }) => ids.add(row.id));
  });
  return [...ids];
}

export async function fetchBulkNotificationContactsAction() {
  await requireAdmin();
  const [adminsRes, partnersRes, profilesRes] = await Promise.all([
    supabaseAdmin.from(getTableName('admins')).select('id, full_name, email'),
    supabaseAdmin.from(getTableName('partners')).select('id, full_name, business_name, email, user_type'),
    supabaseAdmin.from(getTableName('profiles')).select('id, full_name, email, user_type'),
  ]);
  return {
    success: true,
    data: {
      admins: adminsRes.data ?? [],
      partners: partnersRes.data ?? [],
      profiles: profilesRes.data ?? [],
    },
  };
}

export async function sendBulkNotificationAction(rows: Array<{ user_id: string; title: string; message: string; type: string; read: boolean }>) {
  const admin = await requireAdmin();
  try {
    const { error } = await supabaseAdmin.from(getTableName('notifications')).insert(rows);
    if (error) throw error;
    await logAuditAction({ user_id: admin.id, action: 'SEND_BULK_NOTIFICATION', module: 'COMUNICACAO', details: { count: rows.length } });
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao enviar notificações' };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// admin/marketing/comunicacao/components/TabHistoricoNotificacoes.tsx
// ─────────────────────────────────────────────────────────────────────────

export interface NotificationsQueryFilters {
  type?: string;
  read?: boolean;
  userId?: string;
}

export async function fetchFilteredNotificationsAction(filters: NotificationsQueryFilters) {
  await requireAdmin();
  try {
    let query = supabaseAdmin
      .from(getTableName('notifications'))
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (filters.type) query = query.eq('type', filters.type);
    if (filters.read === true) query = query.eq('read', true);
    if (filters.read === false) query = query.eq('read', false);
    if (filters.userId) query = query.eq('user_id', filters.userId);

    const { data, error } = await query;
    if (error) throw error;
    return { success: true, data: data ?? [] };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao carregar notificações.' };
  }
}

export async function createNotificationAction(payload: { title: string; message: string; type: string; read: boolean; user_id?: string }) {
  const admin = await requireAdmin();
  try {
    const { error } = await supabaseAdmin.from(getTableName('notifications')).insert([payload]);
    if (error) throw error;
    await logAuditAction({ user_id: admin.id, action: 'CREATE_NOTIFICATION', module: 'COMUNICACAO', details: { title: payload.title, target_user: payload.user_id } });
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao criar notificação.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// admin/conteudo/page.tsx
// ─────────────────────────────────────────────────────────────────────────

export async function fetchAdsStatsAction() {
  await requireAdmin();
  const { data } = await supabaseAdmin
    .from(getTableName('ads'))
    .select('impressoes, ctr, status');
  return { success: true, data: data ?? [] };
}

// ─────────────────────────────────────────────────────────────────────────
// admin/configuracoes/page.tsx
// ─────────────────────────────────────────────────────────────────────────

export async function fetchSiteSettingsAction() {
  await requireAdmin();
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('site_settings'))
      .select('key, value');
    if (error) throw error;
    return { success: true, data: data ?? [] };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao carregar configurações.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// admin/usuarios/permissoes/page.tsx
// ─────────────────────────────────────────────────────────────────────────
// (Já usa src/actions/admin_roles.ts para todas as operações; os imports de
// supabase/supabaseAdmin no componente estavam sem uso e foram removidos.)

// ─────────────────────────────────────────────────────────────────────────
// admin/relatorios/contador/page.tsx
// ─────────────────────────────────────────────────────────────────────────

export async function fetchAccountingTransactionsAction() {
  await requireAdmin();
  const [txRes, ordersRes, payoutsRes, profilesRes] = await Promise.all([
    supabaseAdmin
      .from(getTableName('transactions'))
      .select('*')
      .order('data_transacao', { ascending: false })
      .limit(50),
    supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, customer_id, total_amount, subtotal, delivery_fee, service_fee, status, created_at')
      .neq('status', 'cancelado')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('mktplace_feira_seller_payouts')
      .select('order_id, gross_amount, platform_fee, net_amount')
      .limit(200),
    supabaseAdmin
      .from('mktplace_feira_profiles')
      .select('id, full_name, user_type'),
  ]);

  if (txRes.data && txRes.data.length > 0) {
    return { success: true, data: txRes.data };
  }

  const profileMap = new Map<string, { name: string; userType: string }>();
  for (const p of (profilesRes.data || []) as any[]) {
    profileMap.set(p.id, { name: p.full_name || 'Cliente Feira.Casa', userType: String(p.user_type || 'cliente') });
  }

  const payoutsByOrder = new Map<string, { fee: number; net: number }>();
  for (const pay of (payoutsRes.data || []) as any[]) {
    if (!pay.order_id) continue;
    const prev = payoutsByOrder.get(pay.order_id) || { fee: 0, net: 0 };
    payoutsByOrder.set(pay.order_id, {
      fee: prev.fee + Number(pay.platform_fee || 0),
      net: prev.net + Number(pay.net_amount || 0),
    });
  }

  const derived = ((ordersRes.data || []) as any[])
    .filter(o => Number(o.total_amount || o.subtotal || 0) > 0)
    .map(o => {
      const valor = Number(o.total_amount || o.subtotal || 0);
      const payoutInfo = payoutsByOrder.get(o.id);
      const prof = o.customer_id ? profileMap.get(o.customer_id) : undefined;
      const isB2B = prof?.userType === 'chef' || prof?.userType === 'b2b';
      const shipping = Number(o.delivery_fee ?? 0);
      const fee = payoutInfo ? payoutInfo.fee : Number((valor * 0.10).toFixed(2));
      const repasse = payoutInfo ? payoutInfo.net : Math.max(0, Number((valor - fee - shipping).toFixed(2)));
      return {
        id: o.id,
        order_number: o.order_number || `ORD-${o.id.slice(0, 6).toUpperCase()}`,
        data_transacao: o.created_at,
        valor,
        taxa_plataforma: fee,
        frete: shipping,
        repasse_liquido: repasse,
        tipo: isB2B ? 'b2b' : 'receita',
        descricao: prof?.name || `Pedido ${o.order_number || o.id.slice(0, 8)}`,
      };
    });

  return { success: true, data: derived };
}

// ─────────────────────────────────────────────────────────────────────────
// admin/b2b/page.tsx
// ─────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────
// admin/usuarios/logs/page.tsx
// ─────────────────────────────────────────────────────────────────────────

export async function fetchAuditLogsAction(limit = 100) {
  await requireAdmin();
  return fetchAuditLogs(limit);
}

// ─────────────────────────────────────────────────────────────────────────
// admin/gestao/feirantes/[id]/page.tsx
// ─────────────────────────────────────────────────────────────────────────

export async function fetchRolesAction() {
  await requireAdmin();
  return fetchRoles();
}

export async function fetchB2BPartnersAction() {
  await requireAdmin();
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('partners'))
      .select('id, email, full_name, business_name, specialty, user_type, status, phone, cpf_cnpj, created_at, credit_limit')
      .in('user_type', ['b2b', 'atacadista'])
      .order('created_at', { ascending: false });
    if (error) throw error;
    return { success: true, data: data ?? [] };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Erro ao carregar parceiros B2B.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────
// admin/overview — contagens via service-role (bypassa RLS do browser)
// ─────────────────────────────────────────────────────────────────────────
export async function fetchOverviewStatsAction() {
  try {
    try { await requireAdmin(); } catch { return { success: false as const, error: 'Acesso negado.' }; }

    const t = getTableName;

    const results = await Promise.allSettled([
      supabaseAdmin.from(t('partners')).select('id', { count: 'exact', head: true }),
      supabaseAdmin.from(t('fairs')).select('id', { count: 'exact', head: true }),
      supabaseAdmin.from(t('products')).select('id', { count: 'exact', head: true }),
      supabaseAdmin.from(t('partners')).select('id', { count: 'exact', head: true })
        .in('status', ['ativo', 'active', 'approved']),
      supabaseAdmin.from(t('fairs'))
        .select('id, name, city, state, is_active, created_at')
        .order('created_at', { ascending: false }).limit(6),
      supabaseAdmin.from(t('partners'))
        .select('id, full_name, business_name, specialty, status, created_at')
        .order('created_at', { ascending: false }).limit(6),
    ]);

    const val = <T>(i: number, fallback: T): T => {
      const r = results[i];
      return r.status === 'fulfilled' ? ((r.value as any) ?? fallback) : fallback;
    };

    return {
      success: true as const,
      stats: {
        totalPartners: (val(0, { count: 0 }) as any).count ?? 0,
        totalFairs:    (val(1, { count: 0 }) as any).count ?? 0,
        totalProducts: (val(2, { count: 0 }) as any).count ?? 0,
        totalActiveUsers: (val(3, { count: 0 }) as any).count ?? 0,
      },
      recentFairs:    (val(4, { data: [] }) as any).data ?? [],
      recentPartners: (val(5, { data: [] }) as any).data ?? [],
    };
  } catch (err: unknown) {
    return { success: false as const, error: err instanceof Error ? err.message : 'Erro ao carregar overview.' };
  }
}

