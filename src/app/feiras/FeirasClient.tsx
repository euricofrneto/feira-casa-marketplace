'use client';

import React, { useState, Suspense, useRef, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import styles from './page.module.css';
import { Search, Calendar, Clock, X } from 'lucide-react';
import { slugify } from '@/lib/slugify';
import { rankByRelevance } from '@/lib/searchScore';

import dynamic from 'next/dynamic';

const FairsMap = dynamic(() => import('@/components/FairsMap'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100%', background: '#e8ede8', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#888', fontSize: 14 }}>
      Carregando mapa...
    </div>
  ),
});

export interface RawFair {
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

export interface RawStore {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  lat?: number | null;
  lng?: number | null;
  banner_url?: string | null;
  schedule?: Record<string, { isOpen: boolean; time: string }> | null;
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
  hours?: string;
  image_url: string | null;
  is_active: boolean;
  latitude?: number;
  longitude?: number;
  distance?: number;
  type?: 'feira' | 'loja_fisica';
}

const DAY_ORDER = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function parseOperatingHoursStr(raw: string | null): string {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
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
    return groups.map(g => {
      const label =
        g.days.length === 1
          ? g.days[0]
          : g.days.length === 2
          ? `${g.days[0]} e ${g.days[1]}`
          : `${g.days[0]} a ${g.days[g.days.length - 1]}`;
      return `${label}: ${g.start}-${g.end}`;
    }).join(' | ');
  } catch {
    return raw;
  }
}

function normalizeStr(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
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

const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const DAY_SHORT: Record<string, string> = {
  Segunda: 'Seg', Terça: 'Ter', Quarta: 'Qua', Quinta: 'Qui',
  Sexta: 'Sex', Sábado: 'Sáb', Domingo: 'Dom',
};

const SCHEDULE_KEY_TO_DAY: Record<string, string> = {
  segunda: 'Segunda',
  terca: 'Terça',
  'terça': 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
  'sábado': 'Sábado',
  domingo: 'Domingo',
};

function parseStoreSchedule(schedule?: Record<string, { isOpen: boolean; time: string }> | null): { days: string[]; hours: string } {
  if (!schedule || typeof schedule !== 'object' || Object.keys(schedule).length === 0) {
    return { days: DAYS, hours: 'Horário Comercial' };
  }
  const activeDays: string[] = [];
  const hoursParts: string[] = [];
  for (const [rawKey, val] of Object.entries(schedule)) {
    const mappedDay = SCHEDULE_KEY_TO_DAY[normalizeStr(rawKey)];
    if (mappedDay && val?.isOpen) {
      activeDays.push(mappedDay);
      if (val.time && val.time !== 'FECHADO') {
        hoursParts.push(`${mappedDay}: ${val.time}`);
      }
    }
  }
  activeDays.sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
  return {
    days: activeDays,
    hours: hoursParts.length > 0 ? hoursParts.join(' | ') : 'Horário Comercial',
  };
}

function extractDaysFromOperatingHours(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || Array.isArray(parsed) || !parsed) return [];
    return Object.keys(parsed);
  } catch {
    return [];
  }
}

