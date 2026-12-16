'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck, DollarSign, CheckCircle2, Clock, Loader2,
  RefreshCw, AlertCircle, ArrowLeft, ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import {
  fetchLogisticsRepasseSummaryAction,
  markLogisticsRepassePaidAction,
} from '@/actions/logistica';

type Row = {
  id: string;
  order_number: string;
  created_at: string;
  delivery_fee: number;
  delivery_cost: number;
};

type Summary = {
  totalPendente: number;
  totalPagoMes: number;
  countPendente: number;
  rows: Row[];
};

const BRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });

export default function LogisticaRepassePage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [markingAll, setMarkingAll] = useState(false);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await fetchLogisticsRepasseSummaryAction();
    if (res.success) setSummary(res);
    else setError('Erro ao carregar dados de repasse.');
    setLoading(false);
  }, []);

  useEffect(() => { fetchSummary(); }, [fetchSummary]);

  async function handleMarkPaid(orderIds: string[]) {
    const res = await markLogisticsRepassePaidAction(orderIds);
    if (!res.success) setError(res.error ?? 'Erro ao registrar repasse.');
    else { setSelected(new Set()); await fetchSummary(); }
  }

  async function markOne(id: string) {
    setMarking(id);
    await handleMarkPaid([id]);
    setMarking(null);
  }

  async function markAll() {
    if (!summary?.rows.length) return;
    setMarkingAll(true);
    await handleMarkPaid(summary.rows.map(r => r.id));
    setMarkingAll(false);
  }

  async function markSelected() {
    if (!selected.size) return;
    setMarkingAll(true);
    await handleMarkPaid([...selected]);
    setMarkingAll(false);
  }

  function toggleSelect(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (!summary) return;
    if (selected.size === summary.rows.length) setSelected(new Set());
    else setSelected(new Set(summary.rows.map(r => r.id)));
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link href="/admin/logistica" className="hover:text-gray-800 flex items-center gap-1">
          <ArrowLeft size={14} /> Logística
        </Link>
        <ChevronRight size={14} />
        <span className="text-gray-800 font-medium">Repasse à Empresa de Frete</span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Repasse — Empresa de Logística</h1>
          <p className="text-sm text-gray-500 mt-1">
            Rastreie quando o custo do frete foi repassado à empresa de entrega.
          </p>
        </div>
        <button
          onClick={fetchSummary}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>

      {/* KPI Cards */}
      {loading && !summary ? (
        <div className="flex items-center justify-center h-32">
          <Loader2 size={28} className="animate-spin text-gray-400" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <Clock size={20} className="text-amber-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">A Repassar</p>
                <p className="text-xl font-black text-gray-900">{BRL(summary?.totalPendente ?? 0)}</p>
                <p className="text-xs text-gray-400">{summary?.countPendente ?? 0} pedidos</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center shrink-0">
                <CheckCircle2 size={20} className="text-green-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Repassado este mês</p>
                <p className="text-xl font-black text-gray-900">{BRL(summary?.totalPagoMes ?? 0)}</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                <DollarSign size={20} className="text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Margem do Frete</p>
                <p className="text-xl font-black text-gray-900">
                  {BRL(
                    (summary?.rows ?? []).reduce((s, r) => s + (r.delivery_fee - r.delivery_cost), 0)
                  )}
                </p>
                <p className="text-xs text-gray-400">pendente × (cobrado − custo)</p>
              </div>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold">
              <AlertCircle size={15} /> {error}
            </div>
          )}

          {/* Table */}
          {!summary?.rows.length ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
              <Truck size={40} className="text-gray-200 mx-auto mb-3" />
              <p className="font-bold text-gray-400">Nenhum repasse pendente</p>
              <p className="text-sm text-gray-400 mt-1">Todos os fretes foram repassados.</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              {/* Table header + bulk action */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 bg-gray-50">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selected.size === summary.rows.length}
                    onChange={toggleAll}
                    className="w-4 h-4 accent-[#fc6c29]"
                  />
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                    {selected.size > 0 ? `${selected.size} selecionado(s)` : `${summary.rows.length} pedidos pendentes`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {selected.size > 0 && (
                    <button
                      onClick={markSelected}
                      disabled={markingAll}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1b1c19] text-white text-xs font-bold hover:bg-black disabled:opacity-50"
                    >
                      {markingAll ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                      Marcar selecionados
                    </button>
                  )}
                  <button
                    onClick={markAll}
                    disabled={markingAll}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {markingAll ? <Loader2 size={13} className="animate-spin" /> : null}
                    Marcar todos
                  </button>
                </div>
              </div>

              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="w-8 px-4 py-3"></th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wide">Pedido</th>
                    <th className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wide">Data</th>
                    <th className="text-right px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wide">Cobrado do cliente</th>
                    <th className="text-right px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wide">Custo (a repassar)</th>
                    <th className="text-right px-4 py-3 font-semibold text-gray-500 text-xs uppercase tracking-wide">Margem</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {summary.rows.map(row => (
                    <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selected.has(row.id)}
                          onChange={() => toggleSelect(row.id)}
                          className="w-4 h-4 accent-[#fc6c29]"
                        />
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">{row.order_number}</td>
                      <td className="px-4 py-3 text-gray-500">{fmtDate(row.created_at)}</td>
                      <td className="px-4 py-3 text-right text-gray-600">{BRL(row.delivery_fee)}</td>
                      <td className="px-4 py-3 text-right font-bold text-amber-700">{BRL(row.delivery_cost)}</td>
                      <td className="px-4 py-3 text-right text-green-600 font-semibold">
                        {BRL(row.delivery_fee - row.delivery_cost)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => markOne(row.id)}
                          disabled={marking === row.id || markingAll}
                          className="flex items-center gap-1.5 ml-auto px-3 py-1.5 rounded-lg bg-green-50 border border-green-200 text-green-700 text-xs font-bold hover:bg-green-100 disabled:opacity-50 transition-colors"
                        >
                          {marking === row.id
                            ? <Loader2 size={13} className="animate-spin" />
                            : <CheckCircle2 size={13} />}
                          Marcar repassado
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
