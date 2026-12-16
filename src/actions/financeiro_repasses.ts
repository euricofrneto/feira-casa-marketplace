'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { sendEmail, emailTemplates } from '@/lib/email';

export interface PayoutData {
  id: string;
  order_id: string;
  producer_id: string;
  gross_amount: number;
  platform_fee: number;
  net_amount: number;
  status: string;
  scheduled_date?: string | null;
  transferred_at: string | null;
  created_at?: string | null;
  pix_key?: string | null;
  producer_name?: string;       // nome da pessoa (full_name / brand_name)
  producer_stall_name?: string; // nome da loja/banca
  producer_email?: string;
}

export interface PayoutDetail extends PayoutData {
  order_number?: string;
  order_items?: { product_title: string; quantity: number; unit_price: number; product_image_url?: string }[];
  created_at?: string;
  // Comprador
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  // Entrega
  delivery_method?: string;
  scheduled_date?: string | null;
  scheduled_time_start?: string;
  scheduled_time_end?: string;
  delivery_address?: string;
  pickup_location_name?: string;
  pickup_address?: string;
}

const safeVal = (v: string | null | undefined) =>
  v && v !== 'null' && v !== 'undefined' ? v : null;

async function enrichWithProducers(payouts: any[]) {
  const orderIds = [...new Set(payouts.map(p => p.order_id).filter(Boolean))];
  const [{ data: partners }, { data: profiles }, { data: producers }, { data: posRows }, { data: orders }] = await Promise.all([
    supabaseAdmin.from(getTableName('partners')).select('id, full_name, business_name, email'),
    supabaseAdmin.from(getTableName('profiles')).select('id, full_name, email'),
    supabaseAdmin.from(getTableName('producers')).select('id, stall_name'),
    supabaseAdmin.from(getTableName('pos')).select('producer_id, name').not('name', 'is', null),
    orderIds.length > 0
      ? supabaseAdmin.from(getTableName('user_orders')).select('id, order_number, created_at').in('id', orderIds)
      : Promise.resolve({ data: [] as any[] }),
  ]);

  const orderMap = new Map<string, { order_number: string | null; created_at: string | null }>(
    (orders || []).map((o: any) => [o.id, { order_number: o.order_number, created_at: o.created_at }])
  );

  return payouts.map(p => {
    const partner = partners?.find((pt: any) => pt.id === p.producer_id);
    const producer = producers?.find((pr: any) => pr.id === p.producer_id);
    const posName = posRows?.find((pos: any) => pos.producer_id === p.producer_id)?.name;
    const profile = profiles?.find((pr: any) => pr.id === p.producer_id);
    const stallName = safeVal(producer?.stall_name) || safeVal(posName) || safeVal((partner as any)?.business_name);
    const personName = safeVal((partner as any)?.full_name) || safeVal(profile?.full_name);
    const orderInfo = p.order_id ? orderMap.get(p.order_id) : undefined;
    return {
      ...p,
      order_number: orderInfo?.order_number || (p.order_id ? `ORD-${p.order_id.substring(0, 6).toUpperCase()}` : '—'),
      created_at: p.created_at || orderInfo?.created_at || null,
      producer_name: personName || stallName || 'Feirante Local',
      producer_stall_name: stallName || personName || undefined,
      producer_email: safeVal(profile?.email) || safeVal((partner as any)?.email) || '',
    };
  });
}

