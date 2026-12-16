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
  const producerId = searchParams.get('producerId');

  try {
    let resolvedId = producerId;
    let matchedPosId: string | null = null;

    // Slug resolution — ilike não é accent-insensitive, por isso buscamos
    // todos os registros e comparamos via slugify (que remove acentos)
    if (!resolvedId && slug) {
      // 1) Tenta resolver pelo nome do POS
      const { data: allPos } = await supabaseAdmin
        .from(t('pos'))
        .select('id, name, producer_id, type, address, city, state, zip_code');

      const posFound = (allPos || []).find((p: any) => slugify(p.name || '') === slug);
      if (posFound?.producer_id) {
        resolvedId = posFound.producer_id;
        matchedPosId = posFound.id;

        // loja_fisica: retorna endereço, sem feiras
        if (posFound.type === 'loja_fisica') {
          return NextResponse.json({
            id: resolvedId,
            pos_id: matchedPosId,
            pos_type: 'loja_fisica',
            pos_address: posFound.address || null,
            pos_city: posFound.city || null,
            pos_state: posFound.state || null,
            fairs: [],
            zip_code: posFound.zip_code || null,
          });
        }
      } else {
        // 2) Fallback: resolve pelo stall_name do produtor
        const { data: allProducers } = await supabaseAdmin
          .from(t('producers'))
          .select('id, stall_name')
          .eq('status', 'active');

        const prodFound = (allProducers || []).find((p: any) => slugify(p.stall_name || '') === slug);
        if (!prodFound) {
          return NextResponse.json({ id: null, fairs: [], zip_code: null });
        }
        resolvedId = prodFound.id;
      }
    }

    if (!resolvedId) {
      return NextResponse.json({ error: 'Missing slug or producerId' }, { status: 400 });
    }

    // Get POS rows for this producer — if matchedPosId, use only that POS for fairs
    const posQuery = supabaseAdmin
      .from(t('pos'))
      .select('id, zip_code, type');

    const { data: posRows } = matchedPosId
      ? await posQuery.eq('id', matchedPosId)
      : await posQuery.eq('producer_id', resolvedId);

    if (!posRows || posRows.length === 0) {
      return NextResponse.json({ id: resolvedId, fairs: [], zip_code: null });
    }

    const zip_code = posRows[0].zip_code || null;
    const posIds = posRows.map((p: any) => p.id);

    // Get fairs via pos_fairs
    const { data: posFairs } = await supabaseAdmin
      .from(t('pos_fairs'))
      .select('fair_id')
      .in('pos_id', posIds);

    if (!posFairs || posFairs.length === 0) {
      return NextResponse.json({ id: resolvedId, fairs: [], zip_code });
    }

    const fairIds = [...new Set(posFairs.map((pf: any) => pf.fair_id))];

    const { data: fairs } = await supabaseAdmin
      .from(t('fairs'))
      .select('id, name, city, state')
      .in('id', fairIds);

    return NextResponse.json({ id: resolvedId, fairs: fairs || [], zip_code });
  } catch (err: any) {
    console.error('[vendor-fairs] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
