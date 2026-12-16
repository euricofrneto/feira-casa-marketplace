import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { upsertInboundMessage } from '@/lib/whatsappInbox';

async function getOfficialConfig() {
  const { data } = await supabaseAdmin
    .from(getTableName('whatsapp_official_config'))
    .select('*')
    .limit(1)
    .maybeSingle();
  return data;
}

// Handshake de verificação exigido pela Meta ao cadastrar a URL do webhook
// no Meta for Developers. Doc: https://developers.facebook.com/docs/graph-api/webhooks/getting-started
export async function GET(req: NextRequest) {
  const config = await getOfficialConfig();
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && config?.webhook_verify_token && token === config.webhook_verify_token) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

function verifySignature(rawBody: string, signatureHeader: string | null, appSecret: string): boolean {
  if (!signatureHeader?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const received = signatureHeader.slice('sha256='.length);
  try {
    return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const config = await getOfficialConfig();

  if (config?.app_secret) {
    const valid = verifySignature(rawBody, req.headers.get('x-hub-signature-256'), config.app_secret);
    if (!valid) {
      console.error('[Webhook Meta] Assinatura inválida — rejeitando.');
      return NextResponse.json({ success: false }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === 'production') {
    console.error('[Webhook Meta] app_secret não configurado — rejeitando webhook em produção.');
    return NextResponse.json({ success: false }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawBody);
    const changes = body?.entry?.[0]?.changes ?? [];

    for (const change of changes) {
      const value = change?.value;
      const messages = value?.messages ?? [];
      const contactName = value?.contacts?.[0]?.profile?.name || null;

      for (const msg of messages) {
        const text = msg?.text?.body || msg?.button?.text || msg?.interactive?.button_reply?.title || '';
        if (!text) continue; // mídia sem texto, status update, etc. — fora do escopo desta rodada

        await upsertInboundMessage({
          provider: 'official',
          phone: msg.from,
          name: contactName,
          body: text,
          providerMessageId: msg.id,
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Webhook Meta] Erro ao processar payload:', error.message);
    return NextResponse.json({ success: false, error: error.message });
  }
}
