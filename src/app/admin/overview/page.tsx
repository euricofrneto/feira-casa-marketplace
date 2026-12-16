'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  ShoppingBasket,
  Store,
  Package,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Calendar,
  MapPin,
  ArrowRight,
  ClipboardList,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { fetchOverviewStatsAction } from '@/actions/admin_misc';
import { fetchAdminWasteMetricsAction } from '@/actions/estoque';

type StatCard = {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  color: string;
  bg: string;
};

type Fair = {
  id: string;
  name: string;
  city: string;
  state: string;
  is_active: boolean;
  created_at: string;
};

type Partner = {
  id: string;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  status: string | null;
  created_at: string;
};

type Stats = {
  totalPartners: number;
  totalFairs: number;
  totalProducts: number;
  totalActiveUsers: number;
};

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR');
}

function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-gray-400 text-xs">—</span>;
  const lower = status.toLowerCase();
  const styles: Record<string, string> = {
    ativo: 'bg-green-50 text-green-700',
    active: 'bg-green-50 text-green-700',
    pendente: 'bg-yellow-50 text-yellow-700',
    pending: 'bg-yellow-50 text-yellow-700',
    inativo: 'bg-gray-100 text-gray-500',
    inactive: 'bg-gray-100 text-gray-500',
    bloqueado: 'bg-red-50 text-red-600',
  };
  const cls = styles[lower] ?? 'bg-gray-100 text-gray-500';
  return (
    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide ${cls}`}>
      {status}
    </span>
  );
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentFairs, setRecentFairs] = useState<Fair[]>([]);
  const [recentPartners, setRecentPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [impactMetrics, setImpactMetrics] = useState<{
    totalFeirantes: number;
    totalRepassadoR: number;
    totalPerdidaKg: number;
    totalAdjustments: number;
  } | null>(null);

  const fetchData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
      setRefreshFeedback(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const [res, impactRes] = await Promise.allSettled([
        fetchOverviewStatsAction(),
        fetchAdminWasteMetricsAction(),
      ]);

      if (res.status === 'fulfilled' && res.value.success) {
        setStats((res.value as any).stats);
        setRecentFairs((res.value as any).recentFairs as Fair[]);
        setRecentPartners((res.value as any).recentPartners as Partner[]);
      } else if (res.status === 'rejected') {
        setError('Erro ao carregar dados do painel. Tente novamente.');
      } else if (res.status === 'fulfilled' && !res.value.success) {
        setError((res.value as any).error || 'Erro ao carregar dados do painel.');
      }

      if (impactRes.status === 'fulfilled' && impactRes.value.success) {
        setImpactMetrics(impactRes.value as any);
      }

      setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
      if (isManualRefresh) {
        setRefreshFeedback(true);
        setTimeout(() => setRefreshFeedback(false), 3000);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-gray-400">
          <Loader2 size={36} className="animate-spin text-green-700" />
          <p className="text-sm font-medium">Carregando dados do painel...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-white rounded-2xl border border-gray-100 p-10 flex flex-col items-center gap-4 max-w-md w-full shadow-sm">
          <AlertCircle size={36} className="text-red-500" />
          <p className="text-gray-700 font-semibold text-center">Erro ao carregar o painel</p>
          <p className="text-gray-400 text-sm text-center">{error}</p>
          <button
            onClick={() => fetchData(false)}
            className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl text-sm font-bold hover:bg-green-800 transition-colors"
          >
            <RefreshCw size={16} />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const statCards: StatCard[] = [
    {
      label: 'Feirantes Cadastrados',
      value: stats?.totalPartners ?? 0,
      icon: <Users size={22} />,
      color: 'text-green-700',
      bg: 'bg-green-50',
    },
    {
      label: 'Feiras Cadastradas',
      value: stats?.totalFairs ?? 0,
      icon: <Store size={22} />,
      color: 'text-orange-600',
      bg: 'bg-orange-50',
    },
    {
      label: 'Produtos Cadastrados',
      value: stats?.totalProducts ?? 0,
      icon: <Package size={22} />,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      label: 'Feirantes Ativos',
      value: stats?.totalActiveUsers ?? 0,
      icon: <ShoppingBasket size={22} />,
      color: 'text-purple-600',
      bg: 'bg-purple-50',
    },
  ];

  return (
    <div className="space-y-8">

      {/* Header */}
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 leading-tight">Overview</h2>
          <p className="text-gray-500 mt-1 text-sm">
            Resumo geral da plataforma Feira.Casa.
            {lastUpdated && <span className="ml-2 text-xs font-semibold text-green-700">· Atualizado às {lastUpdated}</span>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {refreshFeedback && (
            <span className="text-xs font-bold text-green-700 bg-green-50 border border-green-200 px-3 py-1.5 rounded-xl">
              Números sincronizados!
            </span>
          )}
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-60"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin text-green-700' : ''} />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      {/* Atalhos rápidos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          href="/admin/pedidos"
          className="flex items-center gap-4 bg-green-700 hover:bg-green-800 text-white rounded-2xl px-5 py-4 shadow-lg shadow-green-900/20 transition-colors group"
        >
          <div className="w-11 h-11 bg-white/15 rounded-xl flex items-center justify-center shrink-0">
            <ClipboardList size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-sm leading-tight">Painel de Pedidos</p>
            <p className="text-green-200 text-xs font-medium mt-0.5">Acompanhe e atualize todos os pedidos</p>
          </div>
          <ChevronRight size={16} className="shrink-0 opacity-60 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          href="/admin/marketing/whatsapp/automacoes"
          className="flex items-center gap-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl px-5 py-4 shadow-lg shadow-emerald-900/20 transition-colors group"
        >
          <div className="w-11 h-11 bg-white/15 rounded-xl flex items-center justify-center shrink-0">
            <Zap size={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-sm leading-tight">Automações WhatsApp</p>
            <p className="text-emerald-200 text-xs font-medium mt-0.5">Carrinho, consumo e lembretes de feira</p>
          </div>
          <ChevronRight size={16} className="shrink-0 opacity-60 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-4">
              <div className={`p-2.5 rounded-xl ${card.bg} ${card.color}`}>
                {card.icon}
              </div>
            </div>
            <p className="text-gray-400 text-[11px] font-bold uppercase tracking-widest mb-1">{card.label}</p>
            <p className="text-3xl font-black text-gray-900 tracking-tight">
              {typeof card.value === 'number' ? card.value.toLocaleString('pt-BR') : card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Recent Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Recent Fairs */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-gray-50">
            <div className="flex items-center gap-2">
              <Store size={18} className="text-green-700" />
              <h3 className="font-bold text-gray-900 text-sm">Feiras Recentes</h3>
            </div>
            <Link
              href="/admin/gestao/feiras"
              className="flex items-center gap-1 text-[11px] font-semibold text-green-700 hover:text-green-800 transition-colors"
            >
              Ver todas <ArrowRight size={13} />
            </Link>
          </div>

          {recentFairs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-gray-300 gap-3">
              <Store size={32} />
              <p className="text-sm font-medium text-gray-400">Nenhuma feira cadastrada ainda.</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-50">
              {recentFairs.map((fair) => (
                <li key={fair.id} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-orange-50 text-orange-500 mt-0.5 flex-shrink-0">
                      <Store size={15} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800 leading-tight">{fair.name}</p>
                      <div className="flex items-center gap-1 mt-0.5">
                        <MapPin size={11} className="text-gray-400" />
                        <span className="text-[11px] text-gray-400">{fair.city}, {fair.state}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {fair.is_active ? (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-md">
                        <CheckCircle2 size={10} /> Ativa
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                        <XCircle size={10} /> Inativa
                      </span>
                    )}
                    <div className="flex items-center gap-1 text-[10px] text-gray-400">
                      <Calendar size={10} />
                      {fmtDate(fair.created_at)}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Partners */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-gray-50">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-green-700" />
              <h3 className="font-bold text-gray-900 text-sm">Feirantes Recentes</h3>
            </div>
            <Link
              href="/admin/gestao/feirantes"
              className="flex items-center gap-1 text-[11px] font-semibold text-green-700 hover:text-green-800 transition-colors"
            >
              Ver todos <ArrowRight size={13} />
            </Link>
          </div>

          {recentPartners.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-gray-300 gap-3">
              <Users size={32} />
              <p className="text-sm font-medium text-gray-400">Nenhum feirante cadastrado ainda.</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-50">
              {recentPartners.map((partner) => {
                const displayName = partner.business_name || partner.full_name || 'Sem nome';
                const initials = displayName
                  .split(' ')
                  .slice(0, 2)
                  .map((w: string) => w[0])
                  .join('')
                  .toUpperCase();
                return (
                  <li key={partner.id} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-green-700 text-white flex items-center justify-center text-xs font-black flex-shrink-0">
                        {initials}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-800 leading-tight">{displayName}</p>
                        {partner.specialty && (
                          <p className="text-[11px] text-gray-400 mt-0.5">{partner.specialty}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={partner.status} />
                      <div className="flex items-center gap-1 text-[10px] text-gray-400">
                        <Calendar size={10} />
                        {fmtDate(partner.created_at)}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

      </div>

      {/* Impacto Socioambiental */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <span className="text-xl">🌿</span>
            <h3 className="font-bold text-gray-900">Impacto Socioambiental</h3>
          </div>
          <span className="text-[10px] font-bold text-gray-400 bg-gray-50 border border-gray-100 px-2 py-1 rounded-lg uppercase tracking-widest">Acumulado</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div className="bg-green-50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-green-100 text-green-700">
                <Users size={16} />
              </div>
            </div>
            <p className="text-gray-400 text-[11px] font-bold uppercase tracking-widest mb-1">Feirantes Ativos</p>
            <p className="text-2xl font-black text-gray-900">{impactMetrics?.totalFeirantes ?? '—'}</p>
          </div>

          <div className="bg-emerald-50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700">
                <ShoppingBasket size={16} />
              </div>
            </div>
            <p className="text-gray-400 text-[11px] font-bold uppercase tracking-widest mb-1">Total Repassado</p>
            <p className="text-2xl font-black text-gray-900">
              {impactMetrics
                ? `R$ ${impactMetrics.totalRepassadoR.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
                : '—'}
            </p>
          </div>

          <div className="bg-amber-50 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-700">
                <Package size={16} />
              </div>
            </div>
            <p className="text-gray-400 text-[11px] font-bold uppercase tracking-widest mb-1">Perdas Registradas</p>
            <p className="text-2xl font-black text-gray-900">
              {impactMetrics ? `${impactMetrics.totalPerdidaKg} kg` : '—'}
            </p>
          </div>
        </div>

        <p className="text-xs text-gray-400 font-medium bg-gray-50 border border-gray-100 rounded-xl px-4 py-3">
          ℹ️ Dados de desperdício evitado (kg CO₂) disponíveis após levantamento com fator de emissão oficial e publicação da referência ao lado do indicador.
        </p>
      </div>

    </div>
  );
}
