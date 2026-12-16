import { NextRequest, NextResponse } from 'next/server';
import { upsertInboundMessage } from '@/lib/whatsappInbox';

// Webhook do Evolution API/EvoGo — configurar esta URL como `webhook_url` na
// aba Configuração do WhatsApp (mktplace_feira_whatsapp_config), evento
// `messages.upsert`. O Evolution API não define uma assinatura de webhook
// padrão (varia por instalação); como é self-hosted pela própria operação,
// não há verificação de assinatura aqui — apenas ignoramos silenciosamente
// qualquer payload que não reconhecemos, para não travar reconexões/retries
// do gateway.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Só processa mensagens recebidas (messages.upsert). Outros eventos da
    // Evolution API (messages.set, messages.update, connection.update, etc.)
    // são silenciosamente ignorados — sem esse guard, um burst de reconexão
    // pode inserir dezenas de duplicatas no banco.
    if (body?.event !== 'messages.upsert') {
      return NextResponse.json({ success: true });
    }

    // Ignora eco de mensagens enviadas por nós mesmos (fromMe) — só nos
    // interessa capturar o que o cliente escreveu.
    const data = body?.data;
    if (!data || data?.key?.fromMe) {
      return NextResponse.json({ success: true });
    }

    const remoteJid: string | undefined = data.key?.remoteJid;
    if (!remoteJid || remoteJid.endsWith('@g.us')) {
      // Mensagem de grupo — fora do escopo de conversas 1:1 desta rodada.
      return NextResponse.json({ success: true });
    }

    const phone = remoteJid.replace('@s.whatsapp.net', '');
    const text: string | undefined =
      data.message?.conversation ||
      data.message?.extendedTextMessage?.text ||
      data.message?.imageMessage?.caption ||
      data.message?.videoMessage?.caption ||
      '';

    if (!text) {
      return NextResponse.json({ success: true }); // mídia sem legenda, reação, etc. — ignorado por ora
    }

    const result = await upsertInboundMessage({
      provider: 'evolution',
      phone,
      name: data.pushName || null,
      body: text,
      providerMessageId: data.key?.id || null,
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('[Webhook EvoGo] Erro ao processar payload:', error.message);
    // Sempre 200 para o gateway não ficar reentregando um payload que não
    // conseguimos processar.
    return NextResponse.json({ success: false, error: error.message });
  }
}
