'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser } from '@/lib/auth';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import QRCode from 'qrcode';

export interface PdvItem {
  product_id: string;
  product_title: string;
  product_image?: string;
  unit_price: number;
  quantity: number;
  variation_data?: Record<string, any>;
}

export async function fetchPdvProductsAction(posId: string) {
  const user = await requireUser();

  const { data: pos } = await supabaseAdmin
    .from('mktplace_feira_pos')
    .select('id, name')
    .eq('id', posId)
    .eq('producer_id', user.id)
    .maybeSingle();

  if (!pos) return { success: false as const, error: 'Ponto de venda não encontrado.' };

  // Busca todos os produtos ativos do feirante, independente do pos_id.
  // Produtos cadastrados em "Meus Produtos" aparecem automaticamente em todos os pontos de venda.
  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_products')
    .select('id, title, price, unit, image_url, stock, is_active, is_variable, variations, low_stock_threshold')
    .eq('producer_id', user.id)
    .eq('is_active', true)
    .order('title');

  if (error) return { success: false as const, error: error.message };

  // Filtra produtos ocultos para este POS específico
  const { data: hidden } = await supabaseAdmin
    .from('mktplace_feira_pos_hidden_products')
    .select('product_id')
    .eq('pos_id', posId);

  const hiddenSet = new Set((hidden ?? []).map(r => r.product_id));
  const products = (data ?? []).filter(p => !hiddenSet.has(p.id));

  return { success: true as const, posName: pos.name, data: products };
}

async function deductStockForOrder(orderId: string) {
  const { data: items } = await supabaseAdmin
    .from('mktplace_feira_order_items')
    .select('product_id, quantity')
    .eq('order_id', orderId);

  if (!items?.length) return;

  for (const item of items) {
    const { data: product } = await supabaseAdmin
      .from('mktplace_feira_products')
      .select('stock')
      .eq('id', item.product_id)
      .maybeSingle();

    if (product !== null) {
      const newStock = Math.max(0, (product.stock ?? 0) - item.quantity);
      await supabaseAdmin
        .from('mktplace_feira_products')
        .update({ stock: newStock })
        .eq('id', item.product_id);
    }
  }
}

export async function createPdvOrderAction(payload: {
  posId: string;
  items: PdvItem[];
  paymentMethod: 'pix' | 'link' | 'cartao' | 'dinheiro';
  walkInCustomer?: string;
}) {
  const user = await requireUser();
  const { posId, items, paymentMethod, walkInCustomer } = payload;

  if (!items.length) return { success: false as const, error: 'Adicione pelo menos um produto.' };

  const { data: pos } = await supabaseAdmin
    .from('mktplace_feira_pos')
    .select('id, name')
    .eq('id', posId)
    .eq('producer_id', user.id)
    .maybeSingle();

  if (!pos) return { success: false as const, error: 'Ponto de venda não encontrado.' };

  const subtotal = items.reduce((s, i) => s + i.unit_price * i.quantity, 0);

  const { data: gatewayConfig } = await supabaseAdmin
    .from('mktplace_feira_payment_gateways')
    .select('secret_key, platform_fee_pct, is_sandbox')
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  const platformFeePct = gatewayConfig?.platform_fee_pct ?? 10;

  const { data: order, error: orderErr } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .insert({
      sale_type: 'presencial',
      pos_id: posId,
      walk_in_customer: walkInCustomer || null,
      customer_id: user.id,
      delivery_method: 'pickup',
      delivery_fee: 0,
      subtotal,
      discount_amount: 0,
      service_fee: 0,
      total_amount: subtotal,
      payment_method: paymentMethod,
      status: paymentMethod === 'dinheiro' ? 'pago' : 'aguardando_pagamento',
    })
    .select('id, order_number')
    .single();

  if (orderErr) return { success: false as const, error: orderErr.message };

  await supabaseAdmin.from('mktplace_feira_order_items').insert(
    items.map(i => ({
      order_id: order.id,
      product_id: i.product_id,
      producer_id: user.id,
      product_title: i.product_title,
      product_image: i.product_image || null,
      unit_price: i.unit_price,
      price_at_time: i.unit_price,
      quantity: i.quantity,
      total_price: i.unit_price * i.quantity,
      variation_data: i.variation_data || {},
    }))
  );

  // Deduct stock immediately for cash sales
  if (paymentMethod === 'dinheiro') {
    await deductStockForOrder(order.id);
  }

  // Seller payout entry
  await supabaseAdmin.from('mktplace_feira_seller_payouts').insert({
    order_id: order.id,
    producer_id: user.id,
    gross_amount: subtotal,
    platform_fee: (subtotal * platformFeePct) / 100,
    net_amount: subtotal - (subtotal * platformFeePct) / 100,
    status: paymentMethod === 'dinheiro' ? 'pending' : 'pending',
  });

  let qrCode: string | null = null;
  let qrBase64: string | null = null;
  let paymentLink: string | null = null;

  if (paymentMethod === 'pix' && gatewayConfig?.secret_key) {
    try {
      const client = new MercadoPagoConfig({ accessToken: gatewayConfig.secret_key });
      const mp = new Payment(client);

      const mpRes = await mp.create({
        body: {
          transaction_amount: Number(subtotal.toFixed(2)),
          description: `${pos.name} — ${order.order_number || order.id.substring(0, 8)}`,
          payment_method_id: 'pix',
          payer: {
            email: 'vendapresencial@feira.casa',
            first_name: walkInCustomer?.split(' ')[0] || 'Cliente',
            last_name: walkInCustomer?.split(' ').slice(1).join(' ') || 'Feira',
          },
        },
      });

      qrCode = (mpRes as any).point_of_interaction?.transaction_data?.qr_code ?? null;
      qrBase64 = (mpRes as any).point_of_interaction?.transaction_data?.qr_code_base64 ?? null;

      await supabaseAdmin
        .from('mktplace_feira_user_orders')
        .update({ payment_qr_code: qrCode, payment_qr_base64: qrBase64 })
        .eq('id', order.id);

      await supabaseAdmin.from('mktplace_feira_payment_transactions').insert({
        order_id: order.id,
        customer_id: user.id,
        gateway: 'mercadopago',
        gateway_txn_id: mpRes.id?.toString(),
        gateway_status: 'pending',
        amount: subtotal,
        payment_method: 'pix',
        status: 'pending',
      });
    } catch (err: any) {
      console.error('[pdv] MP PIX error:', err?.message);
    }
  }

  if ((paymentMethod === 'link' || paymentMethod === 'cartao') && gatewayConfig?.secret_key) {
    try {
      const client = new MercadoPagoConfig({ accessToken: gatewayConfig.secret_key });
      const pref = new Preference(client);

      const prefBody: any = {
        items: items.map(i => ({
          id: i.product_id,
          title: i.product_title,
          quantity: i.quantity,
          unit_price: i.unit_price,
          currency_id: 'BRL',
        })),
        external_reference: order.id,
        statement_descriptor: pos.name.substring(0, 22),
      };

      // For card-only flow, exclude Pix to guide customer to card payment
      if (paymentMethod === 'cartao') {
        prefBody.payment_methods = {
          excluded_payment_types: [{ id: 'ticket' }],
        };
      }

      const prefRes = await pref.create({ body: prefBody });
      paymentLink = (prefRes as any).init_point ?? null;

      await supabaseAdmin
        .from('mktplace_feira_user_orders')
        .update({ payment_link: paymentLink })
        .eq('id', order.id);

      // For card method, also generate a QR code from the payment link
      if (paymentMethod === 'cartao' && paymentLink) {
        qrBase64 = await QRCode.toDataURL(paymentLink, {
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 400,
          color: { dark: '#1b1c19', light: '#ffffff' },
        });
      }
    } catch (err: any) {
      console.error('[pdv] MP Preference error:', err?.message);
    }
  }

  return {
    success: true as const,
    orderId: order.id,
    orderNumber: order.order_number,
    qrCode,
    qrBase64,
    paymentLink,
  };
}

