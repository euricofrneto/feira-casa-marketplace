'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Loader2,
  RefreshCw,
  Download,
  AlertCircle,
  BarChart3,
} from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';

type Period = 'mensal' | 'trimestral' | 'anual';

interface RealData {
  activePartners: number;
  activeProducts: number;
  activeFairs: number;
  activeBanners: number;
  activeSubscriptions: number;
  receitaBruta: number;
  repasses: number;
  despesasTransacoes: number;
  despesasPorCategoria: { categoria: string; valor: number }[];
}

interface DRELine {
  label: string;
  value: number;
  indent?: number;
  isTotal?: boolean;
  isSubtotal?: boolean;
  isSection?: boolean;
  prefix?: string;
  margin?: number | null;
}

function formatCurrency(v: number) {
  const abs = Math.abs(v);
  const formatted = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(abs);
  return v < 0 ? `(${formatted})` : formatted;
}

function formatMargin(margin: number) {
  return `${margin.toFixed(1)}%`;
}

// Intervalo real de datas para o período selecionado — usado para filtrar as
// tabelas de lançamentos reais (transactions/cost_centers), não um multiplicador
// aplicado a uma única foto do mês como na versão anterior.
function monthRange(period: Period, year: string): { start: Date; end: Date; months: string[] } {
  const y = Number(year);
  const now = new Date();
  const refMonth = now.getFullYear() === y ? now.getMonth() : 11; // ano passado/futuro → usa dezembro como referência
  let startMonth: number;
  let endMonth: number;
  if (period === 'mensal') { startMonth = refMonth; endMonth = refMonth; }
  else if (period === 'trimestral') { startMonth = Math.max(0, refMonth - 2); endMonth = refMonth; }
  else { startMonth = 0; endMonth = 11; }

  const start = new Date(y, startMonth, 1);
  const end = new Date(y, endMonth + 1, 0, 23, 59, 59);
  const months: string[] = [];
  for (let m = startMonth; m <= endMonth; m++) months.push(`${y}-${String(m + 1).padStart(2, '0')}`);
  return { start, end, months };
}

function buildDRE(data: RealData): DRELine[] {
  const receitaBruta = data.receitaBruta || 0;
  const repasses = data.repasses || 0;
  const despesasTransacoes = data.despesasTransacoes || 0;
  const despesasPorCategoria = data.despesasPorCategoria || [];

  const receitaLiquida = receitaBruta - repasses;

  const despesasCategoriaTotal = despesasPorCategoria.reduce((s, c) => s + c.valor, 0);
  const totalDespesas = despesasCategoriaTotal + despesasTransacoes;

  const resultadoOperacional = receitaLiquida - totalDespesas;
  const margem = receitaLiquida !== 0 ? (resultadoOperacional / receitaLiquida) * 100 : 0;

  const lines: DRELine[] = [
    { label: 'RECEITA BRUTA', value: receitaBruta, isTotal: true, prefix: '(+)' },
    { label: 'Repasses a Feirantes/Parceiros', value: -repasses, indent: 1, prefix: '(-)' },
    { label: 'RECEITA LÍQUIDA', value: receitaLiquida, isSubtotal: true, prefix: '(=)' },
    { label: 'Despesas Operacionais', value: -totalDespesas, indent: 1, prefix: '(-)', isSection: true },
    ...despesasPorCategoria.map(c => ({ label: c.categoria, value: -c.valor, indent: 2, prefix: '' })),
    ...(despesasTransacoes > 0
      ? [{ label: 'Despesas Diversas (Transações)', value: -despesasTransacoes, indent: 2, prefix: '' }]
      : []),
    { label: 'RESULTADO OPERACIONAL', value: resultadoOperacional, isTotal: true, prefix: '(=)', margin: margem },
  ];
  return lines;
}

