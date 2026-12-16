'use server';
import 'server-only';

// Server Actions para o Acompanhamento de Pedidos da área de Logística.
// src/app/admin/logistica/pedidos/page.tsx é um componente 'use client' que
// chamava supabaseAdmin diretamente — nesse bundle o navegador nunca tem
// process.env.SUPABASE_SERVICE_ROLE_KEY, então a chamada caía de volta para
// a chave anônima e ficava sujeita a RLS. Este arquivo garante que a leitura
// e a atualização de pedidos sempre rodem no servidor, com service-role de
// verdade, atrás de um gate de admin.

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { logAuditAction } from '@/actions/admin_roles';
import { notifyOrderCreated, notifyOrderConfirmed } from '@/lib/notify';
import { getLogisticsPlatformsWithCreateOrder, callIntegrationApi } from '@/lib/logistics';

export async function fetchLogisticsOrdersAction() {
  await requireAdmin();

  const baseCols = 'id, order_number, status, delivery_method, total_amount, subtotal, delivery_fee, service_fee, discount_amount, created_at, updated_at';
  let costSupported = true;
  let { data: orders, error: ordersError } = await (supabaseAdmin as any)
    .from('mktplace_feira_user_orders')
    .select(`${baseCols}, delivery_cost`)
    .order('created_at', { ascending: false });

  // Coluna delivery_cost ainda não criada (migration_2026-10-22_delivery_cost.sql):
  // a tela continua funcionando, só sem o custo da entrega.
  if (ordersError?.code === '42703') {
    costSupported = false;
    ({ data: orders, error: ordersError } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select(baseCols)
      .order('created_at', { ascending: false }));
  }

  // Next.js redige (mascara com "...") qualquer valor de propriedade de um
  // objeto não-Error lançado numa Server Action, pra evitar vazar dado
  // sensível de servidor pro client — por isso nunca dá pra `throw error`
  // (o PostgrestError puro) direto; sempre envolver numa Error de verdade
  // com só a mensagem, que passa incólume pro catch do client.
  if (ordersError) throw new Error(ordersError.message);
  if (!orders || orders.length === 0) return [];

  // Busca os itens separadamente e agrupa em JS em vez de usar o embed
  // automático do PostgREST (order_items:mktplace_feira_order_items(...)) —
  // esse embed depende de uma foreign key registrada no schema cache do
  // PostgREST entre as duas tabelas, que não existe no banco atual (mesmo
  // com a coluna order_id presente), e falha com PGRST200. O mesmo
  // contorno já é usado em src/actions/purchase.ts pro mesmo relacionamento.
  const orderIds = orders.map((o: any) => o.id);
  const { data: items, error: itemsError } = await supabaseAdmin
    .from('mktplace_feira_order_items')
    .select('order_id, quantity')
    .in('order_id', orderIds);
  if (itemsError) throw new Error(itemsError.message);

  // Repasse aos feirantes por pedido (só itens, sem frete): separa o que é do feirante
  // do que é da logística. Só o admin enxerga esta tela.
  const { data: payouts, error: payoutsError } = await supabaseAdmin
    .from('mktplace_feira_seller_payouts')
    .select('order_id, net_amount')
    .in('order_id', orderIds);
  if (payoutsError) throw new Error(payoutsError.message);
  const repasseByOrder = new Map<string, number>();
  for (const p of payouts ?? []) {
    repasseByOrder.set(p.order_id, (repasseByOrder.get(p.order_id) || 0) + (Number(p.net_amount) || 0));
  }

  const qtyByOrder = new Map<string, number>();
  for (const item of items ?? []) {
    qtyByOrder.set(item.order_id, (qtyByOrder.get(item.order_id) || 0) + (item.quantity || 0));
  }

  return orders.map((o: any) => ({
    ...o,
    order_items: [{ quantity: qtyByOrder.get(o.id) || 0 }],
    seller_payout: repasseByOrder.get(o.id) ?? null,
    delivery_cost: (o as any).delivery_cost != null ? Number((o as any).delivery_cost) : null,
    cost_supported: costSupported,
  }));
}

// Custo real da entrega de um pedido (corrida + taxa administrativa cobradas pela
// empresa de logística). null apaga o valor.
export async function updateDeliveryCostAction(orderId: string, cost: number | null) {
  try {
    await requireAdmin();
    if (cost !== null && (!Number.isFinite(cost) || cost < 0 || cost > 5000)) {
      return { success: false, error: 'Informe um valor entre R$ 0,00 e R$ 5.000,00.' };
    }
    const { error } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update({
        delivery_cost: cost === null ? null : Math.round(cost * 100) / 100,
        delivery_cost_updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);
    if (error) {
      if (error.code === '42703') return { success: false, error: 'Rode a migration_2026-10-22_delivery_cost.sql no Supabase para salvar o custo da entrega.' };
      throw new Error(error.message);
    }
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message as string };
  }
}

