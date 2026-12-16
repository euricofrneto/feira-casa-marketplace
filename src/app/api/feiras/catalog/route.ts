import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const t = (name: string) => `mktplace_feira_${name}`;

export const revalidate = 120;

export async function GET() {
  try {
    const [fairsRes, storesRes] = await Promise.all([
      supabaseAdmin.from(t('fairs')).select('*').eq('is_active', true).order('name'),
      supabaseAdmin
        .from(t('pos'))
        .select('*')
        .eq('type', 'loja_fisica')
        .not('lat', 'is', null)
        .not('lng', 'is', null),
    ]);

    return NextResponse.json({
      fairs: fairsRes.data || [],
      stores: storesRes.data || [],
    });
  } catch (err: any) {
    console.error('[feiras/catalog] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
