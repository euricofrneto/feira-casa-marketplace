import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const t = (name: string) => `mktplace_feira_${name}`;

function slugify(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get('slug');
  const fairId = searchParams.get('id');

  try {
    let resolvedId = fairId;

    // Slug resolution
    if (!resolvedId && slug) {
      const pattern = `%${slug.replace(/-/g, '%')}%`;
      const { data: matches } = await supabaseAdmin
        .from(t('fairs'))
        .select('id, name')
        .eq('is_active', true)
        .ilike('name', pattern);
      const found = (matches || []).find((f: any) => slugify(f.name) === slug);
      if (!found) {
        return NextResponse.json({ fair: null, vendors: [] });
      }
      resolvedId = found.id;
    }

    if (!resolvedId) {
      return NextResponse.json({ error: 'Missing slug or id' }, { status: 400 });
    }

    // Load fair and vendors in parallel
    const [fairRes, posFairsRes] = await Promise.all([
      supabaseAdmin.from(t('fairs')).select('*').eq('id', resolvedId).maybeSingle(),
      supabaseAdmin.from(t('pos_fairs')).select('pos_id').eq('fair_id', resolvedId),
    ]);

    const fair = fairRes.data || null;
    const posFairs = posFairsRes.data || [];

    if (!posFairs.length) {
      return NextResponse.json({ id: resolvedId, fair, vendors: [] });
    }

    const posIds = posFairs.map((r: any) => r.pos_id);

    const posRes = await supabaseAdmin
      .from(t('pos'))
      .select('producer_id, banner_url')
      .in('id', posIds)
      .eq('status', 'active');

    const posRows = posRes.data || [];
    if (!posRows.length) {
      return NextResponse.json({ id: resolvedId, fair, vendors: [] });
    }

    const producerIds = [...new Set(posRows.map((r: any) => r.producer_id).filter(Boolean))];

    const posBannerMap: Record<string, string | null> = {};
    for (const pos of posRows) {
      if (pos.producer_id && pos.banner_url && !posBannerMap[pos.producer_id]) {
        posBannerMap[pos.producer_id] = pos.banner_url;
      }
    }

    const [producersRes, profilesData] = await Promise.all([
      supabaseAdmin
        .from(t('producers'))
        .select('id, stall_name, banner_url, is_verified, rating')
        .in('id', producerIds)
        .eq('status', 'active'),
      supabaseAdmin
        .from('mktplace_feira_profiles_public')
        .select('id, full_name, avatar_url')
        .in('id', producerIds),
    ]);

    const producers = producersRes.data || [];
    const profiles = profilesData.data || [];

    const vendors = producers.map((prod: any) => {
      const prof = profiles.find((p: any) => p.id === prod.id) || { full_name: null, avatar_url: null };
      return {
        id: prod.id,
        full_name: prof.full_name || prod.stall_name,
        business_name: prod.stall_name,
        specialty: 'Varejista',
        avatar_url: prof.avatar_url || null,
        banner_url: prod.banner_url || posBannerMap[prod.id] || null,
        status: 'Ativo',
      };
    });

    return NextResponse.json({ id: resolvedId, fair, vendors });
  } catch (err: any) {
    console.error('[feiras/detail] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