export async function updateLogisticsOrderStatusAction(orderId: string, status: string) {
  const admin = await requireAdmin();
  const { error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', orderId);

  if (error) throw new Error(error.message);
  await logAuditAction({ user_id: admin.id, action: 'UPDATE_ORDER_STATUS', module: 'PEDIDOS', details: { order_id: orderId, status } });

  // Despacha automaticamente para a empresa de entrega quando status = preparando
  if (status === 'preparando') {
    dispatchOrderToLogistics(orderId).catch(() => {});
  }

  return { success: true };
}

// Despacha o pedido para a empresa de entrega configurada em Integrações.
// Chamado automaticamente quando status muda para 'preparando'.
//
// Lê global_headers da plataforma para campos específicos (cidadeID, pagId,
// origem.* etc.). Isso permite que o admin configure esses valores fixos uma
// vez na tela de Integrações sem precisar codificá-los aqui.
async function dispatchOrderToLogistics(orderId: string): Promise<void> {
  try {
    const platforms = await getLogisticsPlatformsWithCreateOrder();
    if (platforms.length === 0) return;

    const [orderRes, itemsRes] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_user_orders')
        .select('id, order_number, status, total_amount, subtotal, delivery_fee, delivery_address, customer_id, payment_method, created_at, paid_at, scheduled_date, scheduled_time')
        .eq('id', orderId)
        .maybeSingle(),
      supabaseAdmin
        .from('mktplace_feira_order_items')
        .select('product_title, quantity, unit_price, total_price, producer_id')
        .eq('order_id', orderId),
    ]);
    const order = orderRes.data;
    if (!order) return;

    // Dados do feirante (primeiro produtor do pedido)
    const firstProducerId = (itemsRes.data ?? []).find((i: any) => i.producer_id)?.producer_id ?? null;
    let stalName: string | null = null;
    let sellerName: string | null = null;
    let sellerWhatsapp: string | null = null;
    let fairAddress: { address: string; city: string; state: string; neighborhood: string; cep?: string; name: string } | null = null;

    if (firstProducerId) {
      const [producerRes, partnerRes] = await Promise.all([
        supabaseAdmin
          .from('mktplace_feira_producers')
          .select('stall_name')
          .eq('id', firstProducerId)
          .maybeSingle(),
        supabaseAdmin
          .from('mktplace_feira_partners')
          .select('full_name, business_name, phone')
          .eq('id', firstProducerId)
          .maybeSingle(),
      ]);
      stalName = producerRes.data?.stall_name ?? partnerRes.data?.business_name ?? null;
      sellerName = partnerRes.data?.full_name ?? null;
      sellerWhatsapp = partnerRes.data?.phone ?? null;
    }

    // Endereço da feira baseado no dia da semana do pedido
    if (order.scheduled_date) {
      const date = new Date(order.scheduled_date + 'T12:00:00');
      const dayKeys = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
      const dayKey = dayKeys[date.getDay()];
      const norm = (s: string) => s.toLowerCase()
        .replace(/[áàâã]/g, 'a').replace(/[éèê]/g, 'e').replace(/[íì]/g, 'i')
        .replace(/[óòô]/g, 'o').replace(/[úù]/g, 'u').replace(/ç/g, 'c')
        .replace(/-feira$/, '').trim();
      const { data: fairs } = await supabaseAdmin
        .from('mktplace_feira_fairs')
        .select('name, address, neighborhood, city, state, cep, operating_days')
        .eq('is_active', true);
      const match = (fairs ?? []).find((f: any) =>
        Array.isArray(f.operating_days) && f.operating_days.some((d: string) => norm(d) === dayKey)
      );
      if (match) {
        fairAddress = {
          name: match.name,
          address: match.address ?? '',
          city: match.city ?? '',
          state: match.state ?? '',
          neighborhood: match.neighborhood ?? '',
          cep: match.cep,
        };
      }
    }

    // Dados do cliente — tenta profiles primeiro, depois auth admin
    let customerName = 'Cliente';
    let customerPhone = '';
    let customerEmail = '';
    const { data: profile } = await supabaseAdmin
      .from('mktplace_feira_profiles')
      .select('full_name, phone, email')
      .eq('id', order.customer_id)
      .maybeSingle();
    if (profile?.full_name) customerName = profile.full_name;
    if (profile?.phone) customerPhone = profile.phone;
    if (profile?.email) customerEmail = profile.email;
    if (!profile?.full_name) {
      try {
        const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(order.customer_id);
        if (user?.user_metadata?.full_name) customerName = user.user_metadata.full_name;
        if (!customerEmail && user?.email) customerEmail = user.email;
      } catch { /* ignora */ }
    }

    // delivery_address é salvo em inglês pelo checkout (street, number, zip…)
    const addr = (order.delivery_address ?? {}) as Record<string, any>;
    const logradouro  = addr.street      ?? addr.rua        ?? '';
    const numero      = addr.number      ?? addr.numero     ?? '';
    const bairro      = addr.neighborhood ?? addr.bairro    ?? '';
    const rawCep      = addr.zip         ?? addr.cep        ?? '';
    const cidade      = addr.city        ?? addr.cidade     ?? '';
    const estado      = addr.state       ?? addr.estado     ?? '';
    const complemento = addr.complement  ?? addr.complemento ?? '';
    const CEP = rawCep.replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2');

    // Monta billing e shipping no formato WooCommerce
    const nameParts = customerName.split(' ');
    const firstName = nameParts[0] ?? '';
    const lastName  = nameParts.slice(1).join(' ') ?? '';
    const billingAddress = {
      first_name:   firstName,
      last_name:    lastName,
      address_1:    [logradouro, numero].filter(Boolean).join(', '),
      address_2:    complemento,
      city:         cidade,
      state:        estado,
      postcode:     rawCep,
      country:      'BR',
      email:        customerEmail,
      phone:        customerPhone,
      neighborhood: bairro,
    };

    // Itens no formato WooCommerce line_items
    const lineItems = (itemsRes.data ?? []).map((item: any, idx: number) => ({
      id:       idx + 1,
      name:     item.product_title,
      quantity: item.quantity,
      subtotal: String(item.total_price),
      total:    String(item.total_price),
      price:    item.unit_price,
    }));

    for (const platform of platforms) {
      // Lê campos fixos da plataforma salvos nos global_headers pelo admin
      const h = Object.fromEntries(
        (platform.global_headers ?? []).map((g: { name: string; value: string }) => [g.name, g.value])
      );
      const cidadeID = h.cidadeID ? Number(h.cidadeID) : undefined;
      const pagId = h.pagId ?? h.pag_id ?? undefined;
      const origemHeader = cidadeID !== undefined ? {
        nome:       h.origem_nome      ?? 'Feira.Casa',
        logradouro: h.origem_logradouro ?? '',
        numero:     h.origem_numero    ?? '',
        bairro:     h.origem_bairro    ?? '',
        CEP:        h.origem_cep       ? String(h.origem_cep).replace(/\D/g, '').replace(/^(\d{5})(\d{3})$/, '$1-$2') : '',
        cidadeID,
        latitude:   h.origem_latitude  ? Number(h.origem_latitude)  : 0,
        longitude:  h.origem_longitude ? Number(h.origem_longitude) : 0,
      } : undefined;

      const entrega: Record<string, any> = {
        logradouro, numero, bairro, CEP, cidade, estado, complemento,
        latitude:  addr.latitude  ?? 0,
        longitude: addr.longitude ?? 0,
      };
      if (cidadeID !== undefined) entrega.cidadeID = cidadeID;

      // Payload no formato WooCommerce para compatibilidade com fluxos n8n existentes
      const wcPayload: Record<string, any> = {
        id:                   order.id,
        number:               order.order_number ?? order.id,
        status:               order.status,
        currency:             'BRL',
        date_created:         order.created_at,
        date_paid:            order.paid_at ?? null,
        total:                String(order.total_amount),
        subtotal:             String(order.subtotal ?? order.total_amount),
        shipping_total:       String(order.delivery_fee ?? '0.00'),
        payment_method:       order.payment_method ?? '',
        payment_method_title: order.payment_method ?? '',
        billing:              billingAddress,
        shipping:             { ...billingAddress, email: undefined },
        line_items:           lineItems,
        // Campos extras Feira.Casa para uso no n8n
        ref:      order.order_number ?? order.id,
        orderId:  order.id,
        nome:     customerName,
        tel:      customerPhone,
        valor:    Number(order.total_amount),
        entrega,
        scheduled_date: order.scheduled_date ?? null,
        scheduled_time: order.scheduled_time ?? null,
        // Dados do feirante
        feirante: {
          stall_name:  stalName,
          seller_name: sellerName,
          whatsapp:    sellerWhatsapp,
        },
        // Endereço da feira de retirada
        feira: fairAddress ? {
          name:         fairAddress.name,
          address:      fairAddress.address,
          neighborhood: fairAddress.neighborhood,
          city:         fairAddress.city,
          state:        fairAddress.state,
          cep:          fairAddress.cep ?? null,
        } : null,
      };
      if (pagId)        wcPayload.pagId  = pagId;
      if (origemHeader) wcPayload.origem = origemHeader;

      const directBody = JSON.stringify(wcPayload);
      const params: Record<string, any> = { ref: order.order_number ?? order.id, orderId: order.id };
      const result = await callIntegrationApi(platform.platform_id, 'create-order', params, directBody);
      console.log(`[Logistics] Despacho para ${platform.platform_id}:`, JSON.stringify(result));

      const trackId = result.data?.pedidoID ?? result.data?.orderId ?? result.data?.id;
      if (trackId) {
        await supabaseAdmin
          .from('mktplace_feira_user_orders')
          .update({ tracking_url: String(trackId) })
          .eq('id', orderId);
      }
    }
  } catch (e: any) {
    console.error('[Logistics] Falha no despacho:', e.message);
  }
}

