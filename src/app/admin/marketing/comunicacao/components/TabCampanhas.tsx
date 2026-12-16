'use client';

import React, { useState, useEffect } from 'react';
import {
  Plus,
  Eye,
  ToggleLeft,
  ToggleRight,
  BarChart2,
  Layers,
  MousePointerClick,
  FlaskConical,
  Megaphone,
  Pencil,
  Trash2,
  CalendarDays,
  Users,
  Wallet,
  X,
  Upload,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchCampaignsAction, saveCampaignAction, deleteCampaignAction, toggleCampaignStatusAction } from '@/actions/campaigns';
import { uploadImageAction } from '@/actions/upload';

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────
type CampStatus = 'ativa' | 'pausada' | 'encerrada';
type CampTipo = 'popup' | 'banner' | 'email' | 'push' | 'social';

interface Campaign {
  id: string;
  nome: string;
  tipo: CampTipo;
  publico: string;
  dataInicio: string;
  dataFim: string;
  orcamento: string;
  status: CampStatus;
  imageUrl: string;
  impressoes: number;
  conversoes: number;
  createdAt: string;
}

// ──────────────────────────────────────────────
// Constants / helpers
// ──────────────────────────────────────────────
const TIPO_OPTIONS: CampTipo[] = ['popup', 'banner', 'email', 'push', 'social'];

function fromDb(row: any): Campaign {
  return {
    id: row.id,
    nome: row.nome,
    tipo: row.tipo,
    publico: row.publico || '',
    dataInicio: row.data_inicio || '',
    dataFim: row.data_fim || '',
    orcamento: row.orcamento || '',
    status: row.status,
    imageUrl: row.image_url || '',
    impressoes: row.impressoes || 0,
    conversoes: row.conversoes || 0,
    createdAt: row.created_at,
  };
}

const STATUS_BADGE: Record<CampStatus, string> = {
  ativa:      'bg-green-100 text-green-700',
  pausada:    'bg-yellow-100 text-yellow-700',
  encerrada:  'bg-gray-100 text-gray-500',
};

const TIPO_BADGE: Record<CampTipo, string> = {
  popup:  'bg-purple-100 text-purple-700',
  banner: 'bg-blue-100 text-blue-700',
  email:  'bg-orange-100 text-orange-700',
  push:   'bg-pink-100 text-pink-700',
  social: 'bg-teal-100 text-teal-700',
};

const EMPTY_FORM = {
  nome: '',
  tipo: 'popup' as CampTipo,
  publico: '',
  dataInicio: '',
  dataFim: '',
  orcamento: '',
  imageUrl: '',
};

function conversionRate(impressoes: number, conversoes: number): string {
  if (!impressoes) return '0,0%';
  return ((conversoes / impressoes) * 100).toFixed(1).replace('.', ',') + '%';
}

