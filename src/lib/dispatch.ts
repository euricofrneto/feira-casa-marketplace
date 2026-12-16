import 'server-only';
import { fetchCredential } from './database';
import { supabaseAdmin } from './supabaseAdmin';

// Called when order status becomes 'pronto'.
// Calls the configured dispatch webhook (delivery company API or n8n).
export async function dispatchMotoboy(orderId: string): Promise<void> {
  try {
    const webhookUrl = await fetchCredential('dispatch_webhook_url');
    if (!webhookUrl) {
      console.warn('[Dispatch] dispatch_webhook_url não configurado — despacho ignorado');
      return;
    }

    const { data: order } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select(`
        id, order_number, total_amount, delivery_method, delivery_address,
        scheduled_date, scheduled_time, customer_id,
        mktplace_feira_order_items (product_title, quantity, unit_price)
      `)
      .eq('id', orderId)
      .maybeSingle();

    if (!order) return;

    const { data: customer } = await supabaseAdmin
      .from('mktplace_feira_userb2c')
      .select('full_name, phone, email')
      .eq('id', order.customer_id)
      .maybeSingle();

    const { data: seals } = await supabaseAdmin
      .from('mktplace_feira_order_seals')
      .select('seal_code')
      .eq('order_id', orderId);

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'order_ready_for_dispatch',
        order_id: order.id,
        order_number: order.order_number,
        total_amount: order.total_amount,
        delivery_method: order.delivery_method,
        delivery_address: order.delivery_address,
        scheduled_date: order.scheduled_date,
        scheduled_time: order.scheduled_time,
        customer: { name: customer?.full_name, phone: customer?.phone, email: customer?.email },
        seal_codes: (seals ?? []).map((s: any) => s.seal_code),
        items: (order as any).mktplace_feira_order_items ?? [],
      }),
    });
  } catch (err) {
    console.error('[Dispatch] Erro ao acionar motoboy:', err);
  }
}
