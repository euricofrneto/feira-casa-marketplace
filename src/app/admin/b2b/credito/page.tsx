'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight, Search, CheckCircle2, XCircle, Clock, Eye,
  Building2, AlertCircle, Check, X, Loader2, Users, CreditCard,
} from 'lucide-react';
import Link from 'next/link';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchB2BPartnersAction, approveB2BCreditAction, rejectB2BCreditAction } from '@/actions/financeiro';

type CreditStatus = 'pendente' | 'aprovado' | 'reprovado';

interface Partner {
  id: string;
  email: string;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  user_type: string;
  status: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
  created_at: string;
  // credit fields may or may not exist — we manage them in local state
  credit_limit?: number | null;
  credit_status?: CreditStatus | null;
}

interface CreditEntry {
  partner: Partner;
  creditLimit: number;
  creditStatus: CreditStatus;
  notes: string;
}

const statusConfig: Record<CreditStatus, { label: string; color: string; bg: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  pendente:  { label: 'Pendente',   color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-200',  icon: Clock },
  aprovado:  { label: 'Aprovado',   color: 'text-green-700',  bg: 'bg-green-50 border-green-200',    icon: CheckCircle2 },
  reprovado: { label: 'Reprovado',  color: 'text-red-600',    bg: 'bg-red-50 border-red-200',        icon: XCircle },
};

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function displayName(p: Partner) {
  return p.business_name || p.full_name || p.email;
}

export default function AdminB2BCreditoPage() {
  const [entries, setEntries] = useState<CreditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filter, setFilter] = useState<'all' | CreditStatus>('all');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<CreditEntry | null>(null);
  const [modalType, setModalType] = useState<'view' | 'approve' | 'reject' | null>(null);
  const [limitInput, setLimitInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchPartners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchB2BPartnersAction();

      if (!result.success) throw new Error(result.error);

      const list: CreditEntry[] = (result.data || []).map((p: Partner) => ({
        partner: p,
        creditLimit: p.credit_limit ?? 0,
        creditStatus: (p.credit_status as CreditStatus) ?? 'pendente',
        notes: '',
      }));

      setEntries(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar parceiros B2B.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  const openModal = (entry: CreditEntry, type: 'view' | 'approve' | 'reject') => {
    setSelected(entry);
    setModalType(type);
    setLimitInput(String(entry.creditLimit || ''));
    setNotesInput(entry.notes || '');
  };

  const handleApprove = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const newLimit = parseFloat(limitInput) || 0;

      const result = await approveB2BCreditAction(selected.partner.id, newLimit);
      if (!result.success) throw new Error(result.error);

      setEntries(prev =>
        prev.map(e =>
          e.partner.id === selected.partner.id
            ? { ...e, creditLimit: newLimit, creditStatus: 'aprovado', notes: notesInput }
            : e
        )
      );
      setModalType(null);
    } catch (err: any) {
      alert('Erro ao aprovar crédito: ' + (err?.message || 'Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const result = await rejectB2BCreditAction(selected.partner.id);
      if (!result.success) throw new Error(result.error);

      setEntries(prev =>
        prev.map(e =>
          e.partner.id === selected.partner.id
            ? { ...e, creditStatus: 'reprovado', notes: notesInput }
            : e
        )
      );
      setModalType(null);
    } catch (err: any) {
      alert('Erro ao reprovar crédito: ' + (err?.message || 'Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  const filtered = entries.filter(e => {
    const matchStatus = filter === 'all' || e.creditStatus === filter;
    const q = search.toLowerCase();
    const matchSearch =
      q === '' ||
      displayName(e.partner).toLowerCase().includes(q) ||
      (e.partner.email || '').toLowerCase().includes(q) ||
      (e.partner.cpf_cnpj || '').includes(q);
    return matchStatus && matchSearch;
  });

  const counts = {
    all:      entries.length,
    pendente: entries.filter(e => e.creditStatus === 'pendente').length,
    aprovado: entries.filter(e => e.creditStatus === 'aprovado').length,
    reprovado: entries.filter(e => e.creditStatus === 'reprovado').length,
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/b2b" className="hover:text-green-700 transition-colors">B2B & Atacado</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Aprovacao de Credito</span>
      </div>

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div>
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Credito B2B</h1>
          <p className="text-[16px] text-gray-500 font-medium">
            Gerencie limites de credito para parceiros atacadistas.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Total B2B',      value: counts.all,       icon: Users,        color: 'text-gray-700',   bg: 'bg-gray-50',   border: 'border-gray-100' },
          { label: 'Aguardando',     value: counts.pendente,  icon: Clock,        color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-100' },
          { label: 'Aprovados',      value: counts.aprovado,  icon: CheckCircle2, color: 'text-green-700',  bg: 'bg-green-50',  border: 'border-green-100' },
          { label: 'Reprovados',     value: counts.reprovado, icon: XCircle,      color: 'text-red-600',    bg: 'bg-red-50',    border: 'border-red-100' },
        ].map(({ label, value, icon: Icon, color, bg, border }) => (
          <div key={label} className={`bg-white rounded-[32px] border ${border} p-8 shadow-sm`}>
            <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center mb-4`}>
              <Icon size={24} className={color} />
            </div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
            <p className="text-4xl font-black text-gray-900">
              {loading ? <Loader2 size={28} className="animate-spin text-gray-300" /> : value}
            </p>
          </div>
        ))}
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-center gap-3 p-5 bg-red-50 border border-red-100 rounded-2xl text-red-700 font-medium text-sm">
          <AlertCircle size={18} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Filters */}
      {!loading && !error && (
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              type="text"
              placeholder="Buscar por nome, empresa, email ou CNPJ..."
              className="w-full pl-14 pr-6 py-5 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {(['all', 'pendente', 'aprovado', 'reprovado'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-5 py-3 rounded-2xl font-bold text-sm transition-all ${
                  filter === f
                    ? 'bg-[#125d30] text-white shadow-lg'
                    : 'bg-white border border-gray-100 text-gray-500 hover:text-gray-900 shadow-sm'
                }`}
              >
                {f === 'all' ? 'Todos' : statusConfig[f].label}
                <span className={`ml-2 text-[11px] px-1.5 py-0.5 rounded-full ${filter === f ? 'bg-white/20' : 'bg-gray-100'}`}>
                  {counts[f]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Loading spinner */}
      {loading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={40} className="animate-spin text-green-700" />
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center">
            <CreditCard size={32} className="text-gray-300" />
          </div>
          <p className="text-gray-400 font-bold text-lg">Nenhum parceiro B2B encontrado</p>
          <p className="text-gray-300 text-sm">
            {search || filter !== 'all'
              ? 'Tente ajustar os filtros de busca.'
              : 'Nenhum parceiro atacadista (B2B) cadastrado ainda.'}
          </p>
        </div>
      )}

      {/* Table */}
      {!loading && !error && filtered.length > 0 && (
        <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map(entry => {
              const { partner, creditLimit, creditStatus } = entry;
              const cfg = statusConfig[creditStatus];
              const StatusIcon = cfg.icon;
              return (
                <div key={`card-${partner.id}`} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center shrink-0">
                      <Building2 size={18} className="text-green-700" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-gray-900 text-sm truncate">{displayName(partner)}</p>
                      <p className="font-bold text-gray-700 text-xs truncate">{partner.email}</p>
                      {partner.specialty && (
                        <p className="text-[11px] text-gray-400 font-medium">{partner.specialty}</p>
                      )}
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black border shrink-0 ${cfg.bg} ${cfg.color}`}>
                      <StatusIcon size={12} />
                      {cfg.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    {partner.phone && <span className="text-gray-400">{partner.phone}</span>}
                    <span className="font-medium text-gray-600">{partner.cpf_cnpj || '—'}</span>
                  </div>

                  {creditStatus === 'aprovado' && creditLimit > 0 ? (
                    <p className="font-black text-green-700 text-sm">{formatCurrency(creditLimit)}</p>
                  ) : (
                    <p className="text-gray-400 font-medium text-sm">Limite não definido</p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openModal(entry, 'view')}
                      title="Ver detalhes"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all"
                    >
                      <Eye size={16} />
                    </button>
                    {creditStatus !== 'aprovado' && (
                      <button
                        onClick={() => openModal(entry, 'approve')}
                        title="Aprovar credito"
                        className="p-2.5 bg-green-50 rounded-xl text-green-700 hover:bg-green-700 hover:text-white transition-all"
                      >
                        <Check size={16} />
                      </button>
                    )}
                    {creditStatus !== 'reprovado' && (
                      <button
                        onClick={() => openModal(entry, 'reject')}
                        title="Reprovar credito"
                        className="p-2.5 bg-red-50 rounded-xl text-red-600 hover:bg-red-600 hover:text-white transition-all"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="text-left px-8 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">Empresa / Parceiro</th>
                  <th className="text-left px-6 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">Contato</th>
                  <th className="text-left px-6 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">CPF / CNPJ</th>
                  <th className="text-left px-6 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">Limite Aprovado</th>
                  <th className="text-left px-6 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">Status</th>
                  <th className="text-left px-6 py-6 text-[11px] font-black text-gray-400 uppercase tracking-widest">Acoes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(entry => {
                  const { partner, creditLimit, creditStatus } = entry;
                  const cfg = statusConfig[creditStatus];
                  const StatusIcon = cfg.icon;
                  return (
                    <tr key={partner.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center shrink-0">
                            <Building2 size={18} className="text-green-700" />
                          </div>
                          <div>
                            <p className="font-black text-gray-900 text-sm">{displayName(partner)}</p>
                            {partner.specialty && (
                              <p className="text-[11px] text-gray-400 font-medium">{partner.specialty}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-6">
                        <p className="font-bold text-gray-700 text-sm">{partner.email}</p>
                        {partner.phone && (
                          <p className="text-[11px] text-gray-400">{partner.phone}</p>
                        )}
                      </td>
                      <td className="px-6 py-6">
                        <p className="font-medium text-gray-600 text-sm">{partner.cpf_cnpj || '—'}</p>
                      </td>
                      <td className="px-6 py-6">
                        {creditStatus === 'aprovado' && creditLimit > 0 ? (
                          <p className="font-black text-green-700">{formatCurrency(creditLimit)}</p>
                        ) : (
                          <p className="text-gray-400 font-medium text-sm">Nao definido</p>
                        )}
                      </td>
                      <td className="px-6 py-6">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black border ${cfg.bg} ${cfg.color}`}>
                          <StatusIcon size={12} />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-6 py-6">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openModal(entry, 'view')}
                            title="Ver detalhes"
                            className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all"
                          >
                            <Eye size={16} />
                          </button>
                          {creditStatus !== 'aprovado' && (
                            <button
                              onClick={() => openModal(entry, 'approve')}
                              title="Aprovar credito"
                              className="p-2.5 bg-green-50 rounded-xl text-green-700 hover:bg-green-700 hover:text-white transition-all"
                            >
                              <Check size={16} />
                            </button>
                          )}
                          {creditStatus !== 'reprovado' && (
                            <button
                              onClick={() => openModal(entry, 'reject')}
                              title="Reprovar credito"
                              className="p-2.5 bg-red-50 rounded-xl text-red-600 hover:bg-red-600 hover:text-white transition-all"
                            >
                              <X size={16} />
                            </button>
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
      )}

      {/* MODAL: Detalhes */}
      <Modal isOpen={modalType === 'view' && !!selected} onClose={() => setModalType(null)} title="Detalhes do Parceiro B2B">
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center gap-4 p-6 bg-gray-50 rounded-[24px]">
              <div className="w-14 h-14 bg-green-50 rounded-2xl flex items-center justify-center shrink-0">
                <Building2 size={28} className="text-green-700" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-xl font-black text-gray-900 truncate">{displayName(selected.partner)}</h3>
                <p className="text-sm text-gray-400 font-medium truncate">{selected.partner.email}</p>
              </div>
              <div className="shrink-0">
                <span className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black border ${statusConfig[selected.creditStatus].bg} ${statusConfig[selected.creditStatus].color}`}>
                  {statusConfig[selected.creditStatus].label}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: 'Nome Completo',    value: selected.partner.full_name || '—' },
                { label: 'Empresa',          value: selected.partner.business_name || '—' },
                { label: 'CPF / CNPJ',       value: selected.partner.cpf_cnpj || '—' },
                { label: 'Telefone',         value: selected.partner.phone || '—' },
                { label: 'Especialidade',    value: selected.partner.specialty || '—' },
                { label: 'Limite Aprovado',  value: selected.creditStatus === 'aprovado' && selected.creditLimit > 0 ? formatCurrency(selected.creditLimit) : 'Nao definido' },
              ].map(({ label, value }) => (
                <div key={label} className="p-4 bg-gray-50 rounded-[20px]">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                  <p className="font-black text-gray-900 text-sm">{value}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-4 pt-2">
              {selected.creditStatus !== 'aprovado' && (
                <button
                  onClick={() => { setModalType('approve'); setLimitInput(String(selected.creditLimit || '')); }}
                  className={`flex-1 ${MODAL_BTN_PRIMARY}`}
                >
                  <CheckCircle2 size={18} />
                  Aprovar Credito
                </button>
              )}
              {selected.creditStatus !== 'reprovado' && (
                <button
                  onClick={() => setModalType('reject')}
                  className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2"
                >
                  <XCircle size={18} />
                  Reprovar
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Aprovar */}
      <Modal isOpen={modalType === 'approve' && !!selected} onClose={() => setModalType(null)} title="Aprovar Limite de Credito">
        {selected && (
          <div className="space-y-6">
            <div className="p-6 bg-green-50 border border-green-100 rounded-[24px]">
              <p className="font-black text-green-800 mb-1">{displayName(selected.partner)}</p>
              <p className="text-sm text-green-700 font-medium">{selected.partner.email}</p>
            </div>
            <div className="space-y-2">
              <label className={MODAL_LABEL}>
                Limite de Credito a Aprovar (R$)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={limitInput}
                onChange={e => setLimitInput(e.target.value)}
                placeholder="Ex: 10000"
                className={MODAL_INPUT}
              />
            </div>
            <div className="space-y-2">
              <label className={MODAL_LABEL}>
                Observacoes (opcional)
              </label>
              <textarea
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                placeholder="Condicoes especiais, validade, etc."
                className={`${MODAL_TEXTAREA} min-h-[100px]`}
              />
            </div>
            <div className="flex gap-4 pt-2">
              <button
                onClick={() => setModalType(null)}
                disabled={saving}
                className={`flex-1 ${MODAL_BTN_SECONDARY} disabled:opacity-50`}
              >
                Cancelar
              </button>
              <button
                onClick={handleApprove}
                disabled={saving || !limitInput}
                className={`flex-1 ${MODAL_BTN_PRIMARY}`}
              >
                {saving ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                Confirmar Aprovacao
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Reprovar */}
      <Modal isOpen={modalType === 'reject' && !!selected} onClose={() => setModalType(null)} title="Reprovar Solicitacao de Credito">
        {selected && (
          <div className="space-y-6">
            <div className="p-6 bg-red-50 border border-red-100 rounded-[24px]">
              <p className="font-black text-red-800 mb-1">{displayName(selected.partner)}</p>
              <p className="text-sm text-red-600 font-medium">{selected.partner.email}</p>
            </div>
            <div className="space-y-2">
              <label className={MODAL_LABEL}>
                Motivo da Reprovacao (opcional)
              </label>
              <textarea
                value={notesInput}
                onChange={e => setNotesInput(e.target.value)}
                placeholder="Descreva o motivo para o parceiro..."
                className={`${MODAL_TEXTAREA} min-h-[120px]`}
              />
            </div>
            <div className="flex gap-4 pt-2">
              <button
                onClick={() => setModalType(null)}
                disabled={saving}
                className={`flex-1 ${MODAL_BTN_SECONDARY} disabled:opacity-50`}
              >
                Cancelar
              </button>
              <button
                onClick={handleReject}
                disabled={saving}
                className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? <Loader2 size={18} className="animate-spin" /> : <XCircle size={18} />}
                Confirmar Reprovacao
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
