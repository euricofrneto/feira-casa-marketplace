import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const TABLE_PREFIX = 'mktplace_feira_';
const t = (name: string) => `${TABLE_PREFIX}${name}`;

export const revalidate = 60; // ISR: revalida a cada 60s no servidor

export async function GET() {
  try {
    // All 5 queries in parallel — no sequential waterfall
    const [producersRes, fairsRes, posFairsRes, posRowsRes, profilesRes] = await Promise.all([
      supabaseAdmin.from(t('producers')).select('id, stall_name, banner_url').eq('status', 'active'),
      supabaseAdmin.from(t('fairs')).select('id, name, city, state, operating_days').eq('is_active', true).order('name'),
      supabaseAdmin.from(t('pos_fairs')).select('pos_id, fair_id'),
      supabaseAdmin.from(t('pos')).select('id, producer_id, banner_url, name'),
      supabaseAdmin.from('mktplace_feira_partners').select('id, full_name, avatar_url, specialty'),
    ]);

    const producers = producersRes.data || [];
    const fairs = fairsRes.data || [];
    const posFairs = posFairsRes.data || [];
    const posRows = posRowsRes.data || [];
    const profiles = profilesRes.data || [];

    const res = NextResponse.json({ producers, fairs, posFairs, posRows, profiles });
    res.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
