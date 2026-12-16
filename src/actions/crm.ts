'use server';
import 'server-only';

// Server Actions layer for the Admin CRM pages (crm/, crm/feirantes,
// crm/restaurantes, crm/delivery). These pages were previously 'use client'
// components calling `supabaseAdmin` (service-role client) directly in the
// browser bundle — since `process.env.SUPABASE_SERVICE_ROLE_KEY` never
// exists client-side, this either silently fell back to the anon key
// (subject to RLS) or, worse, risked bundling privileged access. All reads
// and writes now go through these `requireAdmin()`-gated actions instead.

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// ─── Delivery partners (crm/delivery/page.tsx) ────────────────────────────

export async function fetchDeliveryPartnersAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [], zonesCount: 0 };
  }

  const [{ data: partnerRows, error: partnersErr }, { data: zoneRows, error: zonesErr }] = await Promise.all([
    supabaseAdmin
      .from(getTableName('partners'))
      .select('id, full_name, business_name, email, phone, specialty, status, created_at')
      .eq('user_type', 'delivery')
      .order('created_at', { ascending: false }),
    supabaseAdmin.from(getTableName('delivery_zones')).select('cidade, estado'),
  ]);

  if (partnersErr) return { success: false, error: partnersErr.message, data: [], zonesCount: 0 };
  if (zonesErr) return { success: false, error: zonesErr.message, data: partnerRows ?? [], zonesCount: 0 };

  const distinctZones = new Set((zoneRows ?? []).map((z: any) => `${z.cidade}-${z.estado}`));
  return { success: true, data: partnerRows ?? [], zonesCount: distinctZones.size };
}

export async function updateDeliveryPartnerStatusAction(id: string, status: 'approved' | 'rejected') {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin.from(getTableName('partners')).update({ status }).eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Feirantes pipeline (crm/feirantes/page.tsx) ──────────────────────────

export async function fetchFeirantesPartnersAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  // Feirantes vivem na tabela `producers` (stall_name, status).
  // Os dados pessoais (nome, email, telefone) ficam em `partners` com o mesmo id.
  const { data: producers, error: pe } = await supabaseAdmin
    .from(getTableName('producers'))
    .select('id, stall_name, status, created_at')
    .order('created_at', { ascending: false })
    .limit(500);

  if (pe) return { success: false, error: pe.message, data: [] };
  if (!producers || producers.length === 0) return { success: true, data: [] };

  const ids = producers.map((p: any) => p.id);
  const { data: partnerRows } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, email, full_name, business_name, specialty, avatar_url, phone, cpf_cnpj')
    .in('id', ids);

  const partnerMap = new Map((partnerRows ?? []).map((p: any) => [p.id, p]));

  const data = producers.map((prod: any) => {
    const p = partnerMap.get(prod.id) ?? {};
    return {
      id: prod.id,
      email: p.email ?? null,
      full_name: p.full_name ?? null,
      business_name: p.business_name ?? prod.stall_name ?? null,
      specialty: p.specialty ?? null,
      user_type: 'feirante',
      status: prod.status ?? null,
      avatar_url: p.avatar_url ?? null,
      phone: p.phone ?? null,
      cpf_cnpj: p.cpf_cnpj ?? null,
      created_at: prod.created_at,
    };
  });

  return { success: true, data };
}

export async function updateFeirantePartnerStatusAction(id: string, status: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  // Status fica na tabela producers para feirantes
  const { error } = await supabaseAdmin.from(getTableName('producers')).update({ status }).eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── CRM Leads (crm/page.tsx) ──────────────────────────────────────────────

export async function fetchCrmLeadsAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from(getTableName('crm_leads'))
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data || [] };
}

export async function createCrmLeadAction(lead: {
  name: string;
  type: string;
  stage: string;
  city: string;
  phone: string;
  email: string;
  category: string;
  source: string;
  score: number;
  notes: string;
  history: unknown[];
}) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data, error } = await supabaseAdmin.from(getTableName('crm_leads')).insert(lead).select('*').single();
  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

// ─── Restaurantes / Chefs pipeline (crm/restaurantes/page.tsx) ────────────

export async function fetchRestaurantesPartnersAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, email, full_name, business_name, specialty, user_type, status, avatar_url, phone, cpf_cnpj, created_at')
    .in('user_type', ['chef', 'restaurante'])
    .order('created_at', { ascending: false });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
}

export async function updateRestaurantePartnerStatusAction(id: string, status: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin.from(getTableName('partners')).update({ status }).eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function createRestaurantePartnerAction(partner: {
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  phone: string | null;
  email: string;
  user_type: string;
  status: string;
}) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin.from(getTableName('partners')).insert(partner);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Contatos da plataforma ────────────────────────────────────────────────

export async function fetchCrmContactsAction(search?: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  // Compradores B2C ficam em mktplace_feira_userb2c
  let query = supabaseAdmin
    .from(getTableName('userb2c'))
    .select('id, email, full_name, phone, created_at')
    .order('created_at', { ascending: false })
    .limit(1000);

  if (search) {
    const q = `%${search}%`;
    query = query.or(`full_name.ilike.${q},email.ilike.${q}`);
  }

  const { data: buyers, error } = await query;
  if (error) return { success: false, error: error.message, data: [] };

  const contacts = (buyers ?? []).map((p: any) => ({
    id: `b2c-${p.id}`,
    raw_id: p.id,
    source: 'b2c' as const,
    name: p.full_name || p.email || 'Sem nome',
    email: p.email,
    phone: p.phone ?? null,
    user_type: 'cliente',
    specialty: null,
    status: null,
    created_at: p.created_at,
  }));

  return { success: true, data: contacts };
}

// ─── Adicionar contato do inbox ao CRM ────────────────────────────────────

export async function addInboxContactToCrmAction(contact: {
  name: string;
  phone: string;
  email?: string;
  type?: string;
  source?: string;
}) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data, error } = await supabaseAdmin
    .from(getTableName('crm_leads'))
    .insert({
      name: contact.name,
      phone: contact.phone,
      email: contact.email ?? null,
      source: contact.source ?? 'whatsapp_inbox',
      status: 'novo',
      notes: contact.type ? `Tipo: ${contact.type}` : '',
    })
    .select('id')
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

