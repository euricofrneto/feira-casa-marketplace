'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { fetchContasAction } from '@/actions/financeiro';
import {
  Plus,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Search,
  Filter,
  X,
} from 'lucide-react';
import { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

type TabType = 'receber' | 'pagar';
type StatusType = 'a vencer' | 'vencido' | 'pago';

interface Conta {
  id: string;
  num: string;
  parte: string;
  descricao: string;
  categoria: string;
  vencimento: string;
  valor: number;
  status: StatusType;
  tipo: 'receber' | 'pagar';
}

function timeAgo(date: Date): string {
  // simple helper
  return "";
}

function formatCurrency(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y.slice(2)}`;
}

function StatusBadge({ status }: { status: StatusType }) {
  if (status === 'pago') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-green-50 text-green-700">
      <CheckCircle2 size={11} />Pago
    </span>
  );
  if (status === 'vencido') return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-red-50 text-red-600">
      <AlertCircle size={11} />Vencido
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-yellow-50 text-yellow-700">
      <Clock size={11} />A Vencer
    </span>
  );
}

export default function ContasPage() {
  const [contas, setContas] = useState<Conta[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchContas = useCallback(async () => {
    setLoading(true);
    const result = await fetchContasAction();
    if (!result.success) console.error('[ContasPage] Erro ao buscar contas:', result.error);
    const data = result.success ? result.data : null;
    if (data) {
      setContas(data.map(d => ({
        id: d.id,
        num: d.id.substring(0, 8),
        parte: d.parte || 'Não informado',
        descricao: d.descricao,
        categoria: d.categoria,
        vencimento: d.vencimento,
        valor: Number(d.valor),
        status: d.status as StatusType,
        tipo: d.tipo as 'receber' | 'pagar'
      })));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchContas();
  }, [fetchContas]);

  const [activeTab, setActiveTab] = useState<TabType>('receber');
  const [modalOpen, setModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [form, setForm] = useState({
    tipo: 'receber' as 'receber' | 'pagar',
    nome: '',
    descricao: '',
    valor: '',
    vencimento: '',
    categoria: '',
  });

  function handleField(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
  }

  const handleSaveConta = async () => {
    if (!form.nome || !form.valor || !form.vencimento) return;
    
    // Calculate if it's already late
    const isLate = new Date(form.vencimento) < new Date();
    const status = isLate ? 'vencido' : 'a vencer';

    const { upsertContaAction } = await import('@/actions/financeiro');
    const res = await upsertContaAction({
      parte: form.nome,
      descricao: form.descricao || form.nome,
      valor: parseFloat(form.valor),
      vencimento: form.vencimento,
      categoria: form.categoria || 'Outros',
      tipo: form.tipo,
      status
    });

    if (!res.success) {
      alert('Erro ao salvar: ' + res.error);
      return;
    }

    setModalOpen(false);
    fetchContas();
  };

  const handleMarcarPago = async (id: string) => {
    const { upsertContaAction } = await import('@/actions/financeiro');
    const res = await upsertContaAction({
      id,
      status: 'pago'
    });
    if (!res.success) {
      alert('Erro ao marcar como pago: ' + res.error);
      return;
    }
    fetchContas();
  };

  const receber = contas.filter(c => c.tipo === 'receber');
  const pagar = contas.filter(c => c.tipo === 'pagar');

  const totalReceber = receber.filter(c => c.status !== 'pago').reduce((s, c) => s + c.valor, 0);
  const totalPagar = pagar.filter(c => c.status !== 'pago').reduce((s, c) => s + c.valor, 0);
  const saldoProjetado = totalReceber - totalPagar;
  const totalVencido = contas.filter(c => c.status === 'vencido').reduce((s, c) => s + c.valor, 0);

  const activeList = activeTab === 'receber' ? receber : pagar;
  const filtered = activeList.filter(c => {
    const matchSearch = !search ||
      c.parte.toLowerCase().includes(search.toLowerCase()) ||
      c.descricao.toLowerCase().includes(search.toLowerCase()) ||
      c.categoria.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === 'todos' || c.status === filterStatus;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex justify-between items-end">
        <div>
          <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Financeiro & ERP</p>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Contas a Pagar & Receber</h1>
          <p className="text-gray-500 mt-1 font-medium">Gestão de fluxo de caixa e obrigações financeiras</p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-colors shadow-sm"
        >
          <Plus size={18} />
          Nova Conta
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white rounded-[24px] border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-green-50 rounded-xl text-[#125d30]"><ArrowUpRight size={18} /></div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">A Receber</p>
          </div>
          <p className="text-[28px] font-black text-gray-900 tracking-tight">{formatCurrency(totalReceber)}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">{receber.filter(c => c.status !== 'pago').length} contas em aberto</p>
        </div>

        <div className="bg-white rounded-[24px] border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-orange-50 rounded-xl text-orange-500"><ArrowDownRight size={18} /></div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">A Pagar</p>
          </div>
          <p className="text-[28px] font-black text-gray-900 tracking-tight">{formatCurrency(totalPagar)}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">{pagar.filter(c => c.status !== 'pago').length} contas em aberto</p>
        </div>

        <div className={`rounded-[24px] border p-6 shadow-sm ${saldoProjetado >= 0 ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
          <div className="flex items-center gap-3 mb-4">
            <div className={`p-2.5 rounded-xl ${saldoProjetado >= 0 ? 'bg-green-100 text-[#125d30]' : 'bg-red-100 text-red-600'}`}>
              <TrendingUp size={18} />
            </div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Saldo Projetado</p>
          </div>
          <p className={`text-[28px] font-black tracking-tight ${saldoProjetado >= 0 ? 'text-[#125d30]' : 'text-red-600'}`}>
            {formatCurrency(saldoProjetado)}
          </p>
          <p className="text-xs text-gray-500 font-medium mt-1">Receber menos Pagar</p>
        </div>

        <div className="bg-white rounded-[24px] border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-red-50 rounded-xl text-red-500"><AlertCircle size={18} /></div>
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Total Vencido</p>
          </div>
          <p className="text-[28px] font-black text-red-600 tracking-tight">{formatCurrency(totalVencido)}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">{contas.filter(c => c.status === 'vencido').length} títulos vencidos</p>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">

        {/* Tabs */}
        <div className="flex border-b border-gray-100 px-7 pt-5 gap-2">
          <button
            onClick={() => setActiveTab('receber')}
            className={`px-5 py-3 rounded-t-2xl text-sm font-black transition-colors ${
              activeTab === 'receber'
                ? 'bg-[#125d30] text-white shadow-sm'
                : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            <span className="flex items-center gap-2"><ArrowUpRight size={15} />Contas a Receber</span>
          </button>
          <button
            onClick={() => setActiveTab('pagar')}
            className={`px-5 py-3 rounded-t-2xl text-sm font-black transition-colors ${
              activeTab === 'pagar'
                ? 'bg-[#125d30] text-white shadow-sm'
                : 'text-gray-400 hover:text-gray-700'
            }`}
          >
            <span className="flex items-center gap-2"><ArrowDownRight size={15} />Contas a Pagar</span>
          </button>
        </div>

        {/* Filters */}
        <div className="flex items-center flex-wrap gap-4 px-7 py-5 border-b border-gray-50">
          <div className="relative flex-1 min-w-[240px] max-w-xl">
            <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nome, descrição..."
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-2xl text-sm font-medium outline-none focus:border-[#125d30]/50 transition-colors"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-gray-400" />
            <select
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
              className="border border-gray-200 rounded-2xl px-4 py-2.5 text-sm font-medium outline-none focus:border-[#125d30]/50 transition-colors bg-white"
            >
              <option value="todos">Todos os status</option>
              <option value="a vencer">A Vencer</option>
              <option value="vencido">Vencido</option>
              <option value="pago">Pago</option>
            </select>
          </div>
          {(search || filterStatus !== 'todos') && (
            <button
              onClick={() => { setSearch(''); setFilterStatus('todos'); }}
              className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X size={13} />Limpar filtros
            </button>
          )}
          <span className="ml-auto text-xs font-bold text-gray-400">{filtered.length} resultado{filtered.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Table */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <Search size={36} className="mb-3 opacity-30" />
            <p className="font-bold text-sm">Nenhuma conta encontrada</p>
            <p className="text-xs mt-1">Tente ajustar os filtros</p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map((c) => (
              <div key={`card-${c.num}`} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{c.parte}</p>
                    <p className="text-[11px] font-black text-gray-400">{c.num}</p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <p className="text-sm font-medium text-gray-500">{c.descricao}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-[11px] font-bold">{c.categoria}</span>
                  <span className="text-xs font-bold text-gray-700">Vence {formatDate(c.vencimento)}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className={`text-base font-black ${activeTab === 'receber' ? 'text-[#125d30]' : 'text-red-600'}`}>
                    {formatCurrency(c.valor)}
                  </span>
                  {c.status !== 'pago' ? (
                    <button
                      onClick={() => handleMarcarPago(c.id)}
                      className="px-3 py-1.5 rounded-full text-[11px] font-black border border-[#125d30] text-[#125d30] hover:bg-[#125d30] hover:text-white transition-colors"
                    >
                      Marcar Pago
                    </button>
                  ) : (
                    <span className="text-[11px] font-bold text-gray-300">—</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left">#</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left">
                    {activeTab === 'receber' ? 'Devedor' : 'Credor'}
                  </th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left">Descrição</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left">Categoria</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left">Vencimento</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-right">Valor</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-center">Status</th>
                  <th className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-center">Acao</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((c) => (
                  <tr key={c.num} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-7 py-4 text-[11px] font-black text-gray-400">{c.num}</td>
                    <td className="px-7 py-4 text-sm font-bold text-gray-900">{c.parte}</td>
                    <td className="px-7 py-4 text-sm font-medium text-gray-500">{c.descricao}</td>
                    <td className="px-7 py-4">
                      <span className="inline-block px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-[11px] font-bold">{c.categoria}</span>
                    </td>
                    <td className="px-7 py-4 text-sm font-bold text-gray-700">{formatDate(c.vencimento)}</td>
                    <td className={`px-7 py-4 text-sm font-black text-right ${activeTab === 'receber' ? 'text-[#125d30]' : 'text-red-600'}`}>
                      {formatCurrency(c.valor)}
                    </td>
                    <td className="px-7 py-4 text-center"><StatusBadge status={c.status} /></td>
                    <td className="px-7 py-4 text-center">
                      {c.status !== 'pago' ? (
                        <button 
                          onClick={() => handleMarcarPago(c.id)}
                          className="px-3 py-1.5 rounded-full text-[11px] font-black border border-[#125d30] text-[#125d30] hover:bg-[#125d30] hover:text-white transition-colors"
                        >
                          Marcar Pago
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-gray-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Modal: Nova Conta */}
      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative bg-white w-full h-full sm:h-[90vh] sm:w-[90vw] sm:max-w-[1800px] rounded-none sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex-none flex items-center justify-between px-10 py-7 border-b border-gray-100">
              <h2 className="text-2xl font-black text-gray-900">Nova Conta</h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-400"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-10 space-y-6 bg-[#fbfaf5]/30">
              <div>
                <label className={MODAL_LABEL}>Tipo</label>
                <div className="flex gap-3 max-w-md">
                  {(['receber', 'pagar'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => handleField('tipo', t)}
                      className={`flex-1 py-4 rounded-2xl text-sm font-black border-2 transition-colors ${
                        form.tipo === t
                          ? 'border-[#125d30] bg-[#125d30] text-white'
                          : 'border-gray-200 text-gray-500 hover:border-gray-300 bg-white'
                      }`}
                    >
                      {t === 'receber' ? 'A Receber' : 'A Pagar'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={MODAL_LABEL}>
                  {form.tipo === 'receber' ? 'Devedor' : 'Credor'}
                </label>
                <input
                  type="text"
                  value={form.nome}
                  onChange={e => handleField('nome', e.target.value)}
                  placeholder={form.tipo === 'receber' ? 'Nome do devedor' : 'Nome do credor'}
                  className={MODAL_INPUT}
                />
              </div>

              <div>
                <label className={MODAL_LABEL}>Descrição</label>
                <input
                  type="text"
                  value={form.descricao}
                  onChange={e => handleField('descricao', e.target.value)}
                  placeholder="Ex: Comissão Mai/26"
                  className={MODAL_INPUT}
                />
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className={MODAL_LABEL}>Valor (R$)</label>
                  <input
                    type="number"
                    value={form.valor}
                    onChange={e => handleField('valor', e.target.value)}
                    placeholder="0,00"
                    className={MODAL_INPUT}
                  />
                </div>
                <div>
                  <label className={MODAL_LABEL}>Vencimento</label>
                  <input
                    type="date"
                    value={form.vencimento}
                    onChange={e => handleField('vencimento', e.target.value)}
                    className={MODAL_INPUT}
                  />
                </div>
              </div>

              <div>
                <label className={MODAL_LABEL}>Categoria</label>
                <select
                  value={form.categoria}
                  onChange={e => handleField('categoria', e.target.value)}
                  className={MODAL_SELECT}
                >
                  <option value="">Selecione...</option>
                  <option>Comissao</option>
                  <option>Assinatura</option>
                  <option>Royalties</option>
                  <option>Publicidade</option>
                  <option>Tecnologia</option>
                  <option>Marketing</option>
                  <option>RH & Pessoal</option>
                  <option>Administrativo</option>
                  <option>Outros</option>
                </select>
              </div>
            </div>

            {/* Footer */}
            <div className="flex-none px-10 py-6 border-t border-gray-100 bg-white flex gap-4 justify-end">
              <button
                onClick={() => setModalOpen(false)}
                className={MODAL_BTN_SECONDARY}
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveConta}
                className={MODAL_BTN_PRIMARY}
              >
                Salvar Conta
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
