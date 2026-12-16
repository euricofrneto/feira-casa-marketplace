'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Users, Map, Building2, TrendingUp, Calendar, ChevronRight, CheckCircle, Clock, Loader2, Send, LayoutGrid, List, Bell, Phone, Mail, MessageSquare } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY } from '@/components/admin/Modal';
import {
  fetchFranchiseeLeadsAction, saveFranchiseeLeadAction, advanceFranchiseeStageAction,
  fetchFranchiseTerritoriesAction,
} from '@/actions/franqueados';
import { withAuthRetry } from '@/lib/clientRetry';
import DisparosSectionPanel from '@/components/admin/DisparosSectionPanel';

interface FranchiseeLead {
  id: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  territorio_interesse: string | null;
  capacidade_investimento: string | null;
  status_juridico: 'PF' | 'PJ';
  nps_score: number;
  etapa: string;
  onboarding_pct: number;
  experiencia_anterior: string | null;
  como_conheceu: string | null;
  created_at: string;
}

interface Territorio {
  id: string;
  nome: string;
  status: 'disponivel' | 'negociando' | 'fechado';
  responsavel?: { nome: string } | null;
}

const etapaBadgeColors: Record<string, string> = {
  prospecto: 'bg-gray-100 text-gray-700',
  contato: 'bg-blue-100 text-blue-700',
  proposta: 'bg-yellow-100 text-yellow-700',
  negociacao: 'bg-orange-100 text-orange-700',
  onboarding: 'bg-green-100 text-green-700',
};
const etapaLabels: Record<string, string> = {
  prospecto: 'Prospecto',
  contato: 'Contato Feito',
  proposta: 'Proposta',
  negociacao: 'Negociação',
  onboarding: 'Onboarding',
};
const etapaOrder = ['prospecto', 'contato', 'proposta', 'negociacao', 'onboarding'];

const investimentos = ['R$150k', 'R$300k', 'R$500k+'];

function parseInvestimento(v: string | null): number {
  if (!v) return 0;
  const n = parseFloat(v.replace(/[^\d.]/g, ''));
  return isNaN(n) ? 0 : n * 1000;
}

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  disponivel: { label: 'Disponível', color: 'bg-green-100 text-green-700', icon: CheckCircle },
  negociando: { label: 'Negociando', color: 'bg-yellow-100 text-yellow-700', icon: Clock },
  fechado: { label: 'Fechado', color: 'bg-gray-200 text-gray-600', icon: Building2 },
};

const BLANK_FORM = { nome: '', cidade: '', estado: '', territorio_interesse: '', capacidade_investimento: 'R$150k', status_juridico: 'PF', experiencia_anterior: '', como_conheceu: '' };

