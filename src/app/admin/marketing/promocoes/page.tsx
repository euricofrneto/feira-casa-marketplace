'use client';
import { useState, useEffect, useCallback } from 'react';
import { Plus, ToggleLeft, ToggleRight, Edit2, Trash2, Tag, Percent, TrendingUp, Loader2, AlertCircle } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import {
  fetchAdminCouponsAction,
  saveAdminCouponAction,
  deleteAdminCouponAction,
  toggleAdminCouponActiveAction,
  type AdminCouponPayload,
} from '@/actions/admin_misc';

type DiscountType = 'percent' | 'fixed';

type Coupon = {
  id: string;
  code: string;
  description: string | null;
  discount_type: DiscountType;
  value: number;
  min_purchase: number | null;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  active: boolean;
  created_at: string;
};

const DISCOUNT_TYPE_LABEL: Record<DiscountType, string> = { percent: 'Desconto %', fixed: 'Valor Fixo (R$)' };
const DISCOUNT_TYPE_BADGE: Record<DiscountType, string> = { percent: 'bg-blue-100 text-blue-700', fixed: 'bg-teal-100 text-teal-700' };

const BLANK_FORM: AdminCouponPayload = {
  code: '',
  description: '',
  discount_type: 'percent',
  value: 0,
  min_purchase: null,
  max_uses: null,
  expires_at: null,
};

function fmtDiscount(c: Coupon) {
  return c.discount_type === 'percent' ? `${c.value}%` : `R$ ${Number(c.value).toFixed(2)}`;
}

function isExpired(c: Coupon) {
  return !!c.expires_at && new Date(c.expires_at) < new Date();
}

