'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { fetchContabilDataAction } from '@/actions/financeiro';
import {
  Loader2,
  BookOpen,
  LayoutList,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  AlertTriangle,
  Filter,
} from 'lucide-react';

interface JournalEntry {
  id: string;
  data: string;
  contaDebito: string;
  contaCredito: string;
  historico: string;
  valor: number;
  tipo: 'receita' | 'despesa' | 'transferencia';
}



interface ChartNode {
  code: string;
  name: string;
  value?: number;
  level: 0 | 1 | 2;
}

function formatCurrency(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 }).format(v);
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export default function ContabilPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [chartOfAccounts, setChartOfAccounts] = useState<ChartNode[]>([]);
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [dateTo, setDateTo] = useState(() => {
    const d = new Date();
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  });
  const [tipoFilter, setTipoFilter] = useState<'todos' | 'receita' | 'despesa' | 'transferencia'>('todos');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchContabilDataAction();
      if (!result.success) throw new Error(result.error);

      const { entries: data, chartOfAccounts: chartData } = result.data;

      const mapped = (data || []).map((d: any) => {
        const isDebito = d.tipo === 'debito';
        return {
          id: d.id,
          data: d.data_lancamento,
          contaDebito: isDebito ? d.conta_contabil : '3.2 Resultado do Exercício',
          contaCredito: !isDebito ? d.conta_contabil : '3.2 Resultado do Exercício',
          historico: d.descricao,
          valor: Number(d.valor),
          tipo: isDebito ? 'despesa' as const : 'receita' as const
        };
      });
      setEntries(mapped);
      setChartOfAccounts((chartData || []).map((c: any) => ({
        code: c.code,
        name: c.name,
        level: c.level as 0 | 1 | 2,
        value: c.level > 0 ? Number(c.current_balance) : undefined,
      })));
    } catch (e: any) {
      setError(e.message || 'Não foi possível carregar os lançamentos contábeis.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = entries.filter((e) => {
    const inRange = e.data >= dateFrom && e.data <= dateTo;
    const inTipo = tipoFilter === 'todos' || e.tipo === tipoFilter;
    return inRange && inTipo;
  });

  const totalReceitas = filtered.filter(e => e.tipo === 'receita').reduce((s, e) => s + e.valor, 0);
  const totalDespesas = filtered.filter(e => e.tipo === 'despesa').reduce((s, e) => s + e.valor, 0);
  const totalTransferencias = filtered.filter(e => e.tipo === 'transferencia').reduce((s, e) => s + e.valor, 0);

  const tipoLabel: Record<string, { label: string; color: string }> = {
    receita: { label: 'Receita', color: 'text-green-700 bg-green-50' },
    despesa: { label: 'Despesa', color: 'text-red-600 bg-red-50' },
    transferencia: { label: 'Transferência', color: 'text-blue-600 bg-blue-50' },
  };

  return (
    <div className="space-y-8 pb-10">

      {/* Header */}
      <div className="flex justify-between items-end">
        <div>
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Financeiro & ERP</p>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Contabilidade</h1>
          <p className="text-gray-500 mt-1 font-medium">Lançamentos contábeis e plano de contas — 2026</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
        {[
          { label: 'Lançamentos Filtrados', value: String(filtered.length), sub: 'No período selecionado' },
          { label: 'Total Receitas', value: formatCurrency(totalReceitas), sub: 'Créditos no período', green: true },
          { label: 'Total Despesas', value: formatCurrency(totalDespesas), sub: 'Débitos no período', red: true },
          { label: 'Transferências', value: formatCurrency(totalTransferencias), sub: 'Movimentações internas' },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3">{k.label}</p>
            <p className={`text-[22px] font-black leading-none tracking-tight ${k.green ? 'text-green-700' : k.red ? 'text-red-600' : 'text-gray-900'}`}>
              {k.value}
            </p>
            <p className="text-xs text-gray-400 font-medium mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Journal Entries */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-5 border-b border-gray-50 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-50 rounded-xl text-orange-500"><LayoutList size={20} /></div>
            <div>
              <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-0.5">Diário Contábil</p>
              <h2 className="text-lg font-black text-gray-900">Lançamentos Contábeis</h2>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-gray-400" />
              <span className="text-xs font-black text-gray-400 uppercase tracking-widest">Filtros</span>
            </div>
            <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
              <span className="text-xs font-bold text-gray-500">De</span>
              <input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                className="text-xs font-bold text-gray-700 bg-transparent outline-none"
              />
            </div>
            <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
              <span className="text-xs font-bold text-gray-500">Até</span>
              <input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                className="text-xs font-bold text-gray-700 bg-transparent outline-none"
              />
            </div>
            <select
              value={tipoFilter}
              onChange={e => setTipoFilter(e.target.value as typeof tipoFilter)}
              className="text-xs font-bold text-gray-700 bg-gray-50 rounded-xl px-3 py-2 outline-none border-none"
            >
              <option value="todos">Todos os tipos</option>
              <option value="receita">Receitas</option>
              <option value="despesa">Despesas</option>
              <option value="transferencia">Transferências</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={32} className="animate-spin text-gray-300" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <AlertTriangle size={32} className="text-red-400" />
            <p className="text-sm font-bold text-gray-500">{error}</p>
            <button
              onClick={loadData}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-200 transition-colors"
            >
              <RefreshCw size={14} />
              Tentar novamente
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <LayoutList size={32} className="text-gray-200" />
            <p className="text-sm font-bold text-gray-400">Nenhum lançamento encontrado para o período selecionado.</p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map((e) => {
              const t = tipoLabel[e.tipo];
              return (
                <div key={e.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-500">{formatDate(e.data)}</span>
                    <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${t.color}`}>
                      {t.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold text-gray-800">{e.contaDebito}</span>
                    <ArrowRight size={13} className="text-gray-300 shrink-0" />
                    <span className="font-semibold text-gray-800">{e.contaCredito}</span>
                  </div>
                  <p className="text-xs font-medium text-gray-500">{e.historico}</p>
                  <p className="text-sm font-black text-gray-900 text-right">{formatCurrency(e.valor)}</p>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left">Data</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left">Conta Débito</th>
                  <th className="px-2 py-4"></th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left">Conta Crédito</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left">Histórico</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left">Tipo</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((e) => {
                  const t = tipoLabel[e.tipo];
                  return (
                    <tr key={e.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 text-sm font-bold text-gray-500 whitespace-nowrap">{formatDate(e.data)}</td>
                      <td className="px-6 py-4 text-sm font-semibold text-gray-800 whitespace-nowrap">{e.contaDebito}</td>
                      <td className="px-2 py-4 text-gray-300"><ArrowRight size={14} /></td>
                      <td className="px-6 py-4 text-sm font-semibold text-gray-800 whitespace-nowrap">{e.contaCredito}</td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-500 max-w-xs truncate">{e.historico}</td>
                      <td className="px-6 py-4">
                        <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${t.color}`}>
                          {t.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm font-black text-gray-900 text-right whitespace-nowrap">{formatCurrency(e.valor)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Chart of Accounts */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-5 border-b border-gray-50 flex items-center gap-3">
          <div className="p-2 bg-green-50 rounded-xl text-green-700"><BookOpen size={20} /></div>
          <div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-0.5">Estrutura Contábil</p>
            <h2 className="text-lg font-black text-gray-900">Plano de Contas</h2>
          </div>
        </div>
        <div className="divide-y divide-gray-50">
          {chartOfAccounts.length === 0 && !loading && (
            <p className="text-sm font-bold text-gray-400 text-center py-10">Nenhuma conta cadastrada no plano de contas.</p>
          )}
          {chartOfAccounts.map((node) => {
            const isGroup = node.level === 0;
            const isL1 = node.level === 1;
            const isLeaf = node.level === 2;
            return (
              <div
                key={node.code}
                className={`flex items-center justify-between transition-colors hover:bg-gray-50/50 ${isGroup ? 'bg-gray-50/80' : ''}`}
                style={{
                  paddingTop: isGroup ? '1rem' : '0.875rem',
                  paddingBottom: isGroup ? '1rem' : '0.875rem',
                  paddingLeft: isLeaf ? '3.5rem' : isL1 ? '2.5rem' : '1.75rem',
                  paddingRight: '1.75rem',
                }}
              >
                <div className="flex items-center gap-3">
                  {isGroup && <div className="w-1.5 h-5 rounded-full bg-green-700"></div>}
                  {isL1 && <ChevronRight size={14} className="text-gray-300" />}
                  {isLeaf && <div className="w-1.5 h-1.5 rounded-full bg-gray-300"></div>}
                  <span className={`font-black ${isGroup ? 'text-gray-900 text-sm uppercase tracking-wider' : 'text-gray-500 text-sm'}`}>
                    {node.code}
                  </span>
                  <span className={`${isGroup ? 'text-gray-900 text-sm font-black uppercase tracking-wider' : isL1 ? 'text-gray-700 text-sm font-bold' : 'text-gray-600 text-sm font-medium'}`}>
                    {node.name}
                  </span>
                </div>
                {node.value !== undefined && (
                  <span className={`text-sm font-black ${node.code.startsWith('1') ? 'text-green-700' : 'text-red-600'}`}>
                    {formatCurrency(node.value)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
