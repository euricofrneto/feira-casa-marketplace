'use client';

import React, { useState, useEffect } from 'react';
import {
  Loader2, MapPin, Check, Plus, X,
  Search, CalendarDays, Clock, AlertCircle, Building2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchFairsDashboardAction, toggleFairPresenceAction } from '@/actions/feirante_pages';

interface Fair {
  id: string;
  name: string;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  operating_days: string[] | null;
  operating_hours: string | null;
  image_url: string | null;
}

const DAY_ORDER = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

function parseHours(raw: string | null): Array<{ label: string; start: string; end: string }> {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || Array.isArray(parsed)) return [];
    const entries = (Object.entries(parsed) as Array<[string, { start: string; end: string }]>)
      .sort((a, b) => {
        const ai = DAY_ORDER.findIndex(d => a[0].startsWith(d));
        const bi = DAY_ORDER.findIndex(d => b[0].startsWith(d));
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      });
    const groups: Array<{ days: string[]; start: string; end: string }> = [];
    for (const [day, hrs] of entries) {
      const last = groups[groups.length - 1];
      const lastIdx = last ? DAY_ORDER.findIndex(d => last.days[last.days.length - 1].startsWith(d)) : -1;
      const curIdx = DAY_ORDER.findIndex(d => day.startsWith(d));
      if (last && last.start === hrs.start && last.end === hrs.end && curIdx === lastIdx + 1) {
        last.days.push(day);
      } else {
        groups.push({ days: [day], start: hrs.start, end: hrs.end });
      }
    }
    return groups.map(g => ({
      label:
        g.days.length === 1
          ? g.days[0]
          : g.days.length === 2
          ? `${g.days[0]} e ${g.days[1]}`
          : `${g.days[0]} a ${g.days[g.days.length - 1]}`,
      start: g.start,
      end: g.end,
    }));
  } catch {
    return [];
  }
}

