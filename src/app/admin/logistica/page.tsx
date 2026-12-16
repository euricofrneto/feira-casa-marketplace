'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  ChevronRight,
  MapPin,
  Package,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Globe,
  BarChart3,
  Settings2,
  Navigation,
  Zap,
  Map as MapIcon,
} from 'lucide-react';
import Link from 'next/link';
import { fetchDeliveryZonesGroupedAction } from '@/actions/logistics_zone';

type DeliveryZone = {
  id: string;
  cidade: string;
  estado: string;
  status: string;
  parceiro: string | null;
  tipos_frete: string[] | null;
};

type ZonesByState = {
  estado: string;
  total: number;
  active: number;
  inactive: number;
  zones: DeliveryZone[];
};

type SummaryStats = {
  totalZones: number;
  activeZones: number;
  inactiveZones: number;
  totalStates: number;
};

export default function AdminLogisticaPage() {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedState, setExpandedState] = useState<string | null>(null);

  const fetchZones = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDeliveryZonesGroupedAction();
      setZones(data ?? []);
    } catch (e: any) {
      setError(e?.message ?? 'Erro ao carregar zonas de entrega.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchZones();
  }, [fetchZones]);

  const isActive = (status: string | null) =>
    ['active', 'ativo', 'ativa'].includes((status ?? '').toLowerCase());

  // Group zones by state
  const zonesByState: ZonesByState[] = React.useMemo(() => {
    const map: Record<string, ZonesByState> = {};
    for (const z of zones) {
      const key = z.estado ?? 'N/A';
      if (!map[key]) {
        map[key] = { estado: key, total: 0, active: 0, inactive: 0, zones: [] };
      }
      map[key].total++;
      if (isActive(z.status)) {
        map[key].active++;
      } else {
        map[key].inactive++;
      }
      map[key].zones.push(z);
    }
    return Object.values(map).sort((a, b) => a.estado.localeCompare(b.estado));
  }, [zones]);

  const stats: SummaryStats = React.useMemo(() => {
    const activeZones = zones.filter((z) => isActive(z.status)).length;
    return {
      totalZones: zones.length,
      activeZones,
      inactiveZones: zones.length - activeZones,
      totalStates: zonesByState.length,
    };
  }, [zones, zonesByState]);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/overview" className="hover:text-green-700 transition-colors">Admin</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Logística</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-2xl">
          <h1 className="text-[42px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Monitoramento Logístico
          </h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Visão geral das zonas de entrega ativas por estado, cobertura regional e status operacional.
          </p>
        </div>
        <button
          onClick={fetchZones}
          disabled={loading}
          className="flex items-center gap-2 px-6 py-3 bg-white border border-gray-200 rounded-xl font-bold text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        {[
          {
            label: 'Zonas Totais',
            value: loading ? '—' : stats.totalZones,
            icon: MapPin,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
          },
          {
            label: 'Zonas Ativas',
            value: loading ? '—' : stats.activeZones,
            icon: CheckCircle2,
            color: 'text-green-700',
            bg: 'bg-green-50',
          },
          {
            label: 'Zonas Inativas',
            value: loading ? '—' : stats.inactiveZones,
            icon: XCircle,
            color: 'text-red-500',
            bg: 'bg-red-50',
          },
          {
            label: 'Estados Cobertos',
            value: loading ? '—' : stats.totalStates,
            icon: Globe,
            color: 'text-purple-600',
            bg: 'bg-purple-50',
          },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <div className={`p-3 ${stat.bg} ${stat.color} rounded-2xl w-fit`}>
              <stat.icon size={20} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{stat.label}</p>
              <h3 className="text-2xl font-black text-gray-900 leading-none mt-1">{String(stat.value)}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Zones by State */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <MapPin size={18} className="text-green-700" />
                Zonas por Estado
              </h2>
              {!loading && (
                <span className="text-xs font-bold text-gray-400">
                  {zones.length} zona{zones.length !== 1 ? 's' : ''} encontrada{zones.length !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Loading */}
            {loading && (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 size={32} className="animate-spin text-green-700" />
                <p className="text-sm font-medium text-gray-400">Carregando zonas de entrega...</p>
              </div>
            )}

            {/* Error */}
            {!loading && error && (
              <div className="flex flex-col items-center justify-center py-16 gap-4 px-6">
                <div className="p-4 bg-red-50 rounded-2xl">
                  <AlertCircle size={28} className="text-red-500" />
                </div>
                <div className="text-center">
                  <p className="font-black text-gray-900 text-sm">Erro ao carregar dados</p>
                  <p className="text-xs text-gray-400 mt-1">{error}</p>
                </div>
                <button
                  onClick={fetchZones}
                  className="px-4 py-2 bg-green-700 text-white rounded-xl text-sm font-bold"
                >
                  Tentar Novamente
                </button>
              </div>
            )}

            {/* Empty state */}
            {!loading && !error && zones.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <div className="p-4 bg-gray-50 rounded-2xl">
                  <Truck size={32} className="text-gray-300" />
                </div>
                <p className="font-black text-gray-900 text-sm">Nenhuma zona cadastrada</p>
                <p className="text-xs text-gray-400">As zonas de entrega aparecerão aqui quando cadastradas.</p>
              </div>
            )}

            {/* Zones list grouped by state */}
            {!loading && !error && zonesByState.length > 0 && (
              <div className="divide-y divide-gray-50">
                {zonesByState.map((group) => (
                  <div key={group.estado}>
                    {/* State header row */}
                    <button
                      onClick={() =>
                        setExpandedState(expandedState === group.estado ? null : group.estado)
                      }
                      className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-9 h-9 bg-green-50 rounded-xl flex items-center justify-center">
                          <Globe size={16} className="text-green-700" />
                        </div>
                        <div className="text-left">
                          <p className="font-black text-gray-900 text-sm">{group.estado}</p>
                          <p className="text-xs text-gray-400 font-medium">
                            {group.total} zona{group.total !== 1 ? 's' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="px-2.5 py-1 bg-green-50 text-green-700 text-[10px] font-black rounded-lg">
                          {group.active} ativa{group.active !== 1 ? 's' : ''}
                        </span>
                        {group.inactive > 0 && (
                          <span className="px-2.5 py-1 bg-red-50 text-red-500 text-[10px] font-black rounded-lg">
                            {group.inactive} inativa{group.inactive !== 1 ? 's' : ''}
                          </span>
                        )}
                        <ChevronRight
                          size={16}
                          className={`text-gray-300 transition-transform duration-200 ${
                            expandedState === group.estado ? 'rotate-90' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {/* Expanded zone details */}
                    {expandedState === group.estado && (
                      <div className="bg-gray-50 px-6 py-3 space-y-2">
                        {group.zones.map((zone) => (
                          <div
                            key={zone.id}
                            className="flex items-center justify-between bg-white rounded-xl px-4 py-3 border border-gray-100"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                  isActive(zone.status) ? 'bg-green-500' : 'bg-red-400'
                                }`}
                              />
                              <div>
                                <p className="text-sm font-bold text-gray-900">{zone.cidade}</p>
                                {zone.parceiro && (
                                  <p className="text-xs text-gray-400 font-medium">
                                    Parceiro: {zone.parceiro}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap justify-end">
                              {zone.tipos_frete && zone.tipos_frete.length > 0 && (
                                <div className="flex gap-1 flex-wrap justify-end">
                                  {zone.tipos_frete.slice(0, 3).map((tipo, ti) => (
                                    <span
                                      key={ti}
                                      className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[10px] font-bold rounded-md"
                                    >
                                      {tipo}
                                    </span>
                                  ))}
                                  {zone.tipos_frete.length > 3 && (
                                    <span className="text-[10px] text-gray-400 font-bold">
                                      +{zone.tipos_frete.length - 3}
                                    </span>
                                  )}
                                </div>
                              )}
                              <span
                                className={`px-2.5 py-1 text-[10px] font-black rounded-lg ${
                                  isActive(zone.status)
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-red-50 text-red-500'
                                }`}
                              >
                                {isActive(zone.status) ? 'Ativa' : 'Inativa'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-4 space-y-6">

          {/* Coverage bar chart */}
          {!loading && !error && zonesByState.length > 0 && (
            <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-5">
              <h3 className="text-sm font-black text-gray-900 flex items-center gap-2">
                <BarChart3 size={16} className="text-green-700" />
                Cobertura por Estado
              </h3>
              <div className="space-y-3">
                {zonesByState
                  .sort((a, b) => b.total - a.total)
                  .slice(0, 8)
                  .map((group) => {
                    const maxTotal = Math.max(...zonesByState.map((g) => g.total));
                    const pct = maxTotal > 0 ? Math.round((group.total / maxTotal) * 100) : 0;
                    const activePct = group.total > 0 ? Math.round((group.active / group.total) * 100) : 0;
                    return (
                      <div key={group.estado} className="space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-gray-700">{group.estado}</span>
                          <span className="text-[10px] font-black text-gray-400">
                            {group.total} zona{group.total !== 1 ? 's' : ''} · {activePct}% ativas
                          </span>
                        </div>
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-green-600 rounded-full transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Strategic links */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-3">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
              CONTROLE ESTRATÉGICO
            </p>
            {[
              {
                label: 'Rotas e Zonas',
                icon: Navigation,
                desc: 'Gerir zonas de entrega cadastradas.',
                href: '/admin/logistica/rotas',
              },
              {
                label: 'Métricas & Performance',
                icon: BarChart3,
                desc: 'Análise de SLAs e tempos médios.',
                href: '/admin/logistica/metricas',
              },
              {
                label: 'Configurações Globais',
                icon: Settings2,
                desc: 'Taxas de frete e regras regionais.',
                href: '/admin/logistica/rotas',
              },
            ].map((mod, i) => (
              <Link key={i} href={mod.href} className="block group">
                <div className="p-4 bg-gray-50 rounded-xl hover:bg-green-700 hover:text-white transition-all flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white rounded-xl text-gray-400 group-hover:text-green-700 transition-all">
                      <mod.icon size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-black leading-tight">{mod.label}</p>
                      <p className="text-[10px] font-medium opacity-60 mt-0.5">{mod.desc}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="opacity-0 group-hover:opacity-100 transition-all" />
                </div>
              </Link>
            ))}
          </div>

          {/* Status legend */}
          <div className="bg-white p-6 rounded-2xl border border-gray-100 space-y-4">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
              LEGENDA DE STATUS
            </p>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0" />
                <div>
                  <p className="text-xs font-black text-gray-800">Zona Ativa</p>
                  <p className="text-[10px] text-gray-400">Aceita pedidos e entregas</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full bg-red-400 flex-shrink-0" />
                <div>
                  <p className="text-xs font-black text-gray-800">Zona Inativa</p>
                  <p className="text-[10px] text-gray-400">Temporariamente desabilitada</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
