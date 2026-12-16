'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// Dados 100% públicos (vitrine) — sem requireUser/requireAdmin. Objetivo
// desta camada não é controle de acesso (já era tudo público antes, lido
// com a chave anon do navegador), é só parar de expor a URL/schema do
// Supabase diretamente no Network tab do usuário final.

const DAY_ORDER = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const PT_DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function getNowPT(): { dayPT: string; nowTime: string; tomorrowPT: string } {
  const d = new Date();
  const dayPT = PT_DAYS[d.getDay()];
  const tomorrowDate = new Date(d);
  tomorrowDate.setDate(d.getDate() + 1);
  const tomorrowPT = PT_DAYS[tomorrowDate.getDay()];
  return {
    dayPT,
    nowTime: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    tomorrowPT,
  };
}

function hasEnded(operating_hours: string | null, todayPT: string, nowTime: string): boolean {
  if (!operating_hours) return false;
  try {
    const parsed = JSON.parse(operating_hours);
    if (typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entry = Object.entries(parsed as Record<string, { start: string; end: string }>)
        .find(([day]) => day.toLowerCase().startsWith(todayPT.slice(0, 4).toLowerCase()));
      if (!entry) return false;
      return nowTime > entry[1].end;
    }
  } catch {
    const m = operating_hours.match(/(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/);
    if (m) return nowTime > m[2];
  }
  return false;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeStr(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export type RegionFilter = { lat?: number; lng?: number; radius?: number; label?: string } | null;

const HOMEPAGE_EMPTY = {
  success: true as const,
  weekPromos: [], featured: [], recipes: [], fairs: [], vendors: [], banners: [],
  todayDealsByFair: [], novosProdutos: [], destaques: [], nearbyVendors: [],
};

export async function fetchHomepageDataAction(region: RegionFilter) {
  const timeout = new Promise<typeof HOMEPAGE_EMPTY>((resolve) =>
    setTimeout(() => {
      console.warn('[homepage] Supabase timeout (8s) — retornando payload vazio');
      resolve(HOMEPAGE_EMPTY);
    }, 8000)
  );
  return Promise.race([_fetchHomepageData(region), timeout]);
}

async function _fetchHomepageData(region: RegionFilter) {
  try {
    const { dayPT, nowTime, tomorrowPT } = getNowPT();

    const [promosRes, featuredRes, recipesRes, fairsRes, vendorsRes, allFairsRes, bannersRes] = await Promise.all([
      supabaseAdmin
        .from(getTableName('products'))
        .select('*, producer:producer_id!inner(stall_name, status), category:category_id(name,slug)')
        .eq('is_active', true)
        .eq('producer.status', 'active')
        .or('promotion_price.not.is.null,is_on_promotion.eq.true')
        .limit(8),
      supabaseAdmin
        .from(getTableName('products'))
        .select('*, producer:producer_id!inner(stall_name, status), category:category_id(name,slug)')
        .eq('is_active', true)
        .eq('producer.status', 'active')
        .or('is_featured.eq.true,created_at.not.is.null')
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(8),
      supabaseAdmin.from(getTableName('recipes')).select('*').limit(4),
      supabaseAdmin.from(getTableName('fairs')).select('*').eq('is_active', true),
      (async () => {
        const subsRes = await supabaseAdmin.from('mktplace_feira_subscriptions').select('user_id').eq('status', 'ativo');
        const activeUserIds = (subsRes.data?.map((s: any) => s.user_id) || []).filter(Boolean);

        let query = supabaseAdmin.from('mktplace_feira_partners_public').select('*').eq('user_type', 'vendor');
        if (activeUserIds.length > 0) {
          query = query.or(`id.in.(${activeUserIds.join(',')}),is_sponsored.eq.true`);
        } else {
          query = query.eq('is_sponsored', true);
        }
        const result = await query.limit(10);
        if (result.data && result.data.length > 0) return result;

        return supabaseAdmin.from('mktplace_feira_partners_public').select('*').eq('user_type', 'vendor').limit(10);
      })(),
      supabaseAdmin
        .from(getTableName('fairs'))
        .select('id, name, address, neighborhood, city, state, operating_hours, operating_days, image_url, is_active, latitude, longitude')
        .eq('is_active', true),
      supabaseAdmin
        .from(getTableName('banners'))
        .select('*')
        .in('position', ['mid-content', 'sidebar'])
        .eq('active', true)
        .order('updated_at', { ascending: false })
        .limit(4),
    ]);

    let weekPromos: any[] = promosRes.data || [];
    const featured: any[] = featuredRes.data || [];
    const recipes: any[] = recipesRes.data || [];
    const vendors: any[] = vendorsRes.data || [];
    const banners: any[] = bannersRes.data || [];

    const allFetchedFairs: any[] = fairsRes.data || [];
    let localFairs = allFetchedFairs.slice(0, 10);

    if (region?.lat && region?.lng) {
      const r = region.radius ?? 30;
      const regionCity = region.label ? normalizeStr(region.label) : '';
      localFairs = allFetchedFairs
        .filter((f) => {
          if (f.latitude && f.longitude) return haversineKm(region.lat!, region.lng!, f.latitude, f.longitude) <= r;
          return !!regionCity && normalizeStr(f.city || '') === regionCity;
        })
        .sort((a, b) => {
          const da = a.latitude && a.longitude ? haversineKm(region.lat!, region.lng!, a.latitude, a.longitude) : Infinity;
          const db = b.latitude && b.longitude ? haversineKm(region.lat!, region.lng!, b.latitude, b.longitude) : Infinity;
          return da - db;
        });
    }

    let activeFairs = localFairs.filter((f) => {
      const days: string[] = f.operating_days ?? [];
      const isToday = days.some((d) => d.toLowerCase() === dayPT.toLowerCase());
      return isToday && !hasEnded(f.operating_hours, dayPT, nowTime);
    });
    if (activeFairs.length === 0) {
      activeFairs = localFairs.filter((f) => {
        const days: string[] = f.operating_days ?? [];
        return days.some((d) => d.toLowerCase() === tomorrowPT.toLowerCase());
      });
    }

    let todayDealsByFair: any[] = [];
    let novosProdutos: any[] = [];
    let destaques: any[] = [];
    let nearbyVendors: any[] = [];
    let enrichedRecipes: any[] = [];

    // Helper to populate sections from a product list + producer ids
    async function loadRegionProducts(regionProducerIds: string[], fairProducerPosMap: Map<string, Map<string, string>>) {
      const { data: prods } = await supabaseAdmin
        .from(getTableName('products'))
        .select('*, producer:producer_id!inner(stall_name, status), category:category_id(name,slug)')
        .in('producer_id', regionProducerIds)
        .eq('is_active', true)
        .eq('producer.status', 'active')
        .order('price', { ascending: true });

      // todayDealsByFair: only from activeFairs (open today/tomorrow)
      if (activeFairs.length > 0) {
        const dealsByFair: any[] = [];
        for (const fair of activeFairs) {
          const producerPosMap = fairProducerPosMap.get(fair.id) ?? new Map();
          const producerIds = new Set(producerPosMap.keys());
          const fairProds = (prods ?? []).filter((p: any) => producerIds.has(p.producer_id));

          const productGroups = new Map<string, any[]>();
          for (const p of fairProds) {
            const key = p.title.toLowerCase().trim();
            if (!productGroups.has(key)) productGroups.set(key, []);
            productGroups.get(key)!.push(p);
          }

          if (productGroups.size > 0) {
            const dealsWithFairName = [];
            for (const prodsList of productGroups.values()) {
              prodsList.sort((a: any, b: any) => {
                const effA = a.promotion_price != null ? a.promotion_price : a.price;
                const effB = b.promotion_price != null ? b.promotion_price : b.price;
                return effA - effB;
              });
              const cheapestProd = prodsList[0];
              const posName = producerPosMap.get(cheapestProd.producer_id) || cheapestProd.producer?.stall_name;
              const fallbackImage = cheapestProd.image_url || prodsList.find((p: any) => p.image_url)?.image_url || null;

              const productVendors = prodsList.map((prod: any) => {
                const vPosName = producerPosMap.get(prod.producer_id) || prod.producer?.stall_name;
                const effPrice = prod.promotion_price != null ? prod.promotion_price : prod.price;
                return {
                  id: prod.id,
                  name: vPosName || 'Produtor Local',
                  rating: 5.0,
                  price: effPrice,
                  unit: prod.unit,
                  fair: fair.name,
                  stock: 'Disponível',
                  tags: prod.is_organic ? [{ label: 'Orgânico', icon: 'leaf' as const }] : [],
                };
              });

              const finalPosName = prodsList.length > 1 ? `${prodsList.length} Feirantes` : posName;
              dealsWithFairName.push({ ...cheapestProd, image_url: fallbackImage, fairName: fair.name, posName: finalPosName, vendors: productVendors });
            }
            dealsByFair.push({ fair, deals: dealsWithFairName.slice(0, 6) });
          }
        }
        todayDealsByFair = dealsByFair;
      }

      const allProds = prods ?? [];

      novosProdutos = [...allProds]
        .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 8);

      const featuredNearby = allProds.filter((p: any) => p.is_featured);
      destaques = (featuredNearby.length > 0 ? featuredNearby : [...allProds].reverse()).slice(0, 8);

      const promoFlaggedNearby = allProds.filter((p: any) => p.promotion_price != null || p.is_on_promotion);
      const promosNearby = promoFlaggedNearby.length > 0 ? promoFlaggedNearby : allProds;
      if (promosNearby.length > 0) weekPromos = promosNearby.slice(0, 8);

      nearbyVendors = vendors.filter((v: any) => regionProducerIds.includes(v.id));

      const producersWithProducts = Array.from(new Set(allProds.map((p: any) => p.producer_id).filter(Boolean))) as string[];
      if (producersWithProducts.length > 0) {
        enrichedRecipes = recipes.map((recipe: any) => {
          const chefNearby = !!recipe.chef_id && producersWithProducts.includes(recipe.chef_id);
          const targetProducerId = chefNearby
            ? recipe.chef_id
            : producersWithProducts[Math.floor(Math.random() * producersWithProducts.length)];
          const stallProducts = allProds.filter((p: any) => p.producer_id === targetProducerId).slice(0, 3);
          const stallName = stallProducts[0]?.producer?.stall_name || 'Feirante Local';
          return { ...recipe, stallName, stallIsChef: chefNearby, stallProducerId: targetProducerId, previewProducts: stallProducts };
        });
      }
    }

    // Use localFairs (all fairs in radius, any day) to get region producers — broader than activeFairs (open today only)
    const fairsForScope = localFairs.length > 0 ? localFairs : (region ? [] : allFetchedFairs.slice(0, 10));

    if (fairsForScope.length > 0) {
      const { data: posFairs } = await supabaseAdmin
        .from('mktplace_feira_pos_fairs')
        .select('fair_id, pos:pos_id!inner(producer_id, name, status)')
        .in('fair_id', fairsForScope.map((f) => f.id))
        .eq('pos.status', 'active');

      const fairProducerPosMap = new Map<string, Map<string, string>>();
      for (const pf of posFairs ?? []) {
        const pos = pf.pos as any;
        if (!pos?.producer_id) continue;
        if (!fairProducerPosMap.has(pf.fair_id)) fairProducerPosMap.set(pf.fair_id, new Map());
        fairProducerPosMap.get(pf.fair_id)!.set(pos.producer_id, pos.name);
      }

      const allProducerIds = [...new Set([...fairProducerPosMap.values()].flatMap((m) => [...m.keys()]))];
      if (allProducerIds.length > 0) {
        await loadRegionProducts(allProducerIds, fairProducerPosMap);
      }
    } else if (region?.lat && region?.lng) {
      // No fairs at all in radius — fallback: find producers via POS lat/lng directly
      const { data: nearbyPos } = await supabaseAdmin
        .from('mktplace_feira_pos')
        .select('producer_id, lat, lng')
        .not('lat', 'is', null)
        .not('lng', 'is', null);

      const r = region.radius ?? 30;
      const nearbyProducerIds = [...new Set(
        (nearbyPos ?? [])
          .filter((p: any) => typeof p.lat === 'number' && typeof p.lng === 'number' && haversineKm(region.lat!, region.lng!, p.lat, p.lng) <= r)
          .map((p: any) => p.producer_id)
          .filter(Boolean)
      )] as string[];

      if (nearbyProducerIds.length > 0) {
        await loadRegionProducts(nearbyProducerIds, new Map());
      }
    }

    return {
      success: true,
      weekPromos,
      featured,
      recipes: enrichedRecipes.length > 0 ? enrichedRecipes : recipes,
      fairs: localFairs,
      vendors,
      banners,
      todayDealsByFair,
      novosProdutos,
      destaques,
      nearbyVendors,
    };
  } catch (error: any) {
    return { success: false as const, error: error.message };
  }
}

export async function fetchCategoriesAction() {
  try {
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_categories')
      .select('id, name, slug, icon')
      .is('parent_id', null)
      .order('name');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function fetchActiveAdBannersAction() {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('ad_banners'))
      .select('*')
      .eq('ativo', true)
      .order('ordem');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

function slugify(str: string) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Resolve um slug de nome (ex: "paraiso-dos-queijos") para o UUID do producer. */
export async function resolveVendorSlugAction(slug: string): Promise<{ id: string | null }> {
  try {
    // Converte slug → padrão ilike para filtrar no banco (ex: "paraiso-dos-queijos" → "%paraiso%dos%queijos%")
    const pattern = '%' + slug.replace(/-/g, '%') + '%';
    const { data: producers } = await supabaseAdmin
      .from(getTableName('producers'))
      .select('id, stall_name')
      .eq('status', 'active')
      .ilike('stall_name', pattern);
    const match = (producers || []).find((p: any) => slugify(p.stall_name) === slug);
    return { id: match?.id ?? null };
  } catch {
    return { id: null };
  }
}

/** Resolve um slug de feira (ex: "eqs-206207-asa-sul") para o UUID da fair. */
export async function resolveFairSlugAction(slug: string): Promise<{ id: string | null }> {
  try {
    const pattern = '%' + slug.replace(/-/g, '%') + '%';
    const { data: fairs } = await supabaseAdmin
      .from(getTableName('fairs'))
      .select('id, name')
      .eq('is_active', true)
      .ilike('name', pattern);
    const match = (fairs || []).find((f: any) => slugify(f.name) === slug);
    return { id: match?.id ?? null };
  } catch {
    return { id: null };
  }
}

export async function getVendorProfilePublicAction(id: string) {
  try {
    const [partnerRes, producerRes, posRes] = await Promise.all([
      supabaseAdmin
        .from('mktplace_feira_partners_public')
        .select('id, full_name, business_name, specialty, avatar_url, status, created_at')
        .eq('id', id)
        .maybeSingle(),
      supabaseAdmin
        .from(getTableName('producers'))
        .select('banner_url')
        .eq('id', id)
        .maybeSingle(),
      supabaseAdmin
        .from(getTableName('pos'))
        .select('name, banner_url')
        .eq('producer_id', id)
        .limit(1)
        .maybeSingle(),
    ]);

    if (partnerRes.error) throw new Error(partnerRes.error.message);
    const posName = posRes.data?.name ?? null;
    const banner = producerRes.data?.banner_url ?? posRes.data?.banner_url ?? null;
    const data = partnerRes.data
      ? { ...partnerRes.data, business_name: posName || partnerRes.data.business_name, banner_url: banner }
      : null;
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getVendorProductsPublicAction(producerId: string, from: number, to: number) {
  try {
    const { data, count, error } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id, title, image_url, price, promotion_price, unit, is_active, is_variable, variations', { count: 'exact' })
      .eq('producer_id', producerId)
      .eq('is_active', true)
      .range(from, to);

    if (error) throw new Error(error.message);

    const products = data || [];
    const noImgTitles = [...new Set(products.filter((p: any) => !p.image_url).map((p: any) => p.title as string))];
    if (noImgTitles.length > 0) {
      const { data: catalog } = await supabaseAdmin
        .from(getTableName('products'))
        .select('title, image_url')
        .in('title', noImgTitles)
        .not('image_url', 'is', null)
        .like('image_url', 'http%');
      if (catalog && catalog.length > 0) {
        const catalogMap = new Map((catalog as any[]).map((c: any) => [c.title.toLowerCase(), c.image_url]));
        return {
          success: true,
          data: products.map((p: any) => ({ ...p, image_url: p.image_url || catalogMap.get(p.title.toLowerCase()) || null })),
          count: count || 0,
        };
      }
    }

    return { success: true, data: products, count: count || 0 };
  } catch (error: any) {
    return { success: false, error: error.message, data: [], count: 0 };
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Página pública /produto/[id]: produto ativo de feirante ativo, o CEP do PDV
// (para a trava de "feira diferente" do carrinho) e produtos relacionados.
export async function getProductPublicAction(id: string) {
  try {
    if (!UUID_RE.test(id)) return { success: true, data: null };

    const { data: product, error } = await supabaseAdmin
      .from(getTableName('products'))
      .select('*, producer:producer_id!inner(id, stall_name, status), category:category_id(name, slug)')
      .eq('id', id)
      .eq('is_active', true)
      .eq('producer.status', 'active')
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!product) return { success: true, data: null };

    const [posRes, relatedRes] = await Promise.all([
      supabaseAdmin
        .from(getTableName('pos'))
        .select('zip_code')
        .eq('producer_id', product.producer_id)
        .limit(1),
      (async () => {
        let q = supabaseAdmin
          .from(getTableName('products'))
          .select('id, title, price, promotion_price, unit, image_url, is_organic, description, producer_id, producer:producer_id!inner(stall_name, status)')
          .eq('is_active', true)
          .eq('producer.status', 'active')
          .neq('id', id)
          .limit(4);
        if (product.category_id) q = q.eq('category_id', product.category_id);
        return q;
      })(),
    ]);

    return {
      success: true,
      data: {
        product,
        cep: (posRes.data?.[0]?.zip_code as string | null) ?? null,
        related: relatedRes.data || [],
      },
    };
  } catch (error: any) {
    return { success: false, error: error.message, data: null };
  }
}
