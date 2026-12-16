'use client';

import { useState, useEffect } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { ProductCard } from '@/components/ProductCard';
import { slugify } from '@/lib/slugify';
import CategoryGrid from '@/components/CategoryGrid';
import RotatingBanner from '@/components/RotatingBanner';
import styles from './page.module.css';
import Link from 'next/link';
import { ArrowRight, MapPin, Clock, Star, ShoppingBag, CalendarDays, Package } from 'lucide-react';
import { fetchHomepageDataAction } from '@/actions/storefront';

interface DBProduct {
  id: string;
  title: string;
  description?: string;
  price: number;
  unit: string;
  image_url: string;
  is_organic: boolean;
  promotion_price: number | null;
  stock: number;
  producer_id: string | null;
  category_id: string | null;
  created_at: string;
  producer?: { stall_name: string } | null;
  category?: { name: string; slug: string } | null;
  is_variable?: boolean;
  variations?: any[];
  fairName?: string;
  posName?: string;
  is_featured?: boolean;
  is_on_promotion?: boolean;
}

interface DBRecipe {
  id: string;
  title: string;
  description: string;
  image_url: string;
  prep_time: string;
  difficulty: string;
  chef_id: string | null;
  stallName?: string;
  stallIsChef?: boolean;
  stallProducerId?: string;
  previewProducts?: DBProduct[];
}

