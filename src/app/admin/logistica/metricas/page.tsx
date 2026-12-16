'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight,
  MapPin,
  Truck,
  BarChart3,
  Users,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  Package,
  Activity,
  Globe,
} from 'lucide-react';
import Link from 'next/link';
import { fetchDeliveryZonesSummaryAction } from '@/actions/logistics_zone';

type DeliveryZone = {
  id: string;
  cidade: string;
  estado: string;
  status: string | null;
  parceiro: string | null;
  tipos_frete: string[] | string | null;
};

type ZonesByState = {
  state: string;
  count: number;
  active: number;
};

type PartnerDist = {
  partner: string;
  count: number;
};

type FreightDist = {
  type: string;
  count: number;
};

type Metrics = {
  total: number;
  active: number;
  inactive: number;
  stateCount: number;
  zonesByState: ZonesByState[];
  partnerDist: PartnerDist[];
  freightDist: FreightDist[];
};

function isZoneActive(status: string | null | undefined): boolean {
  return ['active', 'ativo', 'ativa'].includes((status ?? '').toLowerCase());
}

function computeMetrics(zones: DeliveryZone[]): Metrics {
  const total = zones.length;
  const active = zones.filter(z => isZoneActive(z.status)).length;
  const inactive = total - active;

  const stateMap: Record<string, { count: number; active: number }> = {};
  const partnerMap: Record<string, number> = {};
  const freightMap: Record<string, number> = {};

  for (const z of zones) {
    // By state
    const st = z.estado?.toUpperCase() || 'N/D';
    if (!stateMap[st]) stateMap[st] = { count: 0, active: 0 };
    stateMap[st].count++;
    if (isZoneActive(z.status)) {
      stateMap[st].active++;
    }

    // By partner
    const partner = z.parceiro?.trim() || 'Sem parceiro';
    partnerMap[partner] = (partnerMap[partner] || 0) + 1;

    // By freight types
    let types: string[] = [];
    if (Array.isArray(z.tipos_frete)) {
      types = z.tipos_frete;
    } else if (typeof z.tipos_frete === 'string' && z.tipos_frete) {
      try {
        const parsed = JSON.parse(z.tipos_frete);
        types = Array.isArray(parsed) ? parsed : [z.tipos_frete];
      } catch {
        types = z.tipos_frete.split(',').map((t: string) => t.trim()).filter(Boolean);
      }
    }
    for (const t of types) {
      const label = t.trim() || 'Sem tipo';
      freightMap[label] = (freightMap[label] || 0) + 1;
    }
  }

  const zonesByState: ZonesByState[] = Object.entries(stateMap)
    .map(([state, v]) => ({ state, count: v.count, active: v.active }))
    .sort((a, b) => b.count - a.count);

  const partnerDist: PartnerDist[] = Object.entries(partnerMap)
    .map(([partner, count]) => ({ partner, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const freightDist: FreightDist[] = Object.entries(freightMap)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  return { total, active, inactive, stateCount: Object.keys(stateMap).length, zonesByState, partnerDist, freightDist };
}

const PALETTE = [
  'bg-green-500', 'bg-blue-500', 'bg-orange-500', 'bg-purple-500',
  'bg-teal-500', 'bg-pink-500', 'bg-yellow-500', 'bg-indigo-500',
];

export default function AdminLogisticaMetricasPage() {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchZones = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDeliveryZonesSummaryAction();

      const list: DeliveryZone[] = (data ?? []) as DeliveryZone[];
      setZones(list);
      setMetrics(computeMetrics(list));
    } catch (e: any) {
      setError(e?.message ?? 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchZones();
  }, [fetchZones]);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/logistica" className="hover:text-green-700 transition-colors">Logistica</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Metricas de Zonas</span>
      </div>

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Zonas de Entrega
          </h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Performance e distribuicao das zonas de entrega cadastradas no marketplace.
          </p>
        </div>
        <button
          onClick={fetchZones}
          disabled={loading}
          className="p-4 bg-white border border-gray-200 rounded-[24px] text-gray-500 hover:text-green-700 hover:border-green-700 transition-all shadow-sm disabled:opacity-50"
          title="Atualizar"
        >
          {loading ? <Loader2 size={20} className="animate-spin" /> : <RefreshCw size={20} />}
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl p-6 flex items-center gap-3 text-red-700">
          <XCircle size={20} className="shrink-0" />
          <p className="font-bold text-sm">{error}</p>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-24 text-gray-400 gap-3">
          <Loader2 size={28} className="animate-spin" />
          <span className="font-bold text-sm">Carregando metricas...</span>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && metrics && metrics.total === 0 && (
        <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 text-center px-8">
          <div className="p-6 bg-gray-50 rounded-[28px] mb-6">
            <MapPin size={40} className="text-gray-300" />
          </div>
          <h3 className="text-xl font-black text-gray-900 mb-2">Nenhuma zona cadastrada</h3>
          <p className="text-sm text-gray-400 font-medium max-w-sm">
            Ainda nao ha zonas de entrega registradas. Cadastre zonas na area de configuracao de logistica para ver as metricas aqui.
          </p>
        </div>
      )}

      {/* Metrics */}
      {!loading && !error && metrics && metrics.total > 0 && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-4 relative overflow-hidden">
              <div className="p-4 bg-green-50 text-green-700 rounded-2xl w-fit">
                <MapPin size={24} />
              </div>
              <div>
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Total de Zonas</p>
                <h3 className="text-3xl font-black text-gray-900 mt-1">{metrics.total}</h3>
              </div>
              <Activity size={80} className="absolute -bottom-6 -right-6 opacity-[0.04]" />
            </div>

            <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-4 relative overflow-hidden">
              <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl w-fit">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Zonas Ativas</p>
                <h3 className="text-3xl font-black text-gray-900 mt-1">{metrics.active}</h3>
                <p className="text-[11px] text-gray-400 font-medium mt-1">
                  {metrics.total > 0 ? Math.round((metrics.active / metrics.total) * 100) : 0}% do total
                </p>
              </div>
              <CheckCircle2 size={80} className="absolute -bottom-6 -right-6 opacity-[0.04]" />
            </div>

            <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-4 relative overflow-hidden">
              <div className="p-4 bg-blue-50 text-blue-600 rounded-2xl w-fit">
                <Globe size={24} />
              </div>
              <div>
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Estados Cobertos</p>
                <h3 className="text-3xl font-black text-gray-900 mt-1">{metrics.stateCount}</h3>
              </div>
              <Globe size={80} className="absolute -bottom-6 -right-6 opacity-[0.04]" />
            </div>

            <div className="bg-[#1b1c19] p-8 rounded-[40px] text-white space-y-4 relative overflow-hidden">
              <div className="p-4 bg-white/10 rounded-2xl w-fit">
                <Users size={24} className="text-orange-400" />
              </div>
              <div>
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Parceiros Unicos</p>
                <h3 className="text-3xl font-black mt-1">
                  {metrics.partnerDist.filter(p => p.partner !== 'Sem parceiro').length}
                </h3>
                <p className="text-[11px] opacity-50 font-medium mt-1">Distribuidores logisticos</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

            {/* Zones by state bar chart */}
            <div className="lg:col-span-8 bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-green-50 text-green-700 rounded-2xl">
                  <BarChart3 size={22} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900">Zonas por Estado</h3>
                  <p className="text-[12px] text-gray-400 font-medium">Distribuicao geografica das zonas cadastradas</p>
                </div>
              </div>

              <div className="space-y-3">
                {metrics.zonesByState.map((item, i) => {
                  const maxCount = metrics.zonesByState[0]?.count || 1;
                  const pct = Math.round((item.count / maxCount) * 100);
                  const activePct = item.count > 0 ? Math.round((item.active / item.count) * 100) : 0;
                  return (
                    <div key={item.state} className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-gray-400 w-6 text-right">{i + 1}</span>
                          <span className="text-sm font-black text-gray-900">{item.state}</span>
                          {item.active > 0 && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              {item.active} ativa{item.active !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-gray-400 font-bold">{activePct}% ativo</span>
                          <span className="text-sm font-black text-gray-700 w-6 text-right">{item.count}</span>
                        </div>
                      </div>
                      <div className="h-3 bg-gray-50 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-green-700 rounded-full transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Partner distribution */}
            <div className="lg:col-span-4 bg-gray-900 p-8 rounded-[40px] text-white space-y-6 relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-white/10 rounded-2xl">
                    <Truck size={20} className="text-green-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-black">Parceiros</h3>
                    <p className="text-[11px] text-gray-400 font-medium">Top distribuidores</p>
                  </div>
                </div>

                <div className="space-y-4">
                  {metrics.partnerDist.length === 0 ? (
                    <p className="text-sm text-gray-400 font-medium">Nenhum parceiro registrado</p>
                  ) : (
                    metrics.partnerDist.map((item, i) => {
                      const maxCount = metrics.partnerDist[0]?.count || 1;
                      const pct = Math.round((item.count / maxCount) * 100);
                      const color = PALETTE[i % PALETTE.length];
                      return (
                        <div key={item.partner} className="space-y-1.5">
                          <div className="flex justify-between items-center text-sm font-bold">
                            <span className="truncate max-w-[140px]" title={item.partner}>{item.partner}</span>
                            <span className="text-xs opacity-60 shrink-0 ml-2">{item.count} zona{item.count !== 1 ? 's' : ''}</span>
                          </div>
                          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${color} transition-all duration-700`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-green-500/10 blur-[60px] rounded-full" />
            </div>
          </div>

          {/* Freight types */}
          {metrics.freightDist.length > 0 && (
            <div className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl">
                  <Package size={22} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900">Tipos de Frete</h3>
                  <p className="text-[12px] text-gray-400 font-medium">Modalidades de entrega por frequencia de uso</p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {metrics.freightDist.map((item, i) => {
                  const maxCount = metrics.freightDist[0]?.count || 1;
                  const pct = Math.round((item.count / maxCount) * 100);
                  const colors = [
                    'bg-green-50 text-green-700 border-green-100',
                    'bg-blue-50 text-blue-700 border-blue-100',
                    'bg-orange-50 text-orange-700 border-orange-100',
                    'bg-purple-50 text-purple-700 border-purple-100',
                    'bg-teal-50 text-teal-700 border-teal-100',
                  ];
                  const colorClass = colors[i % colors.length];
                  return (
                    <div key={item.type} className={`p-5 rounded-2xl border ${colorClass} space-y-3`}>
                      <p className="text-[11px] font-black uppercase tracking-widest truncate" title={item.type}>
                        {item.type}
                      </p>
                      <p className="text-2xl font-black">{item.count}</p>
                      <div className="h-1.5 bg-black/10 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-current opacity-40 rounded-full transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Zone table */}
          <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-8 border-b border-gray-50">
              <h3 className="text-lg font-black text-gray-900">Todas as Zonas</h3>
              <p className="text-[12px] text-gray-400 font-medium mt-1">{zones.length} zona{zones.length !== 1 ? 's' : ''} cadastrada{zones.length !== 1 ? 's' : ''}</p>
            </div>
            {/* Cards — mobile/tablet */}
            <div className="md:hidden divide-y divide-gray-50">
              {zones.map(z => {
                const isActive = isZoneActive(z.status);
                let freightTypes: string[] = [];
                if (Array.isArray(z.tipos_frete)) {
                  freightTypes = z.tipos_frete;
                } else if (typeof z.tipos_frete === 'string' && z.tipos_frete) {
                  try {
                    const parsed = JSON.parse(z.tipos_frete);
                    freightTypes = Array.isArray(parsed) ? parsed : [z.tipos_frete];
                  } catch {
                    freightTypes = z.tipos_frete.split(',').map((t: string) => t.trim()).filter(Boolean);
                  }
                }
                return (
                  <div key={z.id} className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-black text-gray-900">{z.cidade || '—'}</p>
                      <span className="text-[11px] font-black text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">
                        {z.estado?.toUpperCase() || '—'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {z.status ? (
                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 w-fit ${isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                          {isActive ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                          {z.status}
                        </span>
                      ) : (
                        <span className="text-[11px] text-gray-300 font-bold">—</span>
                      )}
                      {z.parceiro && (
                        <span className="text-xs text-gray-600 font-medium">{z.parceiro}</span>
                      )}
                    </div>
                    {freightTypes.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {freightTypes.map((t, i) => (
                          <span key={i} className="text-[10px] font-black bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tabela — md e acima */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/50">
                    <th className="px-8 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Cidade</th>
                    <th className="px-8 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Estado</th>
                    <th className="px-8 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Status</th>
                    <th className="px-8 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Parceiro</th>
                    <th className="px-8 py-4 text-[11px] font-black text-gray-400 uppercase tracking-widest">Tipos de Frete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {zones.map(z => {
                    const isActive = isZoneActive(z.status);
                    let freightTypes: string[] = [];
                    if (Array.isArray(z.tipos_frete)) {
                      freightTypes = z.tipos_frete;
                    } else if (typeof z.tipos_frete === 'string' && z.tipos_frete) {
                      try {
                        const parsed = JSON.parse(z.tipos_frete);
                        freightTypes = Array.isArray(parsed) ? parsed : [z.tipos_frete];
                      } catch {
                        freightTypes = z.tipos_frete.split(',').map((t: string) => t.trim()).filter(Boolean);
                      }
                    }
                    return (
                      <tr key={z.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="px-8 py-4 text-sm font-black text-gray-900">{z.cidade || '—'}</td>
                        <td className="px-8 py-4">
                          <span className="text-[11px] font-black text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">
                            {z.estado?.toUpperCase() || '—'}
                          </span>
                        </td>
                        <td className="px-8 py-4">
                          {z.status ? (
                            <span className={`text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 w-fit ${isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                              {isActive ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                              {z.status}
                            </span>
                          ) : (
                            <span className="text-[11px] text-gray-300 font-bold">—</span>
                          )}
                        </td>
                        <td className="px-8 py-4 text-sm text-gray-600 font-medium">
                          {z.parceiro || <span className="text-gray-300 text-[11px] font-bold">—</span>}
                        </td>
                        <td className="px-8 py-4">
                          <div className="flex flex-wrap gap-1">
                            {freightTypes.length > 0 ? freightTypes.map((t, i) => (
                              <span key={i} className="text-[10px] font-black bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                {t}
                              </span>
                            )) : (
                              <span className="text-[11px] text-gray-300 font-bold">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