export async function fetchPendingPayoutsAction() {
  try {
    await requireAdmin();

    const { data: payouts, error } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .select('id, order_id, producer_id, gross_amount, platform_fee, net_amount, status, scheduled_date, transferred_at, pix_key')
      .in('status', ['pending', 'scheduled'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[fetchPendingPayoutsAction]', error.message);
      return { success: false, error: 'Erro ao buscar repasses.' };
    }

    const enhanced = await enrichWithProducers(payouts || []);
    return { success: true, data: enhanced as PayoutData[] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchPayoutDetailAction(payoutId: string) {
  try {
    await requireAdmin();

    const { data: payout, error } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .select('*')
      .eq('id', payoutId)
      .single();

    if (error || !payout) return { success: false, error: 'Repasse não encontrado.' };

    // Busca pedido + itens em paralelo (FK não registrada no PostgREST — query separada)
    const [orderRes, itemsRes] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_user_orders')
        .select('order_number, customer_id, delivery_method, delivery_type, delivery_address, payment_method, scheduled_date, scheduled_time')
        .eq('id', payout.order_id)
        .maybeSingle(),
      supabaseAdmin
        .from('mktplace_feira_order_items')
        .select('product_title, quantity, unit_price, total_price, product_image')
        .eq('order_id', payout.order_id),
    ]);

    const o = orderRes.data as any;

    // Lookup de cliente: profiles → partners → auth admin
    let customerName: string | null = null;
    let customerEmail: string | null = null;
    let customerPhone: string | null = null;
    if (o?.customer_id) {
      const [{ data: profile }, { data: partner }] = await Promise.all([
        supabaseAdmin.from('mktplace_feira_profiles').select('full_name, email, phone').eq('id', o.customer_id).maybeSingle(),
        supabaseAdmin.from('mktplace_feira_partners').select('full_name, email, phone').eq('id', o.customer_id).maybeSingle(),
      ]);
      customerName = safeVal((profile ?? partner)?.full_name);
      customerEmail = safeVal((profile ?? partner)?.email);
      customerPhone = safeVal((profile as any)?.phone ?? (partner as any)?.phone);
      if (!customerName && !customerEmail) {
        try {
          const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(o.customer_id);
          if (user) {
            customerName = safeVal(user.user_metadata?.full_name ?? user.user_metadata?.name);
            customerEmail = safeVal(user.email);
          }
        } catch { /* ignora */ }
      }
    }

    // Monta endereço de entrega a partir do JSONB
    let deliveryAddressStr: string | undefined;
    if (o?.delivery_address && typeof o.delivery_address === 'object') {
      const a = o.delivery_address as Record<string, any>;
      const parts = [
        a.street ?? a.rua ?? '',
        a.number ?? a.numero ?? '',
        a.neighborhood ?? a.bairro ?? '',
        a.city ?? a.cidade ?? '',
        a.state ?? a.estado ?? '',
        a.zip ?? a.cep ?? '',
      ].filter(Boolean);
      if (parts.length) deliveryAddressStr = parts.join(', ');
    } else if (typeof o?.delivery_address === 'string') {
      deliveryAddressStr = safeVal(o.delivery_address) ?? undefined;
    }

    const [enriched] = await enrichWithProducers([payout]);

    const detail: PayoutDetail = {
      ...enriched,
      order_number: o?.order_number ?? payout.order_id?.substring(0, 8),
      order_items: (itemsRes.data ?? []).map((it: any) => ({
        product_title: it.product_title,
        quantity: it.quantity,
        unit_price: Number(it.unit_price),
        product_image_url: it.product_image ?? undefined,
      })),
      created_at: payout.created_at,
      customer_name: customerName ?? undefined,
      customer_email: customerEmail ?? undefined,
      customer_phone: customerPhone ?? undefined,
      delivery_method: safeVal(o?.delivery_method ?? o?.delivery_type) ?? undefined,
      scheduled_date: safeVal(o?.scheduled_date) ?? undefined,
      scheduled_time_start: safeVal(o?.scheduled_time?.split('-')?.[0]?.trim()) ?? undefined,
      scheduled_time_end: safeVal(o?.scheduled_time?.split('-')?.[1]?.trim()) ?? undefined,
      delivery_address: deliveryAddressStr,
    };

    return { success: true, data: detail };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function authorizePayoutAction(payoutId: string) {
  try {
    await requireAdmin();

    const { data: payout, error: payoutError } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .select('*')
      .eq('id', payoutId)
      .single();

    if (payoutError || !payout) return { success: false, error: 'Repasse não encontrado.' };
    if (payout.status === 'transferred') return { success: false, error: 'Este repasse já foi transferido.' };

    // 1. Marcar como transferido
    const { error: updateError } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .update({ status: 'transferred', transferred_at: new Date().toISOString() })
      .eq('id', payoutId);

    if (updateError) return { success: false, error: 'Erro ao atualizar o status do repasse.' };

    // 2. Registrar transação contábil
    try {
      await supabaseAdmin.from(getTableName('transactions')).insert({
        tipo: 'repasse',
        valor: payout.net_amount,
        descricao: `Repasse autorizado (Pedido ID: ${payout.order_id?.substring(0, 8)})`,
        status: 'concluido',
        data_transacao: new Date().toISOString(),
        metodo_pagamento: 'transferencia_bancaria',
      });
    } catch { }

    // 3. Buscar dados do feirante e pedido para o e-mail
    const [enriched] = await enrichWithProducers([payout]);
    if (enriched.producer_email) {
      const { data: order } = await supabaseAdmin
        .from('mktplace_feira_user_orders')
        .select('order_number, mktplace_feira_order_items(product_title, quantity, unit_price)')
        .eq('id', payout.order_id)
        .maybeSingle();

      const items: any[] = (order as any)?.mktplace_feira_order_items ?? [];
      const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
      const itemsHtml = items.length > 0
        ? `<div style="background:#f9f9f9;border-radius:12px;padding:16px;margin:16px 0;">
            <p style="font-weight:900;margin-bottom:8px;font-size:13px;color:#374151;">Itens do pedido:</p>
            ${items.map(it => `<p style="margin:4px 0;font-size:13px;color:#4b5563;">${it.quantity}× ${it.product_title} — ${fmt(Number(it.unit_price))}</p>`).join('')}
           </div>`
        : '';

      const repasseTmpl = await emailTemplates.repasse_autorizado({
        producerName: enriched.producer_name ?? 'Feirante',
        orderId: order?.order_number ?? payout.order_id?.substring(0, 8) ?? '',
        grossAmount: fmt(Number(payout.gross_amount)),
        platformFee: fmt(Number(payout.platform_fee)),
        netAmount: fmt(Number(payout.net_amount)),
        authorizedAt: new Date().toLocaleString('pt-BR'),
        pixKey: payout.pix_key ?? undefined,
        itemsHtml,
      });
      await sendEmail({
        to: enriched.producer_email,
        subject: repasseTmpl.subject,
        html: repasseTmpl.html,
        templateKey: 'repasse_autorizado',
      });
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function cancelPayoutAction(payoutId: string) {
  try {
    await requireAdmin();

    const { data: payout, error } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .select('status')
      .eq('id', payoutId)
      .single();

    if (error || !payout) return { success: false, error: 'Repasse não encontrado.' };

    if (payout.status === 'transferred') {
      // Estorno: registra transação de estorno e muda status
      await supabaseAdmin.from(getTableName('seller_payouts'))
        .update({ status: 'reversed' })
        .eq('id', payoutId);
      return { success: true, action: 'reversed' as const };
    }

    // Pendente → cancela diretamente
    const { error: delError } = await supabaseAdmin
      .from(getTableName('seller_payouts'))
      .delete()
      .eq('id', payoutId);

    if (delError) return { success: false, error: 'Erro ao excluir repasse.' };
    return { success: true, action: 'deleted' as const };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