export default function FranqueadosProspeccaoPage() {
  const [franqueados, setFranqueados] = useState<FranchiseeLead[]>([]);
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFranqueado, setSelectedFranqueado] = useState<FranchiseeLead | null>(null);
  const [novoModal, setNovoModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(BLANK_FORM);
  const [activeTab, setActiveTab] = useState<'kanban' | 'lista' | 'followups' | 'disparos' | 'contatos'>('kanban');

  const loadData = async () => {
    setLoading(true);
    const [leadsRes, territoriosRes] = await Promise.all([
      withAuthRetry(fetchFranchiseeLeadsAction),
      withAuthRetry(fetchFranchiseTerritoriesAction),
    ]);
    if (leadsRes.success) setFranqueados(leadsRes.data);
    if (territoriosRes.success) setTerritorios(territoriosRes.data);
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  const handleCreate = async () => {
    if (!form.nome.trim()) return;
    setSaving(true);
    const res = await saveFranchiseeLeadAction({ ...form, nps_score: 0, etapa: 'prospecto', onboarding_pct: 0 });
    setSaving(false);
    if (!res.success) {
      alert('Erro ao criar lead: ' + res.error);
      return;
    }
    setNovoModal(false);
    setForm(BLANK_FORM);
    loadData();
  };

  const handleAdvance = async (lead: FranchiseeLead) => {
    const idx = etapaOrder.indexOf(lead.etapa);
    if (idx === -1 || idx === etapaOrder.length - 1) return;
    const nextEtapa = etapaOrder[idx + 1];
    const res = await advanceFranchiseeStageAction(lead.id, nextEtapa);
    if (!res.success) {
      alert('Erro ao avançar etapa: ' + res.error);
      return;
    }
    setFranqueados(prev => prev.map(f => f.id === lead.id ? { ...f, etapa: nextEtapa } : f));
  };

  const totalInvestimento = franqueados.reduce((s, f) => s + parseInvestimento(f.capacidade_investimento), 0);
  const investimentoMedio = franqueados.length > 0 ? totalInvestimento / franqueados.length : 0;
  const franquiasAbertasMes = franqueados.filter(f => f.etapa === 'onboarding' && f.onboarding_pct >= 100).length;

  const kpis = [
    { label: 'Candidatos Ativos', value: String(franqueados.length), icon: Users, color: '#125d30' },
    { label: 'Territórios Disponíveis', value: String(territorios.filter(t => t.status === 'disponivel').length), icon: Map, color: '#fc6c29' },
    { label: 'Franquias Abertas Mês', value: String(franquiasAbertasMes), icon: Building2, color: '#125d30' },
    { label: 'Investimento Médio', value: investimentoMedio > 0 ? `R$${Math.round(investimentoMedio / 1000)}k` : '—', icon: TrendingUp, color: '#fc6c29' },
  ];

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>;
  }

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] sm:text-[40px] font-black text-gray-900 leading-tight tracking-tight">Prospecção de Franqueados</h1>
          <p className="text-gray-500 font-medium mt-1">Candidatos à expansão territorial da feira.casa</p>
        </div>
        <button onClick={() => setNovoModal(true)} className="w-full sm:w-auto px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#0e4d27] transition-all shadow-lg shadow-[#125d30]/20">
          <Plus size={18} />
          Novo Candidato
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <div key={i} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{kpi.label}</span>
              <div className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${kpi.color}15` }}>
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
          { id: 'kanban',    label: 'Kanban',    icon: LayoutGrid },
          { id: 'lista',     label: 'Lista',     icon: List },
          { id: 'followups', label: 'Follow-ups', icon: Bell },
          { id: 'disparos',  label: 'Disparos',  icon: Send },
          { id: 'contatos',  label: 'Contatos',  icon: Users },
        ] as const).map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === t.id ? 'bg-white text-[#125d30] shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {/* Kanban — candidatos por etapa */}
      {activeTab === 'kanban' && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {etapaOrder.map(etapa => {
            const grupo = franqueados.filter(f => f.etapa === etapa);
            const bg = etapaBadgeColors[etapa] ?? 'bg-gray-100 text-gray-700';
            return (
              <div key={etapa} className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
                <div className={`px-4 py-3 ${bg} flex items-center justify-between`}>
                  <span className="text-[11px] font-black uppercase tracking-widest">{etapaLabels[etapa]}</span>
                  <span className="text-lg font-black">{grupo.length}</span>
                </div>
                <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                  {grupo.map(f => (
                    <button key={f.id} onClick={() => setSelectedFranqueado(f)}
                      className="w-full text-left p-3 rounded-xl bg-gray-50 hover:bg-gray-100 transition-all">
                      <p className="text-sm font-black text-gray-900 truncate">{f.nome}</p>
                      <p className="text-[11px] text-gray-500 truncate">{f.cidade}{f.cidade && f.estado ? '/' : ''}{f.estado}</p>
                    </button>
                  ))}
                  {grupo.length === 0 && <p className="text-[11px] text-gray-300 text-center py-3">Vazio</p>}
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
          <p className="text-gray-400 text-sm text-center max-w-xs">Os follow-ups agendados para franqueados aparecerão aqui.</p>
        </div>
      )}

      {activeTab === 'disparos' && (
        <DisparosSectionPanel
          section="franqueados"
          title="Disparos para Franqueados"
          segments={['Todos os Candidatos', 'Franqueados em Negociação', 'Franqueados Onboarding', 'Franqueados Convertidos']}
        />
      )}

      {/* Contatos */}
      {activeTab === 'contatos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm divide-y divide-gray-50">
          {franqueados.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum candidato cadastrado.</p>
          ) : franqueados.map(f => (
            <div key={`ct-${f.id}`} className="p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-2xl bg-purple-600 flex items-center justify-center text-white text-xs font-black flex-shrink-0">
                {f.nome.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900 text-sm truncate">{f.nome}</p>
                <p className="text-[11px] text-gray-500 truncate">{f.cidade}{f.cidade && f.estado ? '/' : ''}{f.estado} · {f.territorio_interesse || '—'}</p>
              </div>
              <span className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-black ${etapaBadgeColors[f.etapa]}`}>
                {etapaLabels[f.etapa]}
              </span>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'lista' && <>

      {/* Candidate Cards Grid */}
      <div>
        <h2 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-4">Candidatos</h2>
        {franqueados.length === 0 ? (
          <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-16 text-center text-gray-400">
            <Users size={40} className="mx-auto mb-3 opacity-30" />
            <p className="font-bold">Nenhum candidato cadastrado ainda.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {franqueados.map(f => (
              <div key={f.id} className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-black text-gray-900 truncate">{f.nome}</p>
                    <p className="text-[12px] text-gray-500 font-medium">{f.cidade}{f.cidade && f.estado ? '/' : ''}{f.estado}</p>
                  </div>
                  <span className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-black ${etapaBadgeColors[f.etapa]}`}>
                    {etapaLabels[f.etapa]}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-gray-50 rounded-2xl p-3">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-0.5">Território</span>
                    <p className="text-sm font-black text-gray-900 truncate">{f.territorio_interesse || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-3">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-0.5">Investimento</span>
                    <p className="text-sm font-black text-gray-900">{f.capacidade_investimento || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-3">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-0.5">Status Jurídico</span>
                    <p className="text-sm font-black text-gray-900">{f.status_juridico}</p>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-3">
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-0.5">NPS Inicial</span>
                    <p className="text-sm font-black" style={{ color: f.nps_score >= 80 ? '#125d30' : f.nps_score >= 60 ? '#eab308' : '#ef4444' }}>{f.nps_score}</p>
                  </div>
                </div>

                {f.etapa === 'onboarding' && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Onboarding</span>
                      <span className="text-[11px] font-black text-[#125d30]">{f.onboarding_pct}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#125d30] rounded-full transition-all" style={{ width: `${f.onboarding_pct}%` }} />
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2 mt-auto pt-2 border-t border-gray-100">
                  <button className="flex-1 py-2 text-[11px] font-black text-[#125d30] border border-[#125d30] rounded-2xl hover:bg-[#125d30] hover:text-white transition-all flex items-center justify-center gap-1.5">
                    <Calendar size={12} /> Agendar
                  </button>
                  <button onClick={() => setSelectedFranqueado(f)} className="flex-1 py-2 text-[11px] font-black text-gray-600 border border-gray-200 rounded-2xl hover:bg-gray-50 transition-all flex items-center justify-center gap-1.5">
                    <ChevronRight size={12} /> Análise
                  </button>
                  <button
                    onClick={() => handleAdvance(f)}
                    disabled={f.etapa === 'onboarding'}
                    className="flex-1 py-2 text-[11px] font-black text-white bg-[#fc6c29] rounded-2xl hover:bg-[#e55a1a] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Avançar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Territory Map */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-5 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <Map size={22} className="text-[#125d30]" />
          <h2 className="text-xl font-black text-gray-900">Mapa de Territórios</h2>
        </div>
        <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {territorios.map(t => {
            const cfg = statusConfig[t.status];
            const Icon = cfg.icon;
            return (
              <div key={t.id} className="border border-gray-100 rounded-2xl p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-base font-black text-gray-900">{t.nome}</span>
                  <Icon size={16} className={t.status === 'disponivel' ? 'text-green-600' : t.status === 'negociando' ? 'text-yellow-600' : 'text-gray-400'} />
                </div>
                <span className={`px-2 py-1 rounded-full text-[10px] font-black self-start ${cfg.color}`}>{cfg.label}</span>
                {t.responsavel?.nome && <p className="text-[10px] text-gray-400 font-medium">{t.responsavel.nome}</p>}
              </div>
            );
          })}
        </div>
      </div>

      {/* View Modal */}
      <Modal isOpen={!!selectedFranqueado} onClose={() => setSelectedFranqueado(null)} title="Análise do Candidato">
        {selectedFranqueado && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-purple-600 flex items-center justify-center text-white text-xl font-black shrink-0">
                {selectedFranqueado.nome.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </div>
              <div className="min-w-0">
                <h2 className="text-xl font-black text-gray-900 truncate">{selectedFranqueado.nome}</h2>
                <p className="text-gray-500 text-sm">{selectedFranqueado.cidade}/{selectedFranqueado.estado} · {selectedFranqueado.status_juridico}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Território de Interesse', value: selectedFranqueado.territorio_interesse || '—' },
                { label: 'Capacidade de Investimento', value: selectedFranqueado.capacidade_investimento || '—' },
                { label: 'Status Jurídico', value: selectedFranqueado.status_juridico },
                { label: 'NPS Score', value: `${selectedFranqueado.nps_score}/100` },
                { label: 'Etapa', value: etapaLabels[selectedFranqueado.etapa] },
                { label: 'Como Conheceu', value: selectedFranqueado.como_conheceu || '—' },
              ].map((item, i) => (
                <div key={i} className="bg-gray-50 rounded-2xl p-4">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">{item.label}</span>
                  <p className="text-sm font-bold text-gray-900">{item.value}</p>
                </div>
              ))}
            </div>
            <div className="bg-gray-50 rounded-2xl p-4">
              <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1">Experiência Anterior</span>
              <p className="text-sm text-gray-700">{selectedFranqueado.experiencia_anterior || '—'}</p>
            </div>
            {selectedFranqueado.etapa === 'onboarding' && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Progresso Onboarding</span>
                  <span className="text-sm font-black text-[#125d30]">{selectedFranqueado.onboarding_pct}%</span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#125d30] rounded-full" style={{ width: `${selectedFranqueado.onboarding_pct}%` }} />
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Novo Candidato Modal */}
      <Modal isOpen={novoModal} onClose={() => setNovoModal(false)} title="Novo Candidato a Franqueado">
        <div className="space-y-5">
          {[
            { label: 'Nome / Razão Social', key: 'nome', type: 'text', placeholder: 'Ex: João Silva ou Silva Ltda' },
            { label: 'Cidade', key: 'cidade', type: 'text', placeholder: 'Ex: Campinas' },
            { label: 'Estado (UF)', key: 'estado', type: 'text', placeholder: 'Ex: SP' },
            { label: 'Território de Interesse', key: 'territorio_interesse', type: 'text', placeholder: 'Ex: SP-Interior, PR...' },
          ].map(field => (
            <div key={field.key}>
              <label className={MODAL_LABEL}>{field.label}</label>
              <input
                type={field.type}
                placeholder={field.placeholder}
                value={(form as Record<string, string>)[field.key]}
                onChange={e => setForm(p => ({ ...p, [field.key]: e.target.value }))}
                className={MODAL_INPUT}
              />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={MODAL_LABEL}>Capacidade de Investimento</label>
              <select value={form.capacidade_investimento} onChange={e => setForm(p => ({ ...p, capacidade_investimento: e.target.value }))} className={MODAL_SELECT}>
                {investimentos.map(i => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div>
              <label className={MODAL_LABEL}>Status Jurídico</label>
              <select value={form.status_juridico} onChange={e => setForm(p => ({ ...p, status_juridico: e.target.value }))} className={MODAL_SELECT}>
                <option>PF</option>
                <option>PJ</option>
              </select>
            </div>
          </div>
          <div>
            <label className={MODAL_LABEL}>Experiência Anterior</label>
            <textarea
              placeholder="Descreva a experiência anterior no setor..."
              value={form.experiencia_anterior}
              onChange={e => setForm(p => ({ ...p, experiencia_anterior: e.target.value }))}
              rows={3}
              className={MODAL_TEXTAREA}
            />
          </div>
          <div>
            <label className={MODAL_LABEL}>Como nos conheceu?</label>
            <input
              type="text"
              placeholder="Ex: Indicação, Site, Evento..."
              value={form.como_conheceu}
              onChange={e => setForm(p => ({ ...p, como_conheceu: e.target.value }))}
              className={MODAL_INPUT}
            />
          </div>
          <button onClick={handleCreate} disabled={saving || !form.nome.trim()} className={`w-full ${MODAL_BTN_PRIMARY}`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            Criar Candidato
          </button>
        </div>
      </Modal>

      </>}
    </div>
  );
}
