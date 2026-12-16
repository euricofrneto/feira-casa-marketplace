'use client';

import React, { useState, useEffect } from 'react';
import { Loader2, MapPin, RefreshCw, BarChart2, AlertCircle } from 'lucide-react';
import { fetchDeliveryZonesForMetricsAction } from '@/actions/franqueados';

interface ZoneRow {
  estado: string;
  total_zonas: number;
  status: string | null;
  parceiro: string | null;
}

interface RawZone {
  estado: string;
  status: string | null;
  parceiro: string | null;
}

export default function FranqueadosMetricasPage() {
  const [rows, setRows] = useState<ZoneRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchData() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDeliveryZonesForMetricsAction();

      const raw = (data ?? []) as RawZone[];

      // Group by estado
      const map = new Map<string, ZoneRow>();
      for (const zone of raw) {
        const key = zone.estado ?? '—';
        if (map.has(key)) {
          map.get(key)!.total_zonas += 1;
        } else {
          map.set(key, {
            estado: key,
            total_zonas: 1,
            status: zone.status ?? null,
            parceiro: zone.parceiro ?? null,
          });
        }
      }

      const grouped = Array.from(map.values()).sort(
        (a, b) => b.total_zonas - a.total_zonas
      );

      setRows(grouped);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
  }, []);

  const top5 = rows.slice(0, 5);
  const maxZones = top5.length > 0 ? top5[0].total_zonas : 1;

  function statusBadge(status: string | null) {
    if (!status) return <span className="text-xs text-gray-400">—</span>;
    const lower = status.toLowerCase();
    if (lower === 'ativo' || lower === 'active')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-green-50 text-green-700">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
          {status}
        </span>
      );
    if (lower === 'inativo' || lower === 'inactive')
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-600">
          <span className="w-1.5 h-1.5 rounded-full bg-red-400 inline-block" />
          {status}
        </span>
      );
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 text-gray-600">
        {status}
      </span>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={32} className="animate-spin text-green-700" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <AlertCircle size={40} className="text-red-400" />
        <p className="text-gray-600 font-semibold">{error}</p>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-colors"
        >
          <RefreshCw size={15} /> Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900 leading-tight tracking-tight">
            Métricas Regionais
          </h1>
          <p className="text-gray-500 font-medium mt-1">
            Zonas de entrega agrupadas por estado.
          </p>
        </div>
        <button
          onClick={fetchData}
          className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 rounded-xl font-bold text-sm text-gray-700 hover:border-gray-400 transition-all shadow-sm self-start md:self-auto"
        >
          <RefreshCw size={14} /> Atualizar
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total de Estados',
            value: rows.length,
            bg: 'bg-green-50',
            color: 'text-green-700',
          },
          {
            label: 'Total de Zonas',
            value: rows.reduce((a, r) => a + r.total_zonas, 0),
            bg: 'bg-blue-50',
            color: 'text-blue-700',
          },
          {
            label: 'Zonas Ativas',
            value: rows.filter(
              (r) =>
                r.status?.toLowerCase() === 'ativo' ||
                r.status?.toLowerCase() === 'active'
            ).reduce((a, r) => a + r.total_zonas, 0),
            bg: 'bg-emerald-50',
            color: 'text-emerald-700',
          },
          {
            label: 'Com Parceiro',
            value: rows.filter((r) => r.parceiro).reduce(
              (a, r) => a + r.total_zonas,
              0
            ),
            bg: 'bg-orange-50',
            color: 'text-orange-700',
          },
        ].map(({ label, value, bg, color }) => (
          <div
            key={label}
            className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm"
          >
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">
              {label}
            </p>
            <p className={`text-3xl font-black ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 flex flex-col items-center gap-3 text-center">
          <MapPin size={40} className="text-gray-300" />
          <p className="font-bold text-gray-500">Nenhuma zona de entrega cadastrada.</p>
        </div>
      ) : (
        <>
          {/* Bar chart — top 5 states */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-7">
            <div className="flex items-center gap-2 mb-6">
              <BarChart2 size={18} className="text-green-700" />
              <h2 className="font-black text-gray-900">Top 5 Estados por Nº de Zonas</h2>
            </div>
            <div className="space-y-4">
              {top5.map((row, i) => (
                <div key={row.estado} className="flex items-center gap-4">
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                      i === 0
                        ? 'bg-yellow-100 text-yellow-700'
                        : i === 1
                        ? 'bg-gray-200 text-gray-600'
                        : i === 2
                        ? 'bg-orange-50 text-orange-600'
                        : 'bg-gray-50 text-gray-400'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="w-8 text-sm font-black text-gray-700 shrink-0">
                    {row.estado}
                  </span>
                  <div className="flex-1 h-4 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-700 rounded-full transition-all duration-500"
                      style={{ width: `${(row.total_zonas / maxZones) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-black text-gray-900 shrink-0 w-6 text-right">
                    {row.total_zonas}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-7 py-5 border-b border-gray-100">
              <h2 className="font-black text-gray-900">Detalhamento por Estado</h2>
            </div>
            {/* Cards — mobile/tablet */}
            <div className="md:hidden divide-y divide-gray-50">
              {rows.map((row) => (
                <div key={row.estado} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <MapPin size={13} className="text-gray-400 shrink-0" />
                      <span className="font-bold text-gray-900 text-sm">{row.estado}</span>
                    </div>
                    <span className="font-black text-gray-900 text-sm">{row.total_zonas} zonas</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {statusBadge(row.status)}
                    {row.parceiro ? (
                      <span className="text-sm font-semibold text-gray-700">{row.parceiro}</span>
                    ) : (
                      <span className="text-xs text-gray-400">Sem parceiro</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Tabela — md e acima */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/60">
                    {['Estado', 'Nº de Zonas', 'Status', 'Parceiro'].map((h) => (
                      <th
                        key={h}
                        className="text-left px-7 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map((row) => (
                    <tr
                      key={row.estado}
                      className="hover:bg-gray-50/40 transition-colors"
                    >
                      <td className="px-7 py-4">
                        <div className="flex items-center gap-2">
                          <MapPin size={13} className="text-gray-400 shrink-0" />
                          <span className="font-bold text-gray-900 text-sm">
                            {row.estado}
                          </span>
                        </div>
                      </td>
                      <td className="px-7 py-4">
                        <span className="font-black text-gray-900 text-sm">
                          {row.total_zonas}
                        </span>
                      </td>
                      <td className="px-7 py-4">{statusBadge(row.status)}</td>
                      <td className="px-7 py-4">
                        {row.parceiro ? (
                          <span className="text-sm font-semibold text-gray-700">
                            {row.parceiro}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
