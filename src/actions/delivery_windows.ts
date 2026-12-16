'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

export type DeliveryWindow = {
  id?: string;
  zone_id?: string;
  pos_id?: string;
  cutoff_day: string;
  cutoff_time: string;
  window_day: string;
  window_start: string;
  window_end: string;
  method: string;
  interval_min: number;
};

// ─── ZONE DELIVERY WINDOWS ───

export async function fetchZoneDeliveryWindows(zoneId: string) {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_zone_delivery_windows')
    .select('*')
    .eq('zone_id', zoneId)
    .order('created_at', { ascending: true });

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true, data };
}

export async function saveZoneDeliveryWindow(windowData: DeliveryWindow) {
  await requireAdmin();

  if (windowData.id && windowData.id.trim() !== '' && !windowData.id.includes('-')) {
    // If it's a mocked ID (like Date.now()), remove it to create a new record
    delete windowData.id;
  }

  // Upsert por (zone_id, window_day) — não só por id — porque o chamador
  // nem sempre tem o id salvo localmente (ex: primeira vez que o dia é
  // configurado); sem isso, salvar duas vezes o mesmo dia sem recarregar a
  // tela criaria uma linha duplicada (a unique constraint no banco bloquearia).
  const result = await supabaseAdmin
    .from('mktplace_feira_zone_delivery_windows')
    .upsert([windowData], { onConflict: 'zone_id,window_day' });

  if (result.error) {
    return { success: false, error: result.error.message };
  }
  return { success: true };
}

export async function deleteZoneDeliveryWindow(id: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from('mktplace_feira_zone_delivery_windows')
    .delete()
    .eq('id', id);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

// ─── POS DELIVERY WINDOWS ───

export async function fetchPosDeliveryWindows(posId: string) {
  await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_pos_delivery_windows')
    .select('*')
    .eq('pos_id', posId)
    .order('created_at', { ascending: true });

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true, data };
}

export async function savePosDeliveryWindow(windowData: DeliveryWindow) {
  await requireAdmin();

  if (windowData.id && windowData.id.trim() !== '' && !windowData.id.includes('-')) {
    delete windowData.id;
  }

  const result = await supabaseAdmin
    .from('mktplace_feira_pos_delivery_windows')
    .upsert([windowData], { onConflict: 'pos_id,window_day' });

  if (result.error) {
    return { success: false, error: result.error.message };
  }
  return { success: true };
}

export async function deletePosDeliveryWindow(id: string) {
  await requireAdmin();
  const { error } = await supabaseAdmin
    .from('mktplace_feira_pos_delivery_windows')
    .delete()
    .eq('id', id);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}