export default function MinhasFeiras() {
  const [loading, setLoading] = useState(true);
  const [fairs, setFairs] = useState<Fair[]>([]);
  const [myFairIds, setMyFairIds] = useState<string[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState('');
  const [cepInput, setCepInput] = useState('');
  const [cepCity, setCepCity] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [userId, setUserId] = useState('');

  async function loadData(uid: string) {
    setLoading(true);
    const { data: authData } = await supabase.auth.getUser();
    const effectiveUserId = uid || authData.user?.id;

    if (effectiveUserId) {
      setUserId(effectiveUserId);
      const res = await fetchFairsDashboardAction();
      if (res.success) {
        setFairs(res.allFairs || []);
        setMyFairIds(res.partnerFairs || []);
      }
    }
    setLoading(false);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const uid = localStorage.getItem('user_id') || '';
    setUserId(uid);
    loadData(uid);
  }, []);

  async function lookupCep(cep: string) {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) { setCepCity(''); return; }
    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (!data.erro) {
        const city = data.localidade as string;
        setCepCity(city);
        // Auto-select the closest matching city in DB
        const match = cities.find(c =>
          c.toLowerCase().includes(city.toLowerCase()) ||
          city.toLowerCase().includes(c.toLowerCase())
        );
        setCityFilter(match || city);
      } else {
        setCepCity('');
      }
    } catch { setCepCity(''); }
    setLoadingCep(false);
  }

  async function toggleFair(fairId: string) {
    if (!userId) return;
    setSaving(fairId);
    try {
      const isPresent = myFairIds.includes(fairId);
      const res = await toggleFairPresenceAction(fairId, isPresent);
      if (!res.success) throw new Error(res.error);
      
      if (isPresent) {
        setMyFairIds(prev => prev.filter(id => id !== fairId));
      } else {
        setMyFairIds(prev => [...prev, fairId]);
      }
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar presença na feira.');
    }
    setSaving(null);
  }

  function clearFilter() {
    setCityFilter('');
    setCepInput('');
    setCepCity('');
  }

  const cities = [...new Set(fairs.map(f => f.city).filter(Boolean))].sort() as string[];

  const filteredFairs = cityFilter
    ? fairs.filter(f => f.city?.toLowerCase() === cityFilter.toLowerCase())
    : fairs;

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-80px)]">
        <Loader2 className="animate-spin text-[#125d30]" size={40} />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-10 max-w-5xl mx-auto">

      {/* Header */}
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-black text-[#1b1c19] tracking-tight">Minhas Feiras</h1>
        <p className="text-[#707a6f] mt-1 font-medium text-sm sm:text-base">
          Selecione as feiras que sua banca atende. Seus produtos ficam visíveis para clientes da região.
        </p>
      </div>

      {/* Info banner */}
      <div className="bg-[#fff9e6] border border-[#fce9a4] rounded-2xl p-5 mb-6 flex items-start gap-3">
        <AlertCircle className="text-orange-500 shrink-0 mt-0.5" size={18} />
        <p className="text-sm text-[#8a6800]/80 font-medium">
          Ao ingressar em uma feira seus produtos ficam visíveis para os clientes daquela região (rota logística). A logística do marketplace fará a coleta na sua banca.
        </p>
      </div>

      {/* CEP + filtro */}
      <div className="bg-white rounded-2xl border border-[#efeee9] p-5 mb-5 flex flex-col md:flex-row gap-3 items-start md:items-center">
        <div className="relative flex-1 w-full">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#707a6f]" />
          <input
            type="text"
            placeholder="Digite seu CEP para ver feiras próximas... (ex: 70040-010)"
            value={cepInput}
            onChange={e => { setCepInput(e.target.value); lookupCep(e.target.value); }}
            maxLength={9}
            className="w-full pl-9 pr-10 py-2.5 bg-[#f5f4ef] rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#125d30]/20 transition-all placeholder:text-[#bfc9bd]"
          />
          {loadingCep && (
            <Loader2 size={13} className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-[#707a6f]" />
          )}
          {cepCity && !loadingCep && (
            <Check size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#125d30]" />
          )}
        </div>
        {cityFilter && (
          <button
            onClick={clearFilter}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-[#f5f4ef] rounded-xl text-sm font-bold text-[#707a6f] hover:text-[#1b1c19] transition-all whitespace-nowrap shrink-0"
          >
            <X size={14} /> Limpar filtro
          </button>
        )}
      </div>

      {/* City tabs */}
      {cities.length > 0 && (
        <div className="flex gap-2 flex-wrap mb-5">
          <button
            onClick={() => setCityFilter('')}
            className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest transition-all ${
              !cityFilter
                ? 'bg-[#125d30] text-white shadow-sm'
                : 'bg-white text-[#707a6f] border border-[#efeee9] hover:border-[#125d30]/30 hover:text-[#125d30]'
            }`}
          >
            Todas ({fairs.length})
          </button>
          {cities.map(city => {
            const count = fairs.filter(f => f.city === city).length;
            return (
              <button
                key={city}
                onClick={() => { setCityFilter(city); setCepInput(''); setCepCity(''); }}
                className={`px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest transition-all ${
                  cityFilter === city
                    ? 'bg-[#125d30] text-white shadow-sm'
                    : 'bg-white text-[#707a6f] border border-[#efeee9] hover:border-[#125d30]/30 hover:text-[#125d30]'
                }`}
              >
                {city} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* CEP result hint */}
      {cepCity && cityFilter && (
        <div className="flex items-center gap-2 mb-4 text-sm font-bold text-[#125d30]">
          <MapPin size={13} />
          Mostrando feiras em <span className="underline">{cepCity}</span>
        </div>
      )}
      {cepCity && !cityFilter && (
        <div className="flex items-center gap-2 mb-4 text-sm font-bold text-orange-500">
          <AlertCircle size={13} />
          Nenhuma feira encontrada para "{cepCity}" — mostrando todas.
        </div>
      )}

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredFairs.map(fair => {
          const isSelected = myFairIds.includes(fair.id);
          const isSavingThis = saving === fair.id;

          return (
            <div
              key={fair.id}
              className={`relative bg-white rounded-3xl p-6 border-2 transition-all ${
                isSelected
                  ? 'border-[#125d30] shadow-md shadow-green-900/10'
                  : 'border-[#efeee9] hover:border-[#125d30]/30 hover:shadow-sm'
              }`}
            >
              {isSelected && (
                <div className="absolute -top-3 -right-3 w-7 h-7 bg-[#125d30] text-white rounded-full flex items-center justify-center border-4 border-white shadow z-10">
                  <Check size={12} strokeWidth={3} />
                </div>
              )}

              <div className="flex items-start justify-between mb-4">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${isSelected ? 'bg-[#f0faf4] text-[#125d30]' : 'bg-[#f5f4ef] text-[#707a6f]'}`}>
                  <MapPin size={22} />
                </div>
                {fair.city && (
                  <span className="text-[9px] font-black uppercase tracking-widest px-2 py-1 bg-[#f5f4ef] text-[#707a6f] rounded-lg">
                    {fair.city}{fair.state ? ` · ${fair.state}` : ''}
                  </span>
                )}
              </div>

              <h3 className="text-base font-black text-[#1b1c19] leading-tight mb-1">{fair.name}</h3>
              {fair.neighborhood && (
                <p className="text-xs text-[#707a6f] font-medium mb-3">{fair.neighborhood}</p>
              )}

              {(fair.operating_days?.length || fair.operating_hours) && (
                <div className="flex flex-col gap-1.5 mb-4">
                  {parseHours(fair.operating_hours).length > 0 ? (
                    parseHours(fair.operating_hours).map((slot, i) => (
                      <div key={i} className="flex flex-col gap-0.5">
                        <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#1b1c19]">
                          <CalendarDays size={11} className="text-[#125d30] shrink-0" />
                          {slot.label}
                        </span>
                        <span className="flex items-center gap-1.5 text-[11px] text-[#707a6f] font-medium pl-[18px]">
                          <Clock size={10} className="shrink-0" />
                          {slot.start} – {slot.end}
                        </span>
                      </div>
                    ))
                  ) : (
                    fair.operating_days && fair.operating_days.length > 0 && (
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#1b1c19]">
                        <CalendarDays size={11} className="text-[#125d30] shrink-0" />
                        {fair.operating_days.join(', ')}
                      </span>
                    )
                  )}
                </div>
              )}

              <button
                onClick={() => toggleFair(fair.id)}
                disabled={!!isSavingThis}
                className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60 ${
                  isSelected
                    ? 'bg-red-50 text-red-600 hover:bg-red-100'
                    : 'bg-[#f0faf4] text-[#125d30] hover:bg-[#125d30] hover:text-white'
                }`}
              >
                {isSavingThis ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : isSelected ? (
                  'Sair desta Feira'
                ) : (
                  <><Plus size={15} /> Participar</>
                )}
              </button>
            </div>
          );
        })}

        {filteredFairs.length === 0 && (
          <div className="col-span-full py-16 text-center border-2 border-dashed border-[#efeee9] rounded-3xl">
            <Building2 size={36} className="mx-auto text-[#bfc9bd] mb-3" />
            <p className="text-[#707a6f] font-bold text-sm">
              {cityFilter ? `Nenhuma feira cadastrada em ${cityFilter}.` : 'Nenhuma feira cadastrada no sistema.'}
            </p>
            {cityFilter && (
              <button onClick={clearFilter} className="mt-2 text-sm text-[#125d30] font-bold underline">
                Ver todas as cidades
              </button>
            )}
          </div>
        )}
      </div>

      {/* Participating summary */}
      {myFairIds.length > 0 && (
        <div className="mt-8 p-4 bg-[#f0faf4] border border-[#125d30]/20 rounded-2xl flex items-center gap-3">
          <div className="w-8 h-8 bg-[#125d30] rounded-xl flex items-center justify-center shrink-0">
            <Check size={16} className="text-white" strokeWidth={3} />
          </div>
          <p className="text-sm font-bold text-[#125d30]">
            Você está participando de {myFairIds.length} feira{myFairIds.length !== 1 ? 's' : ''}.
          </p>
        </div>
      )}

    </div>
  );
}
