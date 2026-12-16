'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { headers } from 'next/headers';
import { notifyOrderCreated, recordAccountingTransaction } from '@/lib/notify';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import { requireUser, isAdminUser } from '@/lib/auth';
import { getBuyerDocument } from '@/lib/buyerDocument';
import { orderPublicCode } from '@/lib/orderRef';
import { z } from 'zod';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CartItem {
  product_id: string;
  product_title: string;
  product_image?: string;
  producer_id?: string;
  unit_price: number;
  quantity: number;
  variation_data?: Record<string, any>;
}

export interface CheckoutPayload {
  customer_id: string;
  items: CartItem[];
  delivery_method: 'delivery' | 'pickup';
  delivery_address?: {
    street: string; number?: string; complement?: string;
    neighborhood: string; city: string; state: string; zip: string;
  };
  delivery_fee: number;
  coupon_code?: string;
  discount_amount?: number;
  payment_method: 'pix' | 'credit_card' | 'boleto';
  card_token?: string;
  card_payment_method_id?: string;
  scheduled_date?: string;
  scheduled_time?: string;
}

const cartItemSchema = z.object({
  product_id: z.string().min(1),
  product_title: z.string().min(1),
  product_image: z.string().optional(),
  producer_id: z.string().optional(),
  unit_price: z.number().nonnegative(),
  quantity: z.number().int().positive(),
  variation_data: z.record(z.string(), z.any()).optional(),
});

const checkoutPayloadSchema = z.object({
  customer_id: z.string().uuid(),
  items: z.array(cartItemSchema).min(1, 'O carrinho precisa ter ao menos um item.'),
  delivery_method: z.enum(['delivery', 'pickup']),
  delivery_address: z.object({
    street: z.string(),
    number: z.string().optional(),
    complement: z.string().optional(),
    neighborhood: z.string(),
    city: z.string(),
    state: z.string(),
    zip: z.string(),
  }).optional(),
  delivery_fee: z.number().nonnegative(),
  coupon_code: z.string().optional(),
  discount_amount: z.number().nonnegative().optional(),
  payment_method: z.enum(['pix', 'credit_card', 'boleto']),
  card_token: z.string().optional(),
  card_payment_method_id: z.string().optional(),
  scheduled_date: z.string().optional(),
  scheduled_time: z.string().optional(),
});

// ── Cart Actions ──────────────────────────────────────────────────────────────

export async function getOrCreateCartAction(userId: string) {
  const sessionUser = await requireUser();
  if (sessionUser.id !== userId) throw new Error('Você não tem permissão para acessar este carrinho.');

  // Look for existing active cart
  const { data: existing } = await supabaseAdmin
    .from('mktplace_feira_carts')
    .select('*, mktplace_feira_cart_items(*, product:product_id(id,title,price,unit,image_url,producer_id,is_variable,variations))')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing) return { success: true, cart: existing };

  const { data: newCart, error } = await supabaseAdmin
    .from('mktplace_feira_carts')
    .insert({ user_id: userId, status: 'active' })
    .select()
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, cart: { ...newCart, mktplace_feira_cart_items: [] } };
}

