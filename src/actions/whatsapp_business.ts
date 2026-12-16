'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

// ─── Config helpers ─────────────────────────────────────────────────────────

async function getEvoConfig() {
  const { data } = await supabaseAdmin.from(getTableName('whatsapp_config')).select('*').limit(1).maybeSingle();
  return data;
}

async function evoFetch(path: string, options: { method?: string; body?: any; token?: string } = {}) {
  const config = await getEvoConfig();
  if (!config?.api_url) throw new Error('EvoGo não configurado. Configure a URL da API primeiro.');
  const token = options.token ?? config.instance_token;
  const res = await fetch(`${config.api_url}${path}`, {
    method: options.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', apikey: token },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? data?.message ?? `Erro ${res.status} no EvoGo`);
  return data;
}

// ─── Conversas ──────────────────────────────────────────────────────────────

export async function fetchConversationsAction(filter?: { provider?: string; feedbackTag?: string; status?: string }) {
  try {
    await requireAdmin();
    let query = supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .select('*, contact:contact_id(id, phone, name)')
      .order('last_message_at', { ascending: false });

    if (filter?.provider) query = query.eq('provider', filter.provider);
    if (filter?.feedbackTag) query = query.eq('feedback_tag', filter.feedbackTag);
    if (filter?.status) query = query.eq('status', filter.status);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function fetchConversationMessagesAction(conversationId: string) {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('whatsapp_messages'))
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);

    await supabaseAdmin.from(getTableName('whatsapp_conversations')).update({ unread_count: 0 }).eq('id', conversationId);

    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function setConversationFeedbackTagAction(conversationId: string, tag: string | null) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .update({ feedback_tag: tag })
      .eq('id', conversationId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

async function sendOfficialMessage(phone: string, text: string) {
  const { data: config } = await supabaseAdmin
    .from(getTableName('whatsapp_official_config'))
    .select('*')
    .limit(1)
    .maybeSingle();

  if (!config?.phone_number_id || !config?.access_token) {
    throw new Error('API oficial da Meta não configurada.');
  }

  const res = await fetch(`https://graph.facebook.com/v20.0/${config.phone_number_id}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.access_token}`,
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: phone,
      type: 'text',
      text: { body: text },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? 'Erro ao enviar mensagem pela API oficial.');
  return data?.messages?.[0]?.id as string | undefined;
}

export async function sendMessageAction(conversationId: string, body: string) {
  try {
    await requireAdmin();
    const { data: conversation, error: convError } = await supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .select('*, contact:contact_id(phone)')
      .eq('id', conversationId)
      .single();
    if (convError || !conversation) throw new Error('Conversa não encontrada.');

    const phone = (conversation as any).contact?.phone;
    if (!phone) throw new Error('Contato sem telefone.');

    let providerMessageId: string | undefined;

    if (conversation.provider === 'official') {
      const windowOpenUntil = conversation.last_customer_message_at
        ? new Date(new Date(conversation.last_customer_message_at).getTime() + 24 * 60 * 60 * 1000)
        : null;
      if (!windowOpenUntil || windowOpenUntil < new Date()) {
        throw new Error('Janela de 24h fechada para mensagem livre pela API oficial. Use um template pré-aprovado pela Meta.');
      }
      providerMessageId = await sendOfficialMessage(phone, body);
    } else {
      const result = await evoFetch('/message/sendText', { method: 'POST', body: { number: phone, text: body, delay: 1000 } });
      providerMessageId = result?.key?.id;
    }

    const { error: insertError } = await supabaseAdmin.from(getTableName('whatsapp_messages')).insert({
      conversation_id: conversationId,
      direction: 'outbound',
      provider: conversation.provider,
      body,
      provider_message_id: providerMessageId || null,
      status: 'sent',
    });
    if (insertError) throw new Error(insertError.message);

    await supabaseAdmin.from(getTableName('whatsapp_conversations')).update({ last_message_at: new Date().toISOString() }).eq('id', conversationId);

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Evolution API — acesso direto (live) ───────────────────────────────────

async function evoDirectFetch(path: string, options: { method?: string; body?: any } = {}) {
  const config = await getEvoConfig();
  if (!config?.api_url) throw new Error('EvoGo não configurado. Configure a URL da API.');
  const instance = config.instance_name ?? config.instance ?? '';
  if (!instance) throw new Error('Nome da instância não configurado no EvoGo.');
  const token = config.instance_token ?? '';
  const url = `${config.api_url}${path.replace('{instance}', instance)}`;
  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', apikey: token },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? data?.message ?? `Erro ${res.status} na Evolution API`);
  return data;
}

export async function fetchEvoLiveConversationsAction() {
  try {
    await requireAdmin();
    const config = await getEvoConfig();
    const instance = config?.instance_name ?? config?.instance ?? '';
    const token = config?.instance_token ?? '';
    const apiUrl = config?.api_url ?? '';
    if (!apiUrl || !instance) {
      return { success: false, error: `Config incompleta — api_url="${apiUrl}", instance="${instance}"`, data: [] };
    }
    const url = `${apiUrl}/chat/findChats/${instance}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: token },
      body: JSON.stringify({}),
    });
    const raw = await res.text();
    if (!res.ok) {
      let msg = raw;
      try { const j = JSON.parse(raw); msg = j?.error ?? j?.message ?? raw; } catch {}
      return { success: false, error: `Erro ${res.status}: ${msg}`, data: [] };
    }
    const data = JSON.parse(raw);
    return { success: true, data: Array.isArray(data) ? data : [] };
  } catch (error: any) {
    console.error('[EvolutionAPI] fetchEvoLiveConversationsAction', error);
    return { success: false, error: error.message, data: [] };
  }
}

export async function fetchEvoLiveMessagesAction(remoteJid: string) {
  try {
    await requireAdmin();
    // Tenta com o JID fornecido; se for @lid ou CUID, Evolution API pode não encontrar
    const data = await evoDirectFetch('/chat/findMessages/{instance}', {
      method: 'POST',
      body: { where: { key: { remoteJid } }, limit: 50 },
    });
    const records = data?.messages?.records ?? data?.messages ?? (Array.isArray(data) ? data : []);
    return { success: true, data: records };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function sendEvoMediaAction(
  remoteJid: string,
  file: { base64: string; mimetype: string; filename: string; caption?: string },
  phoneOverride?: string,
) {
  try {
    await requireAdmin();
    const number = phoneOverride || remoteJid;
    const mediatype = file.mimetype.startsWith('image/') ? 'image'
      : file.mimetype.startsWith('audio/') ? 'audio'
      : file.mimetype.startsWith('video/') ? 'video'
      : 'document';

    await evoDirectFetch('/message/sendMedia/{instance}', {
      method: 'POST',
      body: {
        number,
        mediatype,
        mimetype: file.mimetype,
        caption: file.caption ?? '',
        media: file.base64,
        fileName: file.filename,
      },
    });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateConversationStatusAction(conversationId: string, status: 'open' | 'resolved' | 'pending' | 'snoozed') {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .update({ status })
      .eq('id', conversationId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function markConversationReadAction(conversationId: string, unread: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .update({ unread_count: unread ? 1 : 0 })
      .eq('id', conversationId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchEvoMediaBase64Action(message: { key: any; message: any }) {
  try {
    await requireAdmin();
    const data = await evoDirectFetch('/chat/getBase64FromMediaMessage/{instance}', {
      method: 'POST',
      body: { message, convertToMp4: false },
    });
    return { success: true, base64: data?.base64 as string, mimetype: data?.mimetype as string };
  } catch (error: any) {
    return { success: false, error: error.message, base64: null, mimetype: null };
  }
}

export async function sendEvoLiveMessageAction(remoteJid: string, text: string, phoneOverride?: string) {
  try {
    await requireAdmin();
    // Para JIDs do tipo @lid ou CUIDs, usar o número real de telefone se fornecido
    const number = phoneOverride || remoteJid;
    await evoDirectFetch('/message/sendText/{instance}', {
      method: 'POST',
      body: { number, text, delay: 1000 },
    });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Grupos (EvoGo apenas) ──────────────────────────────────────────────────

export async function fetchGroupsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('whatsapp_groups'))
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function createGroupAction(name: string, participantPhones: string[]) {
  try {
    await requireAdmin();
    const result = await evoFetch('/group/create', {
      method: 'POST',
      body: { subject: name, participants: participantPhones },
    });
    const evoGroupId = result?.id || result?.groupJid || null;

    const { error } = await supabaseAdmin.from(getTableName('whatsapp_groups')).insert({
      evo_group_id: evoGroupId,
      name,
      participants: participantPhones.map(phone => ({ phone, is_admin: false })),
    });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function addGroupParticipantAction(groupId: string, phone: string) {
  try {
    await requireAdmin();
    const { data: group, error: fetchError } = await supabaseAdmin
      .from(getTableName('whatsapp_groups'))
      .select('*')
      .eq('id', groupId)
      .single();
    if (fetchError || !group) throw new Error('Grupo não encontrado.');
    if (!group.evo_group_id) throw new Error('Grupo sem id do EvoGo — não é possível gerenciar participantes.');

    await evoFetch('/group/updateParticipant', {
      method: 'POST',
      body: { groupJid: group.evo_group_id, action: 'add', participants: [phone] },
    });

    const participants = [...(group.participants || []), { phone, is_admin: false }];
    const { error } = await supabaseAdmin.from(getTableName('whatsapp_groups')).update({ participants }).eq('id', groupId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function sendGroupMessageAction(groupId: string, text: string) {
  try {
    await requireAdmin();
    const { data: group, error: fetchError } = await supabaseAdmin
      .from(getTableName('whatsapp_groups'))
      .select('evo_group_id')
      .eq('id', groupId)
      .single();
    if (fetchError || !group?.evo_group_id) throw new Error('Grupo não encontrado ou sem id do EvoGo.');

    await evoFetch('/message/sendText', { method: 'POST', body: { number: group.evo_group_id, text, delay: 1000 } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Config da API oficial ──────────────────────────────────────────────────

export async function fetchOfficialConfigAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin.from(getTableName('whatsapp_official_config')).select('*').limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data: data || null };
  } catch (error: any) {
    return { success: false, error: error.message, data: null };
  }
}

export async function saveOfficialConfigAction(payload: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = payload;
    const query = id
      ? supabaseAdmin.from(getTableName('whatsapp_official_config')).update({ ...rest, updated_at: new Date().toISOString() }).eq('id', id)
      : supabaseAdmin.from(getTableName('whatsapp_official_config')).insert(rest);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Insights ───────────────────────────────────────────────────────────────

export async function fetchWhatsappInsightsAction(days: number = 30) {
  try {
    await requireAdmin();
    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceIso = since.toISOString();

    const { data: conversations } = await supabaseAdmin
      .from(getTableName('whatsapp_conversations'))
      .select('id, provider, feedback_tag, created_at')
      .gte('created_at', sinceIso);

    const { data: messages } = await supabaseAdmin
      .from(getTableName('whatsapp_messages'))
      .select('conversation_id, direction, sentiment, created_at')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: true });

    const allConversations = conversations || [];
    const allMessages = messages || [];

    const totalConversas = allConversations.length;
    const totalMensagens = allMessages.length;

    const porDia = new Map<string, number>();
    for (const m of allMessages) {
      const day = m.created_at.slice(0, 10);
      porDia.set(day, (porDia.get(day) || 0) + 1);
    }

    // Tempo médio até a primeira resposta: primeira mensagem inbound de cada
    // conversa vs. a primeira outbound que vem depois dela.
    const byConversation = new Map<string, typeof allMessages>();
    for (const m of allMessages) {
      if (!byConversation.has(m.conversation_id)) byConversation.set(m.conversation_id, []);
      byConversation.get(m.conversation_id)!.push(m);
    }
    const responseTimesMs: number[] = [];
    for (const msgs of byConversation.values()) {
      const firstInbound = msgs.find(m => m.direction === 'inbound');
      if (!firstInbound) continue;
      const firstReply = msgs.find(m => m.direction === 'outbound' && m.created_at > firstInbound.created_at);
      if (!firstReply) continue;
      responseTimesMs.push(new Date(firstReply.created_at).getTime() - new Date(firstInbound.created_at).getTime());
    }
    const avgResponseMinutes = responseTimesMs.length
      ? Math.round(responseTimesMs.reduce((s, v) => s + v, 0) / responseTimesMs.length / 60000)
      : null;

    const feedbackCounts: Record<string, number> = {};
    for (const c of allConversations) {
      if (c.feedback_tag) feedbackCounts[c.feedback_tag] = (feedbackCounts[c.feedback_tag] || 0) + 1;
    }

    const sentimentCounts: Record<string, number> = {};
    for (const m of allMessages) {
      if (m.sentiment) sentimentCounts[m.sentiment] = (sentimentCounts[m.sentiment] || 0) + 1;
    }

    return {
      success: true,
      data: {
        totalConversas,
        totalMensagens,
        mensagensPorDia: Array.from(porDia.entries()).map(([day, count]) => ({ day, count })),
        avgResponseMinutes,
        feedbackCounts,
        sentimentCounts,
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Evo Conversation Status (persistido no banco) ───────────────────────────

export async function fetchEvoConvStatusesAction(): Promise<{ success: boolean; data: Record<string, any>; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, data: {}, error: e.message };
  }
  const { data, error } = await supabaseAdmin
    .from('evo_conversation_status')
    .select('jid, status, is_read, tags, assignee, notes');
  if (error) return { success: false, data: {}, error: error.message };
  const map: Record<string, any> = {};
  for (const row of data ?? []) map[row.jid] = row;
  return { success: true, data: map };
}

export async function upsertEvoConvStatusAction(
  jid: string,
  patch: Partial<{ status: string; is_read: boolean; tags: string[]; assignee: string; notes: string }>,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, error: e.message };
  }
  const { error } = await supabaseAdmin
    .from('evo_conversation_status')
    .upsert({ jid, ...patch }, { onConflict: 'jid' });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Atendentes ──────────────────────────────────────────────────────────────

export async function createAtendenteAction(name: string, email?: string): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, error: e.message };
  }
  const { error } = await supabaseAdmin
    .from('inbox_atendentes')
    .insert({ name, email: email || null, active: true });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAtendentesAction(): Promise<{ success: boolean; data: { id: string; name: string; email: string }[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, data: [], error: e.message };
  }
  const { data, error } = await supabaseAdmin
    .from('inbox_atendentes')
    .select('id, name, email, color')
    .eq('active', true)
    .order('name');
  if (error) return { success: false, data: [], error: error.message };
  return { success: true, data: data ?? [] };
}

export async function fetchConvAssigneesAction(convId: string): Promise<{ success: boolean; data: string[]; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, data: [], error: e.message };
  }
  const { data, error } = await supabaseAdmin
    .from('conversation_assignees')
    .select('atendente_id')
    .eq('conversation_id', convId);
  if (error) return { success: false, data: [], error: error.message };
  return { success: true, data: (data ?? []).map((r: any) => r.atendente_id) };
}

export async function setConvAssigneesAction(
  convId: string,
  source: 'db' | 'evo',
  atendenteIds: string[],
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
  } catch (e: any) {
    return { success: false, error: e.message };
  }

  if (source === 'evo') {
    // Para Evo, persiste lista de ids como texto separado por vírgula em evo_conversation_status
    const { error } = await supabaseAdmin
      .from('evo_conversation_status')
      .upsert({ jid: convId, assignee: atendenteIds.join(',') }, { onConflict: 'jid' });
    if (error) return { success: false, error: error.message };
    return { success: true };
  }

  // Para DB: apaga os anteriores e insere os novos (replace)
  const { error: delErr } = await supabaseAdmin
    .from('conversation_assignees')
    .delete()
    .eq('conversation_id', convId);
  if (delErr) return { success: false, error: delErr.message };

  if (atendenteIds.length === 0) return { success: true };

  const rows = atendenteIds.map(id => ({ conversation_id: convId, atendente_id: id }));
  const { error: insErr } = await supabaseAdmin.from('conversation_assignees').insert(rows);
  if (insErr) return { success: false, error: insErr.message };
  return { success: true };
}
