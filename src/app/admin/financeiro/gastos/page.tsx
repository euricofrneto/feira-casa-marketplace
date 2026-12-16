'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Wallet,
  AlertTriangle,
  TrendingDown,
  PiggyBank,
  Plus,
  Loader2,
  Trash2,
  Edit2,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchCostCentersAction, saveCostCenterAction, deleteCostCenterAction } from '@/actions/admin_operations';
import { withAuthRetry } from '@/lib/clientRetry';

type Periodo = 'mes' | 'trimestre' | 'ano';

interface CostCenterRow {
  id: string;
  nome: string;
  categoria: string | null;
  periodo: string; // 'YYYY-MM'
  orcamento: number;
  gasto_atual: number;
}

const periodoLabels: Record<Periodo, string> = {
  mes: 'Mês',
  trimestre: 'Trimestre',
  ano: 'Ano',
};

function formatCurrency(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
}

function getBarColor(pct: number): string {
  if (pct >= 90) return 'bg-red-500';
  if (pct >= 70) return 'bg-yellow-400';
  return 'bg-[#125d30]';
}

function getTextColor(pct: number): string {
  if (pct >= 90) return 'text-red-600';
  if (pct >= 70) return 'text-yellow-600';
  return 'text-[#125d30]';
}

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthsInRange(periodo: Periodo): string[] {
  const now = new Date();
  const count = periodo === 'mes' ? 1 : periodo === 'trimestre' ? 3 : 12;
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

const EMPTY_FORM = { id: '', nome: '', categoria: '', periodo: currentMonth(), orcamento: '', gasto_atual: '' };

export default function GastosPage() {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<CostCenterRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await withAuthRetry(fetchCostCentersAction);
    if (res.success) setRows(res.data);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const months = monthsInRange(periodo);
  const rowsInRange = rows.filter(r => months.includes(r.periodo));

  const costCenters = useMemo(() => {
    const map = new Map<string, { nome: string; orcamento: number; gasto: number }>();
    for (const r of rowsInRange) {
      const key = r.categoria || 'Outros';
      if (!map.has(key)) map.set(key, { nome: r.nome || key, orcamento: 0, gasto: 0 });
      const entry = map.get(key)!;
      entry.orcamento += Number(r.orcamento) || 0;
      entry.gasto += Number(r.gasto_atual) || 0;
    }
    return Array.from(map.values());
  }, [rowsInRange]);

  const totalOrcamento = costCenters.reduce((s, c) => s + c.orcamento, 0);
  const totalGasto = costCenters.reduce((s, c) => s + c.gasto, 0);
  const pctTotal = totalOrcamento > 0 ? Math.round((totalGasto / totalOrcamento) * 100) : 0;
  const saldoRestante = totalOrcamento - totalGasto;
  const noLimite = costCenters.filter(c => c.orcamento > 0 && Math.round((c.gasto / c.orcamento) * 100) >= 90).length;

  function openNew() {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(r: CostCenterRow) {
    setForm({
      id: r.id,
      nome: r.nome,
      categoria: r.categoria || '',
      periodo: r.periodo,
      orcamento: String(r.orcamento),
      gasto_atual: String(r.gasto_atual),
    });
    setModalOpen(true);
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este lançamento?')) return;
    setDeleting(id);
    await withAuthRetry(() => deleteCostCenterAction(id));
    setDeleting(null);
    loadData();
  }

  async function handleSave() {
    if (!form.nome.trim() || !form.periodo) return;
    setSaving(true);
    const payload: any = {
      nome: form.nome.trim(),
      categoria: form.categoria.trim() || null,
      periodo: form.periodo,
      orcamento: Number(form.orcamento) || 0,
      gasto_atual: Number(form.gasto_atual) || 0,
    };
    if (form.id) payload.id = form.id;
    const res = await withAuthRetry(() => saveCostCenterAction(payload));
    setSaving(false);
    if (res.success) {
      setModalOpen(false);
      loadData();
    }
  }

  return (
    <div className="space-y-8 pb-10">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Financeiro</p>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight">Centro de Custos</h1>
          <p className="text-gray-500 mt-1 font-medium text-sm">Controle orçamentário por categoria</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Period Filter */}
          <div className="flex items-center gap-1 bg-gray-100 rounded-2xl p-1">
            {(Object.keys(periodoLabels) as Periodo[]).map(p => (
              <button
                key={p}
                onClick={() => setPeriodo(p)}
                className={`px-5 py-2.5 rounded-xl text-sm font-black transition-all ${
                  periodo === p ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {periodoLabels[p]}
              </button>
            ))}
          </div>
          <button onClick={openNew} className="px-5 py-3 bg-[#125d30] text-white rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-sm">
            <Plus size={18} /> Novo Lançamento
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 rounded-xl bg-green-50">
              <Wallet size={16} className="text-[#125d30]" />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Orçamento Total</p>
          </div>
          <p className="text-[26px] font-black text-gray-900 tracking-tight leading-none">{formatCurrency(totalOrcamento)}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">{periodoLabels[periodo]} atual</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 rounded-xl bg-orange-50">
              <TrendingDown size={16} className="text-orange-500" />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Gasto Realizado</p>
          </div>
          <p className="text-[26px] font-black text-gray-900 tracking-tight leading-none">{formatCurrency(totalGasto)}</p>
          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${getBarColor(pctTotal)}`} style={{ width: `${Math.min(pctTotal, 100)}%` }} />
            </div>
            <span className={`text-xs font-black ${getTextColor(pctTotal)}`}>{pctTotal}%</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 rounded-xl bg-green-50">
              <PiggyBank size={16} className="text-[#125d30]" />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Saldo Restante</p>
          </div>
          <p className="text-[26px] font-black text-[#125d30] tracking-tight leading-none">{formatCurrency(saldoRestante)}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">Disponível no período</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 rounded-xl bg-red-50">
              <AlertTriangle size={16} className="text-red-500" />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">No Limite</p>
          </div>
          <div className="flex items-baseline gap-1.5">
            <p className="text-[26px] font-black text-red-600 tracking-tight leading-none">{noLimite}</p>
            <span className="text-sm font-bold text-gray-400">categorias</span>
          </div>
          <p className="text-xs text-red-400 font-medium mt-1">&gt;= 90% do orçamento</p>
        </div>
      </div>

      {/* Cost Centers */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-5 border-b border-gray-50">
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-1">Centros de Custo</p>
          <h2 className="text-lg font-black text-gray-900">Orçamento vs. Realizado — {periodoLabels[periodo]}</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-green-700" />
          </div>
        ) : rowsInRange.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-16">Nenhum lançamento de centro de custo neste período.</p>
        ) : (
        <div className="divide-y divide-gray-50">
          {rowsInRange.map((r) => {
            const pct = r.orcamento > 0 ? Math.round((r.gasto_atual / r.orcamento) * 100) : 0;
            const restante = r.orcamento - r.gasto_atual;
            const displayName = r.nome && r.categoria
              ? `${r.nome} · ${r.categoria}`
              : r.nome || r.categoria || 'Sem título';
            const isDeleting = deleting === r.id;
            return (
              <div key={r.id} className="px-7 py-5 hover:bg-gray-50/50 transition-colors">
                <div className="flex items-center gap-5">
                  <div className="p-3 rounded-2xl flex-shrink-0 bg-gray-100">
                    <Wallet size={20} className="text-gray-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-black text-gray-900 truncate">{displayName}</span>
                        {r.categoria && (
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-lg bg-gray-100 text-gray-500 shrink-0">
                            {r.categoria}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 ml-3 shrink-0">
                        <span className={`text-sm font-black ${getTextColor(pct)}`}>{pct}%</span>
                        <button
                          onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-gray-700 transition-colors ml-2"
                          title="Editar"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(r.id)}
                          disabled={isDeleting}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-40"
                          title="Excluir"
                        >
                          {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </div>
                    <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-2">
                      <div className={`h-full rounded-full transition-all duration-500 ${getBarColor(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-gray-400 font-medium">Gasto: <span className="font-black text-gray-700">{formatCurrency(r.gasto_atual)}</span></span>
                      <span className="text-gray-400 font-medium">Orçamento: <span className="font-black text-gray-700">{formatCurrency(r.orcamento)}</span></span>
                      <span className="text-gray-400 font-medium">
                        Restante: <span className={`font-black ${restante < 0 ? 'text-red-600' : 'text-[#125d30]'}`}>{formatCurrency(restante)}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}

        {costCenters.length > 0 && (
          <div className="px-7 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
            <span className="text-sm font-black text-gray-700">Total Geral</span>
            <div className="flex items-center gap-8 text-sm">
              <span className="text-gray-500 font-medium">Gasto: <span className="font-black text-gray-900">{formatCurrency(totalGasto)}</span></span>
              <span className="text-gray-500 font-medium">Orçamento: <span className="font-black text-gray-900">{formatCurrency(totalOrcamento)}</span></span>
              <span className="text-gray-500 font-medium">Restante: <span className="font-black text-[#125d30]">{formatCurrency(saldoRestante)}</span></span>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Novo Lançamento */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar Lançamento' : 'Novo Lançamento de Centro de Custo'}
        size="md"
        footer={
          <>
            <button onClick={() => setModalOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleSave} disabled={saving} className={MODAL_BTN_PRIMARY}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              Salvar
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <label className={MODAL_LABEL}>Nome</label>
            <input type="text" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className={MODAL_INPUT} placeholder="Ex: Marketing" />
          </div>
          <div>
            <label className={MODAL_LABEL}>Categoria</label>
            <input type="text" value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })} className={MODAL_INPUT} placeholder="Ex: Marketing" />
          </div>
          <div>
            <label className={MODAL_LABEL}>Período (Mês)</label>
            <input type="month" value={form.periodo} onChange={e => setForm({ ...form, periodo: e.target.value })} className={MODAL_INPUT} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={MODAL_LABEL}>Orçamento (R$)</label>
              <input type="number" min="0" value={form.orcamento} onChange={e => setForm({ ...form, orcamento: e.target.value })} className={MODAL_INPUT} placeholder="0" />
            </div>
            <div>
              <label className={MODAL_LABEL}>Gasto Atual (R$)</label>
              <input type="number" min="0" value={form.gasto_atual} onChange={e => setForm({ ...form, gasto_atual: e.target.value })} className={MODAL_INPUT} placeholder="0" />
            </div>
          </div>
        </div>
      </Modal>

    </div>
  );
}
