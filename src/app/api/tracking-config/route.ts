import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// Rota pública (sem requireAdmin) — consumida por AnalyticsScripts.tsx em
// TODA página do site, não só no admin. Por isso só devolve os IDs de
// rastreamento (que já ficam expostos no HTML de qualquer página mesmo),
// nunca o access_token da Meta nem a chave de serviço do GA4.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { data } = await supabaseAdmin
    .from(getTableName('admin_settings'))
    .select('value')
    .eq('key', 'tracking_config')
    .maybeSingle();

  const v = data?.value || {};

  return NextResponse.json({
    ga4_measurement_id: v.ga4_active ? (v.ga4_measurement_id || '') : '',
    meta_pixel_id: v.meta_pixel_active ? (v.meta_pixel_id || '') : '',
    hotjar_site_id: v.hotjar_active ? (v.hotjar_site_id || '') : '',
    gtm_id: v.gtm_active ? (v.gtm_id || '') : '',
  });
}
