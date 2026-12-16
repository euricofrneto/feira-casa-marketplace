'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Phone, Mail, ChevronRight, TrendingUp, Loader2,
  Plus, Search, X, Store, MapPin, RefreshCw, ArrowRight,
  CheckCircle2, Clock, MessageSquare, AlertCircle, Send,
} from 'lucide-react';
import Modal from '@/components/admin/Modal';
import { fetchFeirantesPartnersAction, updateFeirantePartnerStatusAction } from '@/actions/crm';
import DisparosSectionPanel from '@/components/admin/DisparosSectionPanel';

// ─── Types ────────────────────────────────────────────────────────────────────

type CrmStage = 'contato_inicial' | 'em_negociacao' | 'convertido';

interface Partner {
  id: string;
  email: string | null;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  user_type: string;
  status: string | null;
  avatar_url: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
  created_at: string;
  crm_stage: CrmStage;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STAGE_ORDER: CrmStage[] = ['contato_inicial', 'em_negociacao', 'convertido'];

const STAGE_META: Record<CrmStage, { label: string; color: string; bg: string; border: string; icon: React.ElementType }> = {
  contato_inicial: {
    label: 'Contato Inicial',
    color: 'text-blue-700',
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    icon: MessageSquare,
  },
  em_negociacao: {
    label: 'Em Negociação',
    color: 'text-orange-700',
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    icon: Clock,
  },
  convertido: {
    label: 'Convertido',
    color: 'text-green-700',
    bg: 'bg-green-50',
    border: 'border-green-200',
    icon: CheckCircle2,
  },
};

// Map existing `status` field values to CRM stages
function statusToCrmStage(status: string | null): CrmStage {
  if (!status) return 'contato_inicial';
  const s = status.toLowerCase();
  if (s === 'ativo' || s === 'active' || s === 'convertido') return 'convertido';
  if (s === 'em_negociacao' || s === 'negociacao' || s === 'pending') return 'em_negociacao';
  return 'contato_inicial';
}

function initials(partner: Partner): string {
  const name = partner.full_name || partner.business_name || partner.email || '?';
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function displayName(partner: Partner): string {
  return partner.business_name || partner.full_name || partner.email || '—';
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

// ─── Card component ───────────────────────────────────────────────────────────

function LeadCard({
  partner,
  onSelect,
  onStageChange,
  updating,
}: {
  partner: Partner;
  onSelect: (p: Partner) => void;
  onStageChange: (id: string, stage: CrmStage) => void;
  updating: boolean;
}) {
  const currentIdx = STAGE_ORDER.indexOf(partner.crm_stage);
  const nextStage = currentIdx < STAGE_ORDER.length - 1 ? STAGE_ORDER[currentIdx + 1] : null;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3 hover:shadow-md transition-all group">
      {/* Avatar + name */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#125d30] flex items-center justify-center text-white text-xs font-black flex-shrink-0">
          {initials(partner)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-black text-gray-900 truncate">{displayName(partner)}</p>
          {partner.full_name && partner.business_name && (
            <p className="text-[11px] text-gray-400 font-medium truncate">{partner.full_name}</p>
          )}
        </div>
        <button
          onClick={() => onSelect(partner)}
          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 transition-all flex-shrink-0"
          title="Ver detalhes"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Meta */}
      <div className="space-y-1">
        {partner.specialty && (
          <div className="flex items-center gap-1.5">
            <Store size={11} className="text-gray-400 flex-shrink-0" />
            <span className="text-[11px] text-gray-500 font-medium truncate">{partner.specialty}</span>
          </div>
        )}
        {partner.email && (
          <div className="flex items-center gap-1.5">
            <Mail size={11} className="text-gray-400 flex-shrink-0" />
            <span className="text-[11px] text-gray-500 font-medium truncate">{partner.email}</span>
          </div>
        )}
        {partner.phone && (
          <div className="flex items-center gap-1.5">
            <Phone size={11} className="text-gray-400 flex-shrink-0" />
            <span className="text-[11px] text-gray-500 font-medium">{partner.phone}</span>
          </div>
        )}
      </div>

      {/* Footer: date + advance button */}
      <div className="flex items-center justify-between pt-1 border-t border-gray-50">
        <span className="text-[10px] text-gray-400 font-medium">{fmtDate(partner.created_at)}</span>
        {nextStage && (
          <button
            disabled={updating}
            onClick={() => onStageChange(partner.id, nextStage)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#125d30]/8 text-[#125d30] text-[10px] font-black hover:bg-[#125d30]/15 transition-all disabled:opacity-50"
          >
            {updating ? <Loader2 size={10} className="animate-spin" /> : <ArrowRight size={10} />}
            {STAGE_META[nextStage].label}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Detail Modal ─────────────────────────────────────────────────────────────

function LeadDetailModal({
  partner,
  onClose,
  onStageChange,
  updating,
}: {
  partner: Partner;
  onClose: () => void;
  onStageChange: (id: string, stage: CrmStage) => void;
  updating: boolean;
}) {
  return (
    <Modal isOpen title="Perfil do Feirante" onClose={onClose}>
      <div className="space-y-6">
        {/* Avatar + name */}
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#125d30] flex items-center justify-center text-white text-2xl font-black flex-shrink-0">
            {initials(partner)}
          </div>
          <div>
            <h2 className="text-xl font-black text-gray-900">{displayName(partner)}</h2>
            {partner.full_name && partner.business_name && (
              <p className="text-gray-500 text-sm">{partner.full_name}</p>
            )}
            {partner.specialty && (
              <p className="text-gray-400 text-xs mt-0.5">{partner.specialty}</p>
            )}
          </div>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'E-mail', value: partner.email },
            { label: 'Telefone', value: partner.phone },
            { label: 'CPF / CNPJ', value: partner.cpf_cnpj },
            { label: 'Cadastrado em', value: fmtDate(partner.created_at) },
          ]
            .filter((i) => i.value)
            .map((item) => (
              <div key={item.label} className="bg-gray-50 rounded-2xl p-4">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">
                  {item.label}
                </span>
                <p className="text-sm font-bold text-gray-900 truncate">{item.value}</p>
              </div>
            ))}
        </div>

        {/* Stage selector */}
        <div>
          <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-3">
            Etapa no Pipeline
          </span>
          <div className="flex flex-col gap-2">
            {STAGE_ORDER.map((stage) => {
              const meta = STAGE_META[stage];
              const Icon = meta.icon;
              const isActive = partner.crm_stage === stage;
              return (
                <button
                  key={stage}
                  disabled={isActive || updating}
                  onClick={() => onStageChange(partner.id, stage)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-2xl border text-sm font-bold transition-all ${
                    isActive
                      ? `${meta.bg} ${meta.border} ${meta.color} border-2`
                      : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:bg-gray-50'
                  } disabled:cursor-default`}
                >
                  {updating && !isActive ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Icon size={16} />
                  )}
                  {meta.label}
                  {isActive && (
                    <span className="ml-auto text-[10px] font-black uppercase tracking-widest">
                      Atual
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex gap-3">
          {partner.phone && (
            <a
              href={`tel:${partner.phone}`}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-green-50 text-green-700 font-bold text-sm hover:bg-green-100 transition-all"
            >
              <Phone size={16} />
              Ligar
            </a>
          )}
          {partner.phone && (
            <a
              href={`https://wa.me/${partner.phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-50 text-emerald-700 font-bold text-sm hover:bg-emerald-100 transition-all"
            >
              <MessageSquare size={16} />
              WhatsApp
            </a>
          )}
          {partner.email && (
            <a
              href={`mailto:${partner.email}`}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-blue-50 text-blue-700 font-bold text-sm hover:bg-blue-100 transition-all"
            >
              <Mail size={16} />
              E-mail
            </a>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CrmFeirantesPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // ── Fetch ─────────────────────────────────────────────────────────────────

  const fetchPartners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFeirantesPartnersAction();
      if (!res.success) throw new Error(res.error);

      const mapped: Partner[] = (res.data || []).map((p: any) => ({
        ...p,
        crm_stage: statusToCrmStage(p.status),
      }));

      setPartners(mapped);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar feirantes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  // ── Stage update ──────────────────────────────────────────────────────────

  const handleStageChange = useCallback(
    async (id: string, stage: CrmStage) => {
      setUpdatingId(id);

      // Map CRM stage back to status values the DB understands
      const statusMap: Record<CrmStage, string> = {
        contato_inicial: 'pendente',
        em_negociacao: 'em_negociacao',
        convertido: 'ativo',
      };

      try {
        const res = await updateFeirantePartnerStatusAction(id, statusMap[stage]);
        if (!res.success) throw new Error(res.error);

        setPartners((prev) =>
          prev.map((p) => (p.id === id ? { ...p, crm_stage: stage, status: statusMap[stage] } : p))
        );

        // Keep modal in sync
        setSelectedPartner((prev) =>
          prev && prev.id === id ? { ...prev, crm_stage: stage, status: statusMap[stage] } : prev
        );
      } catch (e: unknown) {
        alert(e instanceof Error ? e.message : 'Erro ao atualizar etapa.');
      } finally {
        setUpdatingId(null);
      }
    },
    []
  );

  // ── Tabs ──────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'kanban' | 'lista' | 'followups' | 'disparos' | 'contatos'>('kanban');
  const [contactSort, setContactSort] = useState<{ col: string; dir: 'asc' | 'desc' }>({ col: 'created_at', dir: 'desc' });

  const handleContactSort = (col: string) => {
    setContactSort(prev => prev.col === col ? { col, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: 'asc' });
  };

  // ── Derived data ──────────────────────────────────────────────────────────

  const filtered = partners.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (p.full_name || '').toLowerCase().includes(q) ||
      (p.business_name || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q) ||
      (p.specialty || '').toLowerCase().includes(q)
    );
  });

  const byStage = (stage: CrmStage) => filtered.filter((p) => p.crm_stage === stage);

  const sortedContacts = [...partners].sort((a, b) => {
    const getVal = (p: Partner) => {
      if (contactSort.col === 'name') return displayName(p).toLowerCase();
      if (contactSort.col === 'email') return (p.email ?? '').toLowerCase();
      if (contactSort.col === 'specialty') return (p.specialty ?? '').toLowerCase();
      return p.created_at ?? '';
    };
    const va = getVal(a), vb = getVal(b);
    return contactSort.dir === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
  });

  const filteredContacts = sortedContacts.filter(p => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return displayName(p).toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q) || (p.phone ?? '').includes(q);
  });

  // ── KPI values ────────────────────────────────────────────────────────────

  const kpis = [
    { label: 'Total Feirantes', value: partners.length, icon: Users, color: '#125d30' },
    { label: 'Contato Inicial', value: partners.filter((p) => p.crm_stage === 'contato_inicial').length, icon: MessageSquare, color: '#3b82f6' },
    { label: 'Em Negociação', value: partners.filter((p) => p.crm_stage === 'em_negociacao').length, icon: Clock, color: '#f97316' },
    { label: 'Convertidos', value: partners.filter((p) => p.crm_stage === 'convertido').length, icon: TrendingUp, color: '#125d30' },
  ];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">CRM — Feirantes</h1>
          <p className="text-gray-500 font-medium mt-1">Pipeline de prospecção e conversão de feirantes</p>
        </div>
        <button onClick={fetchPartners} disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl font-bold text-sm hover:bg-gray-50 transition-all disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{kpi.label}</span>
              <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${kpi.color}18` }}>
                <kpi.icon size={18} style={{ color: kpi.color }} />
              </div>
            </div>
            <p className="text-3xl font-black text-gray-900">
              {loading ? <span className="inline-block w-8 h-8 rounded-lg bg-gray-100 animate-pulse" /> : kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex gap-1 bg-gray-100 p-1 rounded-2xl">
          {([
            { id: 'kanban',    label: 'Kanban',    icon: ChevronRight },
            { id: 'lista',     label: 'Lista',     icon: Search },
            { id: 'followups', label: 'Follow-ups', icon: TrendingUp },
            { id: 'disparos',  label: 'Disparos',  icon: Send },
            { id: 'contatos',  label: 'Contatos',  icon: Users },
          ] as const).map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === t.id ? 'bg-white text-[#125d30] shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Buscar feirante..." value={search} onChange={e => setSearch(e.target.value)}
            className="pl-9 pr-8 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#125d30] transition-all w-56" />
          {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"><X size={13} /></button>}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3">
          <AlertCircle size={18} className="text-red-600 flex-shrink-0" />
          <p className="text-sm font-medium text-red-700">{error}</p>
          <button onClick={fetchPartners} className="ml-auto text-xs font-black text-red-700 hover:underline">Tentar novamente</button>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={32} className="animate-spin text-[#125d30]" />
        </div>
      )}

      {/* ── KANBAN ── */}
      {!loading && !error && activeTab === 'kanban' && (
        partners.length === 0 ? (
          <div className="bg-white rounded-[32px] border border-gray-100 p-16 flex flex-col items-center gap-4 text-center">
            <Users size={28} className="text-gray-300" />
            <p className="font-black text-gray-900 text-lg">Nenhum feirante encontrado</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {STAGE_ORDER.map((stage) => {
                const meta = STAGE_META[stage];
                const Icon = meta.icon;
                const cards = byStage(stage);
                return (
                  <div key={stage} className="flex flex-col gap-3">
                    <div className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border ${meta.bg} ${meta.border}`}>
                      <Icon size={15} className={meta.color} />
                      <span className={`text-sm font-black ${meta.color}`}>{meta.label}</span>
                      <span className={`ml-auto px-2.5 py-0.5 rounded-full text-[11px] font-black ${meta.bg} ${meta.color} border ${meta.border}`}>{cards.length}</span>
                    </div>
                    <div className="space-y-3 min-h-[120px]">
                      {cards.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl border border-dashed border-gray-200 p-6 flex items-center justify-center">
                          <p className="text-xs text-gray-400 font-medium">Nenhum feirante nesta etapa</p>
                        </div>
                      ) : cards.map((p) => (
                        <LeadCard key={p.id} partner={p} onSelect={setSelectedPartner} onStageChange={handleStageChange} updating={updatingId === p.id} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {partners.length > 0 && filtered.length === 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
                <p className="font-bold text-gray-500 text-sm">Nenhum resultado para &quot;{search}&quot;</p>
              </div>
            )}
          </>
        )
      )}

      {/* ── LISTA ── */}
      {!loading && !error && activeTab === 'lista' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Nome / Banca', 'Especialidade', 'E-mail', 'Telefone', 'Etapa', 'Cadastro', 'Ações'].map(h => (
                    <th key={h} className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-5 py-4 text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, i) => {
                  const meta = STAGE_META[p.crm_stage];
                  return (
                    <tr key={p.id} className={`border-b border-gray-50 hover:bg-gray-50/50 ${i === filtered.length - 1 ? 'border-0' : ''}`}>
                      <td className="px-5 py-4">
                        <p className="text-sm font-black text-gray-900">{displayName(p)}</p>
                        {p.full_name && p.business_name && <p className="text-xs text-gray-400">{p.full_name}</p>}
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500 font-medium">{p.specialty || '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-500 font-medium">{p.email || '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-500 font-medium">{p.phone || '—'}</td>
                      <td className="px-5 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${meta.bg} ${meta.color}`}>{meta.label}</span>
                      </td>
                      <td className="px-5 py-4 text-xs text-gray-400">{fmtDate(p.created_at)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {p.phone && <a href={`https://wa.me/${p.phone.replace(/\D/g,'')}`} target="_blank" rel="noreferrer" className="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100"><MessageSquare size={13} /></a>}
                          {p.email && <a href={`mailto:${p.email}`} className="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100"><Mail size={13} /></a>}
                          {p.phone && <a href={`tel:${p.phone}`} className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100"><Phone size={13} /></a>}
                          <button onClick={() => setSelectedPartner(p)} className="p-2 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200"><ChevronRight size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && <tr><td colSpan={7} className="p-12 text-center text-gray-400">Nenhum feirante encontrado.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── CONTATOS ── */}
      {!loading && !error && activeTab === 'contatos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {[
                    { label: 'Nome / Banca', col: 'name' },
                    { label: 'Especialidade', col: 'specialty' },
                    { label: 'E-mail', col: 'email' },
                    { label: 'Telefone', col: null },
                    { label: 'Etapa', col: null },
                    { label: 'Desde', col: 'created_at' },
                    { label: 'Ações', col: null },
                  ].map(h => (
                    <th key={h.label}
                      onClick={h.col ? () => handleContactSort(h.col!) : undefined}
                      className={`text-[10px] font-black text-gray-400 uppercase tracking-widest px-5 py-4 text-left whitespace-nowrap select-none ${h.col ? 'cursor-pointer hover:text-gray-700' : ''}`}>
                      <span className="inline-flex items-center gap-1">
                        {h.label}
                        {h.col && contactSort.col === h.col && <span className="text-[#125d30]">{contactSort.dir === 'asc' ? '↑' : '↓'}</span>}
                        {h.col && contactSort.col !== h.col && <span className="opacity-30">↕</span>}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredContacts.map((p, i) => {
                  const meta = STAGE_META[p.crm_stage];
                  return (
                    <tr key={p.id} className={`border-b border-gray-50 hover:bg-gray-50/50 ${i === filteredContacts.length - 1 ? 'border-0' : ''}`}>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-xl bg-[#125d30]/10 flex items-center justify-center text-[#125d30] text-xs font-black shrink-0">{initials(p)}</div>
                          <div>
                            <p className="text-sm font-black text-gray-900">{displayName(p)}</p>
                            {p.full_name && p.business_name && <p className="text-xs text-gray-400">{p.full_name}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500">{p.specialty || '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-500">{p.email || '—'}</td>
                      <td className="px-5 py-4 text-sm text-gray-500">{p.phone || '—'}</td>
                      <td className="px-5 py-4"><span className={`px-2.5 py-1 rounded-full text-[10px] font-black ${meta.bg} ${meta.color}`}>{meta.label}</span></td>
                      <td className="px-5 py-4 text-xs text-gray-400">{fmtDate(p.created_at)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {p.phone && <a href={`https://wa.me/${p.phone.replace(/\D/g,'')}`} target="_blank" rel="noreferrer" className="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100"><MessageSquare size={13} /></a>}
                          {p.email && <a href={`mailto:${p.email}`} className="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100"><Mail size={13} /></a>}
                          {p.phone && <a href={`tel:${p.phone}`} className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100"><Phone size={13} /></a>}
                          <button onClick={() => setSelectedPartner(p)} className="p-2 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200" title="Ver detalhes"><ChevronRight size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredContacts.length === 0 && <tr><td colSpan={7} className="p-12 text-center text-gray-400">Nenhum feirante encontrado.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-gray-400 text-center py-3">{filteredContacts.length} feirantes · clique nos cabeçalhos para ordenar</p>
        </div>
      )}

      {/* Follow-ups */}
      {activeTab === 'followups' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <TrendingUp size={48} className="text-gray-200" />
          <p className="text-gray-400 font-bold text-lg">Nenhum follow-up agendado</p>
          <p className="text-gray-400 text-sm text-center max-w-xs">Os follow-ups agendados para feirantes aparecerão aqui.</p>
        </div>
      )}

      {/* Disparos tab */}
      {activeTab === 'disparos' && (
        <DisparosSectionPanel
          section="feirantes"
          title="Disparos para Feirantes"
          segments={['Todos os Feirantes', 'Feirantes em Negociação', 'Feirantes — Novos Leads', 'Feirantes Convertidos']}
        />
      )}

      {/* Detail modal */}
      {selectedPartner && (
        <LeadDetailModal partner={selectedPartner} onClose={() => setSelectedPartner(null)} onStageChange={handleStageChange} updating={updatingId === selectedPartner.id} />
      )}
    </div>
  );
}