interface DBFair {
  id: string;
  name: string;
  address: string;
  neighborhood: string | null;
  city: string;
  state: string;
  operating_days: string[];
  operating_hours: string;
  image_url: string | null;
  is_active: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

interface DBPartner {
  id: string;
  full_name: string;
  business_name: string;
  user_type: string;
  status: string;
  avatar_url: string | null;
  is_sponsored?: boolean;
}

interface DBBanner {
  id: string;
  title: string;
  image_url: string;
  link_url?: string;
  position: string;
}

interface HomeData {
  weekPromos: DBProduct[];
  featured: DBProduct[];
  recipes: DBRecipe[];
  fairs: DBFair[];
  vendors: DBPartner[];
  banners: DBBanner[];
  todayDealsByFair: { fair: Pick<DBFair, 'id' | 'name' | 'neighborhood' | 'city' | 'operating_hours'>; deals: DBProduct[] }[];
  novosProdutos: DBProduct[];
  destaques: DBProduct[];
  nearbyVendors: DBPartner[];
}

interface Props {
  serverData: HomeData | null;
}

const DAY_ORDER = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

type FairDeal = {
  fair: Pick<DBFair, 'id' | 'name' | 'neighborhood' | 'city' | 'operating_hours'>;
  deals: DBProduct[];
};

function parseOperatingHours(raw: string | null): Array<{ label: string; start: string; end: string }> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return [{ label: raw, start: '', end: '' }];
    const entries = (Object.entries(parsed) as Array<[string, { start: string; end: string }]>)
      .sort((a, b) => {
        const ai = DAY_ORDER.findIndex(d => a[0].startsWith(d));
        const bi = DAY_ORDER.findIndex(d => b[0].startsWith(d));
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
    const groups: Array<{ days: string[]; start: string; end: string }> = [];
    for (const [day, hours] of entries) {
      const last = groups[groups.length - 1];
      const lastIdx = last ? DAY_ORDER.findIndex(d => last.days[last.days.length - 1].startsWith(d)) : -1;
      const curIdx = DAY_ORDER.findIndex(d => day.startsWith(d));
      if (last && last.start === hours.start && last.end === hours.end && curIdx === lastIdx + 1) {
        last.days.push(day);
      } else {
        groups.push({ days: [day], start: hours.start, end: hours.end });
      }
    }
    return groups.map(g => ({
      label: g.days.length === 1 ? g.days[0] : g.days.length === 2 ? `${g.days[0]} e ${g.days[1]}` : `${g.days[0]} a ${g.days[g.days.length - 1]}`,
      start: g.start,
      end: g.end,
    }));
  } catch {
    return [{ label: raw, start: '', end: '' }];
  }
}

function mapProduct(p: DBProduct) {
  const isPromo = p.promotion_price != null && (p.promotion_price as number) > 0;

  let basePrice = p.price;
  if (p.is_variable && (!basePrice || basePrice === 0) && p.variations?.length) {
    const varPrices = (p.variations as any[])
      .map(v => parseFloat(v.price))
      .filter(x => !isNaN(x) && x > 0);
    if (varPrices.length > 0) basePrice = Math.min(...varPrices);
  }

  return {
    id: p.id,
    title: p.title,
    description: p.description,
    price: isPromo ? (p.promotion_price as number) : basePrice,
    oldPrice: isPromo ? basePrice : undefined,
    unit: p.unit,
    imageUrl: p.image_url || '',
    isOrganic: p.is_organic,
    producer: p.posName || p.producer?.stall_name,
    producerId: p.producer_id || undefined,
    fairName: p.fairName,
    isVariable: p.is_variable,
    variations: p.variations,
  };
}

export default function HomeContent({ serverData }: Props) {
  const [todayDealsByFair, setTodayDealsByFair] = useState<FairDeal[]>(serverData?.todayDealsByFair || []);
  const [weekPromos, setWeekPromos] = useState<DBProduct[]>(serverData?.weekPromos || []);
  const [featured, setFeatured] = useState<DBProduct[]>(serverData?.featured || []);
  const [novosProdutos, setNovosProdutos] = useState<DBProduct[]>(serverData?.novosProdutos || []);
  const [destaques, setDestaques] = useState<DBProduct[]>(serverData?.destaques || []);
  const [nearbyVendors, setNearbyVendors] = useState<DBPartner[]>(serverData?.nearbyVendors || []);
  const [recipes, setRecipes] = useState<DBRecipe[]>(serverData?.recipes || []);
  const [fairs, setFairs] = useState<DBFair[]>(serverData?.fairs || []);
  const [vendors, setVendors] = useState<DBPartner[]>(serverData?.vendors || []);
  const [banners, setBanners] = useState<DBBanner[]>(serverData?.banners || []);
  const [isOffline, setIsOffline] = useState(false);
  const [hasRegion, setHasRegion] = useState(false);

  const [fairIndex, setFairIndex] = useState(0);
  const [vendorIndex, setVendorIndex] = useState(0);

  useEffect(() => {
    async function personalizeForRegion() {
      let region: { lat?: number; lng?: number; radius?: number; label?: string } | null = null;
      try {
        const saved = localStorage.getItem('feira_region');
        if (saved) region = JSON.parse(saved);
      } catch {}

      const hasRegionNow = !!(region?.lat && region?.lng);
      setHasRegion(hasRegionNow);

      if (!hasRegionNow) return;

      // Limpa dados SSR que podem ser de fora do raio — evita flash de feiras/produtos errados
      setFairs([]);
      setTodayDealsByFair([]);

      try {
        const res = await fetchHomepageDataAction(region);
        if (!res.success) return;

        if (res.weekPromos?.length) setWeekPromos(res.weekPromos as DBProduct[]);
        if (res.featured?.length) setFeatured(res.featured as DBProduct[]);
        if (res.recipes?.length) setRecipes(res.recipes as DBRecipe[]);
        if (res.vendors?.length) setVendors(res.vendors as DBPartner[]);
        if (res.banners?.length) setBanners(res.banners as DBBanner[]);
        // Sempre atualiza feiras (mesmo vazio = sem feiras no raio, não mostrar feiras de fora)
        setFairs((res.fairs as DBFair[]) ?? []);
        setTodayDealsByFair((res.todayDealsByFair as FairDeal[]) ?? []);
        if (res.novosProdutos?.length) setNovosProdutos(res.novosProdutos as DBProduct[]);
        if (res.destaques?.length) setDestaques(res.destaques as DBProduct[]);
        if (res.nearbyVendors?.length) setNearbyVendors(res.nearbyVendors as DBPartner[]);
      } catch (err: any) {
        if (err?.message === 'fetch failed' || err?.message?.includes('Failed to fetch')) {
          setIsOffline(true);
        }
      }
    }
    personalizeForRegion();
  }, []);

  // Auto-rotate fairs every 5s
  useEffect(() => {
    if (fairs.length <= 1) return;
    const timer = setInterval(() => {
      setFairIndex(i => (i + 1) % fairs.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [fairs]);

  // Auto-rotate vendors every 6s
  useEffect(() => {
    if (vendors.length <= 1) return;
    const timer = setInterval(() => {
      setVendorIndex(i => (i + 1) % vendors.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [vendors]);

  const currentFair = fairs[fairIndex] || null;
  const currentVendor = vendors[vendorIndex] || null;

  const STATIC_MAP_IMG = 'https://lh3.googleusercontent.com/aida-public/AB6AXuBASNv9n7XlcEB3YyXwI8I9ZjpmshY9HQShTR6L18l3AA8p18Z96kmZQ-5KkFG5-qsiIwYMU60q8hjJXhjBIiM958BoChobhCsZ-xdnQ1KqS0uh7iKTT5R0UIT8mnFpGA_ZFvB1ScK69y5e8teGk7DyTL912x4NIp6g6W5nfWn-Yiz8uTfF-27-gdH0yfCumZi7Qv50pvmMHLGpodLcjE0f8axnj_jEo1EbP5bYOXTCTKxoPU7n76PaaSPBAGtsvzWJs9VRG6wpEvc';

  const staticRecipes: DBRecipe[] = [
    {
      id: 'r1',
      title: 'Sopa de Legumes da Vovó',
      description: 'Uma receita clássica usando os melhores ingredientes da feira.',
      image_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCoBPD_Am0blcg8SURE3cT3kZ5Gvwm4ZvnV74nYnodQbLs931I0vcVlCPVTmiNJ34cGvcMcL9bOzhtM2rkHzp7vTeN06RMHE-HmVB8nAiPXEKkfh51PerYGCKa668aSLctamxU-yCgQVyBisfsJW29yVKfIb2J-tKq3V31gA3Yna4fvGmIcLKuB_43iiB9tUXXIRa8cv0kTq_UlR1nhhs3VCmMn-_cCl_Xyrut0Tn9g7w-UT9mZeP6cTaygwG4SpGY2gQ7Rls9awQg',
      prep_time: '40min',
      difficulty: 'Fácil',
      chef_id: null,
    },
    {
      id: 'r2',
      title: 'Salada de Frutas Tropical',
      description: 'Refrescante e direta do pomar dos nossos feirantes.',
      image_url: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDMgrrD2slpYSx8pWc1gNjgHfANRH6i2HbOgZefEWOVDzIPNqsMD9Tir785dYYFKLRxfo5pyQesT9xGN8NntTvAEvibwE3D8v7O3dTWakUiMOkFRseKeiQJ2hIjgayFY3D_5M0BMP0rTtTA_KYH8wToKAd1bu0r2LWiUI-kRumwjweeU0XaUC_jb1FsB697ZHHS7axoVa10nYAoPqB_sPp6SY3bvqpXQchv4lctySeKlS5LXbu9eq8zTH3bAGJ_7odvMuwG2uAS43I',
      prep_time: '15min',
      difficulty: 'Fácil',
      chef_id: null,
    },
  ];

  const displayRecipes = recipes.length > 0 ? recipes : staticRecipes;

  return (
    <div className={styles.page}>
      <Header />

      {isOffline && (
        <div className="bg-[#ffdad6] text-[#93000d] px-6 py-3 flex items-center justify-center gap-2 text-sm font-bold w-full fixed top-16 z-40 shadow-sm border-b border-[#93000d]/20">
          ⚠️ Sistema em modo offline. Verifique sua conexão com a internet ou o status do servidor.
        </div>
      )}

      <main className={styles.main}>
        {/* 1. Hero — rotating ad banner */}
        <section className={styles.hero}>
          <RotatingBanner />
        </section>

        {/* 2. Categories */}
        <section className={styles.categories}>
          <CategoryGrid />
        </section>

        {/* 3. Bento Grid */}
        <div className={styles.bentoGrid}>
          {/* Left Sidebar */}
          <aside className={styles.sidebar}>
            {/* Nearest Fair Card */}
            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <MapPin className="text-primary" size={20} />
                <h2>Feira mais próxima</h2>
              </div>

              {currentFair ? (
                <>
                  <div className={styles.mapPreview}>
                    <img
                      src={currentFair.image_url || STATIC_MAP_IMG}
                      alt={currentFair.name}
                    />
                    <span className={styles.mapLabel}>{currentFair.name.toUpperCase()}</span>
                  </div>
                  <div className={styles.fairInfo}>
                    {parseOperatingHours(currentFair.operating_hours).map((slot, i) => (
                      <div key={i} className={styles.infoRow}>
                        <CalendarDays size={16} />
                        <div>
                          <p><strong>{slot.label}</strong></p>
                          {slot.start && (
                            <p style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                              <Clock size={12} />
                              {slot.start} – {slot.end}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                    {!currentFair.operating_hours && currentFair.operating_days?.length > 0 && (
                      <div className={styles.infoRow}>
                        <CalendarDays size={16} />
                        <p><strong>{currentFair.operating_days.join(', ')}</strong></p>
                      </div>
                    )}
                    <div className={styles.infoRow}>
                      <MapPin size={16} />
                      <p>{currentFair.address}{currentFair.neighborhood ? ` - ${currentFair.neighborhood}` : ''}</p>
                    </div>
                    {fairs.length > 1 && (
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                        {fairs.map((_, i) => (
                          <button
                            key={i}
                            onClick={() => setFairIndex(i)}
                            style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              border: 'none',
                              background: i === fairIndex ? 'var(--color-primary, #0b612e)' : '#ccc',
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${currentFair.name} ${currentFair.address} ${currentFair.city}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.btnOutline}
                      style={{ textDecoration: 'none', textAlign: 'center', display: 'block' }}
                    >
                      Como chegar
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <div className={styles.mapPreview}>
                    <img src={STATIC_MAP_IMG} alt="Mapa" />
                    <span className={styles.mapLabel}>FEIRA DA VILA MARIANA</span>
                  </div>
                  <div className={styles.fairInfo}>
                    <div className={styles.infoRow}>
                      <CalendarDays size={16} />
                      <div>
                        <p><strong>Terças e Sábados</strong></p>
                        <p style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                          <Clock size={12} />
                          07:00 – 13:00
                        </p>
                      </div>
                    </div>
                    <div className={styles.infoRow}>
                      <MapPin size={16} />
                      <p>Rua Joaquim Távora, 1200 - São Paulo</p>
                    </div>
                    <a
                      href="https://www.google.com/maps/search/?api=1&query=Rua+Joaquim+Tavora+1200+Sao+Paulo"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.btnOutline}
                      style={{ textDecoration: 'none', textAlign: 'center', display: 'block' }}
                    >
                      Como chegar
                    </a>
                  </div>
                </>
              )}
            </div>

            {/* Featured Producer / Vendor Card */}
            <div className={`${styles.card} ${styles.featuredProducer}`}>
              {currentVendor?.is_sponsored && <span className={styles.badge}>PATROCINADO</span>}

              {currentVendor ? (
                <>
                  <div className={styles.producerHeader}>
                    <div className={styles.avatar}>
                      {currentVendor.avatar_url ? (
                        <img src={currentVendor.avatar_url} alt={currentVendor.business_name} />
                      ) : (
                        <div style={{
                          width: '100%',
                          height: '100%',
                          background: 'linear-gradient(135deg, #0b612e, #4aa15d)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontWeight: '800',
                          fontSize: '22px',
                        }}>
                          {currentVendor.business_name?.charAt(0) || '?'}
                        </div>
                      )}
                    </div>
                    <div>
                      <h3>{currentVendor.business_name || currentVendor.full_name}</h3>
                      <div className={styles.rating}>
                        {[1, 2, 3, 4, 5].map(i => (
                          <Star key={i} size={14} fill="currentColor" />
                        ))}
                        <span>(5.0)</span>
                      </div>
                    </div>
                  </div>
                  <p className={styles.quote}>&quot;Produtos frescos direto da feira para sua mesa.&quot;</p>
                  {vendors.length > 1 && (
                    <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '12px' }}>
                      {vendors.map((_, i) => (
                        <button
                          key={i}
                          onClick={() => setVendorIndex(i)}
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            border: 'none',
                            background: i === vendorIndex ? 'var(--color-primary, #0b612e)' : '#ccc',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>
                  )}
                  <Link href={`/feirantes/${slugify(currentVendor.business_name || currentVendor.full_name || 'feirante')}`} className={styles.btnSecondary} style={{ display: 'block', textDecoration: 'none', textAlign: 'center' }}>Ver Banca Completa <ArrowRight size={16} /></Link>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'var(--color-surface-variant, #dee5d9)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '8px' }}>
                    <Star size={24} fill="var(--color-outline, #707a6f)" color="var(--color-outline, #707a6f)" />
                  </div>
                  <h3 style={{ fontSize: '16px', color: 'var(--color-on-surface, #1a1c19)' }}>Nenhum destaque</h3>
                  <p style={{ fontSize: '13px', color: 'var(--color-outline, #707a6f)' }}>Não há feirantes em destaque no momento.</p>
                </div>
              )}
            </div>
          </aside>

          {/* Right Content */}
          <section className={styles.content}>
            {/* Ofertas de Hoje */}
            <div>
              <div className={styles.sectionHeader}>
                <h2>Ofertas em Destaque de Hoje</h2>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#888', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
                  Feiras Próximas
                </span>
              </div>

              {todayDealsByFair.length > 0 ? (
                todayDealsByFair.map((fairDeal) => (
                  <div key={fairDeal.fair.id} style={{ marginBottom: '32px' }}>
                    <div style={{ marginBottom: '16px', paddingBottom: '8px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                      <h3 style={{ fontSize: '20px', fontWeight: '800', color: '#1e293b' }}>
                        {fairDeal.fair.name}
                      </h3>
                      <p style={{ fontSize: '14px', color: '#64748b', fontWeight: '600' }}>
                        • Feirantes da região {fairDeal.fair.neighborhood || fairDeal.fair.city}
                      </p>
                    </div>
                    <div className={styles.productsGrid}>
                      {fairDeal.deals.map(p => <ProductCard key={p.id} {...mapProduct(p)} />)}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ padding: '40px 0', textAlign: 'center', color: '#aaa' }}>
                  <Package size={32} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
                  <p style={{ fontWeight: 700, fontSize: '14px' }}>Nenhuma oferta de feira próxima hoje</p>
                  <p style={{ fontSize: '12px', marginTop: '4px' }}>Tente alterar sua localização ou verifique os dias de feira</p>
                </div>
              )}
            </div>

            {/* Última Compra */}
            <div style={{ marginTop: '48px' }}>
              <div className={styles.sectionHeader}>
                <h2>Sua Última Compra</h2>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#888', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }} />
                  Repetir pedido
                </span>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '24px', padding: '24px', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 min-content' }}>
                  <p style={{ fontSize: '13px', fontWeight: 800, color: '#1e293b', marginBottom: '4px' }}>Feira de Terça - Vila Mariana</p>
                  <p style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Entregue em 12/07/2026</p>
                  <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                    <span style={{ fontSize: '11px', background: '#e2e8f0', padding: '4px 8px', borderRadius: '8px', fontWeight: 700, color: '#475569' }}>Cenoura Orgânica</span>
                    <span style={{ fontSize: '11px', background: '#e2e8f0', padding: '4px 8px', borderRadius: '8px', fontWeight: 700, color: '#475569' }}>Tomate Italiano</span>
                    <span style={{ fontSize: '11px', background: '#e2e8f0', padding: '4px 8px', borderRadius: '8px', fontWeight: 700, color: '#475569' }}>+3 itens</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ fontSize: '18px', fontWeight: 900, color: '#125d30' }}>R$ 45,90</p>
                  <button className={styles.btnSecondary} style={{ marginTop: '12px', padding: '8px 16px', fontSize: '12px' }}>
                    Adicionar ao Carrinho
                  </button>
                </div>
              </div>
            </div>

            {/* 4 Banner Tiles */}
            <div className={styles.bannersGrid}>
              <Link href="/search?category=organicos" className={styles.banner}>
                <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuB6QcBF7CpDEQQGKp5WZn1G5UGS-uULEdkJvUMKfQ-oCrezUCXHT1WHhSDH1SXn_2WYYxmS-FfUPg3a4JCTZDcdLTNTB36lTGQsO6JE7Mr-dTd-6PrvIdkmDyHdxG9vaZaJHfpS9thSSCGNvqG7PLrkjDpXSx64R3Bz4pxynXPMDl3HPtqa0jeQTnMNnNmN1UJuQkuBDkIE_qVPHcmH3ypTb3DD5A1vpEH-dwxCAbUdXnybRtq8M2uQxFEd-klR84ROW1fJ-LptT4M" alt="Orgânicos" />
                <div className={styles.bannerContent}><span>Orgânicos</span></div>
              </Link>
              <Link href="/search?category=temperos" className={styles.banner}>
                <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuC0IcpLO2buPDC37z7vfUbL050hPu3GSTjEGERao_NcygozlDXkZU-n4Hh-_6ujKrvYdE3wRtEWEB7ATBgaktAt6CXhST_5t1ZGMIGUTaaHlMKON8O7-rLWEyNsnLgC0F-zSQPrGno7f3J3_mYFlIpzMrIGfFWo7NDHt7apncTicutHjhHdIruts33D0AfK4p4_sughWGpxe5QYO56XzQZyEKyDsSxkRp1D2Qwp4J1EQ7GbHxt1fX61eixtAHm7pvH2GZJaVrrJd8g" alt="Temperos" />
                <div className={styles.bannerContent}><span>Temperos do Mundo</span></div>
              </Link>
              <Link href="/search?category=kit-pastel" className={styles.banner}>
                <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAX3ryE0F7w1TLmKuxxWGTgM-OQ2X8LyXlpPIuUl3hgwl6eNm2JutuVyxTI4jVcS-0mSyFa_O-PpjVyw-dpQ9QxFgSC1Md56Y2P9IhGCJqFxZPhhvT9xDfJ1K29Op4yQTexGR4aa1cYcTpP2swO_-yAbgFgN28IIcKbjwx_cGH7oJkLeybX2UUnk6dssnp1HdEvS9hNmPEu2yShYOIExuh9iBxxCl66r0vWVEw6XwwU2xS141hiXMZqBEMCerfXrhQFR7PgbRzy7NI" alt="Pastel" />
                <div className={styles.bannerContent}><span>Kit Pastel</span></div>
              </Link>
              <Link href="/search?category=ofertas-dia" className={styles.banner}>
                <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuAm6ZiU0ov7XrTtbr2oUYHarA9bWdLYUMuf8HijtcIRJUxQY2HWOL5hNsCGKS_CZ_Dv7ice62I4a2z0qb0QTBvEHNizAc37ItLKLC2e0UgNtzO6IqqVggKy02DewVFEUPFTacqqKR5oW1QNOi9SgOoKKV6XQoWSEkya72g0QtODmJ3hAFbq4-2OizEIcmH_GeLCxnBQIagCjEscjrLL7JNi1wFHMsXbO5iE4W2jyzJkBdsx6HmjB6_ywfRUP2vuCTYCaPlMVNW_jDQ" alt="Ofertas" />
                <div className={styles.bannerContent}><span>Ofertas do Dia</span></div>
              </Link>
            </div>
          </section>
        </div>

        {/* Últimos Cadastrados */}
        {(novosProdutos.length > 0 || (!hasRegion && featured.length > 0)) && (
          <section style={{ marginTop: '56px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div>
                <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: '800' }}>
                  Novos Produtos
                </h2>
                <p style={{ fontSize: '13px', color: '#888', fontWeight: 600, marginTop: '2px' }}>
                  Recém adicionados pelos feirantes {novosProdutos.length > 0 ? 'perto de você' : ''}
                </p>
              </div>
              <Link href="/search" style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary, #0b612e)', fontWeight: '700', fontSize: '14px', textDecoration: 'none' }}>
                Ver tudo <ArrowRight size={16} />
              </Link>
            </div>
            <div className={styles.productsGrid}>
              {(novosProdutos.length > 0 ? novosProdutos : featured).slice(0, 8).map(p => <ProductCard key={p.id} {...mapProduct(p)} />)}
            </div>
          </section>
        )}

        {/* 4. Receitas do Chef — full width */}
        <section style={{ marginTop: '64px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: '800' }}>
              Receitas do Chef
            </h2>
            <Link href="/recipe" style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary, #0b612e)', fontWeight: '700', fontSize: '14px', textDecoration: 'none' }}>
              Todas as receitas <ArrowRight size={16} />
            </Link>
          </div>
          <div className={styles.recipesGrid}>
            {displayRecipes.slice(0, 4).map(recipe => {
              const stallHref = recipe.stallProducerId
                ? `/feirantes/${slugify(recipe.stallName || 'feirante')}`
                : `/recipe/${recipe.id}`;
              return (
              <div key={recipe.id} className={styles.recipeCard}>
                <Link href={`/recipe/${recipe.id}`} className={styles.recipeImage} style={{ textDecoration: 'none' }}>
                  <img src={recipe.image_url || '/placeholder.jpg'} alt={recipe.title} />
                </Link>
                <div className={styles.recipeInfo}>
                  <Link href={`/recipe/${recipe.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <h3>{recipe.title}</h3>
                    <p>{recipe.description}</p>
                    <div className={styles.recipeTags}>
                      {recipe.prep_time && <span>{recipe.prep_time}</span>}
                      {recipe.difficulty && <span>{recipe.difficulty}</span>}
                    </div>
                  </Link>
                  {recipe.previewProducts && recipe.previewProducts.length > 0 && (
                    <div style={{ margin: '4px 0 12px' }}>
                      <p style={{ fontSize: '11px', fontWeight: 800, color: 'var(--color-primary, #0b612e)', margin: '0 0 6px' }}>
                        🥬 {recipe.stallIsChef ? `Barraca do Chef · ${recipe.stallName}` : `Ingredientes com ${recipe.stallName}`}
                      </p>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {recipe.previewProducts.map(p => (
                          <span key={p.id} style={{ fontSize: '11px', fontWeight: 600, background: '#f0f4f0', color: '#3a4a3a', padding: '4px 10px', borderRadius: '999px' }}>
                            {p.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <Link href={stallHref} style={{ textDecoration: 'none' }}>
                    <button className={styles.buyIngredients}>
                      Comprar Ingredientes <ShoppingBag size={14} />
                    </button>
                  </Link>
                </div>
              </div>
              );
            })}
          </div>
        </section>

        {/* 5. Promoção da Semana */}
        {(weekPromos.length > 0 || todayDealsByFair.flatMap(f => f.deals).length > 0) && (
        <section style={{ marginTop: '64px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: '800' }}>
              Promoção da Semana 🔥
            </h2>
            <Link href="/search?tipo=promocoes" style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary, #0b612e)', fontWeight: '700', fontSize: '14px', textDecoration: 'none' }}>
              Ver tudo <ArrowRight size={16} />
            </Link>
          </div>
          <div className={styles.productsGrid}>
            {weekPromos.length > 0
              ? weekPromos.slice(0, 4).map(p => <ProductCard key={p.id} {...mapProduct(p)} />)
              : (todayDealsByFair.flatMap(f => f.deals)).slice(0, 4).map(p => <ProductCard key={p.id} {...mapProduct(p)} />)
            }
          </div>
        </section>
        )}

        {/* 6. Banner Style 2 — Promotional category banners */}
        <section style={{ marginTop: '64px' }}>
          <div className={styles.dualBannerGrid}>
            {banners.length > 0 ? banners.slice(0, 2).map((banner, index) => (
              <div key={banner.id} className={styles.dualBannerCard}>
                <div className={styles.dualBannerImage} style={{ backgroundImage: `url(${banner.image_url})` }}>
                </div>
                <div className={styles.dualBannerText}>
                  <h3 style={{ fontSize: '20px', fontWeight: '800', color: '#1b1c19', lineHeight: 1.2 }}>{banner.title}</h3>
                  <p style={{ fontSize: '13px', color: 'var(--color-on-surface-variant, #707a6f)', lineHeight: 1.5 }}>Aproveite essa oferta especial direto da feira.</p>
                  <Link
                    href={banner.link_url || '#'}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      color: 'white',
                      background: index === 0 ? '#0b612e' : '#b84a0c',
                      padding: '10px 18px',
                      borderRadius: '12px',
                      fontWeight: '700',
                      fontSize: '13px',
                      textDecoration: 'none',
                      width: 'fit-content',
                    }}
                  >
                    Acessar <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            )) : (
              <>
                <div className={styles.dualBannerCard}>
                  <div className={styles.dualBannerImage} style={{ background: 'linear-gradient(135deg, #1a5c1a 0%, #2e8b2e 50%, #4aa15d 100%)' }}>
                    <span style={{ fontSize: '64px' }}>🌿</span>
                  </div>
                  <div className={styles.dualBannerText}>
                    <h3 style={{ fontSize: '20px', fontWeight: '800', color: '#1b1c19', lineHeight: 1.2 }}>Hortifruti Orgânico</h3>
                    <p style={{ fontSize: '13px', color: 'var(--color-on-surface-variant, #707a6f)', lineHeight: 1.5 }}>Produtos certificados, cultivados sem agrotóxicos, direto da chácara para sua mesa.</p>
                    <Link
                      href="/search?category=organicos"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: 'white',
                        background: '#0b612e',
                        padding: '10px 18px',
                        borderRadius: '12px',
                        fontWeight: '700',
                        fontSize: '13px',
                        textDecoration: 'none',
                        width: 'fit-content',
                      }}
                    >
                      Ver orgânicos <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>

                <div className={styles.dualBannerCard}>
                  <div className={styles.dualBannerImage} style={{ background: 'linear-gradient(135deg, #b84a0c 0%, #e06820 50%, #f59240 100%)' }}>
                    <span style={{ fontSize: '64px' }}>🛒</span>
                  </div>
                  <div className={styles.dualBannerText}>
                    <h3 style={{ fontSize: '20px', fontWeight: '800', color: '#1b1c19', lineHeight: 1.2 }}>Kit Feira Completo</h3>
                    <p style={{ fontSize: '13px', color: 'var(--color-on-surface-variant, #707a6f)', lineHeight: 1.5 }}>Tudo que você precisa em um só kit — frutas, legumes, verduras e mais pelo melhor preço.</p>
                    <Link
                      href="/search?tipo=kit"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: 'white',
                        background: '#b84a0c',
                        padding: '10px 18px',
                        borderRadius: '12px',
                        fontWeight: '700',
                        fontSize: '13px',
                        textDecoration: 'none',
                        width: 'fit-content',
                      }}
                    >
                      Montar kit <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* 7. Feirantes em Destaque */}
        <section style={{ marginTop: '64px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: '800' }}>
              Feirantes em Destaque
            </h2>
            <Link href="/produtores" style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary, #0b612e)', fontWeight: '700', fontSize: '14px', textDecoration: 'none' }}>
              Ver todos <ArrowRight size={16} />
            </Link>
          </div>
          <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
            {(nearbyVendors.length > 0 ? nearbyVendors : (hasRegion ? [] : vendors)).length > 0
              ? (nearbyVendors.length > 0 ? nearbyVendors : (hasRegion ? [] : vendors)).map(v => (
                  <Link
                    href={`/feirantes/${slugify(v.business_name || v.full_name || 'feirante')}`}
                    key={v.id}
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    <div
                      style={{
                        background: 'white',
                        borderRadius: '16px',
                        padding: '20px',
                        minWidth: '200px',
                        border: '1px solid var(--color-outline-variant, #bfc9bd)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '12px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                        transition: 'transform 0.2s',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-4px)'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = ''; }}
                    >
                      <div style={{ width: '64px', height: '64px', borderRadius: '50%', overflow: 'hidden', background: 'linear-gradient(135deg, #0b612e, #4aa15d)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {v.avatar_url ? (
                          <img src={v.avatar_url} alt={v.business_name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <span style={{ color: 'white', fontWeight: '800', fontSize: '22px' }}>{(v.business_name || v.full_name || '?').charAt(0)}</span>
                        )}
                      </div>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ fontWeight: '700', fontSize: '14px', color: '#1b1c19', marginBottom: '4px' }}>
                          {v.business_name || v.full_name} {v.is_sponsored && '⭐'}
                        </p>
                        <span style={{
                          background: v.is_sponsored ? 'rgba(251,188,4,0.1)' : (v.user_type === 'chef' ? 'rgba(186,26,26,0.1)' : 'rgba(11,97,46,0.1)'),
                          color: v.is_sponsored ? '#fbbc04' : (v.user_type === 'chef' ? '#ba1a1a' : '#0b612e'),
                          padding: '2px 10px',
                          borderRadius: '9999px',
                          fontSize: '11px',
                          fontWeight: '700',
                        }}>
                          {v.is_sponsored ? 'Patrocinado' : (v.user_type === 'chef' ? 'Chef' : 'Feirante')}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '2px', color: '#fbbc04' }}>
                        {[1, 2, 3, 4, 5].map(i => <Star key={i} size={12} fill="currentColor" />)}
                      </div>
                    </div>
                  </Link>
                ))
              : (
                  <div style={{ padding: '32px 0', textAlign: 'center' }}>
                    <p style={{ fontSize: '14px', color: 'var(--color-outline, #707a6f)', fontWeight: 600 }}>
                      {hasRegion ? 'Nenhum feirante encontrado na sua região.' : 'Não há feirantes em destaque no momento.'}
                    </p>
                    {hasRegion && (
                      <Link href="/feirantes" style={{ fontSize: '13px', color: 'var(--color-primary, #0b612e)', fontWeight: 700, textDecoration: 'none', marginTop: '8px', display: 'inline-block' }}>
                        Ver todos os feirantes →
                      </Link>
                    )}
                  </div>
                )
            }
          </div>
        </section>

        {/* 8. Destaques da Semana */}
        {(destaques.length > 0 || (!hasRegion && featured.length > 0) || todayDealsByFair.flatMap(f => f.deals).length > 0) && (
        <section style={{ marginTop: '64px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: '800' }}>
              Destaques da Semana ⭐
            </h2>
            <Link href="/search?sort=newest" style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--color-primary, #0b612e)', fontWeight: '700', fontSize: '14px', textDecoration: 'none' }}>
              Ver tudo <ArrowRight size={16} />
            </Link>
          </div>
          <div className={styles.productsGrid}>
            {(destaques.length > 0 ? destaques : (!hasRegion ? featured : [])).length > 0
              ? (destaques.length > 0 ? destaques : (!hasRegion ? featured : [])).slice(0, 4).map(p => <ProductCard key={`feat-${p.id}`} {...mapProduct(p)} />)
              : (todayDealsByFair.flatMap(f => f.deals)).slice(0, 4).map(p => <ProductCard key={`feat-${p.id}`} {...mapProduct(p)} />)
            }
          </div>
        </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
