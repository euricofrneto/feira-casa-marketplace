import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { buildWordWeights, computeScore, normalizeSearch } from '@/lib/searchScore';

const RADIUS_FETCH_CAP = 500;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      searchQuery,
      activeCategories = [],
      priceMin,
      priceMax,
      organicOnly,
      promoOnly,
      kitOnly,
      sortBy = 'newest',
      page = 1,
      pageSize = 6,
      region,
    } = body;

    const hasFilter = searchQuery || activeCategories.length > 0 || organicOnly || promoOnly || kitOnly || priceMin || priceMax;
    if (!hasFilter) {
      return NextResponse.json({ products: [], totalCount: 0, outOfRadiusProducts: [] });
    }

    // Resolve category slugs to IDs, expanding parent categories to include subcategory IDs
    let categoryIds: string[] = [];
    if (activeCategories.length > 0) {
      const { data: cats } = await supabaseAdmin
        .from('mktplace_feira_categories')
        .select('id, parent_id')
        .in('slug', activeCategories);
      const selectedIds = (cats ?? []).map((c: any) => c.id);
      // For parent categories (parent_id = null), also include their children
      const parentIds = (cats ?? []).filter((c: any) => !c.parent_id).map((c: any) => c.id);
      if (parentIds.length > 0) {
        const { data: subcats } = await supabaseAdmin
          .from('mktplace_feira_categories')
          .select('id')
          .in('parent_id', parentIds);
        categoryIds = [...new Set([...selectedIds, ...(subcats ?? []).map((c: any) => c.id)])];
      } else {
        categoryIds = selectedIds;
      }
    }

    let query: any = supabaseAdmin
      .from('mktplace_feira_products')
      .select(
        '*, producer:mktplace_feira_producers(stall_name), category:mktplace_feira_categories(name,slug)',
        { count: 'exact' }
      )
      .not('producer_id', 'is', null);

    if (categoryIds.length > 0) query = query.in('category_id', categoryIds);
    if (priceMin) query = query.gte('price', Number(priceMin));
    if (priceMax) query = query.lte('price', Number(priceMax));
    if (organicOnly) query = query.eq('is_organic', true);
    if (promoOnly) query = query.not('promotion_price', 'is', null);
    if (kitOnly) query = query.ilike('title', '%kit%');
    if (searchQuery) {
      const rawWords: string[] = (searchQuery as string).trim().split(/\s+/).filter((w: string) => w.length > 1);
      // normalizeSearch strips accents + lowercases — matches the generated columns
      const words: string[] = [...new Set(rawWords.map(normalizeSearch))].filter(Boolean);

      if (words.length === 0) {
        query = query.ilike('title_search', `%${normalizeSearch(searchQuery)}%`);
      } else {
        // OR logic: any word match qualifies the product
        // title_search / description_search are GENERATED columns: unaccent(lower(title/description))
        const orParts = words
          .flatMap((word: string) => [
            `title_search.ilike.%${word}%`,
            `description_search.ilike.%${word}%`,
          ])
          .join(',');
        query = query.or(orParts);
      }
    }

    if (sortBy === 'price_asc') query = query.order('price', { ascending: true });
    else if (sortBy === 'price_desc') query = query.order('price', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    if (!region) {
      query = query.limit(RADIUS_FETCH_CAP);
      const { data } = await query;
      let results = data ?? [];
      if (searchQuery && sortBy !== 'price_asc' && sortBy !== 'price_desc') {
        const ww = buildWordWeights(searchQuery);
        results = [...results]
          .map((p: any) => ({ p, s: computeScore(p.title_search ?? p.title, [p.description_search ?? p.description ?? ''], ww) }))
          .sort((a, b) => b.s - a.s)
          .map(({ p }) => p);
      }
      const start = (page - 1) * pageSize;
      return NextResponse.json({
        products: results.slice(start, start + pageSize),
        totalCount: results.length,
        outOfRadiusProducts: [],
      });
    }

    query = query.limit(RADIUS_FETCH_CAP);
    const { data: allMatches } = await query;
    const matches = allMatches ?? [];

    const producerIds = [...new Set(matches.map((p: any) => p.producer_id).filter(Boolean))];

    let posRows: any[] = [];
    if (producerIds.length > 0) {
      const { data: posData } = await supabaseAdmin
        .from('mktplace_feira_pos')
        .select('id, producer_id, lat, lng, city, mktplace_feira_pos_fairs(fair:fair_id(latitude, longitude, city))')
        .in('producer_id', producerIds);
      posRows = posData ?? [];
    }

    const posById = new Map(posRows.map((p: any) => [p.id, p]));
    const posByProducer = new Map<string, any[]>();
    posRows.forEach((p: any) => {
      const arr = posByProducer.get(p.producer_id) || [];
      arr.push(p);
      posByProducer.set(p.producer_id, arr);
    });

    function normCity(s: string) {
      return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }
    function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
      const R = 6371;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a = Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    const regionCity = region.label ? normCity(region.label) : '';

    const withinRadius: any[] = [];
    const outside: any[] = [];

    for (const prod of matches) {
      const candidates: any[] = prod.pos_id && posById.has(prod.pos_id)
        ? [posById.get(prod.pos_id)]
        : (posByProducer.get(prod.producer_id) || []);

      let minKm: number | null = null;
      let cityMatch = false;

      for (const pos of candidates) {
        if (typeof pos.lat === 'number' && typeof pos.lng === 'number') {
          const km = haversineKm(region.lat, region.lng, pos.lat, pos.lng);
          if (minKm === null || km < minKm) minKm = km;
        }
        if (pos.city && regionCity && normCity(pos.city) === regionCity) cityMatch = true;
        for (const pf of pos.mktplace_feira_pos_fairs || []) {
          const fair = pf.fair;
          if (fair?.latitude != null && fair?.longitude != null) {
            const km = haversineKm(region.lat, region.lng, fair.latitude, fair.longitude);
            if (minKm === null || km < minKm) minKm = km;
          }
          if (fair?.city && regionCity && normCity(fair.city) === regionCity) cityMatch = true;
        }
      }

      if (minKm !== null) {
        (minKm <= region.radius ? withinRadius : outside).push(prod);
      } else {
        // No coordinates found — show in main results (city match or unknown location)
        withinRadius.push(prod);
      }
    }

    if (searchQuery && sortBy !== 'price_asc' && sortBy !== 'price_desc') {
      const ww = buildWordWeights(searchQuery);
      const sc = (p: any) => computeScore(p.title_search ?? p.title, [p.description_search ?? p.description ?? ''], ww);
      withinRadius.sort((a, b) => sc(b) - sc(a));
      outside.sort((a, b) => sc(b) - sc(a));
    }

    const start = (page - 1) * pageSize;
    return NextResponse.json({
      products: withinRadius.slice(start, start + pageSize),
      totalCount: withinRadius.length,
      outOfRadiusProducts: outside,
    });
  } catch (err: any) {
    console.error('[search/products] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
