import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

function mapExternalStatusToInternal(rawEventOrStatus: string): 'saiu_para_entrega' | 'entregue' | 'cancelado' | 'preparando' | null {
  const s = (rawEventOrStatus || '').toLowerCase().trim();
  if (!s) return null;

  if (
    [
      'picked_up', 'pickup', 'collected', 'coletado', 'in_transit',
      'out_for_delivery', 'em_rota', 'saiu_para_entrega', 'dispatched',
      'a_caminho', 'on_the_way', 'driver_at_Dropoff', 'delivering',
    ].some(k => s.includes(k))
  ) {
    return 'saiu_para_entrega';
  }

  if (
    [
      'delivered', 'completed', 'entregue', 'finalizado', 'finished',
      'concluido', 'concluído', 'success',
    ].some(k => s.includes(k))
  ) {
    return 'entregue';
  }

  if (
    [
      'canceled', 'cancelled', 'cancelado', 'failed', 'returned', 'rejected',
    ].some(k => s.includes(k))
  ) {
    return 'cancelado';
  }

  if (['accepted', 'assigned', 'aceito', 'preparando'].some(k => s.includes(k))) {
    return 'preparando';
  }

  return null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform } = await context.params;
    const platformId = (platform || 'custom').toLowerCase().trim();

    // 1. Verificar token/secret se configurado em mktplace_feira_admin_settings
    const settingKey = `logistics_callback_token_${platformId}`;
    const { data: tokenRow } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', settingKey)
      .maybeSingle();

    const expectedToken = typeof tokenRow?.value === 'string' ? tokenRow.value.trim() : '';
    const authHeader =
      request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
      request.headers.get('x-webhook-secret')?.trim() ||
      request.headers.get('x-callback-token')?.trim() ||
      request.nextUrl.searchParams.get('token')?.trim() ||
      '';

    if (expectedToken && authHeader && authHeader !== expectedToken) {
      return NextResponse.json({ success: false, error: 'Token de webhook inválido.' }, { status: 401 });
    }

    const payload = await request.json().catch(() => ({}));

    // 2. Extrair identificadores do pedido e evento/status
    const rawStatus =
      payload.status ||
      payload.event ||
      payload.state ||
      payload.delivery_status ||
      payload.order_status ||
      payload.data?.status ||
      '';

    const externalId = String(
      payload.tracking_id ||
      payload.delivery_id ||
      payload.pedidoID ||
      payload.id ||
      payload.data?.id ||
      ''
    ).trim();

    const orderRef = String(
      payload.order_id ||
      payload.orderId ||
      payload.ref ||
      payload.reference_id ||
      payload.external_id ||
      payload.order_number ||
      payload.data?.order_id ||
      ''
    ).trim();

    const mappedStatus = mapExternalStatusToInternal(String(rawStatus));
    if (!mappedStatus) {
      return NextResponse.json({
        success: true,
        ignored: true,
        reason: `Evento/status '${rawStatus}' não requer transição de estado.`,
      });
    }

    // 3. Localizar pedido por id, order_number ou tracking_url
    let order: any = null;

    if (orderRef) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderRef);
      if (isUuid) {
        const { data } = await supabaseAdmin
          .from('mktplace_feira_user_orders')
          .select('id, user_id, order_number, status, tracking_url')
          .eq('id', orderRef)
          .maybeSingle();
        order = data;
      }
      if (!order) {
        const { data } = await supabaseAdmin
          .from('mktplace_feira_user_orders')
          .select('id, user_id, order_number, status, tracking_url')
          .eq('order_number', orderRef)
          .maybeSingle();
        order = data;
      }
    }

    if (!order && externalId) {
      const { data } = await supabaseAdmin
        .from('mktplace_feira_user_orders')
        .select('id, user_id, order_number, status, tracking_url')
        .eq('tracking_url', externalId)
        .maybeSingle();
      order = data;
    }

    if (!order) {
      return NextResponse.json(
        {
          success: false,
          error: 'Pedido não encontrado para os identificadores informados.',
          platform: platformId,
          orderRef,
          externalId,
        },
        { status: 404 }
      );
    }

    // 4. Atualizar status do pedido
    const updatePayload: Record<string, any> = {
      status: mappedStatus,
      updated_at: new Date().toISOString(),
    };
    if (payload.tracking_url || (externalId && !order.tracking_url)) {
      updatePayload.tracking_url = payload.tracking_url || externalId;
    }

    const { error: updErr } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update(updatePayload)
      .eq('id', order.id);

    if (updErr) throw new Error(updErr.message);

    // 5. Sincronizar parada da rota (se existir em mktplace_feira_logistics_route_stops)
    await supabaseAdmin
      .from('mktplace_feira_logistics_route_stops')
      .update({
        status: mappedStatus === 'entregue' ? 'concluida' : mappedStatus === 'saiu_para_entrega' ? 'em_rota' : 'pendente',
        ...(mappedStatus === 'entregue' ? { completed_at: new Date().toISOString() } : {}),
      })
      .eq('order_id', order.id);

    // 6. Notificar comprador em tempo real
    if (order.user_id) {
      const titleMap: Record<string, string> = {
        saiu_para_entrega: 'Pedido saiu para entrega! 🛵',
        entregue: 'Pedido entregue! ✅',
        cancelado: 'Atualização na entrega do pedido',
        preparando: 'Entregador alocado para seu pedido',
      };
      const msgMap: Record<string, string> = {
        saiu_para_entrega: `Seu pedido ${order.order_number || ''} foi coletado pela parceira logística (${platformId.toUpperCase()}) e está a caminho.`,
        entregue: `Seu pedido ${order.order_number || ''} foi marcado como entregue. Bom apetite!`,
        cancelado: `A entrega do pedido ${order.order_number || ''} sofreu um cancelamento na transportadora.`,
        preparando: `Um entregador parceiro (${platformId.toUpperCase()}) aceitou a coleta do seu pedido ${order.order_number || ''}.`,
      };
      await supabaseAdmin.from('mktplace_feira_notifications').insert({
        user_id: order.user_id,
        title: titleMap[mappedStatus] || 'Atualização do Pedido',
        message: msgMap[mappedStatus] || `Novo status: ${mappedStatus}`,
        type: 'order_status',
        link: `/account/orders`,
      });
    }

    // 7. Registrar log de auditoria
    await supabaseAdmin.from('mktplace_feira_audit_logs').insert({
      action: `WEBHOOK_LOGISTICS_${mappedStatus.toUpperCase()}`,
      module: 'Logística',
      details: {
        platform: platformId,
        order_id: order.id,
        order_number: order.order_number,
        previous_status: order.status,
        new_status: mappedStatus,
        raw_status: rawStatus,
      },
    });

    return NextResponse.json({
      success: true,
      platform: platformId,
      orderId: order.id,
      orderNumber: order.order_number,
      newStatus: mappedStatus,
    });
  } catch (error: any) {
    console.error('[Webhook Logistics] Erro:', error.message);
    return NextResponse.json({ success: false, error: error.message || 'Erro interno' }, { status: 500 });
  }
}