// ──────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────
export default function TabCampanhas() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [newModal, setNewModal]     = useState(false);
  const [editModal, setEditModal]   = useState(false);
  const [viewModal, setViewModal]   = useState(false);
  const [deleteId, setDeleteId]     = useState<string | null>(null);

  const [selected, setSelected] = useState<Campaign | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // ── Load real campaigns from the database ──────────
  const load = async () => {
    setLoaded(false);
    const res = await fetchCampaignsAction();
    if (res.success) setCampaigns((res.data || []).map(fromDb));
    setLoaded(true);
  };

  useEffect(() => { load(); }, []);

  // ── KPI totals ──────────────────────────────
  const ativas          = campaigns.filter((c) => c.status === 'ativa').length;
  const pausadas        = campaigns.filter((c) => c.status === 'pausada').length;
  const totalImpressoes = campaigns.reduce((s, c) => s + c.impressoes, 0);
  const totalConversoes = campaigns.reduce((s, c) => s + c.conversoes, 0);

  // ── Actions ─────────────────────────────────
  const toggleStatus = async (c: Campaign) => {
    const nextStatus = c.status === 'ativa' ? 'pausada' : c.status === 'pausada' ? 'ativa' : c.status;
    if (nextStatus === c.status) return;
    const res = await toggleCampaignStatusAction(c.id, nextStatus as 'ativa' | 'pausada');
    if (!res.success) {
      alert('Erro ao atualizar status: ' + res.error);
      return;
    }
    load();
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await uploadImageAction({ base64, fileName: file.name, folder: 'campaigns', bucket: 'banners' });
      if (res.success && res.url) {
        setForm((f) => ({ ...f, imageUrl: res.url! }));
      } else {
        alert('Erro ao enviar imagem: ' + (res.error || 'desconhecido'));
      }
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreate = async () => {
    setSaving(true);
    const res = await saveCampaignAction({
      nome: form.nome.trim() || 'Nova Campanha',
      tipo: form.tipo,
      publico: form.publico.trim() || 'Todos',
      data_inicio: form.dataInicio || null,
      data_fim: form.dataFim || null,
      orcamento: form.orcamento.trim(),
      status: 'ativa',
      image_url: form.imageUrl || null,
      impressoes: 0,
      conversoes: 0,
    });
    setSaving(false);
    if (!res.success) {
      alert('Erro ao criar campanha: ' + res.error);
      return;
    }
    setNewModal(false);
    setForm(EMPTY_FORM);
    load();
  };

  const handleEdit = async () => {
    if (!selected) return;
    setSaving(true);
    const res = await saveCampaignAction({
      id: selected.id,
      nome: form.nome.trim() || selected.nome,
      tipo: form.tipo,
      publico: form.publico.trim() || selected.publico,
      data_inicio: form.dataInicio || null,
      data_fim: form.dataFim || null,
      orcamento: form.orcamento.trim(),
      status: selected.status,
      image_url: form.imageUrl || null,
    });
    setSaving(false);
    if (!res.success) {
      alert('Erro ao salvar campanha: ' + res.error);
      return;
    }
    setEditModal(false);
    setSelected(null);
    setForm(EMPTY_FORM);
    load();
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const res = await deleteCampaignAction(deleteId);
    if (!res.success) {
      alert('Erro ao excluir campanha: ' + res.error);
      return;
    }
    setDeleteId(null);
    load();
  };

  const openEdit = (c: Campaign) => {
    setSelected(c);
    setForm({
      nome: c.nome,
      tipo: c.tipo,
      publico: c.publico,
      dataInicio: c.dataInicio,
      dataFim: c.dataFim,
      orcamento: c.orcamento,
      imageUrl: c.imageUrl,
    });
    setEditModal(true);
  };

  const openView = (c: Campaign) => {
    setSelected(c);
    setViewModal(true);
  };

  // ── Form fields shared by create / edit ─────
  const FormFields = () => (
    <div className="space-y-5">
      <div>
        <label className={MODAL_LABEL}>Nome da Campanha *</label>
        <input
          className={MODAL_INPUT}
          placeholder="Ex: Promoção Junho"
          value={form.nome}
          onChange={(e) => setForm({ ...form, nome: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={MODAL_LABEL}>Tipo</label>
          <select
            className={`${MODAL_SELECT} capitalize`}
            value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value as CampTipo })}
          >
            {TIPO_OPTIONS.map((t) => (
              <option key={t} value={t} className="capitalize">{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={MODAL_LABEL}>Público-Alvo</label>
          <input
            className={MODAL_INPUT}
            placeholder="Ex: Novos visitantes"
            value={form.publico}
            onChange={(e) => setForm({ ...form, publico: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={MODAL_LABEL}>Data de Inicio</label>
          <input
            type="date"
            className={MODAL_INPUT}
            value={form.dataInicio}
            onChange={(e) => setForm({ ...form, dataInicio: e.target.value })}
          />
        </div>
        <div>
          <label className={MODAL_LABEL}>Data de Encerramento</label>
          <input
            type="date"
            className={MODAL_INPUT}
            value={form.dataFim}
            onChange={(e) => setForm({ ...form, dataFim: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label className={MODAL_LABEL}>Orcamento</label>
        <input
          className={MODAL_INPUT}
          placeholder="Ex: R$ 1.000,00"
          value={form.orcamento}
          onChange={(e) => setForm({ ...form, orcamento: e.target.value })}
        />
      </div>

      <div>
        <label className={MODAL_LABEL}>
          Imagem {(form.tipo === 'popup' || form.tipo === 'banner') && '*'}
        </label>
        <label className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] cursor-pointer hover:border-gray-400 transition-all w-fit">
          {uploadingImage ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          <span className="text-sm font-bold text-gray-700">{uploadingImage ? 'Enviando...' : 'Enviar imagem'}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploadingImage}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload(f); }}
          />
        </label>
        {(form.tipo === 'popup' || form.tipo === 'banner') && (
          <p className="text-[11px] text-gray-400 mt-1.5">
            Campanhas do tipo Popup/Banner com imagem aparecem automaticamente na rotação de banners do site.
          </p>
        )}
        {form.imageUrl ? (
          <div className="relative mt-2 w-fit">
            <div className="rounded-xl overflow-hidden h-24 w-40 bg-gray-100">
              <img src={form.imageUrl} className="w-full h-full object-cover" alt="preview" />
            </div>
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))}
              className="absolute -top-2 -right-2 w-6 h-6 bg-white border border-gray-200 rounded-full flex items-center justify-center text-gray-500 hover:text-red-500 shadow-sm"
            >
              <X size={12} />
            </button>
          </div>
        ) : (
          <div className="mt-2 h-24 w-40 rounded-xl bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center text-gray-300">
            <ImageIcon size={24} />
          </div>
        )}
      </div>
    </div>
  );

  // ── Render ───────────────────────────────────
  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-6">
        <div>
          <h2 className="text-2xl font-black text-gray-900 leading-tight tracking-tight">Campanhas & Popups</h2>
          <p className="text-gray-500 font-medium mt-1">Gerencie campanhas de marketing, popups e email.</p>
        </div>
        <button
          onClick={() => { setForm(EMPTY_FORM); setNewModal(true); }}
          className="px-5 py-3 bg-green-700 text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-lg shrink-0"
        >
          <Plus size={16} /> Nova Campanha
        </button>
      </div>

      {/* ── KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Campanhas Ativas',   value: String(ativas),                              icon: BarChart2,       color: 'text-green-700 bg-green-50' },
          { label: 'Pausadas',           value: String(pausadas),                             icon: FlaskConical,    color: 'text-yellow-600 bg-yellow-50' },
          { label: 'Total Impressoes',   value: totalImpressoes.toLocaleString('pt-BR'),       icon: Layers,          color: 'text-blue-700 bg-blue-50' },
          { label: 'Taxa de Conversao',  value: conversionRate(totalImpressoes, totalConversoes), icon: MousePointerClick, color: 'text-orange-600 bg-orange-50' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-3 ${kpi.color}`}>
              <kpi.icon size={20} />
            </div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{kpi.label}</p>
            <p className="text-3xl font-black text-gray-900 tracking-tight">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* ── Table ── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-6 border-b border-gray-100 flex items-center justify-between">
          <p className="font-black text-gray-900 text-lg">Todas as Campanhas</p>
          <span className="text-xs text-gray-400 font-medium">{campaigns.length} campanha{campaigns.length !== 1 ? 's' : ''}</span>
        </div>

        {!loaded ? (
          <div className="flex items-center justify-center py-20">
            <svg className="animate-spin h-8 w-8 text-green-700" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          </div>
        ) : campaigns.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mb-4">
              <Megaphone size={28} className="text-green-700" />
            </div>
            <p className="font-black text-gray-900 text-lg mb-1">Nenhuma campanha criada</p>
            <p className="text-gray-400 text-sm max-w-xs">Clique em "Nova Campanha" para comecar a engajar seus usuarios.</p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {campaigns.map((c) => (
              <div key={`card-${c.id}`} className="p-4 space-y-3">
                <div className="flex items-start gap-3">
                  {c.imageUrl ? (
                    <img src={c.imageUrl} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0 bg-gray-100" />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center shrink-0 text-gray-300">
                      <ImageIcon size={16} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900 text-sm truncate">{c.nome}</p>
                    <p className="text-xs text-gray-500 truncate">{c.publico}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-3 py-1 rounded-full text-[11px] font-black capitalize ${TIPO_BADGE[c.tipo]}`}>{c.tipo}</span>
                  <span className={`px-3 py-1 rounded-full text-[11px] font-black ${STATUS_BADGE[c.status]}`}>{c.status}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Período</p>
                    <p className="text-gray-600">
                      {c.dataInicio && c.dataFim
                        ? `${c.dataInicio.split('-').reverse().join('/')} – ${c.dataFim.split('-').reverse().join('/')}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Orçamento</p>
                    <p className="text-gray-700">{c.orcamento || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Impressões</p>
                    <p className="text-gray-700">{c.impressoes.toLocaleString('pt-BR')}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Conversão</p>
                    <p className="font-bold text-gray-900">{conversionRate(c.impressoes, c.conversoes)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => openView(c)}
                    title="Visualizar"
                    className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    onClick={() => openEdit(c)}
                    title="Editar"
                    className="p-2 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-lg transition-colors"
                  >
                    <Pencil size={16} />
                  </button>
                  {c.status !== 'encerrada' && (
                    <button
                      onClick={() => toggleStatus(c)}
                      title={c.status === 'ativa' ? 'Pausar' : 'Ativar'}
                      className="p-2 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg transition-colors"
                    >
                      {c.status === 'ativa'
                        ? <ToggleRight size={18} className="text-green-700" />
                        : <ToggleLeft size={18} />}
                    </button>
                  )}
                  <button
                    onClick={() => setDeleteId(c.id)}
                    title="Excluir"
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Nome', 'Tipo', 'Publico', 'Periodo', 'Orcamento', 'Impressoes', 'Conversao', 'Status', 'Acoes'].map((h) => (
                    <th key={h} className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap max-w-[220px]">
                      <div className="flex items-center gap-3">
                        {c.imageUrl ? (
                          <img src={c.imageUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0 bg-gray-100" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-gray-50 border border-dashed border-gray-200 flex items-center justify-center shrink-0 text-gray-300">
                            <ImageIcon size={14} />
                          </div>
                        )}
                        <span className="font-bold text-gray-900 text-sm truncate">{c.nome}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black capitalize ${TIPO_BADGE[c.tipo]}`}>{c.tipo}</span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap max-w-[140px] truncate">{c.publico}</td>
                    <td className="px-6 py-4 text-xs text-gray-500 whitespace-nowrap">
                      {c.dataInicio && c.dataFim
                        ? `${c.dataInicio.split('-').reverse().join('/')} – ${c.dataFim.split('-').reverse().join('/')}`
                        : '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 whitespace-nowrap">{c.orcamento || '—'}</td>
                    <td className="px-6 py-4 text-sm text-gray-700">{c.impressoes.toLocaleString('pt-BR')}</td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">{conversionRate(c.impressoes, c.conversoes)}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${STATUS_BADGE[c.status]}`}>{c.status}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openView(c)}
                          title="Visualizar"
                          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => openEdit(c)}
                          title="Editar"
                          className="p-1.5 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-lg transition-colors"
                        >
                          <Pencil size={15} />
                        </button>
                        {c.status !== 'encerrada' && (
                          <button
                            onClick={() => toggleStatus(c)}
                            title={c.status === 'ativa' ? 'Pausar' : 'Ativar'}
                            className="p-1.5 text-gray-400 hover:text-yellow-600 hover:bg-yellow-50 rounded-lg transition-colors"
                          >
                            {c.status === 'ativa'
                              ? <ToggleRight size={18} className="text-green-700" />
                              : <ToggleLeft size={18} />}
                          </button>
                        )}
                        <button
                          onClick={() => setDeleteId(c.id)}
                          title="Excluir"
                          className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* ── Nova Campanha Modal ── */}
      <Modal isOpen={newModal} onClose={() => setNewModal(false)} title="Nova Campanha">
        <div className="space-y-6">
          <FormFields />
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setNewModal(false)}
              className={`${MODAL_BTN_SECONDARY} flex-1`}
            >
              Cancelar
            </button>
            <button
              onClick={handleCreate}
              disabled={saving || !form.nome.trim()}
              className={`${MODAL_BTN_PRIMARY} flex-1`}
            >
              {saving ? 'Salvando...' : 'Criar Campanha'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Editar Campanha Modal ── */}
      <Modal isOpen={editModal} onClose={() => setEditModal(false)} title="Editar Campanha">
        <div className="space-y-6">
          <FormFields />
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setEditModal(false)}
              className={`${MODAL_BTN_SECONDARY} flex-1`}
            >
              Cancelar
            </button>
            <button
              onClick={handleEdit}
              disabled={saving || !form.nome.trim()}
              className={`${MODAL_BTN_PRIMARY} flex-1`}
            >
              {saving ? 'Salvando...' : 'Salvar Alteracoes'}
            </button>
          </div>
        </div>
      </Modal>

      {/* ── Visualizar Campanha Modal ── */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={selected?.nome ?? 'Campanha'}>
        {selected && (
          <div className="space-y-6">
            {selected.imageUrl && (
              <div className="rounded-2xl overflow-hidden h-40 bg-gray-100">
                <img src={selected.imageUrl} className="w-full h-full object-cover" alt={selected.nome} />
              </div>
            )}
            {/* Status + tipo */}
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${STATUS_BADGE[selected.status]}`}>{selected.status}</span>
              <span className={`px-3 py-1.5 rounded-full text-[11px] font-black capitalize ${TIPO_BADGE[selected.tipo]}`}>{selected.tipo}</span>
            </div>

            {/* KPI row */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: 'Impressoes', value: selected.impressoes.toLocaleString('pt-BR'), icon: Layers },
                { label: 'Conversoes', value: selected.conversoes.toLocaleString('pt-BR'), icon: MousePointerClick },
                { label: 'Taxa',       value: conversionRate(selected.impressoes, selected.conversoes), icon: BarChart2 },
              ].map((s) => (
                <div key={s.label} className="bg-gray-50 rounded-2xl p-4 text-center">
                  <s.icon size={16} className="mx-auto mb-2 text-gray-400" />
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{s.label}</p>
                  <p className="text-xl font-black text-gray-900">{s.value}</p>
                </div>
              ))}
            </div>

            {/* Details */}
            <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
              {[
                { icon: Users,       label: 'Publico',    value: selected.publico },
                { icon: CalendarDays, label: 'Inicio',    value: selected.dataInicio ? selected.dataInicio.split('-').reverse().join('/') : '—' },
                { icon: CalendarDays, label: 'Termino',   value: selected.dataFim    ? selected.dataFim.split('-').reverse().join('/') : '—' },
                { icon: Wallet,      label: 'Orcamento',  value: selected.orcamento || '—' },
              ].map((d) => (
                <div key={d.label} className="flex items-center gap-3">
                  <d.icon size={15} className="text-gray-400 shrink-0" />
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest w-20 shrink-0">{d.label}</span>
                  <span className="text-sm font-medium text-gray-700">{d.value}</span>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setViewModal(false); openEdit(selected); }}
                className={`${MODAL_BTN_PRIMARY} flex-1`}
              >
                Editar
              </button>
              <button
                onClick={() => setViewModal(false)}
                className={`${MODAL_BTN_SECONDARY} flex-1`}
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Confirmar Exclusao ── */}
      {deleteId && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDeleteId(null)} />
          <div className="bg-white rounded-[32px] shadow-2xl relative z-10 p-8 max-w-sm w-full animate-in zoom-in-95 fade-in duration-200">
            <button onClick={() => setDeleteId(null)} className="absolute top-5 right-5 p-2 hover:bg-gray-100 rounded-xl transition-colors text-gray-400">
              <X size={18} />
            </button>
            <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mb-4">
              <Trash2 size={24} className="text-red-500" />
            </div>
            <h3 className="text-xl font-black text-gray-900 mb-2">Excluir campanha?</h3>
            <p className="text-gray-500 text-sm mb-6">Essa acao nao pode ser desfeita. A campanha sera removida permanentemente.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-3 rounded-[16px] border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all">
                Cancelar
              </button>
              <button onClick={handleDelete} className="flex-1 px-4 py-3 rounded-[16px] bg-red-500 text-white text-sm font-bold hover:bg-red-600 transition-all shadow-lg">
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
