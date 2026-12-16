import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

export type WhatsappProvider = 'evolution' | 'official';

interface InboundMessageInput {
  provider: WhatsappProvider;
  phone: string;
  name?: string | null;
  body: string;
  mediaUrl?: string | null;
  providerMessageId?: string | null;
}

/**
 * Ponto único de entrada para qualquer mensagem recebida (EvoGo ou API
 * oficial da Meta) — usado pelos dois webhooks receptores. Faz upsert de
 * contato + conversa (uma por par contato/canal) e insere a mensagem,
 * atualizando `last_customer_message_at` (base da janela de 24h da API
 * oficial). Dispara a classificação de sentimento em background, sem
 * bloquear a resposta do webhook.
 */
export async function upsertInboundMessage(input: InboundMessageInput) {
  const { provider, phone, name, body, mediaUrl, providerMessageId } = input;
  const now = new Date().toISOString();

  const { data: contact } = await supabaseAdmin
    .from(getTableName('whatsapp_contacts'))
    .upsert({ phone, name: name || undefined, updated_at: now }, { onConflict: 'phone' })
    .select('id')
    .single();

  if (!contact) return { success: false, error: 'Falha ao registrar contato.' };

  const { data: conversation } = await supabaseAdmin
    .from(getTableName('whatsapp_conversations'))
    .upsert(
      { contact_id: contact.id, provider, last_customer_message_at: now, last_message_at: now },
      { onConflict: 'contact_id,provider' }
    )
    .select('id')
    .single();

  if (!conversation) return { success: false, error: 'Falha ao registrar conversa.' };

  const { data: message, error } = await supabaseAdmin
    .from(getTableName('whatsapp_messages'))
    .upsert(
      {
        conversation_id: conversation.id,
        direction: 'inbound',
        provider,
        body,
        media_url: mediaUrl || null,
        provider_message_id: providerMessageId || null,
        status: 'delivered',
      },
      { onConflict: 'provider,provider_message_id', ignoreDuplicates: true }
    )
    .select('id')
    .single();

  if (error) return { success: false, error: error.message };

  classifySentimentInBackground(message.id, body);

  return { success: true, conversationId: conversation.id };
}

async function classifySentimentInBackground(messageId: string, body: string) {
  try {
    const { data: config } = await supabaseAdmin
      .from(getTableName('admin_settings'))
      .select('value')
      .eq('key', 'whatsapp_ai_config')
      .maybeSingle();

    const aiConfig = config?.value as { enabled?: boolean; api_key?: string } | undefined;
    if (!aiConfig?.enabled || !aiConfig.api_key || !body?.trim()) return;

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': aiConfig.api_key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 10,
        messages: [{
          role: 'user',
          content: `Classifique o sentimento desta mensagem de cliente em uma única palavra: positivo, neutro ou negativo. Responda APENAS a palavra.\n\nMensagem: "${body}"`,
        }],
      }),
    });

    if (!res.ok) return;
    const data = await res.json();
    const raw = (data?.content?.[0]?.text || '').toLowerCase().trim();
    const sentiment = ['positivo', 'neutro', 'negativo'].find(s => raw.includes(s));
    if (!sentiment) return;

    await supabaseAdmin.from(getTableName('whatsapp_messages')).update({ sentiment }).eq('id', messageId);
  } catch {
    // classificação é uma cortesia — nunca deve quebrar o recebimento da mensagem
  }
}
