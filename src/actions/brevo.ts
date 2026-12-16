'use server';
import 'server-only';

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const SETTINGS_KEY = 'brevo_config';
const API_BASE = 'https://api.brevo.com/v3';

// ─── Internal helpers ─────────────────────────────────────────────────────────

async function loadConfig() {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();
  return (data?.value || {}) as { api_key?: string; sender_name?: string; sender_email?: string };
}

async function brevoFetch(path: string, options: RequestInit = {}) {
  const cfg = await loadConfig();
  if (!cfg.api_key) throw new Error('API key da Brevo não configurada. Salve as credenciais primeiro.');
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'api-key': cfg.api_key,
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) ?? {}),
    },
  });
  if (!res.ok) {
    let body = '';
    try { body = await res.text(); } catch { /* ignore */ }
    throw new Error(`Brevo API ${res.status}: ${body || res.statusText}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

// ─── Config ───────────────────────────────────────────────────────────────────

export async function getBrevoConfigAction() {
  await requireAdmin();
  const cfg = await loadConfig();
  // Nunca devolve a api_key completa pro client — só os últimos 4 chars
  // para confirmação visual (o campo fica em modo "password" na UI).
  return {
    api_key_hint: cfg.api_key ? `${'•'.repeat(Math.max(0, cfg.api_key.length - 4))}${cfg.api_key.slice(-4)}` : '',
    sender_name: cfg.sender_name || '',
    sender_email: cfg.sender_email || '',
    is_configured: !!cfg.api_key,
  };
}

export async function saveBrevoConfigAction(payload: {
  api_key: string;       // vazio = manter a chave existente
  sender_name: string;
  sender_email: string;
}) {
  await requireAdmin();
  if (!payload.sender_email.trim()) return { success: false as const, error: 'E-mail remetente obrigatório.' };

  const existing = await loadConfig();
  const finalKey = payload.api_key.trim() || existing.api_key || '';
  if (!finalKey) return { success: false as const, error: 'API key obrigatória.' };

  const value = { api_key: finalKey, sender_name: payload.sender_name, sender_email: payload.sender_email };
  const { error } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .upsert(
      { key: SETTINGS_KEY, value, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  if (error) return { success: false as const, error: error.message };
  return { success: true as const };
}

export async function testBrevoConnectionAction() {
  await requireAdmin();
  try {
    const data = await brevoFetch('/account');
    return { success: true as const, email: data.email as string, plan: (data.plan?.[0]?.type || 'free') as string };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

// ─── Contact lists ─────────────────────────────────────────────────────────────

export async function getBrevoListsAction() {
  await requireAdmin();
  try {
    const data = await brevoFetch('/contacts/lists?limit=50&offset=0&sort=desc');
    const lists = (data?.lists ?? []).map((l: any) => ({
      id: l.id as number,
      name: l.name as string,
      totalSubscribers: (l.totalSubscribers ?? 0) as number,
    }));
    return { success: true as const, lists };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

// ─── Email campaigns ──────────────────────────────────────────────────────────

export async function getBrevoEmailCampaignsAction() {
  await requireAdmin();
  try {
    const data = await brevoFetch('/emailCampaigns?limit=20&offset=0&sort=desc');
    const campaigns = (data?.campaigns ?? []).map((c: any) => ({
      id: c.id as number,
      name: c.name as string,
      subject: c.subject as string,
      status: c.status as string,
      scheduledAt: (c.scheduledAt || null) as string | null,
      sentDate: (c.sentDate || null) as string | null,
      statistics: {
        globalStats: {
          sent: c.statistics?.globalStats?.sent ?? 0,
          opens: c.statistics?.globalStats?.uniqueClicks ?? 0,
          clicks: c.statistics?.globalStats?.clickers ?? 0,
        },
      },
    }));
    return { success: true as const, campaigns };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

export async function createBrevoEmailCampaignAction(payload: {
  name: string;
  subject: string;
  htmlContent: string;
  listIds: number[];
  scheduledAt?: string | null;
}) {
  await requireAdmin();
  if (!payload.name.trim()) return { success: false as const, error: 'Nome da campanha obrigatório.' };
  if (!payload.subject.trim()) return { success: false as const, error: 'Assunto obrigatório.' };
  if (!payload.htmlContent.trim()) return { success: false as const, error: 'Conteúdo HTML obrigatório.' };
  if (!payload.listIds.length) return { success: false as const, error: 'Selecione ao menos uma lista.' };

  const cfg = await loadConfig();
  if (!cfg.sender_email) return { success: false as const, error: 'Configure o remetente nas credenciais Brevo.' };

  try {
    const body: Record<string, any> = {
      name: payload.name,
      subject: payload.subject,
      sender: { name: cfg.sender_name || 'Feira.Casa', email: cfg.sender_email },
      type: 'classic',
      htmlContent: payload.htmlContent,
      recipients: { listIds: payload.listIds },
    };
    if (payload.scheduledAt) body.scheduledAt = payload.scheduledAt;

    const data = await brevoFetch('/emailCampaigns', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return { success: true as const, campaignId: data?.id as number };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

export async function sendBrevoEmailCampaignNowAction(campaignId: number) {
  await requireAdmin();
  try {
    await brevoFetch(`/emailCampaigns/${campaignId}/sendNow`, { method: 'POST' });
    return { success: true as const };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}

export async function deleteBrevoEmailCampaignAction(campaignId: number) {
  await requireAdmin();
  try {
    await brevoFetch(`/emailCampaigns/${campaignId}`, { method: 'DELETE' });
    return { success: true as const };
  } catch (e: any) {
    return { success: false as const, error: String(e.message) };
  }
}
