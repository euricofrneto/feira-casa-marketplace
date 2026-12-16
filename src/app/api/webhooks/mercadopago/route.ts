import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getMPPayment } from '@/lib/mercadopago';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchCredential } from '@/lib/database';
import { notifyOrderConfirmed, notifyOrderProcessing } from '@/lib/notify';

// Verify MP webhook signature if a secret is configured.
// Spec: https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks
async function verifyMPSignature(req: NextRequest, rawBody: string): Promise<boolean> {
  const secret = await fetchCredential('mercadopago_webhook_secret');
  if (!secret) {
    // Without a configured secret we cannot verify the sender. Failing open
    // would let anyone forge a "payment approved" callback and mark orders
    // as paid for free, so in production we fail closed instead.
    if (process.env.NODE_ENV === 'production') {
      console.error('[Webhook MP] mercadopago_webhook_secret não configurado — rejeitando webhook em produção.');
      return false;
    }
    console.warn('[Webhook MP] mercadopago_webhook_secret não configurado — aceitando sem verificação (apenas fora de produção).');
    return true;
  }

  const xSig = req.headers.get('x-signature') ?? '';
  const xReqId = req.headers.get('x-request-id') ?? '';
  const dataId = new URL(req.url).searchParams.get('data.id') ?? '';

  // xSig format: "ts=<timestamp>,v1=<hash>"
  const tsMatch = xSig.match(/ts=(\d+)/);
  const v1Match = xSig.match(/v1=([a-f0-9]+)/);
  if (!tsMatch || !v1Match) return false;

  const ts = tsMatch[1];
  const receivedSig = v1Match[1];

  // Signed manifest as per MP spec
  const manifest = `id=${dataId}&request-id=${xReqId}&ts=${ts}`;
  const expected = createHmac('sha256', secret).update(manifest).digest('hex');

  try {
    return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(receivedSig, 'hex'));
  } catch {
    return false;
  }
}

// POST /api/webhooks/mercadopago
// Receives Mercado Pago payment notifications and updates order status.
// MP sends: { action, type, data: { id } }
export async function POST(req: NextRequest) {
  let body: { action?: string; type?: string; data?: { id: string | number } };
  let rawBody: string;

  try {
    rawBody = await req.text();
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  if (!(await verifyMPSignature(req, rawBody))) {
    console.warn('[Webhook MP] Assinatura inválida rejeitada');
    return NextResponse.json({ error: 'Assinatura inválida' }, { status: 401 });
  }

  // MP also sends test pings — ignore non-payment notifications
  if (body.type !== 'payment' || !body.data?.id) {
    return NextResponse.json({ ok: true });
  }

  const mpPaymentId = String(body.data.id);

  try {
    const mp = await getMPPayment();
    const payment = await mp.get({ id: mpPaymentId });

    // external_reference holds our internal order_id
    const orderId = payment.external_reference;
    if (!orderId) {
      return NextResponse.json({ error: 'external_reference ausente' }, { status: 400 });
    }

    const mpStatus = payment.status; // 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded'

    const statusMap: Record<string, string> = {
      approved: 'pago',
      rejected: 'cancelado',
      cancelled: 'cancelado',
      refunded: 'cancelado',
    };

    const newStatus = statusMap[mpStatus ?? ''];
    if (!newStatus) {
      // Still pending — nothing to update yet
      return NextResponse.json({ ok: true });
    }

    const updateData: Record<string, unknown> = { status: newStatus };
    if (newStatus === 'pago') {
      updateData.paid_at = new Date().toISOString();
    }

    // Fetch delivery_method to decide auto-advance logic for pickup orders
    const { data: orderRow } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('delivery_method')
      .eq('id', orderId)
      .maybeSingle();

    const isPickup = ['retirada', 'pickup'].includes((orderRow?.delivery_method ?? '').toLowerCase());

    // For pickup orders paid at the fair: skip delivery steps, go straight to entregue
    if (newStatus === 'pago' && isPickup) {
      updateData.status = 'entregue';
    }

    const { error } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update(updateData)
      .eq('id', orderId);

    if (error) {
      console.error('[Webhook MP] Erro ao atualizar pedido:', error.message);
      return NextResponse.json({ error: 'Erro interno ao processar pedido' }, { status: 500 });
    }

    const finalStatus = updateData.status as string;

    // Notify customer + vendor when payment is confirmed
    if (finalStatus === 'pago' || finalStatus === 'entregue') {
      notifyOrderConfirmed(orderId).catch(() => {});
    }

    // For delivery orders: auto-advance pago → confirmado after 1 minute, then notify vendors.
    // The .eq('status', 'pago') guard is idempotent — skips if manually advanced first.
    if (finalStatus === 'pago' && !isPickup) {
      setTimeout(async () => {
        try {
          const { error: advanceError } = await supabaseAdmin
            .from('mktplace_feira_user_orders')
            .update({ status: 'confirmado' })
            .eq('id', orderId)
            .eq('status', 'pago');

          if (!advanceError) {
            notifyOrderProcessing(orderId).catch(() => {});
          }
        } catch {
          // Fire-and-forget — never surface to MP
        }
      }, 60_000);
    }

    return NextResponse.json({ ok: true, status: newStatus });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    console.error('[Webhook MP]', msg);
    // Return 200 so MP doesn't keep retrying on transient errors
    return NextResponse.json({ ok: false, error: msg });
  }
}