export async function confirmPdvPaymentAction(orderId: string) {
  const user = await requireUser();

  const { data: order } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('id, status, sale_type, customer_id')
    .eq('id', orderId)
    .maybeSingle();

  if (!order || order.sale_type !== 'presencial' || order.customer_id !== user.id) {
    return { success: false as const, error: 'Pedido não encontrado.' };
  }

  if (order.status === 'pago') {
    return { success: true as const };
  }

  await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .update({ status: 'pago' })
    .eq('id', orderId);

  await deductStockForOrder(orderId);

  return { success: true as const };
}

export async function cancelPdvOrderAction(orderId: string) {
  const user = await requireUser();

  const { data: order } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('id, status, sale_type, customer_id')
    .eq('id', orderId)
    .maybeSingle();

  if (!order || order.sale_type !== 'presencial' || order.customer_id !== user.id) {
    return { success: false as const, error: 'Pedido não encontrado.' };
  }

  if (order.status === 'pago') {
    return { success: false as const, error: 'Pedido pago não pode ser cancelado aqui.' };
  }

  await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .update({ status: 'cancelado' })
    .eq('id', orderId);

  return { success: true as const };
}

export async function togglePosProductHiddenAction(posId: string, productId: string, hide: boolean) {
  const user = await requireUser();

  const { data: pos } = await supabaseAdmin
    .from('mktplace_feira_pos')
    .select('id')
    .eq('id', posId)
    .eq('producer_id', user.id)
    .maybeSingle();

  if (!pos) return { success: false as const, error: 'POS não encontrado.' };

  if (hide) {
    await supabaseAdmin
      .from('mktplace_feira_pos_hidden_products')
      .upsert({ pos_id: posId, product_id: productId });
  } else {
    await supabaseAdmin
      .from('mktplace_feira_pos_hidden_products')
      .delete()
      .eq('pos_id', posId)
      .eq('product_id', productId);
  }

  return { success: true as const };
}

export async function fetchRecentPdvOrdersAction(posId: string, limit = 20) {
  const user = await requireUser();

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select(`
      id, order_number, status, total_amount, payment_method, walk_in_customer, created_at,
      mktplace_feira_order_items ( product_title, quantity, unit_price )
    `)
    .eq('sale_type', 'presencial')
    .eq('pos_id', posId)
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return { success: false as const, error: error.message };
  return { success: true as const, data: data ?? [] };
}
