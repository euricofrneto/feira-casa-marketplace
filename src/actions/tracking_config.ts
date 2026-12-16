'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

const KEY = 'tracking_config';

export interface TrackingConfig {
  ga4_measurement_id: string;
  ga4_active: boolean;
  ga4_property_id: string;
  meta_pixel_id: string;
  meta_pixel_active: boolean;
  meta_access_token: string;
  hotjar_site_id: string;
  hotjar_active: boolean;
  gtm_id: string;
  gtm_active: boolean;
}

const DEFAULTS: TrackingConfig = {
  ga4_measurement_id: '',
  ga4_active: false,
  ga4_property_id: '',
  meta_pixel_id: '',
  meta_pixel_active: false,
  meta_access_token: '',
  hotjar_site_id: '',
  hotjar_active: false,
  gtm_id: '',
  gtm_active: false,
};

export async function fetchTrackingConfigAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('admin_settings'))
      .select('value')
      .eq('key', KEY)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data: { ...DEFAULTS, ...(data?.value || {}) } as TrackingConfig };
  } catch (error: any) {
    return { success: false, error: error.message, data: DEFAULTS };
  }
}

export async function saveTrackingConfigAction(config: TrackingConfig) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('admin_settings'))
      .upsert({ key: KEY, value: config, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
