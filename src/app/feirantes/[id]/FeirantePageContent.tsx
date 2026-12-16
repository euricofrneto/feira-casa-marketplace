'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import FavoriteButton from '@/components/account/FavoriteButton';
import {
  ArrowLeft, Store, MapPin, Package, ShieldCheck, Loader2, Calendar,
  ChevronLeft, ChevronRight, Share2, Check, Search,
} from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { slugify } from '@/lib/slugify';
import { getVendorProfilePublicAction, getVendorProductsPublicAction } from '@/actions/storefront';

const DEFAULT_PAGE_SIZE = 12;

interface Vendor {
  id: string;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  avatar_url: string | null;
  banner_url?: string | null;
  status: string;
  created_at: string;
}

interface Product {
  id: string;
  title: string;
  image_url: string | null;
  price?: number;
  promotion_price?: number;
  unit?: string;
  is_active?: boolean;
  is_variable?: boolean;
  variations?: any[];
}

interface Fair {
  id: string;
  name: string;
  city: string;
  state: string;
}

export default function FeirantePageContent({ slug }: { slug: string }) {
  const rawSlug = slug;

  const [id, setId] = useState<string>(() => {
    // Se a URL ainda tiver UUID no final (formato antigo), extrai direto
    if (rawSlug) {
      const parts = rawSlug.split('-');
      if (parts.length >= 5) {
        const possibleId = parts.slice(-5).join('-');
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(possibleId)) {
          return possibleId;
        }
      }
    }
    // Slug-only (novo formato): resolver depois via action
    return '';
  });


  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [vendorFairs, setVendorFairs] = useState<Fair[]>([]);
  const [vendorCep, setVendorCep] = useState<string | null>(null);
  const [posType, setPosType] = useState<string | null>(null);
  const [posAddress, setPosAddress] = useState<string | null>(null);
  const [posCity, setPosCity] = useState<string | null>(null);
  const [posState, setPosState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [localSearch, setLocalSearch] = useState('');
  const initialLoadDone = useRef(false);

  const totalPages = Math.ceil(totalCount / pageSize);

  const loadProducts = useCallback(async (producerId: string, currentPage: number, size: number) => {
    setProductsLoading(true);
    const from = currentPage * size;
    const to = from + size - 1;

    const { data: prods, count, success } = await getVendorProductsPublicAction(producerId, from, to);

    if (success) {
      let finalProds: any[] = prods || [];

      // Fallback: produtos sem imagem buscam do catálogo compartilhado pelo título
      const noImg = finalProds.filter((p: any) => !p.image_url);
      if (noImg.length > 0) {
        const res = await fetch('/api/feirantes/catalog-images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ titles: noImg.map((p: any) => p.title) }),
        });
        if (res.ok) {
          const { images } = await res.json();
          if (images?.length) {
            const map = new Map((images as any[]).map((c: any) => [c.title.toLowerCase(), c.image_url]));
            finalProds = finalProds.map((p: any) => ({
              ...p,
              image_url: p.image_url || map.get(p.title.toLowerCase()) || null,
            }));
          }
        }
      }

      setProducts(finalProds);
      setTotalCount(count || 0);
    } else {
      setProducts([]);
      setTotalCount(0);
    }
    setProductsLoading(false);
  }, []);

  useEffect(() => {
    if (!rawSlug) return;

    async function load() {
      try {
      // Resolver slug e carregar feiras via API route (sem vazar Supabase ao browser)
      let resolvedId = id;
      const vendorFairsParam = resolvedId
        ? `producerId=${resolvedId}`
        : `slug=${encodeURIComponent(rawSlug)}`;

      // Fetch page size config, partner data, and fairs/pos in parallel
      const [configRes, partnerFairsRes] = await Promise.all([
        fetch('/api/loja-config').then(r => r.json()).catch(() => ({ items_per_page: DEFAULT_PAGE_SIZE })),
        fetch(`/api/feirantes/vendor-fairs?${vendorFairsParam}`).then(r => r.json()).catch(() => ({ id: null, fairs: [], zip_code: null })),
      ]);

      if (!resolvedId) {
        if (!partnerFairsRes.id) { setLoading(false); return; }
        resolvedId = partnerFairsRes.id;
        setId(resolvedId);
      }

      const size = configRes.items_per_page ?? DEFAULT_PAGE_SIZE;
      setPageSize(size);

      const partnerRes = await getVendorProfilePublicAction(resolvedId);
      const partner = partnerRes.data;
      if (!partnerRes.success || !partner) { setLoading(false); return; }
      setVendor(partner);

      setVendorCep(partnerFairsRes.zip_code || null);
      setVendorFairs(partnerFairsRes.fairs || []);
      setPosType(partnerFairsRes.pos_type || null);
      setPosAddress(partnerFairsRes.pos_address || null);
      setPosCity(partnerFairsRes.pos_city || null);
      setPosState(partnerFairsRes.pos_state || null);

      const producerId = resolvedId;
      await loadProducts(producerId, 0, size);

      setLoading(false);
      } catch (err) {
        console.error('[feirante page] load error:', err);
        setLoading(false);
      }
    }
    load();
  }, [rawSlug, loadProducts]);

  useEffect(() => {
    if (!id || loading) return;
    
    // Evitar buscar novamente na primeira vez que `loading` passa para false
    if (!initialLoadDone.current) {
      initialLoadDone.current = true;
      return;
    }

    loadProducts(id, page, pageSize);
    window.scrollTo({ top: 600, behavior: 'smooth' });
  }, [page, id, loading, pageSize, loadProducts]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
        <Header />
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
          <Loader2 size={32} className="animate-spin" style={{ color: '#0e6b17' }} />
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
        <Header />
        <div style={{ maxWidth: 720, margin: '60px auto', padding: '0 24px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 12 }}>Feirante não encontrado</h1>
          <Link href="/feirantes" style={{ color: '#0e6b17', fontWeight: 600 }}>← Voltar para Feirantes</Link>
        </div>
      </div>
    );
  }

  const displayName = vendor.business_name || vendor.full_name || 'Feirante';
  const joinYear = new Date(vendor.created_at).getFullYear();

  async function handleShare() {
    const url = window.location.href;
    const title = `${displayName} — Feira.Casa`;
    const text = `Conheça ${displayName} na Feira.Casa!`;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); } catch (_) {}
    } else {
      await navigator.clipboard.writeText(url).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: displayName,
    description: vendor.specialty || undefined,
    image: vendor.banner_url || vendor.avatar_url || undefined,
    url: `${APP_URL}/feirantes/${rawSlug}`,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
      <Header />

      {/* Profile hero */}
      <div>
        {/* Banner — imagem inteira visível, fundo desfocado preenche o espaço */}
        <div style={{ position: 'relative', height: 300, overflow: 'hidden', background: '#0a4f12' }}>
          {vendor.banner_url ? (
            <>
              {/* Fundo: mesma imagem desfocada para preencher sem deixar espaço vazio */}
              <img src={vendor.banner_url} alt="" style={{
                position: 'absolute', inset: 0, width: '100%', height: '100%',
                objectFit: 'cover', filter: 'blur(18px)', transform: 'scale(1.12)',
                opacity: 0.55,
              }} />
              {/* Imagem principal: inteira e centralizada, sem corte */}
              <img src={vendor.banner_url} alt="" style={{
                position: 'relative', width: '100%', height: '100%',
                objectFit: 'contain', display: 'block', zIndex: 1,
              }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 55%, rgba(0,0,0,0.35) 100%)', zIndex: 2 }} />
            </>
          ) : (
            <div style={{ height: '100%', background: 'linear-gradient(135deg, #0e6b17 0%, #1a8a24 100%)' }} />
          )}
          {/* Link voltar — dentro do banner */}
          <div style={{ position: 'absolute', top: 16, left: 0, right: 0, zIndex: 10 }}>
            <div style={{ maxWidth: 940, margin: '0 auto', padding: '0 24px' }}>
              <Link href="/feirantes" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
                <ArrowLeft size={16} /> Todos os Feirantes
              </Link>
            </div>
          </div>
        </div>

        {/* Card de perfil — mobile: coluna centralizada; desktop: linha */}
        <div style={{ background: '#f8f9f8', padding: '0 24px 0' }}>
          <div style={{ maxWidth: 940, margin: '0 auto' }}>
            <div
              className="flex flex-col items-center text-center md:flex-row md:items-center md:text-left gap-3 md:gap-6 pt-14 pb-6 px-7 md:pt-5 md:pb-5"
              style={{
                background: 'white',
                borderRadius: 20,
                marginTop: -52,
                boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
                position: 'relative',
                zIndex: 2,
              }}
            >
              {/* Logo — mobile: sobe para sobrepor o banner; desktop: fica inline */}
              <div
                className="-mt-20 md:mt-0"
                style={{
                  width: 100, height: 100, borderRadius: '50%', overflow: 'hidden',
                  background: '#e8f5e9',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: '4px solid white',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
                  flexShrink: 0,
                }}
              >
                {vendor.avatar_url ? (
                  <img src={vendor.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Store size={44} style={{ color: '#0e6b17', opacity: 0.6 }} />
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                {/* Nome */}
                <h1 style={{ fontSize: 26, fontWeight: 800, color: '#111', margin: '0 0 8px', lineHeight: 1.2 }}>
                  {displayName}
                </h1>

                {/* Badges e ações */}
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 mb-2">
                  {vendor.status === 'approved' && (
                    <span style={{ background: '#e8f5e9', color: '#0e6b17', padding: '4px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <ShieldCheck size={12} /> Verificado
                    </span>
                  )}
                  <FavoriteButton kind="producer" targetId={id} size={14} label="Favoritar feirante" />
                  <button
                    onClick={handleShare}
                    title="Compartilhar"
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      padding: '6px 14px', borderRadius: 10,
                      border: '1px solid #e0e0e0', background: copied ? '#e8f5e9' : '#f8f8f8',
                      color: copied ? '#0e6b17' : '#555',
                      fontSize: 13, fontWeight: 600, cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                  >
                    {copied ? <><Check size={14} /> Copiado!</> : <><Share2 size={14} /> Compartilhar</>}
                  </button>
                </div>

                {vendor.specialty && (
                  <p style={{ color: '#0e6b17', margin: '0 0 2px', fontSize: 15, fontWeight: 600 }}>{vendor.specialty}</p>
                )}
                <p style={{ color: '#999', margin: 0, fontSize: 12 }}>Na plataforma desde {joinYear}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 pb-16" style={{ marginTop: '24px' }}>

        {/* Endereço — loja física */}
        {posType === 'loja_fisica' && (posAddress || posCity) && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
              <MapPin size={15} style={{ color: '#0e6b17' }} /> Endereço
            </h3>
            <p style={{ fontSize: 15, color: '#333', margin: 0 }}>
              {posAddress && <span>{posAddress}</span>}
              {posAddress && posCity && <span style={{ color: '#aaa' }}> · </span>}
              {posCity && <span>{posCity}{posState ? `/${posState}` : ''}</span>}
            </p>
          </div>
        )}

        {/* Feiras — apenas barraca */}
        {posType !== 'loja_fisica' && vendorFairs.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
              <Calendar size={15} style={{ color: '#0e6b17' }} /> Presente nas Feiras
            </h3>
            <div className="flex flex-wrap gap-3">
              {vendorFairs.map(f => (
                <Link key={f.id} href={`/feiras/${slugify(f.name)}`}
                  className="flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-gray-50 hover:border-green-400 hover:bg-green-50 transition-colors text-sm font-semibold text-gray-700 no-underline"
                >
                  <MapPin size={13} style={{ color: '#0e6b17', flexShrink: 0 }} />
                  {f.name} <span className="text-gray-400 font-normal">· {f.city}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Products grid */}
        <div className="bg-white rounded-2xl border border-gray-100 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
            <h2 className="text-lg font-bold flex items-center gap-2 flex-1" style={{ color: '#111' }}>
              <Package size={20} style={{ color: '#0e6b17' }} />
              Produtos
              <span className="ml-2 text-sm font-semibold text-gray-400">{totalCount} itens</span>
            </h2>
            <div style={{ position: 'relative', minWidth: 220 }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#aaa', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Buscar produtos..."
                value={localSearch}
                onChange={e => setLocalSearch(e.target.value)}
                style={{
                  width: '100%', paddingLeft: 32, paddingRight: 10, paddingTop: 8, paddingBottom: 8,
                  border: '1px solid #e0e0e0', borderRadius: 10, fontSize: 14, outline: 'none',
                  color: '#333', background: '#fafafa',
                }}
                onFocus={e => { e.currentTarget.style.borderColor = '#0e6b17'; }}
                onBlur={e => { e.currentTarget.style.borderColor = '#e0e0e0'; }}
              />
            </div>
          </div>

          {productsLoading ? (
            <div className="flex justify-center items-center py-20">
              <Loader2 size={28} className="animate-spin" style={{ color: '#0e6b17' }} />
            </div>
          ) : products.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <Package size={40} className="mx-auto mb-3 opacity-30" />
              <p className="font-medium">Nenhum produto cadastrado ainda.</p>
            </div>
          ) : (
            <>
              {localSearch.trim() && products.filter(p => p.title.toLowerCase().includes(localSearch.toLowerCase())).length === 0 && (
                <div className="text-center py-10 text-gray-400">
                  <Search size={32} className="mx-auto mb-2 opacity-30" />
                  <p className="font-medium text-sm">Nenhum produto encontrado para "{localSearch}"</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {(localSearch.trim()
                  ? products.filter(p => p.title.toLowerCase().includes(localSearch.toLowerCase()))
                  : products
                ).map(p => {
                  const varPrices = p.is_variable && p.variations?.length
                    ? (p.variations as any[]).map((v: any) => parseFloat(v.price)).filter((x: number) => !isNaN(x) && x > 0)
                    : [];
                  const basePrice = p.promotion_price && p.promotion_price > 0
                    ? p.promotion_price
                    : p.price && p.price > 0
                      ? p.price
                      : varPrices.length > 0 ? Math.min(...varPrices) : 0;
                  return (
                    <ProductCard
                      key={p.id}
                      id={p.id}
                      title={p.title}
                      price={basePrice}
                      unit={p.unit || 'un'}
                      imageUrl={p.image_url || ''}
                      producer={displayName}
                      isVariable={p.is_variable}
                      variations={p.variations}
                      producerId={id}
                      cep={vendorCep}
                    />
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                  <button
                    onClick={() => setPage(p => Math.max(0, p - 1))}
                    disabled={page === 0}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:border-green-400 hover:text-green-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={16} /> Anterior
                  </button>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => (
                      <button
                        key={i}
                        onClick={() => setPage(i)}
                        className={`w-9 h-9 rounded-xl text-sm font-bold transition-colors ${
                          i === page
                            ? 'text-white'
                            : 'border border-gray-200 text-gray-500 hover:border-green-400 hover:text-green-700'
                        }`}
                        style={i === page ? { background: '#0e6b17' } : {}}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                    disabled={page === totalPages - 1}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:border-green-400 hover:text-green-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    Próxima <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Footer />
    </div>
    </>
  );
}