function FeirasInner({ initialFairs, initialStores }: { initialFairs: RawFair[]; initialStores: RawStore[] }) {
  const searchParams = useSearchParams();
  const urlLat = parseFloat(searchParams.get('lat') ?? '') || null;
  const urlLng = parseFloat(searchParams.get('lng') ?? '') || null;
  const urlRadius = parseFloat(searchParams.get('radius') ?? '') || null;

  // Raio do localStorage — tudo em um único estado para evitar múltiplos re-renders
  const [lsData, setLsData] = useState<{ lat: number | null; lng: number | null; radius: number; city: string }>({ lat: null, lng: null, radius: 20, city: '' });
  const [lsLoaded, setLsLoaded] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');

  const listRef = useRef<HTMLDivElement>(null);
  const restoredScrollRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('feira_region');
      if (saved) {
        const parsed = JSON.parse(saved);
        const savedRadius = Number(parsed.radius) || 20;
        setLsData({
          lat: parsed.lat || null,
          lng: parsed.lng || null,
          radius: savedRadius < 20 ? 20 : savedRadius,
          city: parsed.label ? parsed.label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim() : '',
        });
      }
    } catch {}
    try {
      const savedFilters = sessionStorage.getItem('feiras_filter_state');
      if (savedFilters) {
        const parsedF = JSON.parse(savedFilters);
        if (parsedF.selectedDay) setSelectedDay(parsedF.selectedDay);
        if (parsedF.cityFilter) setCityFilter(parsedF.cityFilter);
        if (parsedF.stateFilter) setStateFilter(parsedF.stateFilter);
      }
    } catch {}
    setLsLoaded(true);
  }, []);

  useEffect(() => {
    if (!lsLoaded) return;
    try {
      sessionStorage.setItem('feiras_filter_state', JSON.stringify({ selectedDay, cityFilter, stateFilter }));
    } catch {}
  }, [lsLoaded, selectedDay, cityFilter, stateFilter]);

  // URL params têm prioridade; fallback para localStorage (após carregado)
  const userLat = urlLat ?? (lsLoaded ? lsData.lat : null);
  const userLng = urlLng ?? (lsLoaded ? lsData.lng : null);
  const rawRadius = urlRadius ?? (lsLoaded && lsData.radius > 0 ? lsData.radius : 20);
  const radiusKm = rawRadius < 20 ? 20 : rawRadius;
  const regionCity = urlLat ? '' : lsData.city;

  const scrollListToTop = () => {
    try {
      sessionStorage.removeItem('feiras_scroll_top');
      sessionStorage.removeItem('feiras_last_fair_id');
    } catch {}
    listRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Build combined fair list from server-fetched props (no useEffect fetch needed)
  const fairs: DBFair[] = React.useMemo(() => {
    const mappedFairs: DBFair[] = initialFairs.map(f => {
      const distance =
        userLat && userLng && f.latitude && f.longitude
          ? haversineKm(userLat, userLng, f.latitude, f.longitude)
          : undefined;
      const daysArr = (f.operating_days && f.operating_days.length > 0)
        ? f.operating_days
        : extractDaysFromOperatingHours(f.operating_hours);
      return {
        ...f,
        latitude: f.latitude ?? undefined,
        longitude: f.longitude ?? undefined,
        operating_days: daysArr,
        hours: parseOperatingHoursStr(f.operating_hours),
        distance,
        type: 'feira' as const,
      };
    });

    const mappedStores: DBFair[] = initialStores.map(s => {
      const distance =
        userLat && userLng && s.lat && s.lng
          ? haversineKm(userLat, userLng, s.lat, s.lng)
          : undefined;
      const parsedSched = parseStoreSchedule(s.schedule);
      return {
        id: s.id,
        name: s.name,
        address: s.address || '',
        neighborhood: '',
        city: s.city || '',
        state: s.state || '',
        operating_days: parsedSched.days,
        operating_hours: parsedSched.hours,
        hours: parsedSched.hours,
        image_url: s.banner_url || null,
        is_active: true,
        latitude: s.lat ?? undefined,
        longitude: s.lng ?? undefined,
        distance,
        type: 'loja_fisica' as const,
      };
    });

    return [...mappedFairs, ...mappedStores].sort(
      (a, b) => (a.distance ?? 9999) - (b.distance ?? 9999)
    );
  }, [initialFairs, initialStores, userLat, userLng]);

  const allStates = [...new Set(fairs.map(f => f.state).filter(Boolean))].sort();
  const allCities = [...new Set(fairs
    .filter(f => !stateFilter || f.state === stateFilter)
    .map(f => f.city).filter(Boolean))].sort();

  const rankedFairs = searchTerm
    ? rankByRelevance(fairs, f => f.name, f => [f.neighborhood || '', f.city], searchTerm)
    : fairs;

  const filteredFairs = rankedFairs.filter(f => {
    const matchesDay = !selectedDay ||
      (f.operating_days || []).some(d => normalizeStr(d).startsWith(normalizeStr(selectedDay).slice(0, 3)));
    const matchesCity = !cityFilter || normalizeStr(f.city) === normalizeStr(cityFilter);
    const matchesState = !stateFilter || normalizeStr(f.state) === normalizeStr(stateFilter);
    const matchesRadius = (stateFilter || cityFilter)
      ? true
      : (userLat && userLng)
      ? (f.distance !== undefined
          ? f.distance <= radiusKm
          : true) // feiras sem coordenadas nunca são escondidas quando o usuário tem GPS
      : true;
    return matchesDay && matchesCity && matchesState && matchesRadius;
  });

  // Restaurar posição da feira clicada ao voltar da página da feira
  useEffect(() => {
    if (!lsLoaded || restoredScrollRef.current || filteredFairs.length === 0) return;
    restoredScrollRef.current = true;
    try {
      const lastFairId = sessionStorage.getItem('feiras_last_fair_id');
      const savedScrollTop = sessionStorage.getItem('feiras_scroll_top');
      if (lastFairId && listRef.current) {
        const el = listRef.current.querySelector(`[data-fair-id="${lastFairId}"]`) as HTMLElement | null;
        if (el) {
          el.scrollIntoView({ block: 'center' });
          return;
        }
      }
      if (savedScrollTop && listRef.current) {
        listRef.current.scrollTo({ top: Number(savedScrollTop) || 0 });
      }
    } catch {}
  }, [lsLoaded, filteredFairs.length]);

  const firstFairWithLocation = filteredFairs.find(f => f.latitude != null && f.longitude != null);
  const mapCenter = userLat != null && userLng != null
    ? { lat: userLat, lng: userLng }
    : firstFairWithLocation
    ? { lat: firstFairWithLocation.latitude!, lng: firstFairWithLocation.longitude! }
    : { lat: -15.7975, lng: -47.8919 };

  return (
    <div className={styles.page}>
      <Header />

      <main className={styles.main}>
        <section className={styles.mapArea}>
          <FairsMap
            fairs={filteredFairs
              .filter(f => f.latitude != null && f.longitude != null)
              .map(f => ({
                id: f.id,
                name: f.name,
                address: f.address,
                lat: f.latitude!,
                lng: f.longitude!,
                type: f.type || 'feira',
              }))}
            centerLat={mapCenter.lat}
            centerLng={mapCenter.lng}
            userLat={userLat}
            userLng={userLng}
            hasFilter={!!(cityFilter || stateFilter)}
          />
          <div className={styles.mapSearch}>
            <Search size={18} />
            <input
              type="text"
              placeholder="Buscar feira ou bairro..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
        </section>

        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <div className={styles.titleRow}>
              <h1>
                {(() => {
                  const feiraCount = filteredFairs.filter(f => f.type !== 'loja_fisica').length;
                  const lojaCount = filteredFairs.filter(f => f.type === 'loja_fisica').length;
                  return <>
                    Feiras{feiraCount > 0 ? ` (${feiraCount})` : ''}
                    {lojaCount > 0 && <span style={{ fontSize: 13, fontWeight: 500, color: '#fc6c29', marginLeft: 6 }}>+{lojaCount} Loja{lojaCount > 1 ? 's' : ''}</span>}
                  </>;
                })()}
              </h1>
              {(userLat && userLng) && <span className={styles.radiusBadge}>Raio {radiusKm}km</span>}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <select
                value={stateFilter}
                onChange={e => { setStateFilter(e.target.value); setCityFilter(''); scrollListToTop(); }}
                style={{ flex: 1, padding: '8px 12px', borderRadius: 12, border: '1px solid #e0e0e0', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: '#f8f8f8' }}
              >
                <option value="">Estado</option>
                {allStates.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                value={cityFilter}
                onChange={e => { setCityFilter(e.target.value); scrollListToTop(); }}
                style={{ flex: 1, padding: '8px 12px', borderRadius: 12, border: '1px solid #e0e0e0', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: '#f8f8f8' }}
              >
                <option value="">Cidade</option>
                {allCities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              {(stateFilter || cityFilter || selectedDay) && (
                <button
                  onClick={() => { setStateFilter(''); setCityFilter(''); setSelectedDay(null); scrollListToTop(); }}
                  style={{ padding: '8px 10px', borderRadius: 12, border: '1px solid #e0e0e0', background: '#fff', cursor: 'pointer', color: '#666' }}
                  title="Limpar filtros"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className={styles.filterChips}>
              {DAYS.map(day => (
                <button
                  key={day}
                  onClick={() => { setSelectedDay(d => d === day ? null : day); scrollListToTop(); }}
                  className={selectedDay === day ? styles.btnFilter : styles.chip}
                >
                  {DAY_SHORT[day]}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.list} ref={listRef}>
            {filteredFairs.length > 0 ? (
              filteredFairs.map(fair => (
                <Link
                  key={fair.id}
                  data-fair-id={fair.id}
                  onClick={() => {
                    try {
                      sessionStorage.setItem('feiras_last_fair_id', fair.id);
                      if (listRef.current) {
                        sessionStorage.setItem('feiras_scroll_top', String(listRef.current.scrollTop));
                      }
                    } catch {}
                  }}
                  href={fair.type === 'loja_fisica' ? `/feirantes/${slugify(fair.name)}` : `/feiras/${slugify(fair.name)}`}
                  className={styles.fairCard}
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <div className={styles.fairImage}>
                    <img
                      src={fair.image_url || 'https://images.unsplash.com/photo-1533900298318-6b8da08a523e?w=400'}
                      alt={fair.name}
                    />
                  </div>
                  <div className={styles.fairInfo}>
                    <div className={styles.fairTitleRow}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {fair.type === 'loja_fisica' && (
                          <span style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            color: '#fc6c29',
                            backgroundColor: '#fff0e6',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            width: 'fit-content'
                          }}>
                            Loja Física
                          </span>
                        )}
                        <h3>{fair.name}</h3>
                      </div>
                      {fair.distance !== undefined && (
                        <span className={styles.distance}>
                          {fair.distance < 1
                            ? `${Math.round(fair.distance * 1000)}m`
                            : `${fair.distance.toFixed(1)}km`}
                        </span>
                      )}
                    </div>
                    <p className={styles.address}>
                      {fair.address}
                      {fair.neighborhood ? ` - ${fair.neighborhood}` : ''}
                    </p>
                    <div className={styles.tags}>
                      <span className={styles.tagOrange}>
                        <Calendar size={12} /> {fair.operating_days?.join(', ') || 'Sem dias'}
                      </span>
                      <span className={styles.tagGray}>
                        <Clock size={12} /> {fair.hours || fair.operating_hours}
                      </span>
                    </div>
                  </div>
                </Link>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
                {userLat && userLng ? (
                  <p>Nenhuma feira encontrada num raio de {radiusKm}km.</p>
                ) : (
                  <p>Nenhuma feira encontrada.</p>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}

export default function FeirasClient({ initialFairs, initialStores }: { initialFairs: RawFair[]; initialStores: RawStore[] }) {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: 12, color: '#888' }}>
        <div style={{ width: 36, height: 36, border: '3px solid #e0e0e0', borderTopColor: '#126e19', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ fontSize: 14 }}>Carregando feiras...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    }>
      <FeirasInner initialFairs={initialFairs} initialStores={initialStores} />
    </Suspense>
  );
}