// ─── Envio direto de WhatsApp via Evolution API ───────────────────────────

export async function sendWhatsAppDirectAction(phone: string, message: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { fetchCredential } = await import('@/lib/database');

  const [baseUrl, apiKey, instance] = await Promise.all([
    fetchCredential('evolution_api_url'),
    fetchCredential('evolution_api_key'),
    fetchCredential('evolution_instance'),
  ]);

  if (!baseUrl || !apiKey || !instance) {
    return { success: false, error: 'Evolution API não configurada. Adicione evolution_api_url, evolution_api_key e evolution_instance em Configurações > Credenciais.' };
  }

  let number = phone.replace(/\D/g, '');
  if (!number) return { success: false, error: 'Número de telefone inválido.' };
  // Adiciona DDI 55 (Brasil) se o número tiver 10-11 dígitos (sem código do país)
  if (number.length <= 11 && !number.startsWith('55')) {
    number = '55' + number;
  }

  try {
    const res = await fetch(`${baseUrl}/message/sendText/${instance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': apiKey },
      body: JSON.stringify({ number, text: message }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { success: false, error: `API retornou ${res.status}: ${txt.slice(0, 200)}` };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ─── Feiras ativas (para selector no modal de disparo) ────────────────────

export async function fetchFeirasListAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_fairs')
    .select('id, name, city, state, operating_days, latitude, longitude')
    .eq('is_active', true)
    .order('name');

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data ?? [] };
}

// ─── Feirantes de uma feira específica (para Inteligência Feirantes) ────────

export async function fetchFeirantesForFairAction(fairId: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  // 1. POS vinculados a essa feira
  const { data: posLinks, error: pe } = await supabaseAdmin
    .from('mktplace_feira_pos_fairs')
    .select('pos_id, pos:pos_id(id, producer_id)')
    .eq('fair_id', fairId);

  if (pe) return { success: false, error: pe.message, data: [] };
  if (!posLinks || posLinks.length === 0) return { success: true, data: [] };

  const producerIds = [...new Set(
    (posLinks as any[])
      .map((l: any) => l.pos?.producer_id)
      .filter(Boolean)
  )];

  if (producerIds.length === 0) return { success: true, data: [] };

  // 2. Dados do parceiro (nome + telefone)
  const { data: partners } = await supabaseAdmin
    .from(getTableName('partners'))
    .select('id, full_name, business_name, phone')
    .in('id', producerIds)
    .not('phone', 'is', null);

  return {
    success: true,
    data: (partners ?? []).map((p: any) => ({
      id: p.id,
      name: p.full_name || p.business_name || '',
      phone: p.phone,
    })),
  };
}

// ─── Clientes para Inteligência de Fair (todos com telefone) ─────────────

export async function fetchClientesForDisparoAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from(getTableName('userb2c'))
    .select('id, full_name, phone')
    .not('phone', 'is', null)
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error) return { success: false, error: error.message, data: [] };
  return {
    success: true,
    data: (data ?? []).map((u: any) => ({
      id: u.id,
      name: u.full_name || '',
      phone: u.phone,
    })),
  };
}

// ─── Leads do funil de CRM (crm/page.tsx — kanban de leads) ───────────────

// ─── Envio de mídia (imagem) via Evolution API ────────────────────────────

export async function sendWhatsAppMediaAction(
  phone: string,
  base64: string,   // sem prefixo data:...;base64,
  mimetype: string, // ex: 'image/jpeg'
  caption: string,
) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { fetchCredential } = await import('@/lib/database');

  const [baseUrl, apiKey, instance] = await Promise.all([
    fetchCredential('evolution_api_url'),
    fetchCredential('evolution_api_key'),
    fetchCredential('evolution_instance'),
  ]);

  if (!baseUrl || !apiKey || !instance) {
    return { success: false, error: 'Evolution API não configurada.' };
  }

  let number = phone.replace(/\D/g, '');
  if (!number) return { success: false, error: 'Número de telefone inválido.' };
  if (number.length <= 11 && !number.startsWith('55')) number = '55' + number;

  try {
    const res = await fetch(`${baseUrl}/message/sendMedia/${instance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: apiKey },
      body: JSON.stringify({ number, mediatype: 'image', mimetype, media: base64, caption }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { success: false, error: `API retornou ${res.status}: ${txt.slice(0, 200)}` };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function upsertCrmLeadAction(data: Record<string, any>) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data: result, error } = await supabaseAdmin
    .from(getTableName('crm_leads'))
    .upsert(data, { onConflict: 'id' })
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  return { success: true, data: result };
}
