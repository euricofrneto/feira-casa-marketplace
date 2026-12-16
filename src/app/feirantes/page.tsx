import 'server-only';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import FeirantesClient, { type Vendor, type FairOption } from './FeirantesClient';
export { slugify } from '@/lib/slugify';

export const revalidate = 60;

const safeStr = (v: string | null | undefined) =>
  v && v !== 'null' && v !== 'undefined' ? v : null;

// Tipos de usuário que são compradores ou chefs — excluídos da lista pública de feirantes
const EXCLUDED_TYPES = '(b2c,cliente,comprador,chef,restaurante,atacadista,franqueado,logistica,delivery)';

export default async function FeirantesPage() {
  const [allPosRes, fairsRes, posFairsRes] = await Promise.all([
    // Busca todos os POS ativos (barraca + loja_fisica) — estes definem quem é feirante
    supabaseAdmin
      .from('mktplace_feira_pos')
      .select('id, producer_id, name, type, city, state, lat, lng, address, banner_url')
      .in('status', ['active', 'approved']),
    supabaseAdmin
      .from('mktplace_feira_fairs')
      .select('id, name, city, state, operating_days, latitude, longitude')
      .eq('is_active', true)
      .order('name'),
    supabaseAdmin
      .from('mktplace_feira_pos_fairs')
      .select('fair_id, pos_id, pos:pos_id(producer_id)'),
  ]);

  const allPos = allPosRes.data ?? [];
  const fairsData: FairOption[] = fairsRes.data ?? [];
  const posFairs = posFairsRes.data ?? [];

  // IDs únicos de feirantes com POS ativo
  const activePosProducerIds = [...new Set(
    (allPos as any[]).map((p: any) => p.producer_id).filter(Boolean)
  )] as string[];

  // Busca apenas os partners e producers que têm POS ativo
  const [partnersRes, producersRes] = activePosProducerIds.length > 0
    ? await Promise.all([
        supabaseAdmin
          .from('mktplace_feira_partners')
          .select('id, full_name, business_name, specialty, avatar_url, banner_url, status, city, user_type')
          .in('id', activePosProducerIds)
          .not('status', 'in', '(blocked,suspended,inactive,deleted,pending)')
          .not('user_type', 'in', EXCLUDED_TYPES),
        supabaseAdmin
          .from('mktplace_feira_producers')
          .select('id, banner_url')
          .in('id', activePosProducerIds),
      ])
    : [{ data: [] }, { data: [] }];

  const partners = partnersRes.data ?? [];
  const producers = producersRes.data ?? [];
  const physicalPos = (allPos as any[]).filter((p: any) => p.type === 'loja_fisica');

  // Mapa producer_id → partner / producer (para buscar avatar e banner do parceiro)
  const partnerMap: Record<string, any> = {};
  for (const p of partners as any[]) partnerMap[p.id] = p;
  const producerBannerMap: Record<string, string | null> = {};
  for (const pr of producers as any[]) producerBannerMap[pr.id] = safeStr(pr.banner_url);

  // POS IDs vinculados a alguma feira (aparecem mesmo sem city — vão para "fora do raio")
  const posIdsInFairs = new Set((posFairs as any[]).map((pf: any) => pf.pos_id).filter(Boolean));

  // 1 Vendor por POS ativo: exige producer_id aprovado em partnerMap; inclui se tem city OU vinculado a uma feira
  const vendors: Vendor[] = (allPos as any[])
    .filter((pos: any) => pos.producer_id && partnerMap[pos.producer_id] && (pos.city || posIdsInFairs.has(pos.id)))
    .map((pos: any) => {
      const partner = partnerMap[pos.producer_id];
      return {
        id: pos.id,
        producer_id: pos.producer_id ?? null,
        full_name: pos.name ?? 'Feirante',
        business_name: pos.name ?? 'Feirante',
        specialty: pos.type === 'loja_fisica' ? 'Loja Física' : 'Feirante',
        avatar_url: partner ? safeStr(partner.avatar_url) : null,
        banner_url:
          safeStr(pos.banner_url) ||
          producerBannerMap[pos.producer_id] ||
          (partner ? safeStr(partner.banner_url) : null),
        status: partner?.status || 'approved',
      } satisfies Vendor;
    })
    .sort((a: Vendor, b: Vendor) => (a.business_name || '').localeCompare(b.business_name || ''));

  // fair_id → pos_ids (vendors agora usam pos.id como ID)
  const fairVendorMapRaw: Record<string, Set<string>> = {};
  for (const pf of posFairs as any[]) {
    if (!pf.fair_id || !pf.pos_id) continue;
    if (!fairVendorMapRaw[pf.fair_id]) fairVendorMapRaw[pf.fair_id] = new Set();
    fairVendorMapRaw[pf.fair_id].add(pf.pos_id);
  }
  const fairVendorMap: Record<string, string[]> = {};
  for (const [fairId, set] of Object.entries(fairVendorMapRaw)) {
    fairVendorMap[fairId] = [...set];
  }

  // fair_id → operating_days
  const fairDaysMap: Record<string, string[]> = {};
  for (const f of fairsData) {
    fairDaysMap[f.id] = f.operating_days || [];
  }

  // pos.id → city (todos os POS, pois vendors agora usam pos.id como ID)
  const producerCityMap: Record<string, string> = {};
  for (const pos of allPos as any[]) {
    if (pos.id && pos.city) producerCityMap[pos.id] = pos.city;
  }

  // IDs (pos.id) de lojas físicas com endereço — abertas todos os dias, ignoram filtro de dia
  const physicalStoreProducerIds = (physicalPos as any[])
    .filter((p: any) => p.city)
    .map((p: any) => p.id as string);

  // pos.id → {lat, lng} para ordenação por distância
  const posLocationMap: Record<string, { lat: number; lng: number }> = {};
  for (const pos of allPos as any[]) {
    if (pos.id && pos.lat != null && pos.lng != null) {
      posLocationMap[pos.id] = { lat: pos.lat, lng: pos.lng };
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
      <Header />
      <FeirantesClient
        vendors={vendors}
        fairs={fairsData}
        fairVendorMap={fairVendorMap}
        fairDaysMap={fairDaysMap}
        producerCityMap={producerCityMap}
        physicalStoreProducerIds={physicalStoreProducerIds}
        posLocationMap={posLocationMap}
      />
      <Footer />
    </div>
  );
}
