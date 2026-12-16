'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

export async function saveSiteSettingAction(
  key: string,
  value: string,
  group_name: string = 'Juridico',
  label: string = '',
  input_type: string = 'textarea'
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(getTableName('site_settings'))
      .upsert(
        { 
          key, 
          value, 
          group_name,
          label,
          input_type,
          updated_at: new Date().toISOString() 
        }, 
        { onConflict: 'key' }
      );

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function getSiteSettingAction(key: string): Promise<{ success: boolean; value?: string; error?: string }> {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('site_settings'))
      .select('value')
      .eq('key', key)
      .maybeSingle();

    if (error) throw error;
    return { success: true, value: data?.value ?? undefined };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
