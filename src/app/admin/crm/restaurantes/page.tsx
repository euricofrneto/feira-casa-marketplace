'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Phone, Mail, ChevronRight, UtensilsCrossed, ChefHat,
  Users, Calendar, MapPin, Filter, Loader2, RefreshCw, Search,
  AlertCircle, CheckCircle2, Clock, XCircle, TrendingUp, MessageSquare, Send,
  LayoutGrid, List, Bell,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY } from '@/components/admin/Modal';
import {
  fetchRestaurantesPartnersAction,
  updateRestaurantePartnerStatusAction,
  createRestaurantePartnerAction,
} from '@/actions/crm';
import DisparosSectionPanel from '@/components/admin/DisparosSectionPanel';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Partner {
  id: string;
  email: string;
  full_name: string | null;
  business_name: string | null;
  specialty: string | null;
  user_type: string;
  status: string | null;
  avatar_url: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
  created_at: string;
}

// Pipeline stage derived from partner.status
type PipelineStage = 'prospecto' | 'contato' | 'proposta' | 'negociacao' | 'ativo' | 'inativo';

// ─── Constants ────────────────────────────────────────────────────────────────

const PIPELINE_STAGES: { key: PipelineStage; label: string; color: string; bg: string }[] = [
  { key: 'prospecto',  label: 'Prospecto',      color: 'text-gray-700',   bg: 'bg-gray-100' },
  { key: 'contato',    label: 'Contato Feito',  color: 'text-blue-700',   bg: 'bg-blue-100' },
  { key: 'proposta',   label: 'Proposta',       color: 'text-yellow-700', bg: 'bg-yellow-100' },
  { key: 'negociacao', label: 'Negociação',     color: 'text-orange-700', bg: 'bg-orange-100' },
  { key: 'ativo',      label: 'Ativo',          color: 'text-green-700',  bg: 'bg-green-100' },
  { key: 'inativo',    label: 'Inativo',        color: 'text-red-700',    bg: 'bg-red-100' },
];

const STAGE_MAP: Record<string, PipelineStage> = {
  active:      'ativo',
  ativo:       'ativo',
  approved:    'ativo',
  pending:     'contato',
  pendente:    'contato',
  suspended:   'inativo',
  inativo:     'inativo',
  inactive:    'inativo',
  rejected:    'inativo',
  prospecto:   'prospecto',
  proposta:    'proposta',
  negociacao:  'negociacao',
  contato:     'contato',
};

const USER_TYPE_LABELS: Record<string, string> = {
  chef:        'Chef',
  restaurante: 'Restaurante',
};

const USER_TYPE_COLORS: Record<string, string> = {
  chef:        'bg-purple-100 text-purple-800',
  restaurante: 'bg-orange-100 text-orange-800',
};