// Reenvia o pedido para a empresa de entrega chamando a request 'create-order'
// de todas as plataformas logísticas configuradas em Admin > Logística > Integrações.
// O botão "Reenviar Pedido" no modal do admin aciona esta action.
export async function resendOrderNotificationAction(orderId: string) {
  const admin = await requireAdmin();
  try {
    const platforms = await getLogisticsPlatformsWithCreateOrder();
    if (platforms.length === 0) {
      return { success: false as const, error: 'Nenhuma plataforma de entrega com "create-order" configurada em Logística > Integrações.' };
    }

    await dispatchOrderToLogistics(orderId);

    await logAuditAction({ user_id: admin.id, action: 'RESEND_ORDER_TO_LOGISTICS', module: 'PEDIDOS', details: { order_id: orderId } });
    return { success: true as const };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

// ─── Painel Admin: todos os pedidos da plataforma ────────────────────────────
export async function fetchAdminAllOrdersAction() {
  await requireAdmin();

  const { data: orders, error: ordersError } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('id, order_number, status, customer_id, delivery_method, payment_method, total_amount, subtotal, delivery_fee, service_fee, discount_amount, created_at, updated_at, paid_at, delivery_address, scheduled_date, scheduled_time, tracking_url, mp_payment_id')
    .order('created_at', { ascending: false });

  if (ordersError) throw new Error(ordersError.message);
  if (!orders || orders.length === 0) return [];

  const orderIds = (orders as any[]).map((o) => o.id);
  const customerIds = [...new Set((orders as any[]).map((o) => o.customer_id).filter(Boolean))] as string[];

  const [itemsRes, producersRes, allPartnersRes, posRes, payoutsRes, profilesRes, partnersRes] = await Promise.all([
    supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('order_id, product_title, product_image, quantity, unit_price, total_price, producer_id, product_id')
      .in('order_id', orderIds),
    supabaseAdmin
      .from('mktplace_feira_producers')
      .select('id, stall_name'),
    supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, full_name, business_name, city, state, street, neighborhood'),
    supabaseAdmin
      .from('mktplace_feira_pos')
      .select('producer_id, name, city, state, address'),
    supabaseAdmin
      .from('mktplace_feira_seller_payouts')
      .select('order_id, producer_id, gross_amount')
      .in('order_id', orderIds),
    // Busca primeiro em profiles (compradores comuns não estão em partners)
    customerIds.length > 0
      ? supabaseAdmin
          .from('mktplace_feira_profiles')
          .select('id, full_name, email, phone')
          .in('id', customerIds)
      : Promise.resolve({ data: [], error: null }),
    // Fallback: parceiros/feirantes que também podem fazer pedidos
    customerIds.length > 0
      ? supabaseAdmin
          .from('mktplace_feira_partners')
          .select('id, full_name, email, phone')
          .in('id', customerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (itemsRes.error) throw new Error(itemsRes.error.message);

  const producerMap = new Map<string, { name: string; business: string | null; city: string | null; state: string | null; address: string | null; neighborhood: string | null }>();

  for (const p of (allPartnersRes.data || []) as any[]) {
    producerMap.set(p.id, {
      name: p.business_name || p.full_name || 'Feirante',
      business: p.business_name ?? p.full_name ?? null,
      city: p.city ?? null,
      state: p.state ?? null,
      address: p.street ?? null,
      neighborhood: p.neighborhood ?? null,
    });
  }

  for (const pr of (producersRes.data || []) as any[]) {
    const existing = producerMap.get(pr.id);
    producerMap.set(pr.id, {
      name: pr.stall_name || existing?.name || 'Feirante',
      business: existing?.business ?? pr.stall_name ?? null,
      city: existing?.city ?? null,
      state: existing?.state ?? null,
      address: existing?.address ?? null,
      neighborhood: existing?.neighborhood ?? null,
    });
  }

  for (const pos of (posRes.data || []) as any[]) {
    if (!pos.producer_id) continue;
    const existing = producerMap.get(pos.producer_id);
    producerMap.set(pos.producer_id, {
      name: existing?.name || pos.name || 'Feirante',
      business: existing?.business || pos.name || null,
      city: pos.city || existing?.city || null,
      state: pos.state || existing?.state || null,
      address: pos.address || existing?.address || null,
      neighborhood: existing?.neighborhood || null,
    });
  }

  // Para itens sem producer_id, tentar resolver via product_id → products.producer_id
  const orphanProductIds = [...new Set(
    (itemsRes.data || [])
      .filter((i: any) => !i.producer_id && i.product_id)
      .map((i: any) => i.product_id as string)
  )];
  if (orphanProductIds.length > 0) {
    const { data: orphanProducts } = await supabaseAdmin
      .from('mktplace_feira_products')
      .select('id, producer_id')
      .in('id', orphanProductIds);
    for (const p of orphanProducts || []) {
      if (p.producer_id && producerMap.has(p.producer_id)) {
        // Reutilizar mapa existente — adicionar mapeamento product_id → mesmo produtor
        producerMap.set(`product:${p.id}`, producerMap.get(p.producer_id)!);
      }
    }
  }
  // Monta o mapa de clientes: profiles tem prioridade; partners é fallback
  const customerMap = new Map<string, { name: string | null; email: string | null; phone: string | null }>();
  for (const c of (partnersRes.data || [])) {
    customerMap.set(c.id, { name: c.full_name ?? null, email: c.email ?? null, phone: (c as any).phone ?? null });
  }
  for (const c of (profilesRes.data || [])) {
    customerMap.set(c.id, { name: c.full_name ?? null, email: c.email ?? null, phone: (c as any).phone ?? null });
  }

  // Fallback via auth admin para clientes não encontrados em nenhuma tabela
  const missingIds = customerIds.filter(id => !customerMap.has(id));
  if (missingIds.length > 0) {
    for (const uid of missingIds) {
      try {
        const { data: { user } } = await supabaseAdmin.auth.admin.getUserById(uid);
        if (user) {
          const meta = user.user_metadata ?? {};
          const name = meta.full_name || meta.name || null;
          customerMap.set(uid, { name, email: user.email ?? null, phone: meta.phone ?? null });
        }
      } catch { /* ignora falhas individuais */ }
    }
  }

  const payoutsByOrder = new Map<string, any[]>();
  for (const pay of (payoutsRes.data || []) as any[]) {
    if (!payoutsByOrder.has(pay.order_id)) payoutsByOrder.set(pay.order_id, []);
    payoutsByOrder.get(pay.order_id)!.push(pay);
  }

  const itemsByOrder = new Map<string, any[]>();
  for (const item of itemsRes.data || []) {
    if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
    const orderPayoutProducerId = payoutsByOrder.get(item.order_id)?.[0]?.producer_id;
    const prod =
      producerMap.get(item.producer_id) ??
      producerMap.get(`product:${item.product_id}`) ??
      (orderPayoutProducerId ? producerMap.get(orderPayoutProducerId) : undefined);
    itemsByOrder.get(item.order_id)!.push({
      ...item,
      producer_id: item.producer_id || orderPayoutProducerId || null,
      producer_name: prod?.name ?? null,
      producer_business_name: prod?.business ?? null,
      producer_city: prod?.city ?? null,
      producer_state: prod?.state ?? null,
      producer_address: prod?.address ?? null,
      producer_neighborhood: prod?.neighborhood ?? null,
    });
  }

  return (orders as any[]).map((o) => {
    let orderItems = itemsByOrder.get(o.id) || [];
    // Se o pedido teve itens legados removidos mas possui total > 0 ou repasse vinculado, sintetiza o item resumo com o feirante correto
    if (orderItems.length === 0 && Number(o.total_amount || o.subtotal || 0) > 0) {
      const orderPayouts = payoutsByOrder.get(o.id) || [];
      if (orderPayouts.length > 0) {
        orderItems = orderPayouts.map((pay: any) => {
          const prod = producerMap.get(pay.producer_id);
          return {
            order_id: o.id,
            product_title: 'Itens do Pedido',
            product_image: null,
            quantity: 1,
            unit_price: Number(pay.gross_amount || o.subtotal || o.total_amount || 0),
            total_price: Number(pay.gross_amount || o.subtotal || o.total_amount || 0),
            producer_id: pay.producer_id,
            producer_name: prod?.name ?? 'Feirante Local',
            producer_business_name: prod?.business ?? null,
            producer_city: prod?.city ?? null,
            producer_state: prod?.state ?? null,
            producer_address: prod?.address ?? null,
            producer_neighborhood: prod?.neighborhood ?? null,
          };
        });
      } else {
        orderItems = [{
          order_id: o.id,
          product_title: 'Pedido Registrado',
          product_image: null,
          quantity: 1,
          unit_price: Number(o.subtotal || o.total_amount || 0),
          total_price: Number(o.subtotal || o.total_amount || 0),
          producer_id: null,
          producer_name: 'Feirante Local',
          producer_business_name: null,
          producer_city: null,
          producer_state: null,
          producer_address: null,
          producer_neighborhood: null,
        }];
      }
    }
    return {
      ...o,
      order_number: o.order_number || `ORD-${o.id.slice(0, 6).toUpperCase()}`,
      customer_name: customerMap.get(o.customer_id)?.name ?? null,
      customer_email: customerMap.get(o.customer_id)?.email ?? null,
      customer_phone: customerMap.get(o.customer_id)?.phone ?? null,
      items: orderItems,
    };
  });
}

// Retorna o endereço de coleta (origem) configurado nos global_headers da
// primeira plataforma logística ativa. Usado no modal de pedido para exibir
// ao entregador onde buscar o pedido.
export async function fetchLogisticsOriginAddressAction(): Promise<string | null> {
  await requireAdmin();
  try {
    const platforms = await getLogisticsPlatformsWithCreateOrder();
    if (!platforms.length) return null;
    const h = Object.fromEntries(
      (platforms[0].global_headers ?? []).map((g: { name: string; value: string }) => [g.name, g.value])
    );
    const parts = [
      h.origem_logradouro,
      h.origem_numero,
      h.origem_bairro,
      h.origem_cep ? `CEP ${h.origem_cep}` : null,
    ].filter(Boolean);
    if (!parts.length) return null;
    return parts.join(', ');
  } catch { return null; }
}

// Busca dados do feirante (barraca, nome pessoal, telefone/whatsapp) a partir
// do primeiro producer_id nos itens do pedido.
export async function fetchOrderProducerInfoAction(orderId: string): Promise<{
  stall_name: string | null;
  seller_name: string | null;
  whatsapp: string | null;
} | null> {
  await requireAdmin();
  try {
    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('producer_id')
      .eq('order_id', orderId);

    const producerId = (items ?? []).map((i: any) => i.producer_id).find(Boolean) ?? null;
    if (!producerId) return null;

    const [producerRes, partnerRes, profileRes] = await Promise.all([
      supabaseAdmin.from('mktplace_feira_producers').select('stall_name').eq('id', producerId).maybeSingle(),
      supabaseAdmin.from('mktplace_feira_partners').select('full_name, phone').eq('id', producerId).maybeSingle(),
      supabaseAdmin.from('mktplace_feira_profiles').select('full_name, phone').eq('id', producerId).maybeSingle(),
    ]);

    const sellerName = partnerRes.data?.full_name ?? profileRes.data?.full_name ?? null;
    const whatsapp   = partnerRes.data?.phone     ?? profileRes.data?.phone     ?? null;

    return {
      stall_name:  producerRes.data?.stall_name ?? null,
      seller_name: sellerName,
      whatsapp,
    };
  } catch { return null; }
}

// Busca o endereço da feira pelo dia da semana do pedido (scheduled_date).
// Exibido na box "Endereço de Retirada do Pedido" no modal do admin.
export async function fetchFairAddressForOrderAction(orderId: string): Promise<{
  name: string; address: string; cep?: string | null;
} | null> {
  await requireAdmin();
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('scheduled_date')
      .eq('id', orderId)
      .maybeSingle();

    if (!order?.scheduled_date) return null;

    const date = new Date(order.scheduled_date + 'T12:00:00');
    const dayKeys = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
    const dayKey = dayKeys[date.getDay()];

    const { data: fairs } = await supabaseAdmin
      .from('mktplace_feira_fairs')
      .select('name, address, neighborhood, city, state, cep, operating_days')
      .eq('is_active', true);

    const norm = (s: string) => s.toLowerCase()
      .replace(/[áàâã]/g, 'a').replace(/[éèê]/g, 'e').replace(/[íì]/g, 'i')
      .replace(/[óòô]/g, 'o').replace(/[úù]/g, 'u').replace(/ç/g, 'c')
      .replace(/-feira$/, '').trim();
    const match = (fairs ?? []).find((f: any) =>
      Array.isArray(f.operating_days) &&
      f.operating_days.some((d: string) => norm(d) === dayKey)
    );
    if (!match) return null;

    const address = [match.address, match.neighborhood, match.city, match.state].filter(Boolean).join(', ');
    return { name: match.name, address, cep: match.cep };
  } catch { return null; }
}

// Busca os dados de contato do cliente para exibir no modal de confirmação de devolução.
// Email, telefone e CPF/CNPJ são as chaves PIX mais comuns para pessoas físicas.
export async function fetchCustomerPixInfoAction(orderId: string): Promise<{
  customer_name: string | null;
  email: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
} | null> {
  await requireAdmin();
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('customer_id')
      .eq('id', orderId)
      .maybeSingle();
    if (!order?.customer_id) return null;

    const { data: profile } = await supabaseAdmin
      .from('mktplace_feira_profiles')
      .select('full_name, email, phone, cpf_cnpj')
      .eq('id', order.customer_id)
      .maybeSingle();

    return {
      customer_name: profile?.full_name ?? null,
      email: profile?.email ?? null,
      phone: profile?.phone ?? null,
      cpf_cnpj: profile?.cpf_cnpj ?? null,
    };
  } catch { return null; }
}

// Dispara webhook de notificação de devolução para o cliente via n8n.
// Usa o primeiro request 'refund-notification' configurado em Integrações.
// Se não configurado, falha silenciosamente.
async function fireRefundNotification(
  orderId: string,
  orderNumber: string,
  refundedItems: { title: string; price: number }[],
  refundAmount: number,
) {
  try {
    const platforms = await getLogisticsPlatformsWithCreateOrder();
    const platform = platforms.find(p => p.requests?.some(r => r.id === 'refund-notification'));
    if (!platform) return; // não configurado — silencioso

    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('customer_id')
      .eq('id', orderId)
      .maybeSingle();

    let customerName = 'Cliente';
    let customerPhone = '';
    let customerEmail = '';

    if (order?.customer_id) {
      const { data: profile } = await supabaseAdmin
        .from('mktplace_feira_profiles')
        .select('full_name, phone, email')
        .eq('id', order.customer_id)
        .maybeSingle();
      if (profile?.full_name) customerName = profile.full_name;
      if (profile?.phone) customerPhone = profile.phone;
      if (profile?.email) customerEmail = profile.email;
    }

    const itemsText = refundedItems.map(i => `• ${i.title} — R$ ${Number(i.price).toFixed(2).replace('.', ',')}`).join('\n');
    const totalFmt = `R$ ${Number(refundAmount).toFixed(2).replace('.', ',')}`;

    const body = JSON.stringify({
      event_type: 'refund-notification',
      order_number: orderNumber,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      refunded_items: refundedItems,
      refund_amount: refundAmount,
      message: `Olá, ${customerName}! Sentimos muito informar que os seguintes itens do seu pedido #${orderNumber} não estavam disponíveis no estoque do feirante:\n\n${itemsText}\n\nO valor de ${totalFmt} será devolvido integralmente via PIX/Mercado Pago. Pedimos desculpas pelo transtorno causado pelo erro de controle de estoque.`,
    });

    await callIntegrationApi(platform.platform_id, 'refund-notification', {}, body);
  } catch { /* falha silenciosa — notificação é best-effort */ }
}

// Processa um reembolso parcial via Mercado Pago.
// Apenas para pedidos com mp_payment_id preenchido (pagamento PIX/MP).
export async function processPartialRefundAction(
  orderId: string,
  refundAmount: number,
  refundedItems?: { title: string; price: number }[],
): Promise<{ success: boolean; error?: string }> {
  const admin = await requireAdmin();
  try {
    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('mp_payment_id, total_amount, payment_method, order_number')
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return { success: false, error: 'Pedido não encontrado.' };
    if (!order.mp_payment_id) return { success: false, error: 'Pedido sem ID de pagamento Mercado Pago.' };
    if (refundAmount <= 0) return { success: false, error: 'Valor de devolução inválido.' };
    if (refundAmount > Number(order.total_amount)) return { success: false, error: 'Valor maior que o total do pedido.' };

    const { MercadoPagoConfig, PaymentRefund } = await import('mercadopago');

    const { data: gateway } = await supabaseAdmin
      .from('mktplace_feira_payment_gateways')
      .select('secret_key')
      .eq('name', 'mercadopago')
      .eq('is_active', true)
      .in('purpose', ['sales', 'both'])
      .limit(1)
      .maybeSingle();

    const accessToken = gateway?.secret_key || '';
    if (!accessToken) return { success: false, error: 'Credencial Mercado Pago não configurada.' };

    const client = new MercadoPagoConfig({ accessToken });
    const refund = new PaymentRefund(client);
    await refund.create({
      payment_id: Number(order.mp_payment_id),
      body: { amount: refundAmount },
    } as any);

    await logAuditAction({
      user_id: admin.id,
      action: 'PARTIAL_REFUND',
      module: 'PEDIDOS',
      details: { order_id: orderId, amount: refundAmount, items: refundedItems },
    });

    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

// ─── Hub de Integrações Regionais (src/app/admin/logistica/integracoes) ───
// Mesmo motivo dos pedidos: a página é 'use client' e lia estas tabelas com
// o client anônimo (@/lib/supabase) — RLS bloqueia leitura anônima em
// mktplace_feira_delivery_zones/logistics_configs/integration_configs, então
// o dropdown de cidade sempre aparecia vazio mesmo com zonas já cadastradas.

export async function fetchLogisticsCitiesAction() {
  await requireAdmin();

  const [{ data: zonesData, error: zonesError }, { data: configsData, error: configsError }] = await Promise.all([
    supabaseAdmin.from('mktplace_feira_delivery_zones').select('cidade, estado'),
    supabaseAdmin.from('mktplace_feira_logistics_configs').select('cidade, estado'),
  ]);
  if (zonesError) throw new Error(zonesError.message);
  if (configsError) throw new Error(configsError.message);

  const allCities: string[] = [];
  for (const d of zonesData ?? []) allCities.push(`${d.cidade} - ${d.estado}`);
  for (const d of configsData ?? []) {
    if (d.cidade !== '___MOTOR___') allCities.push(`${d.cidade} - ${d.estado}`);
  }
  return Array.from(new Set(allCities)).sort();
}

export async function fetchIntegrationConfigsAction() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_integration_configs')
    .select('platform_id, base_url, updated_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchIntegrationConfigAction(platformId: string) {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_integration_configs')
    .select('*')
    .eq('platform_id', platformId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function saveIntegrationConfigAction(
  platformId: string,
  config: { baseUrl: string; globalHeaders: { name: string; value: string }[]; requests: any[] }
) {
  await requireAdmin();
  const { error } = await supabaseAdmin.from('mktplace_feira_integration_configs').upsert(
    {
      platform_id: platformId,
      base_url: config.baseUrl,
      global_headers: config.globalHeaders,
      requests: config.requests,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'platform_id' }
  );
  if (error) throw new Error(error.message);
  return { success: true };
}

/**
 * Updates ONLY the base_url of a webhook platform config, preserving global_headers
 * (so auto-managed tokens are not overwritten).
 * If no config exists yet, creates one with an empty token placeholder.
 */
export async function updateWebhookUrlAction(
  platformId: string,
  baseUrl: string,
  headerName: string,
  headerValue?: string
) {
  await requireAdmin();

  const { data: existing } = await supabaseAdmin
    .from('mktplace_feira_integration_configs')
    .select('global_headers, requests')
    .eq('platform_id', platformId)
    .maybeSingle();

  if (existing) {
    const headers: { name: string; value: string }[] = existing.global_headers ?? [];
    const ctHeader = headers.find((h: any) => h.name === 'Content-Type');
    const authHeader = headers.find((h: any) => h.name !== 'Content-Type' && h.value !== undefined);
    // If headerValue is provided (non-empty), use it; otherwise preserve existing value
    const resolvedValue = (headerValue !== undefined && headerValue !== '') ? headerValue : (authHeader?.value ?? '');
    const newHeaders = [
      ctHeader ?? { name: 'Content-Type', value: 'application/json' },
      { name: headerName, value: resolvedValue },
    ];
    const { error } = await supabaseAdmin
      .from('mktplace_feira_integration_configs')
      .update({ base_url: baseUrl, global_headers: newHeaders, updated_at: new Date().toISOString() })
      .eq('platform_id', platformId);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabaseAdmin.from('mktplace_feira_integration_configs').insert({
      platform_id: platformId,
      base_url: baseUrl,
      global_headers: [
        { name: 'Content-Type', value: 'application/json' },
        { name: headerName, value: headerValue ?? '' },
      ],
      requests: [{ id: 'create-order', name: 'Enviar Pedido', method: 'POST', endpoint: '', bodyTemplate: '{"ref":"{ref}","orderId":"{orderId}","nome":"{nome}","tel":"{tel}","valor":{valor}}' }],
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
  }

  return { success: true };
}

// ─── Repasse para empresa de logística ────────────────────────────────────────

export async function fetchLogisticsRepasseSummaryAction(): Promise<{
  success: boolean;
  totalPendente: number;
  totalPagoMes: number;
  countPendente: number;
  rows: { id: string; order_number: string; created_at: string; delivery_fee: number; delivery_cost: number }[];
  error?: string;
}> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, totalPendente: 0, totalPagoMes: 0, countPendente: 0, rows: [], error: e.message };
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const { data: pending, error: err1 } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('id, order_number, created_at, delivery_fee, delivery_cost')
    .eq('logistics_repasse_status', 'pending')
    .order('created_at', { ascending: false });

  if (err1) return { success: false, totalPendente: 0, totalPagoMes: 0, countPendente: 0, rows: [], error: err1.message };

  const { data: paidMonth } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('delivery_cost')
    .eq('logistics_repasse_status', 'paid')
    .gte('logistics_repasse_paid_at', startOfMonth);

  const rows = (pending ?? []).map(r => ({
    id: r.id,
    order_number: r.order_number ?? '',
    created_at: r.created_at,
    delivery_fee: Number(r.delivery_fee ?? 0),
    delivery_cost: Number(r.delivery_cost ?? 0),
  }));

  return {
    success: true,
    totalPendente: rows.reduce((s, r) => s + r.delivery_cost, 0),
    totalPagoMes: (paidMonth ?? []).reduce((s: number, o: any) => s + Number(o.delivery_cost ?? 0), 0),
    countPendente: rows.length,
    rows,
  };
}

export async function markLogisticsRepassePaidAction(
  orderIds: string[]
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, error: e.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .update({
      logistics_repasse_status: 'paid',
      logistics_repasse_paid_at: new Date().toISOString(),
    })
    .in('id', orderIds)
    .eq('logistics_repasse_status', 'pending');

  if (error) return { success: false, error: error.message };
  return { success: true };
}