export default function DREPage() {
  const [period, setPeriod]   = useState<Period>('mensal');
  const [year, setYear]       = useState('2026');
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [data, setData]       = useState<RealData | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { start, end, months } = monthRange(period, year);

      const [partnersRes, productsRes, fairsRes, bannersRes, subsRes, txRes, ccRes] = await Promise.all([
        supabase.from(getTableName('partners')).select('id, status'),
        supabase.from(getTableName('products')).select('id, is_active'),
        supabase.from(getTableName('fairs')).select('id, is_active'),
        supabase.from(getTableName('ad_banners')).select('id, ativo'),
        supabase.from(getTableName('subscriptions')).select('id, status'),
        supabase
          .from(getTableName('transactions'))
          .select('tipo, valor, data_transacao')
          .gte('data_transacao', start.toISOString())
          .lte('data_transacao', end.toISOString()),
        supabase.from(getTableName('cost_centers')).select('categoria, periodo, gasto_atual'),
      ]);

      if (txRes.error) throw new Error(txRes.error.message);

      const activePartners = partnersRes.data?.filter((p: { status: string }) => p.status === 'active' || p.status === 'ativo').length ?? 0;
      const activeProducts = productsRes.data?.filter((p: { is_active: boolean }) => p.is_active).length ?? 0;
      const activeFairs    = fairsRes.data?.filter((f: { is_active: boolean }) => f.is_active).length ?? 0;
      const activeBanners  = bannersRes.data?.filter((b: { ativo: boolean }) => b.ativo).length ?? 0;
      const activeSubscriptions = subsRes.data?.filter((s: { status: string }) => s.status === 'ativo').length ?? 0;

      // Classificação real das transações do período — mesma convenção usada
      // no dashboard financeiro (financeiro/page.tsx): repasse/estorno/despesa
      // reduzem o resultado, o restante é receita.
      let receitaBruta = 0;
      let repasses = 0;
      let despesasTransacoes = 0;
      for (const t of txRes.data ?? []) {
        const tipo = (t.tipo || '').toLowerCase();
        const valor = Number(t.valor) || 0;
        if (tipo === 'repasse') repasses += valor;
        else if (tipo === 'despesa' || tipo === 'estorno') despesasTransacoes += valor;
        else receitaBruta += valor;
      }

      // Despesas operacionais reais cadastradas em Centro de Custos, agrupadas
      // por categoria, restritas aos meses do período selecionado.
      const ccByCategoria = new Map<string, number>();
      for (const c of ccRes.data ?? []) {
        if (!months.includes(c.periodo)) continue;
        const key = c.categoria || 'Outros';
        ccByCategoria.set(key, (ccByCategoria.get(key) ?? 0) + (Number(c.gasto_atual) || 0));
      }
      const despesasPorCategoria = Array.from(ccByCategoria.entries()).map(([categoria, valor]) => ({ categoria, valor }));

      setData({
        activePartners,
        activeProducts,
        activeFairs,
        activeBanners,
        activeSubscriptions,
        receitaBruta,
        repasses,
        despesasTransacoes,
        despesasPorCategoria,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, [period, year]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const dreLines = data ? buildDRE(data) : [];

  const receitaBruta         = dreLines.find(l => l.label === 'RECEITA BRUTA')?.value         ?? 0;
  const receitaLiquida       = dreLines.find(l => l.label === 'RECEITA LÍQUIDA')?.value        ?? 0;
  const resultadoOperacional = dreLines.find(l => l.label === 'RESULTADO OPERACIONAL')?.value  ?? 0;

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex justify-between items-end flex-wrap gap-4">
        <div>
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Financeiro</p>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">DRE</h1>
          <p className="text-gray-500 mt-1 font-medium">Demonstrativo de Resultado do Exercício</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {/* Period selector */}
          <div className="flex items-center bg-white border border-gray-100 rounded-[20px] p-1 shadow-sm gap-1">
            {([
              { key: 'mensal',      label: 'Mensal' },
              { key: 'trimestral',  label: 'Trimestral' },
              { key: 'anual',       label: 'Anual' },
            ] as { key: Period; label: string }[]).map((p) => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className={`px-4 py-2 rounded-[16px] text-sm font-black transition-colors ${
                  period === p.key
                    ? 'bg-[#125d30] text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Year */}
          <select
            value={year}
            onChange={e => setYear(e.target.value)}
            className="border border-gray-200 rounded-[20px] px-4 py-2.5 text-sm font-black text-gray-700 outline-none focus:border-[#125d30]/40 bg-white"
          >
            <option>2026</option>
            <option>2025</option>
            <option>2024</option>
          </select>

          {/* Refresh */}
          <button
            onClick={fetchData}
            disabled={loading}
            className="p-3 bg-white border border-gray-100 rounded-[20px] text-gray-500 hover:text-[#125d30] transition-colors shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button className="px-5 py-3 bg-[#fc6c29] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:opacity-90 transition-opacity shadow-sm">
            <Download size={16} />
            Exportar
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-32">
          <div className="flex flex-col items-center gap-4">
            <Loader2 size={36} className="animate-spin text-[#125d30]" />
            <p className="text-sm font-bold text-gray-500">Carregando dados financeiros…</p>
          </div>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="bg-white rounded-2xl border border-red-100 p-10 flex flex-col items-center gap-4">
          <AlertCircle size={40} className="text-red-400" />
          <p className="text-sm font-bold text-red-600">{error}</p>
          <button
            onClick={fetchData}
            className="px-6 py-2.5 bg-[#125d30] text-white rounded-[20px] font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Content */}
      {!loading && !error && data && (
        <>
          {/* KPI summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[
              {
                label: 'Receita Bruta',
                value: formatCurrency(receitaBruta),
                positive: receitaBruta >= 0,
                icon: TrendingUp,
              },
              {
                label: 'Receita Líquida',
                value: formatCurrency(receitaLiquida),
                positive: receitaLiquida >= 0,
                icon: BarChart3,
              },
              {
                label: 'Resultado Operacional',
                value: formatCurrency(resultadoOperacional),
                positive: resultadoOperacional >= 0,
                icon: resultadoOperacional >= 0 ? TrendingUp : TrendingDown,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-4"
              >
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">{kpi.label}</p>
                <p className={`text-base font-black ${kpi.positive ? 'text-[#125d30]' : 'text-red-600'}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Data source notice */}
          <div className="bg-amber-50 border border-amber-100 rounded-2xl px-5 py-3 flex items-center gap-3">
            <AlertCircle size={15} className="text-amber-500 flex-shrink-0" />
            <p className="text-xs font-bold text-amber-700">
              Receita, repasses e despesas calculados 100% a partir de lançamentos reais em{' '}
              <span className="text-amber-900">Transações</span> e{' '}
              <span className="text-amber-900">Centro de Custos</span> no período selecionado — nenhum valor é
              estimado. Se algo aparecer zerado, cadastre os lançamentos correspondentes nessas telas.
            </p>
          </div>

          {/* DRE table */}
          <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-7 py-5 border-b border-gray-50 bg-gradient-to-r from-green-50/60 to-transparent">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#125d30] rounded-xl">
                  <TrendingUp size={18} className="text-white" />
                </div>
                <div>
                  <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-0.5">Resultado</p>
                  <h2 className="text-lg font-black text-gray-900">
                    DRE — Demonstrativo de Resultado
                    <span className="ml-2 text-sm font-bold text-gray-400 capitalize">({period})</span>
                  </h2>
                </div>
              </div>
            </div>

            <div className="divide-y divide-gray-50">
              {dreLines.map((line, i) => {
                const isPositive = line.value > 0;
                const isNegative = line.value < 0;

                let rowBg = 'hover:bg-gray-50/40';
                if (line.isTotal)    rowBg = 'bg-[#125d30]/5';
                if (line.isSubtotal) rowBg = 'bg-gray-50/60';

                const indent = line.indent ? `${1.75 + line.indent * 1.25}rem` : '1.75rem';

                return (
                  <div
                    key={i}
                    className={`flex items-center justify-between py-3 transition-colors ${rowBg}`}
                    style={{ paddingLeft: indent, paddingRight: '1.75rem' }}
                  >
                    {/* Label side */}
                    <div className="flex items-center gap-2 min-w-0">
                      {line.prefix ? (
                        <span className="text-[10px] font-black text-gray-400 w-8 flex-shrink-0">
                          {line.prefix}
                        </span>
                      ) : (
                        <span className="w-8 flex-shrink-0" />
                      )}
                      <span
                        className={`text-sm truncate ${
                          line.isTotal
                            ? 'font-black text-gray-900 uppercase tracking-wide'
                            : line.isSubtotal
                            ? 'font-black text-gray-800'
                            : line.isSection
                            ? 'font-black text-gray-700'
                            : line.indent === 2
                            ? 'font-medium text-gray-500'
                            : 'font-bold text-gray-700'
                        }`}
                      >
                        {line.label}
                      </span>
                      {line.margin != null && (
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full ml-1 flex-shrink-0 ${
                            line.margin >= 0
                              ? 'text-[#125d30] bg-green-50'
                              : 'text-red-600 bg-red-50'
                          }`}
                        >
                          {formatMargin(line.margin)}
                        </span>
                      )}
                    </div>

                    {/* Value side */}
                    <span
                      className={`text-sm font-black flex-shrink-0 ml-4 ${
                        line.value === 0
                          ? 'text-gray-400'
                          : line.isTotal
                          ? isPositive
                            ? 'text-[#125d30]'
                            : 'text-red-600'
                          : isNegative
                          ? 'text-red-500'
                          : 'text-gray-800'
                      }`}
                    >
                      {line.value === 0 ? '—' : formatCurrency(line.value)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom KPI bar */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-7 py-5 flex flex-wrap gap-6 items-center">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-[#125d30]" />
              <span className="text-xs font-black text-gray-500 uppercase tracking-widest">Base operacional</span>
            </div>
            {[
              { label: 'Feirantes ativos',   value: data.activePartners },
              { label: 'Produtos publicados', value: data.activeProducts },
              { label: 'Feiras ativas',       value: data.activeFairs },
              { label: 'Assinaturas ativas',  value: data.activeSubscriptions },
              { label: 'Banners ativos',      value: data.activeBanners },
            ].map((kpi) => (
              <div key={kpi.label} className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-400">{kpi.label}:</span>
                <span className="text-sm font-black text-gray-800">{kpi.value}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