const STAGE_ICONS: Record<PipelineStage, React.ReactNode> = {
  prospecto:  <Clock size={12} />,
  contato:    <Phone size={12} />,
  proposta:   <Mail size={12} />,
  negociacao: <TrendingUp size={12} />,
  ativo:      <CheckCircle2 size={12} />,
  inativo:    <XCircle size={12} />,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toStage(status: string | null): PipelineStage {
  if (!status) return 'prospecto';
  return STAGE_MAP[status.toLowerCase()] ?? 'prospecto';
}

function getDisplayName(p: Partner): string {
  return p.business_name || p.full_name || p.email;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return iso;
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StageBadge({ stage }: { stage: PipelineStage }) {
  const cfg = PIPELINE_STAGES.find(s => s.key === stage)!;
  return (
    <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-black ${cfg.bg} ${cfg.color}`}>
      {STAGE_ICONS[stage]}
      {cfg.label}
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  const cls = USER_TYPE_COLORS[type] ?? 'bg-gray-100 text-gray-700';
  const label = USER_TYPE_LABELS[type] ?? type;
  return <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${cls}`}>{label}</span>;
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function RestaurantesProspeccaoPage() {
  const [partners, setPartners]           = useState<Partner[]>([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);
  const [stageFilter, setStageFilter]     = useState<PipelineStage | 'todos'>('todos');
  const [typeFilter, setTypeFilter]       = useState<string>('todos');
  const [search, setSearch]               = useState('');
  const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
  const [novoModal, setNovoModal]         = useState(false);
  const [saving, setSaving]               = useState(false);
  const [saveError, setSaveError]         = useState<string | null>(null);
  const [stageUpdating, setStageUpdating] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'kanban' | 'lista' | 'followups' | 'disparos' | 'contatos'>('kanban');
  const [phoneWarning, setPhoneWarning] = useState('');

  const emptyForm = {
    full_name: '', business_name: '', specialty: '', phone: '',
    email: '', user_type: 'restaurante', status: 'prospecto',
  };
  const [form, setForm] = useState(emptyForm);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchPartners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRestaurantesPartnersAction();
      if (!res.success) throw new Error(res.error);
      setPartners(res.data ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar parceiros');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPartners(); }, [fetchPartners]);

  // ── Derived data ───────────────────────────────────────────────────────────

  const filtered = partners.filter(p => {
    if (typeFilter !== 'todos' && p.user_type !== typeFilter) return false;
    if (stageFilter !== 'todos' && toStage(p.status) !== stageFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const name = getDisplayName(p).toLowerCase();
      const email = p.email.toLowerCase();
      const specialty = (p.specialty ?? '').toLowerCase();
      if (!name.includes(q) && !email.includes(q) && !specialty.includes(q)) return false;
    }
    return true;
  });

  const counts = {
    total:     partners.length,
    chefs:     partners.filter(p => p.user_type === 'chef').length,
    restaurantes: partners.filter(p => p.user_type === 'restaurante').length,
    ativos:    partners.filter(p => toStage(p.status) === 'ativo').length,
  };

  const stageCounts = PIPELINE_STAGES.reduce<Record<string, number>>((acc, s) => {
    acc[s.key] = partners.filter(p => toStage(p.status) === s.key).length;
    return acc;
  }, {});

  // ── Update stage ───────────────────────────────────────────────────────────

  const updateStage = async (id: string, newStatus: string) => {
    setStageUpdating(id);
    try {
      const res = await updateRestaurantePartnerStatusAction(id, newStatus);
      if (!res.success) throw new Error(res.error);
      setPartners(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
      if (selectedPartner?.id === id) setSelectedPartner(prev => prev ? { ...prev, status: newStatus } : prev);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : 'Erro ao atualizar etapa');
    } finally {
      setStageUpdating(null);
    }
  };

  // ── Save new partner ───────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!form.email.trim()) { setSaveError('E-mail obrigatório'); return; }
    setSaving(true);
    setSaveError(null);
    try {
      const res = await createRestaurantePartnerAction({
        full_name:     form.full_name || null,
        business_name: form.business_name || null,
        specialty:     form.specialty || null,
        phone:         form.phone || null,
        email:         form.email,
        user_type:     form.user_type,
        status:        form.status,
      });
      if (!res.success) throw new Error(res.error);
      setNovoModal(false);
      setForm(emptyForm);
      await fetchPartners();
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">
            Restaurantes & Chefs
          </h1>
          <p className="text-gray-500 font-medium mt-1">
            CRM de prospecção — parceiros com perfil restaurante ou chef
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchPartners}
            disabled={loading}
            className="p-2.5 rounded-xl bg-white border border-gray-200 text-gray-500 hover:text-gray-900 hover:border-gray-300 transition-all disabled:opacity-50"
            title="Recarregar"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={() => { setForm(emptyForm); setSaveError(null); setNovoModal(true); }}
            className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all shadow-lg shadow-[#125d30]/20"
          >
            <Plus size={18} />
            Novo Parceiro
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Parceiros',   value: loading ? '—' : String(counts.total),        icon: Users,         color: '#125d30' },
          { label: 'Restaurantes',      value: loading ? '—' : String(counts.restaurantes),  icon: UtensilsCrossed, color: '#fc6c29' },
          { label: 'Chefs',             value: loading ? '—' : String(counts.chefs),         icon: ChefHat,       color: '#7c3aed' },
          { label: 'Parceiros Ativos',  value: loading ? '—' : String(counts.ativos),        icon: CheckCircle2,  color: '#125d30' },
        ].map((kpi, i) => (
          <div key={i} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest leading-tight">{kpi.label}</span>
              <div className="w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${kpi.color}18` }}>
                <kpi.icon size={18} style={{ color: kpi.color }} />
              </div>
            </div>
            <p className="text-3xl font-black text-gray-900">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-2xl w-fit">
        {([
          { id: 'kanban',    label: 'Kanban',      icon: LayoutGrid },
          { id: 'lista',     label: 'Lista',        icon: List },
          { id: 'followups', label: 'Follow-ups',   icon: Bell },
          { id: 'disparos',  label: 'Disparos',     icon: Send },
          { id: 'contatos',  label: 'Contatos',     icon: Users },
        ] as const).map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === t.id ? 'bg-white text-[#125d30] shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {/* Kanban */}
      {activeTab === 'kanban' && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {PIPELINE_STAGES.map(stage => {
            const sp = partners.filter(p => toStage(p.status) === stage.key);
            return (
              <div key={stage.key} className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
                <div className={`px-4 py-3 ${stage.bg} flex items-center justify-between`}>
                  <span className={`text-[11px] font-black uppercase tracking-widest ${stage.color}`}>{stage.label}</span>
                  <span className="text-lg font-black text-gray-900">{sp.length}</span>
                </div>
                <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                  {sp.map(p => (
                    <button key={p.id} onClick={() => setSelectedPartner(p)}
                      className="w-full text-left p-3 rounded-xl bg-gray-50 hover:bg-gray-100 transition-all">
                      <p className="text-sm font-black text-gray-900 truncate">{getDisplayName(p)}</p>
                      <p className="text-[11px] text-gray-500 truncate">{p.specialty || p.email}</p>
                    </button>
                  ))}
                  {sp.length === 0 && <p className="text-[11px] text-gray-300 text-center py-3">Vazio</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Follow-ups */}
      {activeTab === 'followups' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <Bell size={48} className="text-gray-200" />
          <p className="text-gray-400 font-bold text-lg">Nenhum follow-up agendado</p>
          <p className="text-gray-400 text-sm text-center max-w-xs">Os follow-ups agendados para restaurantes aparecerão aqui.</p>
        </div>
      )}

      {activeTab === 'disparos' && (
        <DisparosSectionPanel
          section="restaurantes"
          title="Disparos para Restaurantes & B2B"
          segments={['Todos os Restaurantes', 'Restaurantes — Proposta Enviada', 'Restaurantes em Negociação', 'Chefs & Gourmet']}
        />
      )}

      {/* Contatos — lista de contato rápido */}
      {activeTab === 'contatos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm divide-y divide-gray-50">
          {partners.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum contato cadastrado.</p>
          ) : partners.map(p => (
            <div key={`ct-${p.id}`} className="p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-2xl bg-[#fc6c29] flex items-center justify-center text-white text-xs font-black flex-shrink-0">
                {getInitials(getDisplayName(p))}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900 text-sm truncate">{getDisplayName(p)}</p>
                <p className="text-[11px] text-gray-500 truncate">{p.email}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {p.phone && (
                  <a href={`https://wa.me/${p.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
                    className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-all" title="WhatsApp">
                    <MessageSquare size={14} />
                  </a>
                )}
                {p.phone && (
                  <a href={`tel:${p.phone}`}
                    className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition-all" title="Ligar">
                    <Phone size={14} />
                  </a>
                )}
                <a href={`mailto:${p.email}`}
                  className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all" title="E-mail">
                  <Mail size={14} />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'lista' && <>

      {/* Pipeline mini-overview */}
      {!loading && !error && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {PIPELINE_STAGES.map(s => (
            <button
              key={s.key}
              onClick={() => setStageFilter(stageFilter === s.key ? 'todos' : s.key)}
              className={`rounded-2xl p-4 border text-left transition-all hover:shadow-md ${stageFilter === s.key ? 'border-[#125d30] ring-2 ring-[#125d30]/20 bg-white' : 'border-gray-100 bg-white'}`}
            >
              <p className="text-2xl font-black text-gray-900">{stageCounts[s.key] ?? 0}</p>
              <span className={`text-[10px] font-black uppercase tracking-widest ${s.color}`}>{s.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Search + Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, especialidade..."
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#125d30] transition-all"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-gray-400 flex-shrink-0" />
          {(['todos', 'restaurante', 'chef'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-widest transition-all ${typeFilter === t ? 'bg-[#fc6c29] text-white' : 'bg-white border border-gray-200 text-gray-500 hover:border-[#fc6c29] hover:text-[#fc6c29]'}`}
            >
              {t === 'todos' ? 'Todos' : USER_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <Loader2 size={36} className="animate-spin text-[#125d30]" />
          <p className="text-gray-500 font-semibold">Carregando parceiros...</p>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[32px] border border-red-100 shadow-sm flex flex-col items-center justify-center py-20 gap-4">
          <AlertCircle size={40} className="text-red-400" />
          <p className="text-red-600 font-bold">{error}</p>
          <button onClick={fetchPartners} className="px-5 py-2.5 bg-[#125d30] text-white rounded-xl font-bold text-sm hover:bg-[#0e4d27] transition-all">
            Tentar novamente
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-3">
          <UtensilsCrossed size={40} className="text-gray-300" />
          <p className="text-gray-500 font-bold text-lg">Nenhum parceiro encontrado</p>
          <p className="text-gray-400 text-sm">
            {partners.length === 0
              ? 'Cadastre o primeiro parceiro com perfil restaurante ou chef.'
              : 'Tente ajustar os filtros de busca.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map(partner => {
              const name  = getDisplayName(partner);
              const stage = toStage(partner.status);
              return (
                <div key={`card-${partner.id}`} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#fc6c29] flex items-center justify-center text-white text-xs font-black flex-shrink-0">
                      {getInitials(name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black text-gray-900 leading-tight truncate">{name}</p>
                      <p className="text-[11px] text-gray-400 font-medium truncate">{partner.email}</p>
                    </div>
                    <button
                      onClick={() => setSelectedPartner(partner)}
                      className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all shrink-0"
                      title="Ver detalhes"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <TypeBadge type={partner.user_type} />
                    <div className="flex items-center gap-2">
                      <StageBadge stage={stage} />
                      {stageUpdating === partner.id && (
                        <Loader2 size={12} className="animate-spin text-gray-400" />
                      )}
                    </div>
                  </div>

                  {partner.specialty && (
                    <p className="text-xs text-gray-600 font-medium">{partner.specialty}</p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium">
                      <Calendar size={11} className="text-gray-400" />
                      {formatDate(partner.created_at)}
                    </div>
                    <div className="flex items-center gap-2">
                      {partner.phone && (
                        <a
                          href={`tel:${partner.phone}`}
                          className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition-all"
                          title="Ligar"
                        >
                          <Phone size={14} />
                        </a>
                      )}
                      <a
                        href={`mailto:${partner.email}`}
                        className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all"
                        title="Enviar e-mail"
                      >
                        <Mail size={14} />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Parceiro', 'Tipo', 'Especialidade', 'Contato', 'Etapa Pipeline', 'Desde', 'Ações'].map(h => (
                    <th key={h} className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-6 py-4 text-left whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((partner, i) => {
                  const name    = getDisplayName(partner);
                  const stage   = toStage(partner.status);
                  const isLast  = i === filtered.length - 1;
                  return (
                    <tr
                      key={partner.id}
                      className={`hover:bg-gray-50/60 transition-colors ${isLast ? '' : 'border-b border-gray-50'}`}
                    >
                      {/* Parceiro */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-[#fc6c29] flex items-center justify-center text-white text-xs font-black flex-shrink-0">
                            {getInitials(name)}
                          </div>
                          <div>
                            <p className="text-sm font-black text-gray-900 leading-tight">{name}</p>
                            <p className="text-[11px] text-gray-400 font-medium">{partner.email}</p>
                          </div>
                        </div>
                      </td>
                      {/* Tipo */}
                      <td className="px-6 py-4">
                        <TypeBadge type={partner.user_type} />
                      </td>
                      {/* Especialidade */}
                      <td className="px-6 py-4">
                        <span className="text-sm text-gray-600 font-medium">
                          {partner.specialty || <span className="text-gray-300 italic">—</span>}
                        </span>
                      </td>
                      {/* Contato */}
                      <td className="px-6 py-4">
                        {partner.phone ? (
                          <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium">
                            <MapPin size={11} className="text-gray-400" />
                            {partner.phone}
                          </div>
                        ) : (
                          <span className="text-gray-300 text-xs italic">Sem telefone</span>
                        )}
                      </td>
                      {/* Etapa — dropdown inline */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <StageBadge stage={stage} />
                          {stageUpdating === partner.id && (
                            <Loader2 size={12} className="animate-spin text-gray-400" />
                          )}
                        </div>
                      </td>
                      {/* Desde */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500 font-medium">
                          <Calendar size={11} className="text-gray-400" />
                          {formatDate(partner.created_at)}
                        </div>
                      </td>
                      {/* Ações */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {partner.phone && (
                            <a
                              href={`tel:${partner.phone}`}
                              className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition-all"
                              title="Ligar"
                            >
                              <Phone size={14} />
                            </a>
                          )}
                          <a
                            href={`mailto:${partner.email}`}
                            className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all"
                            title="Enviar e-mail"
                          >
                            <Mail size={14} />
                          </a>
                          <button
                            onClick={() => setSelectedPartner(partner)}
                            className="p-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
                            title="Ver detalhes"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Footer count */}
          <div className="px-6 py-3 border-t border-gray-50 bg-gray-50/40">
            <p className="text-[11px] text-gray-400 font-medium">
              {filtered.length} parceiro{filtered.length !== 1 ? 's' : ''} exibido{filtered.length !== 1 ? 's' : ''}
              {filtered.length !== partners.length && ` (de ${partners.length} total)`}
            </p>
          </div>
        </div>
      )}

      {/* ── Detail Modal ────────────────────────────────────────────────────── */}
      <Modal isOpen={!!selectedPartner} onClose={() => setSelectedPartner(null)} title="Perfil do Parceiro">
        {selectedPartner && (() => {
          const name  = getDisplayName(selectedPartner);
          const stage = toStage(selectedPartner.status);
          return (
            <div className="space-y-6">
              {/* Avatar + name */}
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-[#fc6c29] flex items-center justify-center text-white text-2xl font-black flex-shrink-0">
                  {getInitials(name)}
                </div>
                <div>
                  <h2 className="text-2xl font-black text-gray-900 leading-tight">{name}</h2>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <TypeBadge type={selectedPartner.user_type} />
                    <StageBadge stage={stage} />
                  </div>
                </div>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'E-mail',        value: selectedPartner.email },
                  { label: 'Telefone',      value: selectedPartner.phone ?? '—' },
                  { label: 'Especialidade', value: selectedPartner.specialty ?? '—' },
                  { label: 'CPF / CNPJ',   value: selectedPartner.cpf_cnpj ?? '—' },
                  { label: 'Cadastrado em', value: formatDate(selectedPartner.created_at) },
                  { label: 'ID Interno',    value: selectedPartner.id.slice(0, 8) + '…' },
                ].map((item, i) => (
                  <div key={i} className="bg-gray-50 rounded-2xl p-4">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">{item.label}</span>
                    <p className="text-sm font-bold text-gray-900 break-all">{item.value}</p>
                  </div>
                ))}
              </div>

              {/* Stage advancement */}
              <div>
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-3">Avançar etapa do pipeline</span>
                <div className="flex flex-wrap gap-2">
                  {PIPELINE_STAGES.map(s => (
                    <button
                      key={s.key}
                      onClick={() => updateStage(selectedPartner.id, s.key)}
                      disabled={stage === s.key || stageUpdating === selectedPartner.id}
                      className={`px-3 py-2 rounded-xl text-[11px] font-black transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        stage === s.key
                          ? `${s.bg} ${s.color} ring-2 ring-offset-1 ring-current`
                          : `${s.bg} ${s.color} hover:opacity-80`
                      }`}
                    >
                      {s.label}
                      {stage === s.key && ' ✓'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                {selectedPartner.phone && (
                  <a
                    href={`tel:${selectedPartner.phone}`}
                    className="flex-1 py-3 border border-[#fc6c29] text-[#fc6c29] rounded-[20px] font-bold text-sm text-center hover:bg-[#fc6c29] hover:text-white transition-all flex items-center justify-center gap-2"
                  >
                    <Phone size={16} /> Ligar
                  </a>
                )}
                {selectedPartner.phone && (
                  <a
                    href={`https://wa.me/${selectedPartner.phone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 py-3 bg-emerald-50 text-emerald-700 rounded-[20px] font-bold text-sm text-center hover:bg-emerald-100 transition-all flex items-center justify-center gap-2"
                  >
                    <MessageSquare size={16} /> WhatsApp
                  </a>
                )}
                <a
                  href={`mailto:${selectedPartner.email}`}
                  className="flex-1 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm text-center hover:bg-[#0e4d27] transition-all flex items-center justify-center gap-2"
                >
                  <Mail size={16} /> E-mail
                </a>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── New Partner Modal ────────────────────────────────────────────────── */}
      <Modal isOpen={novoModal} onClose={() => setNovoModal(false)} title="Novo Parceiro">
        <div className="space-y-5">

          {saveError && (
            <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex items-center gap-3 text-sm text-red-700 font-medium">
              <AlertCircle size={16} className="flex-shrink-0" />
              {saveError}
            </div>
          )}

          {/* Tipo */}
          <div>
            <label className={MODAL_LABEL}>Tipo de Parceiro</label>
            <div className="flex gap-3">
              {(['restaurante', 'chef'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setForm(p => ({ ...p, user_type: t }))}
                  className={`flex-1 py-3 rounded-2xl text-sm font-black transition-all border-2 ${form.user_type === t ? 'bg-[#125d30] text-white border-[#125d30]' : 'bg-white text-gray-500 border-gray-200 hover:border-[#125d30] hover:text-[#125d30]'}`}
                >
                  {t === 'restaurante' ? <span className="flex items-center justify-center gap-2"><UtensilsCrossed size={16} /> Restaurante</span> : <span className="flex items-center justify-center gap-2"><ChefHat size={16} /> Chef</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Fields */}
          {[
            { label: 'Nome do Responsável',         key: 'full_name',     type: 'text',  placeholder: 'Ex: João da Silva' },
            { label: 'Nome do Negócio / Marca',     key: 'business_name', type: 'text',  placeholder: 'Ex: Cantina Bella Vista' },
            { label: 'Especialidade / Culinária',   key: 'specialty',     type: 'text',  placeholder: 'Ex: Italiana, Japonesa...' },
            { label: 'Telefone',                    key: 'phone',         type: 'tel',   placeholder: 'DDD + número (ex: 11 99999-9999)' },
            { label: 'E-mail *',                    key: 'email',         type: 'email', placeholder: 'contato@email.com' },
          ].map(field => (
            <div key={field.key}>
              <label className={MODAL_LABEL}>{field.label}</label>
              <input
                type={field.type}
                placeholder={field.placeholder}
                value={(form as Record<string, string>)[field.key]}
                onChange={e => {
                  const v = e.target.value;
                  if (field.key === 'phone') {
                    const digits = v.replace(/\D/g, '');
                    setPhoneWarning(digits.startsWith('55') && digits.length > 11 ? 'Retire o 55 do início — só DDD + número' : '');
                  }
                  setForm(p => ({ ...p, [field.key]: v }));
                }}
                className={MODAL_INPUT}
              />
              {field.key === 'phone' && phoneWarning && (
                <p className="text-xs text-amber-600 font-medium mt-1 flex items-center gap-1">⚠ {phoneWarning}</p>
              )}
            </div>
          ))}

          {/* Initial Stage */}
          <div>
            <label className={MODAL_LABEL}>Etapa Inicial</label>
            <select
              value={form.status}
              onChange={e => setForm(p => ({ ...p, status: e.target.value }))}
              className={MODAL_SELECT}
            >
              {PIPELINE_STAGES.map(s => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>

          <button
            onClick={handleSave}
            disabled={saving}
            className={`w-full ${MODAL_BTN_PRIMARY}`}
          >
            {saving ? <><Loader2 size={16} className="animate-spin" /> Salvando...</> : 'Cadastrar Parceiro'}
          </button>
        </div>
      </Modal>

      </>}
    </div>
  );
}
