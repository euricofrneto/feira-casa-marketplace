'use server';
import 'server-only';

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

const TRACKING_KEY = 'tracking_config';

async function getTrackingConfig() {
  const { data } = await supabaseAdmin
    .from(getTableName('site_settings'))
    .select('value')
    .eq('key', TRACKING_KEY)
    .maybeSingle();
  return (data?.value as Record<string, any>) ?? {};
}

export interface PixelEventStat {
  event_name: string;
  count: number;
}

export interface PixelAnalytics {
  events: PixelEventStat[];
  period_days: number;
  pixel_id: string;
  fetched_at: string;
}

export interface BimAnalyticsData {
  pixel: PixelAnalytics | null;
  pixel_error: string | null;
  hotjar_site_id: string;
  hotjar_active: boolean;
  ga4_measurement_id: string;
  ga4_active: boolean;
}

export async function fetchBimAnalyticsAction(periodDays = 7): Promise<{ success: boolean; data?: BimAnalyticsData; error?: string }> {
  try {
    await requireAdmin();

    const cfg = await getTrackingConfig();
    const pixelId = cfg.meta_pixel_id as string | undefined;
    const accessToken = cfg.meta_access_token as string | undefined;

    let pixel: PixelAnalytics | null = null;
    let pixel_error: string | null = null;

    if (pixelId && accessToken) {
      try {
        const endTime = Math.floor(Date.now() / 1000);
        const startTime = endTime - periodDays * 86400;

        const url = new URL(`https://graph.facebook.com/v20.0/${pixelId}/stats`);
        url.searchParams.set('aggregation', 'event');
        url.searchParams.set('start_time', String(startTime));
        url.searchParams.set('end_time', String(endTime));
        url.searchParams.set('access_token', accessToken);

        const res = await fetch(url.toString(), { next: { revalidate: 300 } });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          pixel_error = errBody?.error?.message ?? `HTTP ${res.status}`;
        } else {
          const json = await res.json();
          const events: PixelEventStat[] = (json.data ?? []).map((item: any) => ({
            event_name: item.type ?? item.name ?? 'unknown',
            count: Number(item.count ?? 0),
          }));
          events.sort((a, b) => b.count - a.count);
          pixel = { events, period_days: periodDays, pixel_id: pixelId, fetched_at: new Date().toISOString() };
        }
      } catch (e: any) {
        pixel_error = e.message;
      }
    } else {
      pixel_error = !pixelId ? 'Pixel ID não configurado.' : 'Access Token não configurado.';
    }

    return {
      success: true,
      data: {
        pixel,
        pixel_error,
        hotjar_site_id: (cfg.hotjar_site_id as string) ?? '',
        hotjar_active: Boolean(cfg.hotjar_active),
        ga4_measurement_id: (cfg.ga4_measurement_id as string) ?? '',
        ga4_active: Boolean(cfg.ga4_active),
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
