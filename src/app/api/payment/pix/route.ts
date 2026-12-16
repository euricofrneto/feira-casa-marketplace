import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { getMPPayment } from '@/lib/mercadopago';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchCredential } from '@/lib/database';
import { requireUser, isAdminUser } from '@/lib/auth';

// POST /api/payment/pix
// Body: { order_id: string, customer_email: string, description?: string }
// Returns: { qr_code, qr_code_base64, mp_payment_id, expires_at }
export async function POST(req: NextRequest) {
  let body: { order_id: string; customer_email: string; description?: string };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const { order_id, customer_email, description } = body;
  if (!order_id || !customer_email) {
    return NextResponse.json({ error: 'order_id e customer_email são obrigatórios' }, { status: 400 });
  }

  const sessionUser = await requireUser().catch(() => null);
  if (!sessionUser) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  // Fetch order — total_amount comes from DB, never from the client
  const { data: order, error: orderErr } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('id, status, mp_payment_id, total_amount, customer_id')
    .eq('id', order_id)
    .maybeSingle();

  if (orderErr) {
    console.error('[POST /api/payment/pix] erro ao buscar pedido', order_id, orderErr.message);
    return NextResponse.json({ error: `Erro ao buscar pedido: ${orderErr.message}` }, { status: 500 });
  }
  if (!order) {
    return NextResponse.json({ error: `Pedido não encontrado (id=${order_id})` }, { status: 404 });
  }

  if (order.customer_id !== sessionUser.id && !(await isAdminUser(sessionUser))) {
    return NextResponse.json({ error: 'Sem permissão para este pedido' }, { status: 403 });
  }

  // Idempotency: if a payment was already created for this order, return it
  if (order.mp_payment_id) {
    try {
      const mp = await getMPPayment();
      const existing = await mp.get({ id: order.mp_payment_id });
      if (existing.status === 'pending') {
        const txData = existing.point_of_interaction?.transaction_data;
        return NextResponse.json({
          qr_code: txData?.qr_code,
          qr_code_base64: txData?.qr_code_base64,
          mp_payment_id: String(existing.id),
          expires_at: existing.date_of_expiration,
        });
      }
    } catch {
      // Payment may have expired — fall through to create a new one
    }
  }

  // O Mercado Pago rejeita notification_url que não seja uma URL pública de
  // verdade (código 4020, "notificaction_url attribute must be url valid")
  // — localhost nunca é alcançável pelos servidores deles, e sem nenhuma
  // notification_url a conta rejeita com um erro genérico e inútil
  // ("fill and validate error list: not_found"), então omitir não é opção.
  // Sem app_url configurado (Admin → Configurações → Credenciais) nem
  // NEXT_PUBLIC_APP_URL, cai no domínio real de produção (ver DEPLOY.md) —
  // nunca em localhost, que é sempre inválido pra esse campo. Em dev local
  // isso só significa que o webhook não chega até você (a confirmação do
  // pagamento continua funcionando via polling em /api/payment/status).
  const appUrl = (await fetchCredential('app_url')) || process.env.NEXT_PUBLIC_APP_URL || 'https://feiracasa.net';

  try {
    const mp = await getMPPayment();
    const result = await mp.create({
      body: {
        transaction_amount: Number((order.total_amount as number).toFixed(2)),
        description: description ?? 'Pedido Feira.Casa',
        payment_method_id: 'pix',
        payer: { email: customer_email },
        external_reference: order_id,
        notification_url: `${appUrl}/api/webhooks/mercadopago`,
      },
    });

    const txData = result.point_of_interaction?.transaction_data;
    const mpPaymentId = String(result.id);
    const expiresAt = result.date_of_expiration ?? null;

    // Persist payment id and expiration in the order
    await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update({ mp_payment_id: mpPaymentId, mp_expires_at: expiresAt })
      .eq('id', order_id);

    return NextResponse.json({
      qr_code: txData?.qr_code,
      qr_code_base64: txData?.qr_code_base64,
      mp_payment_id: mpPaymentId,
      expires_at: expiresAt,
    });
  } catch (err: any) {
    // O SDK do Mercado Pago não lança Error simples — o detalhe real vem em
    // err.cause (array) ou err.message (mesmo padrão já usado em
    // testMercadoPagoTransactionAction, src/actions/admin_gateways.ts).
    // Devolve o objeto cru pro front também — pra não depender de olhar o
    // terminal do servidor pra ver o detalhe completo do Mercado Pago.
    const msg = err?.cause?.[0]?.description || err?.message || 'Erro ao criar pagamento Pix';
    const raw = JSON.stringify(err?.cause ?? { message: err?.message, status: err?.status }, null, 2);
    console.error('[POST /api/payment/pix]', raw);
    return NextResponse.json({ error: msg, raw }, { status: 500 });
  }
}
