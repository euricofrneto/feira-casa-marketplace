import 'server-only';
import type { Metadata } from 'next';
import Header from '@/components/Header';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { slugify } from '@/lib/slugify';
import Link from 'next/link';
import {
  MapPin, Calendar, Clock, ArrowLeft, Store, Package, ExternalLink,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import FairsMap from './FairsMapClient';

export const revalidate = 120;

const APP_URL_META = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id: rawSlug } = await params;
  const data = await getFairData(rawSlug);
  if (!data) return { title: 'Feira não encontrada' };
  const { fair } = data;
  const title = `${fair.name} — Feira em ${fair.city}, ${fair.state}`;
  const description = fair.description || `Conheça a ${fair.name}, uma feira livre em ${fair.city}/${fair.state}. Produtos frescos e artesanais direto dos feirantes.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: fair.image_url ? [fair.image_url] : undefined,
      url: `${APP_URL_META}/feiras/${rawSlug}`,
    },
  };
}

const t = (name: string) => `mktplace_feira_${name}`;

const DAY_ORDER = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function parseHours(raw: string | null): string {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
    const entries = (Object.entries(parsed) as Array<[string, { start: string; end: string }]>)
      .sort((a, b) => {
        const ai = DAY_ORDER.findIndex(d => a[0].startsWith(d.slice(0, 3)));
        const bi = DAY_ORDER.findIndex(d => b[0].startsWith(d.slice(0, 3)));
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
    return entries.map(([day, h]) => `${day}: ${h.start}–${h.end}`).join('  |  ');
  } catch {
    return raw;
  }
}

async function getFairData(rawSlug: string) {
  // Backwards compat: extract UUID from old-format URLs
  const uuidMatch = rawSlug?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  let resolvedId: string | null = uuidMatch ? uuidMatch[0] : null;

  if (!resolvedId) {
    // Slug resolution: fetch all active fairs and match by exact slug
    // (ilike+pattern fails when name contains / or – that the slug removes)
    const { data: allFairs } = await supabaseAdmin
      .from(t('fairs'))
      .select('id, name')
      .eq('is_active', true);
    const found = (allFairs || []).find((f: any) => slugify(f.name) === rawSlug);
    if (!found) return null;
    resolvedId = found.id;
  }

  const [fairRes, posFairsRes] = await Promise.all([
    supabaseAdmin.from(t('fairs')).select('*').eq('id', resolvedId).maybeSingle(),
    supabaseAdmin.from(t('pos_fairs')).select('pos_id').eq('fair_id', resolvedId),
  ]);

  const fair = fairRes.data;
  const posFairs = posFairsRes.data || [];
  if (!fair) return null;

  if (!posFairs.length) return { fair, vendors: [] };

  const posIds = posFairs.map((r: any) => r.pos_id);
  const posRes = await supabaseAdmin
    .from(t('pos'))
    .select('producer_id, banner_url')
    .in('id', posIds)
    .eq('status', 'active');
  const posRows = posRes.data || [];

  if (!posRows.length) return { fair, vendors: [] };

  const producerIds = [...new Set(posRows.map((r: any) => r.producer_id).filter(Boolean))];
  const posBannerMap: Record<string, string | null> = {};
  for (const pos of posRows) {
    if (pos.producer_id && pos.banner_url && !posBannerMap[pos.producer_id]) {
      posBannerMap[pos.producer_id] = pos.banner_url;
    }
  }

  const [producersRes, profilesRes] = await Promise.all([
    supabaseAdmin.from(t('producers')).select('id, stall_name, banner_url').in('id', producerIds).eq('status', 'active'),
    supabaseAdmin.from('mktplace_feira_profiles_public').select('id, full_name, avatar_url').in('id', producerIds),
  ]);

  const producers = producersRes.data || [];
  const profiles = profilesRes.data || [];

  const vendors = producers.map((prod: any) => {
    const prof = profiles.find((p: any) => p.id === prod.id) ?? { full_name: null, avatar_url: null };
    return {
      id: prod.id,
      full_name: prof.full_name || prod.stall_name,
      business_name: prod.stall_name,
      avatar_url: prof.avatar_url || null,
      banner_url: prod.banner_url || posBannerMap[prod.id] || null,
    };
  });

  return { fair, vendors };
}

interface Props {
  params: Promise<{ id: string }>;
}

export default async function FairDetailPage({ params }: Props) {
  const { id: rawSlug } = await params;
  const data = await getFairData(rawSlug);

  if (!data) notFound();

  const { fair, vendors } = data;

  const mapsUrl = fair.latitude && fair.longitude
    ? `https://www.google.com/maps/search/?api=1&query=${fair.latitude},${fair.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${fair.address}, ${fair.city}, ${fair.state}`)}`;

  const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: fair.name,
    description: fair.description || undefined,
    image: fair.image_url || undefined,
    url: `${APP_URL}/feiras/${rawSlug}`,
    location: {
      '@type': 'Place',
      name: fair.name,
      address: {
        '@type': 'PostalAddress',
        streetAddress: fair.address || undefined,
        addressLocality: fair.city,
        addressRegion: fair.state,
        addressCountry: 'BR',
      },
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
      <style>{`
        .vendor-card { background: white; border-radius: 16px; border: 1px solid #efefef; transition: transform 0.2s, box-shadow 0.2s; cursor: pointer; }
        .vendor-card:hover { transform: translateY(-3px); box-shadow: 0 6px 24px rgba(0,0,0,0.1); }
      `}</style>

      <Header />

      {/* Hero banner */}
      <div>
        <div style={{ position: 'relative', height: 300, overflow: 'hidden', background: '#0a4f12' }}>
          <img
            src={fair.image_url || 'https://images.unsplash.com/photo-1533900298318-6b8da08a523e?w=1200'}
            alt=""
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(18px)', transform: 'scale(1.12)', opacity: 0.55 }}
          />
          <img
            src={fair.image_url || 'https://images.unsplash.com/photo-1533900298318-6b8da08a523e?w=1200'}
            alt={fair.name}
            style={{ position: 'relative', width: '100%', height: '100%', objectFit: 'contain', display: 'block', zIndex: 1 }}
          />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, transparent 55%, rgba(0,0,0,0.35) 100%)', zIndex: 2 }} />
          <div style={{ position: 'absolute', top: 16, left: 0, right: 0, zIndex: 3 }}>
            <div style={{ maxWidth: 1140, margin: '0 auto', padding: '0 24px' }}>
              <Link href="/feiras" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: 600, textDecoration: 'none' }}>
                <ArrowLeft size={16} /> Todas as Feiras
              </Link>
            </div>
          </div>
        </div>

        {/* Info box overlapping banner */}
        <div style={{ background: '#f8f9f8', padding: '0 24px' }}>
          <div style={{ maxWidth: 1140, margin: '0 auto' }}>
            <div style={{
              background: 'white', borderRadius: 20, padding: '20px 32px',
              marginTop: -52, boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
              position: 'relative', zIndex: 2,
              display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap',
            }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <h1 style={{ fontSize: 26, fontWeight: 800, color: '#111', margin: '0 0 4px', lineHeight: 1.2 }}>{fair.name}</h1>
                <p style={{ color: '#0e6b17', fontWeight: 600, margin: '0 0 6px', fontSize: 14, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={13} /> {fair.city}, {fair.state}
                </p>
                {fair.operating_days?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {fair.operating_days.map((d: string) => (
                      <span key={d} style={{ background: '#eef7f2', color: '#0e6b17', padding: '3px 10px', borderRadius: 8, fontSize: 12, fontWeight: 600 }}>{d}</span>
                    ))}
                  </div>
                )}
              </div>
              {fair.operating_hours && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#555', fontSize: 13, flexShrink: 0 }}>
                  <Clock size={15} style={{ color: '#0e6b17' }} />
                  <span>{parseHours(fair.operating_hours)}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1100px] mx-auto px-6 pt-8 pb-10 grid grid-cols-1 md:grid-cols-[1fr_340px] gap-8">

        {/* Left column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

          {/* Info card */}
          <div style={{ background: 'white', borderRadius: 20, padding: 28, border: '1px solid #e8e8e8' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20 }}>Informações</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <MapPin size={18} style={{ color: '#0e6b17', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p style={{ fontWeight: 600, margin: 0 }}>{fair.address}{fair.neighborhood ? ` – ${fair.neighborhood}` : ''}</p>
                  <p style={{ color: '#666', margin: '2px 0 0', fontSize: 14 }}>{fair.city}, {fair.state}</p>
                </div>
              </div>
              {fair.operating_days?.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <Calendar size={18} style={{ color: '#0e6b17', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <p style={{ fontWeight: 600, margin: 0 }}>Dias de funcionamento</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {fair.operating_days.map((d: string) => (
                        <span key={d} style={{ background: '#eef7f2', color: '#0e6b17', padding: '4px 10px', borderRadius: 8, fontSize: 13, fontWeight: 600 }}>{d}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {fair.operating_hours && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <Clock size={18} style={{ color: '#0e6b17', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <p style={{ fontWeight: 600, margin: 0 }}>Horários</p>
                    <p style={{ color: '#666', margin: '2px 0 0', fontSize: 13 }}>{parseHours(fair.operating_hours)}</p>
                  </div>
                </div>
              )}
            </div>
            {fair.description && (
              <p style={{ marginTop: 20, color: '#444', lineHeight: 1.6, borderTop: '1px solid #f0f0f0', paddingTop: 20 }}>
                {fair.description}
              </p>
            )}
          </div>

          {/* Vendors grid */}
          <div style={{ background: 'white', borderRadius: 20, padding: 28, border: '1px solid #e8e8e8' }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Store size={20} style={{ color: '#0e6b17' }} /> Feirantes nesta Feira
            </h2>
            {vendors.length === 0 ? (
              <p style={{ color: '#888', textAlign: 'center', padding: '24px 0' }}>Nenhum feirante cadastrado nesta feira ainda.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
                {vendors.map((v: any) => (
                  <Link
                    key={v.id}
                    href={`/feirantes/${slugify(v.business_name || v.full_name || 'feirante')}`}
                    style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
                  >
                    <div className="vendor-card">
                      <div style={{ position: 'relative', paddingBottom: 30 }}>
                        <div style={{ height: 100, background: v.banner_url ? '#0e6b17' : 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)', position: 'relative', overflow: 'hidden', borderRadius: '16px 16px 0 0' }}>
                          {v.banner_url && (
                            <img src={v.banner_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          )}
                        </div>
                        <div style={{
                          position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)',
                          width: 60, height: 60, borderRadius: '50%', overflow: 'hidden',
                          background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          border: '3px solid #fff', boxShadow: '0 3px 12px rgba(0,0,0,0.15)', zIndex: 10,
                        }}>
                          {v.avatar_url ? (
                            <img src={v.avatar_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <Store size={24} style={{ color: '#0e6b17', opacity: 0.6 }} />
                          )}
                        </div>
                      </div>
                      <div style={{ padding: '8px 14px 14px', textAlign: 'center' }}>
                        <p style={{ fontWeight: 700, fontSize: 14, margin: '0 0 2px', color: '#1b1c19' }}>
                          {v.business_name || v.full_name || 'Feirante'}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ background: 'white', borderRadius: 20, padding: 24, border: '1px solid #e8e8e8' }}>
            <div style={{ height: 180, borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
              <img
                src={fair.image_url || 'https://images.unsplash.com/photo-1533900298318-6b8da08a523e?w=800'}
                alt={fair.name}
                loading="lazy"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            </div>

            {(fair.latitude && fair.longitude) ? (
              <div style={{ height: 180, borderRadius: 12, overflow: 'hidden', marginBottom: 20, border: '1px solid #efefef' }}>
                <FairsMap
                  fairs={[{ id: fair.id, name: fair.name, address: fair.address, lat: fair.latitude, lng: fair.longitude, type: 'feira' }]}
                  centerLat={fair.latitude}
                  centerLng={fair.longitude}
                />
              </div>
            ) : null}

            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Como chegar</h3>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#0e6b17', color: 'white', padding: '12px 20px', borderRadius: 12, fontWeight: 700, fontSize: 14, textDecoration: 'none', justifyContent: 'center' }}
            >
              <MapPin size={16} /> Ver no Google Maps <ExternalLink size={14} />
            </a>
            <p style={{ fontSize: 13, color: '#888', marginTop: 12, lineHeight: 1.5 }}>
              {fair.address}{fair.neighborhood ? `, ${fair.neighborhood}` : ''}<br />
              {fair.city} – {fair.state}
            </p>
          </div>

          <div style={{ background: '#eef7f2', borderRadius: 20, padding: 24, border: '1px solid #c8e6ca' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Package size={18} style={{ color: '#0e6b17' }} />
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Feirantes cadastrados</h3>
            </div>
            <p style={{ fontSize: 28, fontWeight: 800, color: '#0e6b17', margin: 0 }}>{vendors.length}</p>
            <p style={{ fontSize: 13, color: '#555', marginTop: 4 }}>feirantes ativos nesta feira</p>
          </div>

          <Link
            href="/feirantes"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'white', color: '#0e6b17', border: '2px solid #0e6b17', padding: '12px 20px', borderRadius: 12, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}
          >
            <Store size={16} /> Ver todos os feirantes
          </Link>
        </div>
      </div>
    </div>
    </>
  );
}