export default function PromocoesPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AdminCouponPayload>(BLANK_FORM);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await fetchAdminCouponsAction();
    if (res.success) setCoupons(res.data as Coupon[]);
    else setLoadError(res.error || 'Erro ao carregar promoções.');
    setLoading(false);
  }, []);

  useEffect(() => { loadCoupons(); }, [loadCoupons]);

  const openNew = () => { setForm(BLANK_FORM); setSaveError(null); setModalOpen(true); };
  const openEdit = (c: Coupon) => {
    setForm({
      id: c.id,
      code: c.code,
      description: c.description || '',
      discount_type: c.discount_type,
      value: c.value,
      min_purchase: c.min_purchase,
      max_uses: c.max_uses,
      expires_at: c.expires_at ? c.expires_at.slice(0, 10) : null,
    });
    setSaveError(null);
    setModalOpen(true);
  };
  const handleClose = () => { setModalOpen(false); setForm(BLANK_FORM); setSaveError(null); };

  const handleSubmit = async () => {
    setSaving(true);
    setSaveError(null);
    const res = await saveAdminCouponAction(form);
    setSaving(false);
    if (!res.success) { setSaveError(res.error || 'Erro ao salvar cupom.'); return; }
    handleClose();
    loadCoupons();
  };

  const toggleStatus = async (c: Coupon) => {
    setTogglingId(c.id);
    const res = await toggleAdminCouponActiveAction(c.id, c.active);
    setTogglingId(null);
    if (!res.success) { alert(res.error || 'Erro ao alterar status.'); return; }
    setCoupons(prev => prev.map(x => x.id === c.id ? { ...x, active: !x.active } : x));
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir esta promoção? Esta ação não pode ser desfeita.')) return;
    setDeletingId(id);
    const res = await deleteAdminCouponAction(id);
    setDeletingId(null);
    if (!res.success) { alert(res.error || 'Erro ao excluir cupom.'); return; }
    setCoupons(prev => prev.filter(x => x.id !== id));
  };

  const ativas = coupons.filter((c) => c.active && !isExpired(c)).length;
  const usosTotais = coupons.reduce((s, c) => s + (c.uses_count || 0), 0);
  const percentCoupons = coupons.filter((c) => c.discount_type === 'percent');
  const descontoMedio = percentCoupons.length
    ? (percentCoupons.reduce((s, c) => s + Number(c.value), 0) / percentCoupons.length).toFixed(1)
    : '0';

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="text-[32px] sm:text-[36px] lg:text-[40px] font-black text-gray-900 leading-tight tracking-tight">Promoções</h1>
          <p className="text-gray-500 font-medium mt-1">Cupons de desconto globais da plataforma feira.casa.</p>
        </div>
        <button
          onClick={openNew}
          className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-lg shrink-0"
        >
          <Plus size={16} /> Nova Promoção
        </button>
      </div>

      {/* KPIs — só o que dá pra calcular com dado real (uses_count vem do
          checkout em src/actions/purchase.ts; não existe rastreio de "usos
          hoje" nem de receita por cupom, então esses dois KPIs do mock
          antigo foram removidos em vez de inventados). */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: 'Promos Ativas', value: `${ativas}`, icon: Tag, color: 'text-green-700 bg-green-50' },
          { label: 'Usos Totais', value: `${usosTotais}`, icon: TrendingUp, color: 'text-blue-700 bg-blue-50' },
          { label: 'Desconto Médio (%)', value: `${descontoMedio}%`, icon: Percent, color: 'text-orange-700 bg-orange-50' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center mb-3 ${kpi.color}`}>
              <kpi.icon size={20} />
            </div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{kpi.label}</p>
            <p className="text-3xl font-black text-gray-900 tracking-tight">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-6 border-b border-gray-100">
          <p className="font-black text-gray-900 text-lg">Promoções Cadastradas</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400 gap-3">
            <Loader2 size={24} className="animate-spin" /> <span className="font-bold text-sm">Carregando…</span>
          </div>
        ) : loadError ? (
          <div className="flex items-center justify-center py-16 gap-3 text-red-600">
            <AlertCircle size={20} /> <span className="font-bold text-sm">{loadError}</span>
          </div>
        ) : coupons.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-3">
            <Tag size={32} className="opacity-40" />
            <p className="font-bold text-sm">Nenhuma promoção cadastrada ainda.</p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {coupons.map((c) => (
              <div key={c.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-black text-gray-900 text-sm tracking-wider">{c.code}</p>
                    {c.description && <p className="text-sm font-medium text-gray-700 mt-0.5 truncate">{c.description}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => toggleStatus(c)} disabled={togglingId === c.id} className="text-gray-400 hover:text-[#125d30] transition-colors disabled:opacity-50">
                      {togglingId === c.id ? <Loader2 size={18} className="animate-spin" /> : c.active ? <ToggleRight size={22} className="text-[#125d30]" /> : <ToggleLeft size={22} />}
                    </button>
                    <button onClick={() => openEdit(c)} className="text-gray-400 hover:text-blue-600 transition-colors">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => handleDelete(c.id)} disabled={deletingId === c.id} className="text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50">
                      {deletingId === c.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${DISCOUNT_TYPE_BADGE[c.discount_type]}`}>{DISCOUNT_TYPE_LABEL[c.discount_type]}</span>
                  <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${c.active && !isExpired(c) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                    {isExpired(c) ? 'expirado' : c.active ? 'ativa' : 'inativa'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="font-bold text-gray-900">{fmtDiscount(c)}</span>
                  <span className="text-gray-700">{c.uses_count}{c.max_uses ? `/${c.max_uses}` : ''} usos</span>
                  <span className="text-gray-500">{c.expires_at ? `até ${new Date(c.expires_at).toLocaleDateString('pt-BR')}` : 'sem validade'}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Código', 'Nome', 'Tipo', 'Desconto', 'Usos', 'Validade', 'Status', 'Ações'].map((h) => (
                    <th key={h} className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-b border-gray-50 hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 font-black text-gray-900 text-sm tracking-wider">{c.code}</td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-700 whitespace-nowrap">{c.description || '—'}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${DISCOUNT_TYPE_BADGE[c.discount_type]}`}>{DISCOUNT_TYPE_LABEL[c.discount_type]}</span>
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">{fmtDiscount(c)}</td>
                    <td className="px-6 py-4 text-sm text-gray-700">{c.uses_count}{c.max_uses ? `/${c.max_uses}` : ''}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 whitespace-nowrap">{c.expires_at ? new Date(c.expires_at).toLocaleDateString('pt-BR') : 'sem validade'}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${c.active && !isExpired(c) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                        {isExpired(c) ? 'expirado' : c.active ? 'ativa' : 'inativa'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button onClick={() => toggleStatus(c)} disabled={togglingId === c.id} className="text-gray-400 hover:text-[#125d30] transition-colors disabled:opacity-50" title={c.active ? 'Desativar' : 'Ativar'}>
                          {togglingId === c.id ? <Loader2 size={20} className="animate-spin" /> : c.active ? <ToggleRight size={22} className="text-[#125d30]" /> : <ToggleLeft size={22} />}
                        </button>
                        <button onClick={() => openEdit(c)} className="text-gray-400 hover:text-blue-600 transition-colors" title="Editar">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleDelete(c.id)} disabled={deletingId === c.id} className="text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50" title="Excluir">
                          {deletingId === c.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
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

      {/* Modal criar/editar */}
      <Modal isOpen={modalOpen} onClose={handleClose} title={form.id ? 'Editar Promoção' : 'Nova Promoção'}>
        <div className="space-y-5">
          {saveError && (
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-2xl text-sm font-bold text-red-700">
              <AlertCircle size={16} className="shrink-0" /> {saveError}
            </div>
          )}
          <div>
            <label className={MODAL_LABEL}>Nome (opcional)</label>
            <input
              className={MODAL_INPUT}
              placeholder="Ex: Frete Grátis Maio"
              value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label className={MODAL_LABEL}>Código do Cupom</label>
            <input
              className={`${MODAL_INPUT} font-mono uppercase`}
              placeholder="Ex: FRETE10"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              disabled={!!form.id}
            />
            {form.id && <p className="text-[11px] text-gray-400 font-medium mt-1">O código não pode ser alterado após criado.</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={MODAL_LABEL}>Tipo</label>
              <select
                className={MODAL_SELECT}
                value={form.discount_type}
                onChange={(e) => setForm({ ...form, discount_type: e.target.value as DiscountType })}
              >
                {(Object.keys(DISCOUNT_TYPE_LABEL) as DiscountType[]).map((t) => <option key={t} value={t}>{DISCOUNT_TYPE_LABEL[t]}</option>)}
              </select>
            </div>
            <div>
              <label className={MODAL_LABEL}>{form.discount_type === 'percent' ? 'Desconto (%)' : 'Valor (R$)'}</label>
              <input
                type="number"
                className={MODAL_INPUT}
                placeholder={form.discount_type === 'percent' ? 'Ex: 10' : 'Ex: 15.00'}
                value={form.value || ''}
                onChange={(e) => setForm({ ...form, value: parseFloat(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={MODAL_LABEL}>Pedido Mínimo (R$) — opcional</label>
              <input
                type="number"
                className={MODAL_INPUT}
                placeholder="Sem mínimo"
                value={form.min_purchase ?? ''}
                onChange={(e) => setForm({ ...form, min_purchase: e.target.value ? parseFloat(e.target.value) : null })}
              />
            </div>
            <div>
              <label className={MODAL_LABEL}>Limite de Usos — opcional</label>
              <input
                type="number"
                className={MODAL_INPUT}
                placeholder="Ilimitado"
                value={form.max_uses ?? ''}
                onChange={(e) => setForm({ ...form, max_uses: e.target.value ? parseInt(e.target.value) : null })}
              />
            </div>
          </div>
          <div>
            <label className={MODAL_LABEL}>Validade — opcional</label>
            <input
              type="date"
              className={MODAL_INPUT}
              value={form.expires_at || ''}
              onChange={(e) => setForm({ ...form, expires_at: e.target.value || null })}
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={handleClose} className={`${MODAL_BTN_SECONDARY} flex-1`}>
              Cancelar
            </button>
            <button onClick={handleSubmit} disabled={saving} className={`${MODAL_BTN_PRIMARY} flex-1`}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : null}
              {form.id ? 'Salvar Alterações' : 'Criar Promoção'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
