'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp, TrendingDown, AlertTriangle, Lightbulb, Star, MessageSquare,
  ArrowRight, BarChart2, Zap, Search, ChevronUp, Plus, Trash2, X, Loader2, Send,
  Bell,
} from 'lucide-react';
import DisparosSectionPanel from '@/components/admin/DisparosSectionPanel';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchInsightsAction, saveInsightAction, deleteInsightAction, type InsightKind } from '@/actions/crm_insights';

// ─── Tipos ──────────────────────────────────────────────────────────────────

interface Row { id: string; data: Record<string, any>; }

const OPPORTUNITY_ICONS: Record<string, React.ElementType> = { TrendingUp, Search, Zap };

const insightConfig: Record<string, { cor: string; bg: string; icone: React.ElementType }> = {
  oportunidade: { cor: 'text-green-700', bg: 'bg-green-50', icone: Lightbulb },
  alerta: { cor: 'text-red-600', bg: 'bg-red-50', icone: AlertTriangle },
  tendencia: { cor: 'text-blue-700', bg: 'bg-blue-50', icone: BarChart2 },
};

// ─── Especificação de campos por tipo (usada pelo modal genérico "Adicionar") ──

type FieldSpec = { key: string; label: string; type: 'text' | 'number' | 'select' | 'textarea'; options?: string[]; default?: any };

const FIELD_SPECS: Record<InsightKind, FieldSpec[]> = {
  nps: [
    { key: 'label', label: 'Segmento (ex: Feirantes)', type: 'text', default: '' },
    { key: 'score', label: 'Score NPS (0-100)', type: 'number', default: 0 },
    { key: 'promotores', label: 'Promotores (%)', type: 'number', default: 0 },
    { key: 'neutros', label: 'Neutros (%)', type: 'number', default: 0 },
    { key: 'detratores', label: 'Detratores (%)', type: 'number', default: 0 },
    { key: 'cor', label: 'Cor (hex)', type: 'text', default: '#125d30' },
  ],
  churn: [
    { key: 'nome', label: 'Nome do Feirante', type: 'text', default: '' },
    { key: 'cidade', label: 'Cidade', type: 'text', default: '' },
    { key: 'diasSemPedido', label: 'Dias sem pedido', type: 'number', default: 0 },
    { key: 'tendencia', label: 'Tendência', type: 'select', options: ['queda_forte', 'queda', 'estavel'], default: 'queda' },
    { key: 'risco', label: 'Risco', type: 'select', options: ['alto', 'medio'], default: 'alto' },
  ],
  opportunity: [
    { key: 'titulo', label: 'Título', type: 'text', default: '' },
    { key: 'descricao', label: 'Descrição curta', type: 'text', default: '' },
    { key: 'detalhe', label: 'Detalhe', type: 'textarea', default: '' },
    { key: 'potencial', label: 'Potencial (ex: R$42k/mês)', type: 'text', default: '' },
    { key: 'icone', label: 'Ícone', type: 'select', options: ['TrendingUp', 'Search', 'Zap'], default: 'TrendingUp' },
    { key: 'cor', label: 'Cor (hex)', type: 'text', default: '#125d30' },
  ],
  feature_request: [
    { key: 'feature', label: 'Funcionalidade', type: 'text', default: '' },
    { key: 'votos', label: 'Votos', type: 'number', default: 0 },
    { key: 'maxVotos', label: 'Máximo de votos (referência)', type: 'number', default: 100 },
  ],
  insight: [
    { key: 'texto', label: 'Texto do insight', type: 'textarea', default: '' },
    { key: 'data', label: 'Data (ex: Hoje, 08/05)', type: 'text', default: 'Hoje' },
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['oportunidade', 'alerta', 'tendencia'], default: 'oportunidade' },
  ],
};

