'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, Store, ShieldCheck, Filter, X, Pencil } from 'lucide-react';
import { rankByRelevance } from '@/lib/searchScore';

export interface Vendor {
  id: string;
  producer_id?: string | null;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  avatar_url: string | null;
  banner_url?: string | null;
  status: string;
}

export interface FairOption {
  id: string;
  name: string;
  city: string;
  state: string;
  operating_days: string[];
  latitude?: number | null;
  longitude?: number | null;
}

interface Props {
  vendors: Vendor[];
  fairs: FairOption[];
  fairVendorMap: Record<string, string[]>;
  fairDaysMap: Record<string, string[]>;
  producerCityMap: Record<string, string>;
  physicalStoreProducerIds: string[];
  // producer_id → {lat, lng} para ordenação por distância
  posLocationMap: Record<string, { lat: number; lng: number }>;
}

const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const DAY_SHORT: Record<string, string> = {
  Segunda: 'Seg', Terça: 'Ter', Quarta: 'Qua', Quinta: 'Qui',
  Sexta: 'Sex', Sábado: 'Sáb', Domingo: 'Dom',
};
const PAGE_SIZE = 24;

const safeStr = (v: string | null | undefined) => (v && v !== 'null' && v !== 'undefined' ? v : null);

function normalizeStr(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function slugify(str: string) {
  if (!str) return 'feirante';
  return str
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function VendorCard({ v, currentUserId, currentUserRole, physicalSet }: { v: Vendor; currentUserId: string | null; currentUserRole: string | null; physicalSet: Set<string> }) {
  const isOwner = currentUserId === v.id;
  const isPrivileged = currentUserRole === 'admin' || currentUserRole === 'franqueado';
  const canEdit = isOwner || isPrivileged;
  const editHref = isOwner ? '/portal/feirante/perfil' : `/admin/gestao/feirantes/${v.producer_id || v.id}`;
  const isPhysical = physicalSet.has(v.id);
  const baseSpecialty = safeStr(v.specialty);
  const typeBase = isPhysical ? 'Loja Física' : 'Feirante';
  const typeLabel = baseSpecialty && baseSpecialty !== typeBase ? `${typeBase} · ${baseSpecialty}` : typeBase;
  const typeLabelColor = isPhysical ? '#c47a00' : '#0e6b17';
  return (
    <div style={{ position: 'relative' }}>
      {canEdit && (
        <Link href={editHref} onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: 10, left: 10, zIndex: 10, background: 'white', color: '#0e6b17', border: '1px solid #c8e6ca', borderRadius: 8, padding: '4px 10px', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4, boxShadow: '0 2px 8px rgba(0,0,0,0.12)', textDecoration: 'none' }}>
          <Pencil size={11} /> Editar
        </Link>
      )}
      <Link href={`/feirantes/${slugify(v.business_name || v.full_name || 'feirante')}`} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
        <div style={{ background: 'white', borderRadius: 20, border: '1px solid #e8e8e8', transition: 'all 0.2s', cursor: 'pointer' }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.transform = 'translateY(-4px)'; (e.currentTarget as HTMLElement).style.boxShadow = '0 8px 32px rgba(0,0,0,0.1)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.transform = ''; (e.currentTarget as HTMLElement).style.boxShadow = ''; }}>
          <div style={{ position: 'relative', paddingBottom: 44 }}>
            <div style={{ height: 120, background: v.banner_url ? (isPhysical ? '#7c4a00' : '#0e6b17') : (isPhysical ? 'linear-gradient(135deg, #fff3e0 0%, #ffe0b2 100%)' : 'linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%)'), position: 'relative', overflow: 'hidden', borderRadius: '20px 20px 0 0' }}>
              {v.banner_url && <img src={v.banner_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
              {isPhysical && (
                <span style={{ position: 'absolute', bottom: 8, left: 10, background: 'rgba(196,122,0,0.92)', color: 'white', fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 3, backdropFilter: 'blur(4px)' }}>
                  <Store size={10} /> Loja Física
                </span>
              )}
              {v.status === 'approved' && (
                <span style={{ position: 'absolute', top: 10, right: 10, background: 'white', color: '#0e6b17', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 3, boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                  <ShieldCheck size={11} /> Verificado
                </span>
              )}
            </div>
            <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: 88, height: 88, borderRadius: '50%', overflow: 'hidden', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '4px solid #fff', boxShadow: '0 4px 16px rgba(0,0,0,0.15)', zIndex: 10 }}>
              {v.avatar_url
                ? <img src={v.avatar_url} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <Store size={40} style={{ color: isPhysical ? '#c47a00' : '#0e6b17', opacity: 0.5 }} />}
            </div>
          </div>
          <div style={{ padding: '12px 18px 20px', textAlign: 'center' }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px', lineHeight: 1.3 }}>
              {safeStr(v.business_name) || safeStr(v.full_name) || 'Feirante'}
            </h3>
            <p style={{ fontSize: 13, color: typeLabelColor, fontWeight: 600, margin: '0 0 8px' }}>{typeLabel}</p>
            <span style={{ fontSize: 12, color: '#888', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
              <Store size={12} /> Ver loja →
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
}

export default function FeirantesClient({ vendors, fairs, fairVendorMap, fairDaysMap, producerCityMap, physicalStoreProducerIds, posLocationMap }: Props) {
  const physicalSet = React.useMemo(() => new Set(physicalStoreProducerIds), [physicalStoreProducerIds]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFair, setSelectedFair] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedState, setSelectedState] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [userCity, setUserCity] = useState<string>('');
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [userRadius, setUserRadius] = useState<number>(0);

  useEffect(() => {
    setCurrentUserId(localStorage.getItem('user_id'));
    setCurrentUserRole(localStorage.getItem('user_role'));
    // Lê a região do usuário para ORDENAÇÃO por proximidade (não filtra).
    try {
      const saved = localStorage.getItem('feira_region');
      if (saved) {
        const parsed = JSON.parse(saved);
        const city = (parsed.label || '').split(' · ')[0].trim();
        if (city && city !== 'Sua Região' && city !== 'Minha Região') setUserCity(city);
        if (parsed.lat) setUserLat(parsed.lat);
        if (parsed.lng) setUserLng(parsed.lng);
        if (parsed.radius) setUserRadius(parsed.radius);
      }
    } catch {}
  }, []);

  // Reset page when filters change
  useEffect(() => { setCurrentPage(1); }, [searchTerm, selectedFair, selectedDay, selectedCity, selectedState]);

  // city (normalizado) → sigla do estado, derivado das feiras
  const cityStateMap = React.useMemo(() => {
    const m: Record<string, string> = {};
    for (const f of fairs) {
      if (f.city && f.state) m[normalizeStr(f.city)] = f.state;
    }
    return m;
  }, [fairs]);

  const allStates = React.useMemo(() => {
    const s = new Set<string>();
    for (const f of fairs) if (f.state) s.add(f.state);
    return [...s].sort();
  }, [fairs]);

  // Deduplica por nome normalizado, preferindo a versão com acento (ex: "Quirinópolis" vence "Quirinopolis")
  // Quando estado selecionado, mostra apenas cidades daquele estado
  const allCities = React.useMemo(() => {
    const cityMap = new Map<string, string>();
    for (const c of [...fairs.map(f => f.city), ...Object.values(producerCityMap)].filter(Boolean) as string[]) {
      const key = normalizeStr(c);
      const existing = cityMap.get(key);
      if (!existing || c > existing) cityMap.set(key, c);
    }
    let cities = [...cityMap.values()].sort((a, b) => normalizeStr(a).localeCompare(normalizeStr(b)));
    if (selectedState) {
      cities = cities.filter(c => cityStateMap[normalizeStr(c)] === selectedState);
    }
    return cities;
  }, [fairs, producerCityMap, selectedState, cityStateMap]);

  const producersInAnyFair = React.useMemo(() => {
    const s = new Set<string>();
    Object.values(fairVendorMap).forEach(ids => ids.forEach(id => s.add(id)));
    // Physical store producers count as "in a fair" so they always pass the base filter
    physicalStoreProducerIds.forEach(id => s.add(id));
    return s;
  }, [fairVendorMap, physicalStoreProducerIds]);

  const filteredByFairDay: Set<string> | null = (() => {
    if (!selectedFair && !selectedDay && !selectedCity && !selectedState) return null;
    let relevantFairIds = fairs.map(f => f.id);
    if (selectedFair) relevantFairIds = [selectedFair];
    // cidade tem prioridade sobre estado (mais específico)
    if (selectedCity) {
      relevantFairIds = relevantFairIds.filter(fid => {
        const f = fairs.find(x => x.id === fid);
        return f && normalizeStr(f.city || '') === normalizeStr(selectedCity);
      });
    } else if (selectedState) {
      relevantFairIds = relevantFairIds.filter(fid => {
        const f = fairs.find(x => x.id === fid);
        return f && f.state === selectedState;
      });
    }
    if (selectedDay) relevantFairIds = relevantFairIds.filter(fid => {
      const days = fairDaysMap[fid] || [];
      return days.some(d => d.startsWith(selectedDay.slice(0, 3)));
    });

    const result = new Set<string>();

    // Add producers from matching fairs
    for (const fairId of relevantFairIds) {
      const ids = fairVendorMap[fairId] || [];
      ids.forEach(id => result.add(id));
    }

    // Physical store producers: match city/state filter (open every day — ignore day filter)
    if (!selectedFair) {
      for (const producerId of physicalStoreProducerIds) {
        const posCity = producerCityMap[producerId] || '';
        const cityOk = !selectedCity || normalizeStr(posCity) === normalizeStr(selectedCity);
        const stateOk = !selectedState || cityStateMap[normalizeStr(posCity)] === selectedState;
        if (cityOk && stateOk) result.add(producerId);
      }
    }

    return result;
  })();

  // IDs de vendors dentro do raio (independente de feira selecionada — usado para filtrar dropdown)
  const vendorIdsInRadius = React.useMemo(() => {
    if (!userLat || !userLng || !userRadius) return null; // null = todos passam

    // Mapa reverso: vendorId → fairIds (para fallback por coordenadas da feira)
    const vendorFairIds: Record<string, string[]> = {};
    for (const [fairId, vendorIds] of Object.entries(fairVendorMap)) {
      for (const vid of vendorIds) {
        if (!vendorFairIds[vid]) vendorFairIds[vid] = [];
        vendorFairIds[vid].push(fairId);
      }
    }

    const s = new Set<string>();
    for (const v of vendors) {
      const loc = posLocationMap[v.id];
      const sameCity = normalizeStr(producerCityMap[v.id] || '') === normalizeStr(userCity);
      if (loc) {
        // Aceita se dentro do raio OU se cidade bate (protege contra coordenadas incorretas)
        if (haversineKm(userLat, userLng, loc.lat, loc.lng) <= userRadius || sameCity) s.add(v.id);
      } else if (sameCity) {
        s.add(v.id);
      } else {
        // POS sem coordenadas e cidade não bate: verifica se alguma feira deste vendor está no raio
        for (const fid of (vendorFairIds[v.id] || [])) {
          const fair = fairs.find(f => f.id === fid);
          if (fair?.latitude && fair?.longitude) {
            if (haversineKm(userLat, userLng, fair.latitude, fair.longitude) <= userRadius) {
              s.add(v.id);
              break;
            }
          }
        }
      }
    }
    return s;
  }, [vendors, fairs, userLat, userLng, userRadius, userCity, posLocationMap, producerCityMap, fairVendorMap]);

  // Feiras visíveis no dropdown: quando há raio, apenas feiras com vendors no raio
  const fairsForDropdown = React.useMemo(() => {
    if (!vendorIdsInRadius) return fairs;
    return fairs.filter(f => {
      const ids = fairVendorMap[f.id] || [];
      return ids.some(id => vendorIdsInRadius.has(id));
    });
  }, [fairs, fairVendorMap, vendorIdsInRadius]);

  // Reset da feira selecionada quando não está mais disponível no dropdown (mudança de localização)
  useEffect(() => {
    if (selectedFair && fairsForDropdown.length > 0) {
      if (!fairsForDropdown.some(f => f.id === selectedFair)) setSelectedFair('');
    }
  }, [fairsForDropdown]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ordena por proximidade quando não há busca por texto:
  // 1. Distância real (lat/lng) se disponível
  // 2. Cidade do usuário primeiro
  // 3. Alfabético
  const sortedVendors = React.useMemo(() => {
    if (!userCity && userLat === null) return vendors;
    return [...vendors].sort((a, b) => {
      const locA = posLocationMap[a.id];
      const locB = posLocationMap[b.id];
      if (userLat !== null && userLng !== null) {
        const distA = locA ? haversineKm(userLat, userLng, locA.lat, locA.lng) : 99999;
        const distB = locB ? haversineKm(userLat, userLng, locB.lat, locB.lng) : 99999;
        if (Math.abs(distA - distB) > 1) return distA - distB;
      }
      // Desempate: cidade do usuário primeiro
      const cityA = normalizeStr(producerCityMap[a.id] || '');
      const cityB = normalizeStr(producerCityMap[b.id] || '');
      const uc = normalizeStr(userCity);
      if (cityA === uc && cityB !== uc) return -1;
      if (cityB === uc && cityA !== uc) return 1;
      return (a.business_name || '').localeCompare(b.business_name || '');
    });
  }, [vendors, userCity, userLat, userLng, posLocationMap, producerCityMap]);

  // Divide em dois grupos: dentro e fora do raio
  // Quando feira, cidade ou estado selecionados → bypass do raio (filtro explícito sobrepõe raio)
  const { inRadiusVendors, outOfRadiusVendors } = React.useMemo(() => {
    if (selectedFair || selectedCity || selectedState || !vendorIdsInRadius) {
      return { inRadiusVendors: sortedVendors, outOfRadiusVendors: [] as Vendor[] };
    }
    return {
      inRadiusVendors: sortedVendors.filter(v => vendorIdsInRadius.has(v.id)),
      outOfRadiusVendors: sortedVendors.filter(v => !vendorIdsInRadius.has(v.id)),
    };
  }, [sortedVendors, selectedFair, selectedCity, selectedState, vendorIdsInRadius]);

  const noFairLinks = producersInAnyFair.size === 0;

  function applyFairDayFilter(list: Vendor[]): Vendor[] {
    return list.filter(v => {
      const posCity = normalizeStr(producerCityMap[v.id] || '');
      const vendorInCity = selectedCity
        ? posCity === normalizeStr(selectedCity)
        : selectedState
        ? cityStateMap[posCity] === selectedState
        : false;
      // When filtering by city or state: only show vendors that match city/state or are in a matching fair
      if (selectedCity || selectedState) {
        return filteredByFairDay
          ? filteredByFairDay.has(v.id) || vendorInCity
          : vendorInCity;
      }
      return !filteredByFairDay
        || noFairLinks
        || filteredByFairDay.has(v.id)
        || (!selectedCity && !selectedState && !producersInAnyFair.has(v.id));
    });
  }

  const rankedInRadius = searchTerm
    ? rankByRelevance(inRadiusVendors, v => v.business_name || v.full_name || '', v => [v.full_name || '', v.specialty || ''], searchTerm)
    : inRadiusVendors;

  const rankedOutOfRadius = searchTerm
    ? rankByRelevance(outOfRadiusVendors, v => v.business_name || v.full_name || '', v => [v.full_name || '', v.specialty || ''], searchTerm)
    : outOfRadiusVendors;

  const filteredInRadius = applyFairDayFilter(rankedInRadius);
  const filteredOutOfRadius = applyFairDayFilter(rankedOutOfRadius);

  const finalInRadius = filteredInRadius;
  const finalOutOfRadius = filteredOutOfRadius;

  // When city/state filter has 0 results, show other vendors in a fallback section
  const showCityFallback = (selectedCity || selectedState) && !selectedFair && !selectedDay && !searchTerm && finalInRadius.length === 0;
  const cityFallbackVendors = showCityFallback
    ? sortedVendors.filter(v => !filteredInRadius.includes(v)).slice(0, 24)
    : [];

  const hasFilters = selectedFair || selectedDay || selectedCity || selectedState || searchTerm;
  const totalPages = Math.ceil(finalInRadius.length / PAGE_SIZE);
  const pagedVendors = finalInRadius.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const clearFilters = () => {
    setSelectedFair('');
    setSelectedDay('');
    setSelectedCity('');
    setSelectedState('');
    setSearchTerm('');
    setCurrentPage(1);
  };

  const goToPage = (p: number) => {
    setCurrentPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Hero */}
      <div style={{ background: 'linear-gradient(135deg, #0e6b17 0%, #1a8a24 100%)', padding: '56px 24px 48px' }}>
        <div style={{ maxWidth: 900, margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{ fontSize: 40, fontWeight: 800, color: 'white', margin: '0 0 12px' }}>
            Nossos Feirantes
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: 17, margin: '0 0 32px' }}>
            Conheça os feirantes que fazem as feiras acontecerem.
          </p>
          <div style={{ background: 'white', borderRadius: 16, display: 'flex', alignItems: 'center', padding: '12px 20px', gap: 12, maxWidth: 600, margin: '0 auto', boxShadow: '0 4px 24px rgba(0,0,0,0.15)' }}>
            <Search size={20} style={{ color: '#888', flexShrink: 0 }} />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, especialidade..."
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 15, fontFamily: 'inherit' }}
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#888' }}>
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px' }}>
        {/* Filters */}
        <div style={{ background: 'white', borderRadius: 16, padding: '20px 24px', marginBottom: 28, border: '1px solid #e8e8e8', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#0e6b17', fontWeight: 700, fontSize: 14 }}>
            <Filter size={16} /> Filtrar por:
          </div>
          <select value={selectedFair} onChange={e => setSelectedFair(e.target.value)}
            style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid #e0e0e0', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: '#f8f8f8', cursor: 'pointer' }}>
            <option value="">Todas as Feiras</option>
            {fairsForDropdown.map(f => <option key={f.id} value={f.id}>{f.name} – {f.city}/{f.state}</option>)}
          </select>
          <select value={selectedState} onChange={e => { setSelectedState(e.target.value); setSelectedCity(''); }}
            style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid #e0e0e0', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: selectedState ? '#e8f5e9' : '#f8f8f8', cursor: 'pointer', fontWeight: selectedState ? 700 : 400 }}>
            <option value="">Estado</option>
            {allStates.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={selectedCity} onChange={e => {
            const city = e.target.value;
            setSelectedCity(city);
            if (city) {
              const state = cityStateMap[normalizeStr(city)];
              if (state) setSelectedState(state);
            }
          }}
            style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid #e0e0e0', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: selectedCity ? '#e8f5e9' : '#f8f8f8', cursor: 'pointer', fontWeight: selectedCity ? 700 : 400 }}>
            <option value="">{selectedState ? `Cidade (${selectedState})` : 'Cidade'}</option>
            {allCities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {DAYS.map(day => (
              <button key={day} onClick={() => setSelectedDay(d => d === day ? '' : day)}
                style={{ padding: '7px 13px', borderRadius: 9999, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: selectedDay === day ? 'none' : '1px solid #e0e0e0', background: selectedDay === day ? '#0e6b17' : '#f8f8f8', color: selectedDay === day ? 'white' : '#555', transition: 'all 0.15s' }}>
                {DAY_SHORT[day]}
              </button>
            ))}
          </div>
          {hasFilters && (
            <button onClick={clearFilters} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, color: '#ba1a1a', fontSize: 13, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>
              <X size={14} /> Limpar filtros
            </button>
          )}
        </div>

        <p style={{ color: '#666', fontSize: 14, marginBottom: 20 }}>
          {finalInRadius.length} feirante{finalInRadius.length !== 1 ? 's' : ''} encontrado{finalInRadius.length !== 1 ? 's' : ''}
          {finalOutOfRadius.length > 0 && userRadius > 0 && !selectedFair && (
            <span style={{ color: '#aaa' }}> · {finalOutOfRadius.length} fora do raio</span>
          )}
        </p>

        {finalInRadius.length === 0 && finalOutOfRadius.length === 0 && !showCityFallback ? (
          <div style={{ textAlign: 'center', padding: '80px 0', color: '#888' }}>
            <Store size={48} style={{ margin: '0 auto 16px', opacity: 0.4 }} />
            <p style={{ fontSize: 18, fontWeight: 600 }}>
              {selectedCity ? `Nenhum feirante em ${selectedCity}` : 'Nenhum feirante encontrado'}
            </p>
            <p style={{ fontSize: 14, marginTop: 8 }}>
              {selectedCity ? 'Ainda não temos feirantes cadastrados nessa cidade.' : 'Tente ajustar os filtros.'}
            </p>
            {selectedCity && (
              <button onClick={clearFilters} style={{ marginTop: 20, padding: '10px 24px', borderRadius: 12, background: '#0e6b17', color: 'white', border: 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
                Ver todos os feirantes
              </button>
            )}
          </div>
        ) : showCityFallback ? (
          <>
            <div style={{ textAlign: 'center', padding: '48px 0 32px', color: '#888' }}>
              <Store size={40} style={{ margin: '0 auto 12px', opacity: 0.35 }} />
              <p style={{ fontSize: 17, fontWeight: 700, color: '#555' }}>
                Nenhum feirante em {selectedCity || selectedState}
              </p>
              <p style={{ fontSize: 14, marginTop: 6, color: '#aaa' }}>
                Ainda não temos feirantes cadastrados nessa região. Veja outros feirantes abaixo:
              </p>
            </div>
            <div style={{ borderTop: '2px dashed #e0e0e0', paddingTop: 28, marginBottom: 20 }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: '#aaa', marginBottom: 16, textTransform: 'uppercase', letterSpacing: 1 }}>
                Feirantes de outras regiões
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 20, opacity: 0.75 }}>
                {cityFallbackVendors.map(v => <VendorCard key={v.id} v={v} currentUserId={currentUserId} currentUserRole={currentUserRole} physicalSet={physicalSet} />)}
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 20 }}>
              {pagedVendors.map(v => (
                <VendorCard key={v.id} v={v} currentUserId={currentUserId} currentUserRole={currentUserRole} physicalSet={physicalSet} />
              ))}
            </div>

            {/* Paginação */}
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 40 }}>
                <button onClick={() => goToPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1}
                  style={{ padding: '8px 16px', borderRadius: 10, border: '1px solid #e0e0e0', background: 'white', fontSize: 13, fontWeight: 700, cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.4 : 1 }}>
                  ← Anterior
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                  .reduce<(number | '...')[]>((acc, p, i, arr) => {
                    if (i > 0 && (p as number) - (arr[i - 1] as number) > 1) acc.push('...');
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === '...' ? (
                      <span key={`d${i}`} style={{ color: '#aaa', padding: '0 4px' }}>…</span>
                    ) : (
                      <button key={p} onClick={() => goToPage(p as number)}
                        style={{ width: 38, height: 38, borderRadius: 10, border: 'none', fontSize: 13, fontWeight: 700, cursor: 'pointer', background: currentPage === p ? '#0e6b17' : 'white', color: currentPage === p ? 'white' : '#333', boxShadow: currentPage === p ? '0 2px 8px rgba(14,107,23,0.3)' : '0 1px 3px rgba(0,0,0,0.08)' }}>
                        {p}
                      </button>
                    )
                  )}
                <button onClick={() => goToPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages}
                  style={{ padding: '8px 16px', borderRadius: 10, border: '1px solid #e0e0e0', background: 'white', fontSize: 13, fontWeight: 700, cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', opacity: currentPage === totalPages ? 0.4 : 1 }}>
                  Próxima →
                </button>
              </div>
            )}

            {/* Seção fora do raio — só aparece quando há raio + vendors fora + sem feira selecionada */}
            {finalOutOfRadius.length > 0 && userRadius > 0 && !selectedFair && (
              <>
                <div style={{ margin: '48px 0 20px', borderTop: '2px dashed #e0e0e0', paddingTop: 32 }}>
                  <h2 style={{ fontSize: 18, fontWeight: 700, color: '#999', margin: '0 0 4px' }}>
                    Fora do seu raio de {userRadius}km
                  </h2>
                  <p style={{ fontSize: 13, color: '#bbb', margin: 0 }}>
                    Feirantes e lojas em outras regiões
                  </p>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 20, opacity: 0.6 }}>
                  {finalOutOfRadius.map(v => (
                    <VendorCard key={v.id} v={v} currentUserId={currentUserId} currentUserRole={currentUserRole} physicalSet={physicalSet} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
