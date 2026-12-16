import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchCredential } from '@/lib/database';
import { setOrderReadyAction } from '@/actions/order_seals';

// POST /api/webhooks/evolution
// Receives Evolution API webhook events. When a vendor sends a seal photo,
// Claude Vision extracts the codes, registers them, and advances the order to 'pronto'.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Evolution API sends various event types — only handle incoming messages
    if (body.event !== 'messages.upsert') return NextResponse.json({ ok: true });
    const msg = body.data?.message;
    if (!msg || msg.key?.fromMe) return NextResponse.json({ ok: true });

    const senderPhone = (msg.key?.remoteJid ?? '').replace('@s.whatsapp.net', '').replace(/\D/g, '');
    const imageMsg =
      msg.message?.imageMessage ??
      msg.message?.documentWithCaptionMessage?.message?.imageMessage;
    if (!imageMsg) return NextResponse.json({ ok: true }); // not an image

    // Find vendor by WhatsApp phone (match last 9 digits to handle +55 prefix differences)
    const { data: producer } = await supabaseAdmin
      .from('mktplace_feira_producers')
      .select('id, stall_name, whatsapp')
      .ilike('whatsapp', `%${senderPhone.slice(-9)}`)
      .maybeSingle();

    if (!producer) return NextResponse.json({ ok: true, note: 'vendor not found' });

    // Find the most recent confirmado order for this vendor
    const { data: orderItem } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('order_id, mktplace_feira_user_orders!inner(id, status, order_number)')
      .eq('producer_id', producer.id)
      .eq('mktplace_feira_user_orders.status', 'confirmado')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!orderItem) return NextResponse.json({ ok: true, note: 'no active confirmado order' });

    const orderId = orderItem.order_id;
    const orderNumber = (orderItem as any).mktplace_feira_user_orders?.order_number ?? orderId;

    // Fetch Evolution API credentials to download the image
    const evolutionUrl  = await fetchCredential('evolution_api_url');
    const evolutionKey  = await fetchCredential('evolution_api_key');
    const evolutionInst = await fetchCredential('evolution_instance');

    if (!evolutionUrl || !evolutionKey || !evolutionInst) {
      console.warn('[Evolution] Credenciais evolution não configuradas');
      return NextResponse.json({ ok: true });
    }

    const mediaRes = await fetch(
      `${evolutionUrl.replace(/\/$/, '')}/chat/getBase64FromMediaMessage/${evolutionInst}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: evolutionKey },
        body: JSON.stringify({ message: msg.message, convertToMp4: false }),
      },
    );
    const mediaData = await mediaRes.json();
    const base64Image: string = mediaData.base64 ?? '';

    if (!base64Image) {
      console.warn('[Evolution] Imagem sem base64 — ignorando');
      return NextResponse.json({ ok: true });
    }

    // Extract seal codes from image using Claude Vision
    const anthropicKey = await fetchCredential('anthropic_api_key');
    if (!anthropicKey) {
      console.warn('[Evolution] anthropic_api_key não configurado');
      return NextResponse.json({ ok: true });
    }

    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-5-5',
        max_tokens: 256,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: 'image/jpeg', data: base64Image },
            },
            {
              type: 'text',
              text: 'Extract all seal/lacre codes from this image. Return ONLY the codes separated by commas, nothing else. Example: "12345-GO, 67890-GO". If no codes found, return "NONE".',
            },
          ],
        }],
      }),
    });

    const claudeData = await claudeRes.json();
    const rawCodes: string = claudeData.content?.[0]?.text?.trim() ?? 'NONE';

    if (!rawCodes || rawCodes === 'NONE') {
      return NextResponse.json({ ok: true, note: 'no seal codes found in image' });
    }

    const codes = rawCodes.split(',').map((c: string) => c.trim()).filter(Boolean);

    // Register seals directly (no session — webhook context)
    for (const code of codes) {
      await supabaseAdmin.from('mktplace_feira_order_seals').insert({
        order_id: orderId,
        seal_code: code.toUpperCase(),
        label: 'WhatsApp IA',
        created_by: producer.id,
      });
    }

    // Advance to pronto + dispatch motoboy
    const result = await setOrderReadyAction(orderId);
    if (!result.success) {
      console.error('[Evolution] setOrderReady falhou:', result.error);
    } else {
      console.log(`[Evolution] Lacres ${codes.join(', ')} registrados para pedido #${orderNumber} via WhatsApp IA`);
    }

    return NextResponse.json({ ok: true, codes, order_number: orderNumber });
  } catch (err: any) {
    console.error('[Evolution webhook] Erro:', err.message);
    return NextResponse.json({ ok: false, error: err.message });
  }
}
