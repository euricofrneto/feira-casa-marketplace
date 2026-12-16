import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser, isAdminUser } from '@/lib/auth';
import { orderPublicCode } from '@/lib/orderRef';

// GET /api/payment/status?order_id=<uuid>
// Used by the Pix waiting page to poll for payment confirmation.
// Returns: { status: 'aguardando_pagamento' | 'pago' | 'confirmado' | 'cancelado', order_number }
export async function GET(req: NextRequest) {
  const orderId = req.nextUrl.searchParams.get('order_id');
  if (!orderId) {
    return NextResponse.json({ error: 'order_id obrigatório' }, { status: 400 });
  }

  const sessionUser = await requireUser().catch(() => null);
  if (!sessionUser) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_user_orders')
    .select('status, order_number, paid_at, customer_id')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 });
  }

  if (data.customer_id !== sessionUser.id && !(await isAdminUser(sessionUser))) {
    return NextResponse.json({ error: 'Sem permissão para este pedido' }, { status: 403 });
  }

  return NextResponse.json({
    status: data.status,
    order_number: data.order_number,
    public_code: orderPublicCode(orderId),
    paid_at: data.paid_at,
  });
}
