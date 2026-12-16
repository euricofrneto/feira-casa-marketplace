'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';
import { sendWhatsAppHuman } from '@/lib/whatsapp';

export type CrmDisparo = {
  id?: string;
  channel: 'email' | 'whatsapp';
  target: string;
  message: string;
  scheduled_at: string | null;
  status?: 'agendado' | 'enviado' | 'cancelado';
  count?: number;
  section?: string;
};

export async function fetchDisparosAction(section?: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  let query = supabaseAdmin
    .from('mktplace_feira_crm_disparos')
    .select('*')
    .order('created_at', { ascending: false });

  if (section) query = query.eq('section', section);

  const { data, error } = await query;

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data || [] };
}

export async function createDisparoAction(disparo: CrmDisparo) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_crm_disparos')
    .insert({ ...disparo, status: 'agendado' })
    .select()
    .single();

  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

export async function deleteDisparoAction(id: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin.from('mktplace_feira_crm_disparos').delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// Resolve segment name → list of phone numbers
async function resolveRecipients(target: string): Promise<{ name: string; phone: string }[]> {
  const lower = target.toLowerCase();

  if (lower.includes('feirante')) {
    // All producers with a whatsapp number
    const { data } = await supabaseAdmin
      .from('mktplace_feira_producers')
      .select('stall_name, whatsapp')
      .not('whatsapp', 'is', null)
      .neq('whatsapp', '');
    return (data ?? []).map((p: any) => ({ name: p.stall_name ?? '', phone: p.whatsapp }));
  }

  if (lower.includes('restaurante') || lower.includes('b2b')) {
    const { data } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('full_name, business_name, phone')
      .in('user_type', ['restaurante', 'chef', 'b2b'])
      .not('phone', 'is', null)
      .neq('phone', '');
    return (data ?? []).map((p: any) => ({ name: p.business_name ?? p.full_name ?? '', phone: p.phone }));
  }

  if (lower.includes('franqueado')) {
    const { data } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('full_name, business_name, phone')
      .eq('user_type', 'franqueado')
      .not('phone', 'is', null)
      .neq('phone', '');
    return (data ?? []).map((p: any) => ({ name: p.business_name ?? p.full_name ?? '', phone: p.phone }));
  }

  return [];
}

// Execute a saved disparo — sends one message per recipient with human-like
// typing simulation and random inter-message delays (8–20 s).
// Marks the disparo as 'enviado' when done.
export async function executeDisparoAction(id: string): Promise<{ success: boolean; sent: number; error?: string }> {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, sent: 0, error: error.message };
  }

  const { data: disparo } = await supabaseAdmin
    .from('mktplace_feira_crm_disparos')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (!disparo) return { success: false, sent: 0, error: 'Disparo não encontrado.' };
  if (disparo.channel !== 'whatsapp') return { success: false, sent: 0, error: 'Apenas WhatsApp suportado no disparo humano.' };

  const recipients = await resolveRecipients(disparo.target);
  if (recipients.length === 0) return { success: false, sent: 0, error: 'Nenhum destinatário encontrado para o segmento.' };

  // Replace {{nome}} / {{name}} template variables and send sequentially
  let sent = 0;
  for (const r of recipients) {
    const firstName = (r.name || '').split(' ')[0] || 'Olá';
    const text = disparo.message
      .replace(/\{\{nome\}\}/gi, firstName)
      .replace(/\{\{name\}\}/gi, firstName);

    await sendWhatsAppHuman(r.phone, text);
    sent++;

    // Random pause between recipients: 8–20 seconds
    if (sent < recipients.length) {
      await new Promise(res => setTimeout(res, Math.floor(Math.random() * 12000) + 8000));
    }
  }

  await supabaseAdmin
    .from('mktplace_feira_crm_disparos')
    .update({ status: 'enviado', count: sent })
    .eq('id', id);

  return { success: true, sent };
}