function AddInsightModal({ kind, title, isOpen, onClose, onSaved }: { kind: InsightKind; title: string; isOpen: boolean; onClose: () => void; onSaved: () => void }) {
  const specs = FIELD_SPECS[kind];
  const [form, setForm] = useState<Record<string, any>>(() => Object.fromEntries(specs.map(s => [s.key, s.default])));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setForm(Object.fromEntries(specs.map(s => [s.key, s.default])));
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    setSaving(true);
    const payload: Record<string, any> = {};
    for (const s of specs) {
      payload[s.key] = s.type === 'number' ? Number(form[s.key]) || 0 : form[s.key];
    }
    const res = await saveInsightAction(kind, payload);
    setSaving(false);
    if (!res.success) {
      alert('Erro ao salvar: ' + res.error);
      return;
    }
    onSaved();
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md" footer={
      <>
        <button onClick={onClose} className={MODAL_BTN_SECONDARY}>Cancelar</button>
        <button onClick={handleSave} disabled={saving} className={`${MODAL_BTN_PRIMARY} disabled:opacity-60`}>
          {saving ? 'Salvando...' : 'Adicionar'}
        </button>
      </>
    }>
      <div className="space-y-4">
        {specs.map(s => (
          <div key={s.key}>
            <label className={MODAL_LABEL}>{s.label}</label>
            {s.type === 'select' ? (
              <select className={MODAL_SELECT} value={form[s.key]} onChange={e => setForm(f => ({ ...f, [s.key]: e.target.value }))}>
                {s.options!.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : s.type === 'textarea' ? (
              <textarea className={MODAL_TEXTAREA} rows={3} value={form[s.key]} onChange={e => setForm(f => ({ ...f, [s.key]: e.target.value }))} />
            ) : (
              <input
                type={s.type === 'number' ? 'number' : 'text'}
                className={MODAL_INPUT}
                value={form[s.key]}
                onChange={e => setForm(f => ({ ...f, [s.key]: e.target.value }))}
              />
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}

function NPSArc({ score, cor }: { score: number; cor: string }) {
  const radius = 40;
  const cx = 60;
  const cy = 60;
  const circumference = Math.PI * radius;
  const filled = (score / 100) * circumference;

  return (
    <svg width="120" height="70" viewBox="0 0 120 70">
      <path d={`M 20 60 A ${radius} ${radius} 0 0 1 100 60`} fill="none" stroke="#f3f4f6" strokeWidth="8" strokeLinecap="round" />
      <circle
        cx={cx} cy={cy} r={radius} fill="none" stroke={cor} strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference * 2 - filled}`}
        strokeDashoffset={circumference}
        transform={`rotate(180 ${cx} ${cy})`}
      />
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="18" fontWeight="900" fill="#111827">{score}</text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="8" fontWeight="700" fill="#9ca3af">NPS</text>
    </svg>
  );
}

function SectionHeader({ title, onAdd }: { title: string; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{title}</h2>
      <button onClick={onAdd} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-black text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all">
        <Plus size={12} /> Adicionar
      </button>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="col-span-full bg-gray-50/50 border border-gray-100 border-dashed rounded-[24px] py-10 text-center">
      <p className="text-sm font-bold text-gray-400">{text}</p>
    </div>
  );
}

export default function InsidersPage() {
  const [activeInsight, setActiveInsight] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [nps, setNps] = useState<Row[]>([]);
  const [churn, setChurn] = useState<Row[]>([]);
  const [opportunities, setOpportunities] = useState<Row[]>([]);
  const [features, setFeatures] = useState<Row[]>([]);
  const [insights, setInsights] = useState<Row[]>([]);
  const [addModal, setAddModal] = useState<InsightKind | null>(null);
  const [activeTab, setActiveTab] = useState<'kanban' | 'lista' | 'followups' | 'disparos' | 'contatos'>('lista');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [n, c, o, f, i] = await Promise.all([
      fetchInsightsAction('nps'),
      fetchInsightsAction('churn'),
      fetchInsightsAction('opportunity'),
      fetchInsightsAction('feature_request'),
      fetchInsightsAction('insight'),
    ]);
    if (n.success) setNps(n.data as any);
    if (c.success) setChurn(c.data as any);
    if (o.success) setOpportunities(o.data as any);
    if (f.success) setFeatures(f.data as any);
    if (i.success) setInsights(i.data as any);
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleDelete = async (id: string) => {
    if (!confirm('Remover este item?')) return;
    const res = await deleteInsightAction(id);
    if (!res.success) {
      alert('Erro ao remover: ' + res.error);
      return;
    }
    loadAll();
  };

  const maxVotosGlobal = Math.max(1, ...features.map(f => f.data.maxVotos || 0));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-green-700" />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div>
        <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Insiders & Insights</h1>
        <p className="text-gray-500 font-medium mt-1">Inteligência de negócio — NPS, churn, oportunidades e tendências. Alimentado manualmente pelo time de CRM.</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-2xl w-fit">
        {([
          { id: 'kanban',    label: 'Kanban',    icon: BarChart2 },
          { id: 'lista',     label: 'Lista',     icon: Zap },
          { id: 'followups', label: 'Follow-ups', icon: Star },
          { id: 'disparos',  label: 'Disparos',  icon: Send },
          { id: 'contatos',  label: 'Contatos',  icon: MessageSquare },
        ] as const).map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === t.id ? 'bg-white text-[#125d30] shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {/* Follow-ups placeholder */}
      {activeTab === 'followups' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <Star size={48} className="text-gray-200" />
          <p className="text-gray-400 font-bold text-lg">Nenhum follow-up agendado</p>
          <p className="text-gray-400 text-sm text-center max-w-xs">Os follow-ups agendados para insiders aparecerão aqui.</p>
        </div>
      )}

      {activeTab === 'disparos' && (
        <DisparosSectionPanel
          section="insiders"
          title="Disparos para Insiders"
          segments={['Todos os Insiders', 'Insiders VIP', 'Insiders — Convite Exclusivo']}
        />
      )}

      {/* Contatos placeholder */}
      {activeTab === 'contatos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <MessageSquare size={48} className="text-gray-200" />
          <p className="text-gray-400 font-bold text-lg">Contatos — Insiders</p>
          <p className="text-gray-400 text-sm text-center max-w-xs">A lista de contatos insiders será exibida aqui.</p>
        </div>
      )}

      {/* Kanban — same analytics, card view */}
      {(activeTab === 'kanban' || activeTab === 'lista') && <>

      {/* NPS Section */}
      <div>
        <SectionHeader title="NPS por Segmento" onAdd={() => setAddModal('nps')} />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {nps.length === 0 && <EmptyState text="Nenhum NPS registrado ainda." />}
          {nps.map((row) => {
            const seg = row.data;
            return (
              <div key={row.id} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm flex flex-col items-center relative group">
                <button onClick={() => handleDelete(row.id)} className="absolute top-3 right-3 p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all">
                  <Trash2 size={13} />
                </button>
                <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3">{seg.label}</span>
                <NPSArc score={seg.score} cor={seg.cor} />
                <div className="mt-4 w-full space-y-2">
                  {[
                    { label: 'Promotores', pct: seg.promotores, color: '#125d30' },
                    { label: 'Neutros', pct: seg.neutros, color: '#eab308' },
                    { label: 'Detratores', pct: seg.detratores, color: '#ef4444' },
                  ].map(bar => (
                    <div key={bar.label}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{bar.label}</span>
                        <span className="text-[10px] font-black text-gray-700">{bar.pct}%</span>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${bar.pct}%`, backgroundColor: bar.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Churn Risk */}
      <div>
        <SectionHeader title="Risco de Churn — Feirantes em Alerta" onAdd={() => setAddModal('churn')} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {churn.length === 0 && <EmptyState text="Nenhum feirante em risco registrado." />}
          {churn.map((row) => {
            const c = row.data;
            return (
              <div key={row.id} className={`bg-white rounded-[24px] border shadow-sm p-6 relative group ${c.risco === 'alto' ? 'border-red-200' : 'border-yellow-200'}`}>
                <button onClick={() => handleDelete(row.id)} className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all">
                  <Trash2 size={13} />
                </button>
                <div className="flex items-start justify-between mb-4 pr-6">
                  <div>
                    <p className="text-sm font-black text-gray-900">{c.nome}</p>
                    <p className="text-[11px] text-gray-400 font-medium mt-0.5">{c.cidade}</p>
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-[11px] font-black shrink-0 ${c.risco === 'alto' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {c.risco === 'alto' ? 'Alto' : 'Médio'}
                  </span>
                </div>
                <div className="flex items-center gap-2 mb-4">
                  <TrendingDown size={16} className={c.risco === 'alto' ? 'text-red-500' : 'text-yellow-500'} />
                  <p className="text-[11px] text-gray-600 font-medium">
                    <span className="font-black">{c.diasSemPedido} dias</span> sem pedido
                  </p>
                </div>
                <button className="w-full py-3 border border-[#125d30] text-[#125d30] rounded-2xl font-black text-[11px] hover:bg-[#125d30] hover:text-white transition-all flex items-center justify-center gap-2">
                  <MessageSquare size={13} /> Acionar CRM
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Growth Opportunities */}
      <div>
        <SectionHeader title="Oportunidades de Crescimento" onAdd={() => setAddModal('opportunity')} />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {opportunities.length === 0 && <EmptyState text="Nenhuma oportunidade registrada." />}
          {opportunities.map((row) => {
            const op = row.data;
            const Icon = OPPORTUNITY_ICONS[op.icone] || TrendingUp;
            return (
              <div key={row.id} className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7 flex flex-col gap-4 relative group">
                <button onClick={() => handleDelete(row.id)} className="absolute top-5 right-5 p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all">
                  <Trash2 size={13} />
                </button>
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${op.cor}15` }}>
                  <Icon size={22} style={{ color: op.cor }} />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900 leading-tight">{op.titulo}</h3>
                  <p className="text-sm text-gray-500 font-medium mt-1">{op.descricao}</p>
                </div>
                <p className="text-[12px] text-gray-600 bg-gray-50 rounded-2xl px-4 py-3 leading-relaxed">{op.detalhe}</p>
                <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-100">
                  <div>
                    <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Potencial</span>
                    <span className="text-sm font-black" style={{ color: op.cor }}>{op.potencial}</span>
                  </div>
                  <button className="px-4 py-2 rounded-2xl text-[11px] font-black text-white flex items-center gap-1.5 hover:opacity-90 transition-all" style={{ backgroundColor: op.cor }}>
                    Explorar <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Feature Requests */}
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Star size={20} className="text-[#fc6c29]" />
              <h2 className="text-base font-black text-gray-900">Funcionalidades Mais Pedidas</h2>
            </div>
            <button onClick={() => setAddModal('feature_request')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-black text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all">
              <Plus size={12} /> Adicionar
            </button>
          </div>
          <div className="space-y-5">
            {features.length === 0 && <p className="text-sm font-bold text-gray-400 text-center py-6">Nenhuma funcionalidade registrada.</p>}
            {features.map((row, i) => {
              const fr = row.data;
              const pct = Math.round((fr.votos / (fr.maxVotos || maxVotosGlobal)) * 100);
              return (
                <div key={row.id} className="group relative">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black text-gray-400 w-4">#{i + 1}</span>
                      <span className="text-sm font-black text-gray-900">{fr.feature}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ChevronUp size={13} className="text-[#fc6c29]" />
                      <span className="text-sm font-black text-gray-700">{fr.votos}</span>
                      <button onClick={() => handleDelete(row.id)} className="p-1 rounded text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"><Trash2 size={12} /></button>
                    </div>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: i === 0 ? '#fc6c29' : i === 1 ? '#125d30' : '#9ca3af' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Insights Feed */}
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Lightbulb size={20} className="text-[#125d30]" />
              <h2 className="text-base font-black text-gray-900">Insights Recentes</h2>
            </div>
            <button onClick={() => setAddModal('insight')} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-black text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all">
              <Plus size={12} /> Adicionar
            </button>
          </div>
          <div className="space-y-3">
            {insights.length === 0 && <p className="text-sm font-bold text-gray-400 text-center py-6">Nenhum insight registrado.</p>}
            {insights.map((row, i) => {
              const ins = row.data;
              const cfg = insightConfig[ins.tipo] || insightConfig.oportunidade;
              const Icon = cfg.icone;
              return (
                <div
                  key={row.id}
                  className={`rounded-2xl p-4 ${cfg.bg} cursor-pointer transition-all hover:shadow-sm relative group ${activeInsight === i ? 'ring-2 ring-offset-1 ring-gray-200' : ''}`}
                  onClick={() => setActiveInsight(activeInsight === i ? null : i)}
                >
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(row.id); }}
                    className="absolute top-3 right-3 p-1 rounded text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <Trash2 size={12} />
                  </button>
                  <div className="flex items-start gap-3">
                    <Icon size={16} className={`${cfg.cor} flex-shrink-0 mt-0.5`} />
                    <div className="flex-1">
                      <p className={`text-sm font-bold ${cfg.cor} leading-snug pr-4`}>{ins.texto}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{ins.data}</span>
                        <button className={`text-[10px] font-black ${cfg.cor} flex items-center gap-1 hover:underline`}>
                          Ver ação <ArrowRight size={10} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      </>}

      {addModal && (
        <AddInsightModal
          kind={addModal}
          title={
            addModal === 'nps' ? 'Novo NPS por Segmento' :
            addModal === 'churn' ? 'Novo Feirante em Risco de Churn' :
            addModal === 'opportunity' ? 'Nova Oportunidade de Crescimento' :
            addModal === 'feature_request' ? 'Nova Funcionalidade Pedida' :
            'Novo Insight'
          }
          isOpen={!!addModal}
          onClose={() => setAddModal(null)}
          onSaved={loadAll}
        />
      )}
    </div>
  );
}