export async function addToCartAction(userId: string, item: CartItem) {
  const cartRes = await getOrCreateCartAction(userId);
  if (!cartRes.success) return cartRes;
  const cartId = cartRes.cart.id;

  // Check if item already exists
  const { data: existing } = await supabaseAdmin
    .from('mktplace_feira_cart_items')
    .select('id, quantity')
    .eq('cart_id', cartId)
    .eq('product_id', item.product_id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabaseAdmin
      .from('mktplace_feira_cart_items')
      .update({ quantity: existing.quantity + item.quantity })
      .eq('id', existing.id);
    return { success: !error, error: error?.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_cart_items')
    .insert({
      cart_id: cartId,
      product_id: item.product_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      variation_data: item.variation_data || {},
    });

  return { success: !error, error: error?.message };
}

export async function updateCartItemAction(cartItemId: string, quantity: number) {
  const sessionUser = await requireUser();
  const { data: cartItem } = await supabaseAdmin
    .from('mktplace_feira_cart_items')
    .select('id, cart_id, mktplace_feira_carts!inner(user_id)')
    .eq('id', cartItemId)
    .maybeSingle();
  const ownerId = (cartItem as any)?.mktplace_feira_carts?.user_id;
  if (!cartItem || ownerId !== sessionUser.id) {
    return { success: false, error: 'Você não tem permissão para alterar este item.' };
  }

  if (quantity <= 0) {
    const { error } = await supabaseAdmin
      .from('mktplace_feira_cart_items')
      .delete()
      .eq('id', cartItemId);
    return { success: !error, error: error?.message };
  }
  const { error } = await supabaseAdmin
    .from('mktplace_feira_cart_items')
    .update({ quantity })
    .eq('id', cartItemId);
  return { success: !error, error: error?.message };
}

export async function clearCartAction(userId: string) {
  const sessionUser = await requireUser();
  if (sessionUser.id !== userId) throw new Error('Você não tem permissão para acessar este carrinho.');

  const { error } = await supabaseAdmin
    .from('mktplace_feira_carts')
    .update({ status: 'abandoned' })
    .eq('user_id', userId)
    .eq('status', 'active');
  return { success: !error, error: error?.message };
}

export async function applyCouponAction(couponCode: string, subtotal: number) {
  const { data: coupon, error } = await supabaseAdmin
    .from(getTableName('coupons'))
    .select('*')
    .eq('code', couponCode.toUpperCase())
    .eq('active', true)
    .maybeSingle();

  if (error || !coupon) return { success: false, error: 'Cupom não encontrado ou inativo.' };

  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return { success: false, error: 'Cupom expirado.' };
  }
  if (coupon.max_uses && coupon.uses_count >= coupon.max_uses) {
    return { success: false, error: 'Cupom esgotado.' };
  }
  if (coupon.min_purchase && subtotal < coupon.min_purchase) {
    return { success: false, error: `Pedido mínimo de R$ ${Number(coupon.min_purchase).toFixed(2)} para usar este cupom.` };
  }

  const discount = coupon.discount_type === 'percent'
    ? (subtotal * coupon.value) / 100
    : coupon.value;

  return { success: true, discount: Math.min(discount, subtotal), coupon };
}

// ── Active Gateway ────────────────────────────────────────────────────────────

export async function getActiveGatewayAction() {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_payment_gateways')
    .select('name, display_name, public_key, is_sandbox, pix_key, pix_key_type, pix_merchant_name, pix_merchant_city')
    .eq('is_active', true)
    .in('purpose', ['sales', 'both'])
    .limit(1)
    .maybeSingle();

  return { success: true, gateway: data };
}

// ── Create Order ──────────────────────────────────────────────────────────────

export async function createOrderAction(payload: CheckoutPayload) {
  try {
    const sessionUser = await requireUser();
    const parsed = checkoutPayloadSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Dados do pedido inválidos.');
    }
    payload = parsed.data;
    if (payload.customer_id !== sessionUser.id) {
      throw new Error('Você não tem permissão para criar um pedido em nome de outro cliente.');
    }

    const headersList = await headers();
    const ip = headersList.get('x-forwarded-for') || headersList.get('x-real-ip') || 'unknown';
    const ua = headersList.get('user-agent') || '';

    // Get platform service fee and gateway secret
    const { data: gatewayConfig } = await supabaseAdmin
      .from('mktplace_feira_payment_gateways')
      .select('*')
      .eq('is_active', true)
      .in('purpose', ['sales', 'both'])
      .limit(1)
      .maybeSingle();
    const platformFeePct = gatewayConfig?.platform_fee_pct ?? 10;

    const subtotal = payload.items.reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const discount = payload.discount_amount || 0;
    // Taxa administrativa (service_fee) só é cobrada do cliente na entrega —
    // na retirada na loja não há esse custo de intermediação para repassar.
    const serviceFee = payload.delivery_method === 'delivery'
      ? ((subtotal - discount) * platformFeePct) / 100
      : 0;
    const total = subtotal - discount + payload.delivery_fee + serviceFee;

    // Get customer display_id and email
    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('display_id, email')
      .eq('id', payload.customer_id)
      .maybeSingle();

    // Ninguém compra sem documento fiscal: CPF (pessoa física) ou CNPJ (B2B),
    // necessário para a nota fiscal. O checkout abre um modal antes de chegar
    // aqui; esta checagem garante a regra mesmo se a action for chamada direto.
    const buyerDoc = await getBuyerDocument(payload.customer_id);
    if (!buyerDoc.valid) {
      const label = buyerDoc.kind === 'cnpj' ? 'CNPJ' : 'CPF';
      return {
        success: false,
        code: 'DOCUMENT_REQUIRED' as const,
        error: `Informe um ${label} válido no seu cadastro para finalizar a compra (necessário para a nota fiscal).`,
      };
    }

    // Código curto do pedido: <código do feirante>-<nº da venda em base 36>
    // (ex.: 00A-1F). Um pedido pode ter itens de mais de um feirante da mesma
    // feira; o código segue o do primeiro item. Se a função ainda não existir
    // no banco (migration não rodada), cai no número antigo gerado pelo trigger.
    const codeProducerId = payload.items.find((i) => i.producer_id)?.producer_id ?? null;
    let shortCode = '';
    const { data: codeData, error: codeErr } = await supabaseAdmin.rpc('mktplace_feira_next_sale_code', {
      p_producer: codeProducerId,
    });
    if (codeErr) console.error('[createOrderAction] código curto indisponível, usando ORD-:', codeErr.message);
    else if (typeof codeData === 'string') shortCode = codeData;

    // 1. Create order
    const { data: order, error: orderErr } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .insert({
        order_number: shortCode, // vazio -> o trigger preenche com ORD-AAAAMMDD-NNNN
        customer_id: payload.customer_id,
        customer_display_id: customer?.display_id,
        delivery_method: payload.delivery_method,
        delivery_address: payload.delivery_address || {},
        delivery_fee: payload.delivery_fee,
        subtotal,
        discount_amount: discount,
        coupon_code: payload.coupon_code || null,
        service_fee: serviceFee,
        total_amount: total,
        payment_method: payload.payment_method,
        scheduled_date: payload.scheduled_date || null,
        scheduled_time: payload.scheduled_time || null,
        status: 'aguardando_pagamento',
        ip_address: ip,
        user_agent: ua,
      })
      .select('id, order_number')
      .single();

    if (orderErr) throw new Error(orderErr.message);

    // 2. Insert order items
    const { error: itemsErr } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .insert(
        payload.items.map(i => ({
          order_id: order.id,
          product_id: i.product_id,
          producer_id: i.producer_id || null,
          product_title: i.product_title,
          product_image: i.product_image || null,
          unit_price: i.unit_price,
          price_at_time: i.unit_price,
          quantity: i.quantity,
          total_price: i.unit_price * i.quantity,
          variation_data: i.variation_data || {},
        }))
      );

    if (itemsErr) throw new Error(itemsErr.message);

    // 3. Schedule seller payouts
    const producerMap = new Map<string, number>();
    for (const item of payload.items) {
      if (item.producer_id) {
        producerMap.set(item.producer_id, (producerMap.get(item.producer_id) || 0) + item.unit_price * item.quantity);
      }
    }
    if (producerMap.size > 0) {
      await supabaseAdmin.from('mktplace_feira_seller_payouts').insert(
        [...producerMap.entries()].map(([pid, gross]) => ({
          order_id: order.id,
          producer_id: pid,
          gross_amount: gross,
          platform_fee: (gross * platformFeePct) / 100,
          net_amount: gross - (gross * platformFeePct) / 100,
          status: 'pending',
        }))
      );
    }

    // 4. Process Payment (Mercado Pago)
    let paymentStatus = 'aguardando_pagamento';
    
    if (payload.payment_method === 'credit_card' && payload.card_token && gatewayConfig?.secret_key) {
      const client = new MercadoPagoConfig({ accessToken: gatewayConfig.secret_key });
      const payment = new Payment(client);
      
      try {
        const mpResponse = await payment.create({
          body: {
            transaction_amount: Number(total.toFixed(2)),
            token: payload.card_token,
            description: `Pedido ${order.order_number || 'Feira'}`,
            installments: 1,
            payment_method_id: payload.card_payment_method_id || 'master',
            payer: {
              email: customer?.email || 'cliente@feira.casa',
            },
          }
        });

        const status = mpResponse.status;
        if (status === 'approved') {
          paymentStatus = 'pago';
          // Update order status
          await supabaseAdmin
            .from('mktplace_feira_user_orders')
            .update({ status: 'pago' })
            .eq('id', order.id);
          await recordAccountingTransaction({
            orderNumber: order.order_number,
            customerName: customer?.email ?? 'Cliente',
            amount: total,
          });
        } else if (status === 'rejected') {
          throw new Error('Pagamento recusado pelo Mercado Pago.');
        }

        // Record transaction
        await supabaseAdmin.from('mktplace_feira_payment_transactions').insert({
          order_id: order.id,
          customer_id: payload.customer_id,
          gateway: 'mercadopago',
          gateway_txn_id: mpResponse.id?.toString(),
          gateway_status: status,
          amount: total,
          payment_method: 'credit_card',
          status: status === 'approved' ? 'approved' : status === 'rejected' ? 'refused' : 'pending'
        });

      } catch (mpError: any) {
        // Rollback or mark as failed
        console.error('Mercado Pago Error:', mpError);
        throw new Error(mpError.message || 'Erro ao processar o pagamento com cartão.');
      }
    }

    // 4. Update coupon usage
    // supabase-js não faz incremento atômico via .update() — passar um
    // .rpc(...) (uma Promise) como valor de coluna não soma nada de verdade,
    // só grava o objeto da Promise. Lê o valor atual e regrava.
    if (payload.coupon_code) {
      const { data: couponRow } = await supabaseAdmin
        .from(getTableName('coupons'))
        .select('id, uses_count')
        .eq('code', payload.coupon_code.toUpperCase())
        .maybeSingle();
      if (couponRow) {
        await supabaseAdmin
          .from(getTableName('coupons'))
          .update({ uses_count: (couponRow.uses_count || 0) + 1 })
          .eq('id', couponRow.id);
      }
    }

    // 5. Mark cart as converted
    await supabaseAdmin
      .from('mktplace_feira_carts')
      .update({ status: 'converted' })
      .eq('user_id', payload.customer_id)
      .eq('status', 'active');

    // 6. Log activity
    await supabaseAdmin.from('mktplace_feira_user_activity').insert({
      user_id: payload.customer_id,
      session_id: payload.customer_id,
      display_id: customer?.display_id,
      user_type: 'UC',
      event_type: 'complete_order',
      event_data: { order_id: order.id, order_number: order.order_number, total },
      ip_address: ip,
    });

    // Fire notifications asynchronously — never block the order response
    notifyOrderCreated(order.id).catch(() => {});

    // order_ref é o que o cliente vê (Pix/confirmação): FC- + 12 caracteres
    // derivados do id (src/lib/orderRef.ts). O order_number (feirante-venda,
    // ex.: 001-1) é interno e revela o volume de vendas, então não vai pra tela
    // do cliente. A busca do pedido usa order_id, nunca este código.
    return { success: true, order_id: order.id, order_number: order.order_number, order_ref: orderPublicCode(order.id) };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ── Vendor Orders ─────────────────────────────────────────────────────────────

export interface VendorOrderItem {
  name: string;
  qty: number;
  price: number;
}

export interface VendorOrder {
  dbId: string;
  id: string;
  customer: string;
  phone: string;
  address: string;
  items: VendorOrderItem[];
  // O frete NÃO é exposto ao feirante (é entre o cliente e a empresa de logística).
  // Taxa e repasse vêm de seller_payouts, gravados na criação do pedido.
  platformFee: number | null;
  netAmount: number | null;
  status: string;
  date: string;
  paymentMethod: string;
  tracking_url?: string;
}

export async function getVendorOrdersAction(userId: string): Promise<{ success: boolean; orders?: VendorOrder[]; error?: string }> {
  try {
    // The caller's own session is the only trustworthy source of identity —
    // never the client-supplied `userId` argument.
    const sessionUser = await requireUser();

    // producer_id em mktplace_feira_order_items/products é o próprio id de
    // sessão do Supabase Auth do feirante — mesmo padrão usado em todo o
    // resto do projeto (ex: fetchMyPointsAction em pos_management.ts).
    // mktplace_feira_producers não tem (e nunca teve) uma coluna pra ligar
    // de volta no auth user — o .or('user_id.eq....') antigo sempre errava
    // (coluna inexistente), e como o erro não era checado, isso fazia
    // getVendorOrdersAction devolver "0 pedidos" pra QUALQUER feirante,
    // sempre, silenciosamente.
    const producer = { id: sessionUser.id };

    // 2. All order_items belonging to this producer
    const { data: items, error: itemsErr } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('order_id, product_title, quantity, unit_price, created_at')
      .eq('producer_id', producer.id)
      .order('created_at', { ascending: false });

    if (itemsErr) throw new Error(itemsErr.message);
    if (!items || items.length === 0) return { success: true, orders: [] };

    const orderIds = [...new Set(items.map(i => i.order_id))];

    // 3. Fetch the parent orders
    const { data: orderRows, error: ordersErr } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, status, created_at, delivery_address, customer_id, payment_method, tracking_url')
      .in('id', orderIds)
      .order('created_at', { ascending: false });

    if (ordersErr) throw new Error(ordersErr.message);

    // Repasse deste feirante em cada pedido (só itens dele; sem frete).
    const { data: payoutRows, error: payoutErr } = await supabaseAdmin
      .from('mktplace_feira_seller_payouts')
      .select('order_id, platform_fee, net_amount')
      .eq('producer_id', producer.id)
      .in('order_id', orderIds);
    if (payoutErr) throw new Error(payoutErr.message);
    const payoutByOrder = new Map((payoutRows || []).map((p: any) => [p.order_id, p]));

    // 4. Fetch customer names & phones from userb2c
    const customerIds = [...new Set((orderRows || []).map(o => o.customer_id).filter(Boolean))];
    const { data: customers } = customerIds.length > 0
      ? await supabaseAdmin
          .from('mktplace_feira_userb2c')
          .select('id, full_name, phone')
          .in('id', customerIds)
      : { data: [] };

    const customerMap = (customers || []).reduce<Record<string, { full_name: string; phone: string }>>(
      (acc, c) => ({ ...acc, [c.id]: c }),
      {}
    );

    // 5. Group order_items back to orders
    const itemsByOrder = items.reduce<Record<string, VendorOrderItem[]>>((acc, item) => {
      if (!acc[item.order_id]) acc[item.order_id] = [];
      acc[item.order_id].push({ name: item.product_title || 'Produto', qty: item.quantity, price: item.unit_price });
      return acc;
    }, {});

    const orders: VendorOrder[] = (orderRows || []).map(o => {
      const addr = o.delivery_address as Record<string, string> | null;
      const addressStr = addr?.street
        ? `${addr.street}, ${addr.number || 's/n'} – ${addr.neighborhood || ''}, ${addr.city || ''}`
        : 'Retirada no Local';

      const customer = customerMap[o.customer_id];
      const createdAt = new Date(o.created_at);
      const now = new Date();
      const isToday = createdAt.toDateString() === now.toDateString();
      const time = createdAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const date = isToday ? `Hoje, ${time}` : `${createdAt.toLocaleDateString('pt-BR')} ${time}`;

      return {
        dbId: o.id,
        id: o.order_number || `#${o.id.slice(0, 6)}`,
        customer: customer?.full_name || 'Cliente',
        phone: customer?.phone || '',
        address: addressStr,
        items: itemsByOrder[o.id] || [],
        platformFee: payoutByOrder.get(o.id) ? Number(payoutByOrder.get(o.id).platform_fee) : null,
        netAmount: payoutByOrder.get(o.id) ? Number(payoutByOrder.get(o.id).net_amount) : null,
        status: o.status || 'aguardando_pagamento',
        date,
        paymentMethod: o.payment_method || 'pix',
        tracking_url: o.tracking_url,
      };
    });

    return { success: true, orders };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ── Update Vendor Order Status ─────────────────────────────────────────────────

export async function updateOrderStatusAction(orderId: string, newStatus: string, _requestingUserId?: string, trackingUrl?: string) {
  // The identity check always uses the caller's real session — the
  // `_requestingUserId` parameter is kept only for call-site compatibility
  // and is never trusted.
  const sessionUser = await requireUser();

  if (!(await isAdminUser(sessionUser))) {
    // producer_id em order_items é o próprio id de sessão do feirante — ver
    // nota em getVendorOrdersAction. O .or('user_id.eq....') antigo errava
    // sempre (coluna inexistente), fazendo qualquer feirante tomar "Vendedor
    // não encontrado" ao tentar mudar o status de um pedido seu de verdade.
    const { count } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId)
      .eq('producer_id', sessionUser.id);

    if (!count || count === 0) return { success: false, error: 'Sem permissão para este pedido' };
  }

  const updateData: any = { status: newStatus, updated_at: new Date().toISOString() };
  if (trackingUrl !== undefined) {
    updateData.tracking_url = trackingUrl;
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .update(updateData)
    .eq('id', orderId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ── Purchase History ──────────────────────────────────────────────────────────

export async function getPurchaseHistoryAction(customerId: string) {
  const sessionUser = await requireUser();
  if (sessionUser.id !== customerId && !(await isAdminUser(sessionUser))) {
    return { success: false, error: 'Você não tem permissão para ver este histórico.' };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select(`
      id, order_number, status, payment_method, payment_gateway, tracking_url,
      total_amount, delivery_method, scheduled_date, created_at, paid_at,
      mktplace_feira_order_items(product_title, product_image, quantity, unit_price, total_price)
    `)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) return { success: false, error: error.message };
  return { success: true, orders: data || [] };
}

// ── Log User Activity ─────────────────────────────────────────────────────────

export async function logUserActivityAction(payload: {
  user_id?: string;
  session_id: string;
  display_id?: string;
  user_type?: string;
  event_type: string;
  event_data?: Record<string, any>;
  page_url?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
}) {
  const headersList = await headers();
  const ip = headersList.get('x-forwarded-for') || 'unknown';
  const ua = headersList.get('user-agent') || '';

  await supabaseAdmin.from('mktplace_feira_user_activity').insert({
    ...payload,
    ip_address: ip,
    user_agent: ua,
  });

  return { success: true };
}

// ── Record Consent ────────────────────────────────────────────────────────────

export async function recordConsentAction(payload: {
  user_id: string;
  user_type: 'UC' | 'US' | 'UR';
  display_id?: string;
  consent_type: 'terms' | 'privacy' | 'marketing' | 'whatsapp' | 'analytics';
  action: 'accepted' | 'revoked';
  version?: string;
  source?: string;
}) {
  const headersList = await headers();
  const ip = headersList.get('x-forwarded-for') || 'unknown';
  const ua = headersList.get('user-agent') || '';

  await supabaseAdmin.from('mktplace_feira_consent_log').insert({
    ...payload,
    ip_address: ip,
    user_agent: ua,
  });

  // Also update the user table
  const now = new Date().toISOString();
  const table = payload.user_type === 'UC' ? 'mktplace_feira_userb2c' : 'mktplace_feira_partners';
  const updateData: Record<string, any> = {};

  if (payload.consent_type === 'terms') {
    updateData.terms_accepted = payload.action === 'accepted';
    if (payload.action === 'accepted') { updateData.terms_accepted_at = now; updateData.terms_version = payload.version; }
  } else if (payload.consent_type === 'privacy') {
    updateData.privacy_accepted = payload.action === 'accepted';
    if (payload.action === 'accepted') { updateData.privacy_accepted_at = now; updateData.privacy_version = payload.version; }
  } else if (payload.consent_type === 'marketing') {
    updateData.marketing_consent = payload.action === 'accepted';
    if (payload.action === 'accepted') updateData.marketing_consent_at = now;
    if (payload.action === 'revoked') updateData.marketing_consent_revoked_at = now;
  } else if (payload.consent_type === 'whatsapp') {
    updateData.whatsapp_consent = payload.action === 'accepted';
    if (payload.action === 'accepted') updateData.whatsapp_consent_at = now;
  }

  await supabaseAdmin.from(table).update(updateData).eq('id', payload.user_id);

  return { success: true };
}
