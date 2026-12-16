'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase, getTableName } from '@/lib/supabase';
import { fetchDivulgationDashboardAction, updateDivulgationProductAction, saveCouponAction, toggleCouponActiveAction, deleteCouponAction } from '@/actions/feirante_pages';
import {
  Star, Tag, Percent, Zap, Gift, Plus, X, Check, Loader2,
  Package, Calendar, Copy, Trash2, Edit2, Bell, ArrowRight,
} from 'lucide-react';

type Tab = 'destaques' | 'promocao' | 'ofertas' | 'cupons';

interface Product {
  id: string;
  title: string;
  image_url: string | null;
  price: number;
  unit: string | null;
  is_featured: boolean;
  is_on_promotion: boolean;
  promotion_price: number | null;
  promotion_label: string | null;
  promotion_start_date: string | null;
  promotion_end_date: string | null;
}

interface Coupon {
  id: string;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order: number | null;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  is_active: boolean;
}

const TABS: { id: Tab; label: string; icon: React.ReactNode; color: string }[] = [
  { id: 'destaques', label: 'Em Destaque', icon: <Star size={16} />, color: 'amber' },
  { id: 'promocao', label: 'Promoção da Semana', icon: <Tag size={16} />, color: 'orange' },
  { id: 'ofertas', label: 'Ofertas Especiais', icon: <Zap size={16} />, color: 'blue' },
  { id: 'cupons', label: 'Cupons de Desconto', icon: <Gift size={16} />, color: 'green' },
];

const FIELD = 'w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none font-bold text-sm focus:border-[#fc6c29]/50 transition-colors';
const LABEL = 'text-[11px] font-black uppercase tracking-widest text-gray-400 block mb-1.5';

export default function DivulgacaoProdutosPage() {
  const [activeTab, setActiveTab] = useState<Tab>('destaques');
  const [products, setProducts] = useState<Product[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit product promo inline
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [promoPrice, setPromoPrice] = useState('');
  const [promoLabel, setPromoLabel] = useState('');
  const [promoStart, setPromoStart] = useState('');
  const [promoEnd, setPromoEnd] = useState('');

  // Coupon form
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [cpCode, setCpCode] = useState('');
  const [cpType, setCpType] = useState<'percent' | 'fixed'>('percent');
  const [cpValue, setCpValue] = useState('');
  const [cpMin, setCpMin] = useState('');
  const [cpMaxUses, setCpMaxUses] = useState('');
  const [cpExpiry, setCpExpiry] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const uid = localStorage.getItem('user_id');
    if (!uid) { setLoading(false); return; }

    const res = await fetchDivulgationDashboardAction();
    if (res.success) {
      setProducts(res.products as Product[]);
      setCoupons(res.coupons as Coupon[]);
    }

    setLoading(false);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setPromoPrice(p.promotion_price ? String(p.promotion_price) : '');
    setPromoLabel(p.promotion_label || activeTab === 'promocao' ? 'Promoção da Semana' : activeTab === 'ofertas' ? 'Oferta Especial' : '');
    setPromoStart(p.promotion_start_date?.slice(0, 10) || '');
    setPromoEnd(p.promotion_end_date?.slice(0, 10) || '');
  };

  const toggleFlag = async (p: Product, field: 'is_featured' | 'is_on_promotion') => {
    const newVal = !p[field];
    try {
      const res = await updateDivulgationProductAction(p.id, { [field]: newVal });
      if (!res.success) throw new Error(res.error);
      setProducts(prev => prev.map(x => x.id === p.id ? { ...x, [field]: newVal } : x));
    } catch (error: any) {
      alert(error.message || 'Erro ao atualizar produto.');
    }
  };

  const saveProductPromo = async () => {
    if (!editingProduct) return;
    setSaving(true);
    try {
      const updates: any = {
        promotion_price: promoPrice ? parseFloat(promoPrice.replace(',', '.')) : null,
        promotion_label: promoLabel || null,
        promotion_start_date: promoStart || null,
        promotion_end_date: promoEnd || null,
        is_on_promotion: activeTab === 'promocao' || activeTab === 'ofertas',
      };
      const res = await updateDivulgationProductAction(editingProduct.id, updates);
      if (!res.success) throw new Error(res.error);
      setProducts(prev => prev.map(x => x.id === editingProduct.id ? { ...x, ...updates } : x));
      setEditingProduct(null);
    } catch (error: any) {
      alert(error.message || 'Erro ao salvar promoção.');
    } finally {
      setSaving(false);
    }
  };

  const generateCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const code = Array.from({ length: 8 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setCpCode(code);
  };

  const saveCoupon = async () => {
    const uid = localStorage.getItem('user_id');
    if (!cpCode || !cpValue || !uid) return;
    setSavingCoupon(true);
    try {
      const payload = {
        producer_id: uid,
        code: cpCode.toUpperCase(),
        discount_type: cpType,
        discount_value: parseFloat(cpValue),
        min_order: cpMin ? parseFloat(cpMin) : null,
        max_uses: cpMaxUses ? parseInt(cpMaxUses) : null,
        expires_at: cpExpiry || null,
        is_active: true,
        uses_count: 0,
      };
      const res = await saveCouponAction(payload);
      if (!res.success) throw new Error(res.error);
      
      // Reload coupons
      const resDash = await fetchDivulgationDashboardAction();
      if (resDash.success) setCoupons(resDash.coupons as Coupon[]);
      
      setCpCode(''); setCpValue(''); setCpMin(''); setCpMaxUses(''); setCpExpiry('');
      setShowCouponForm(false);
    } catch (error: any) { 
      alert(error.message || 'Erro ao criar cupom');
    }
    setSavingCoupon(false);
  };

  const deleteCoupon = async (id: string) => {
    const res = await deleteCouponAction(id);
    if (!res.success) {
      alert(res.error || 'Erro ao remover cupom');
      return;
    }
    setCoupons(prev => prev.filter(c => c.id !== id));
  };

  const toggleCoupon = async (c: Coupon) => {
    const res = await toggleCouponActiveAction(c.id, c.is_active);
    if (!res.success) {
      alert(res.error || 'Erro ao atualizar cupom');
      return;
    }
    setCoupons(prev => prev.map(x => x.id === c.id ? { ...x, is_active: !c.is_active } : x));
  };

  const featuredProducts = products.filter(p => p.is_featured);
  const promoProducts = products.filter(p => p.is_on_promotion && p.promotion_label?.toLowerCase().includes('semana'));
  const offersProducts = products.filter(p => p.is_on_promotion && !p.promotion_label?.toLowerCase().includes('semana'));
  const allPromoProducts = products.filter(p => p.is_on_promotion);

  const discountPct = (orig: number, promo: number) =>
    orig > 0 && promo > 0 ? Math.round((1 - promo / orig) * 100) : 0;

  if (loading) return (
    <div className="flex items-center justify-center h-64"><Loader2 size={32} className="animate-spin text-[#fc6c29]" /></div>
  );

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div>
        <h1 className="text-3xl font-black text-gray-900">Divulgação de Produto</h1>
        <p className="text-gray-500 font-medium mt-1">Gerencie destaques, promoções e cupons dos seus produtos</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold transition-all ${activeTab === tab.id
              ? tab.id === 'destaques' ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
              : tab.id === 'promocao' ? 'bg-[#fc6c29] text-white shadow-lg shadow-orange-500/30'
              : tab.id === 'ofertas' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
              : 'bg-green-700 text-white shadow-lg shadow-green-700/30'
              : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'
            }`}>
            {tab.icon} {tab.label}
            {tab.id === 'destaques' && featuredProducts.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${activeTab === tab.id ? 'bg-white/20' : 'bg-amber-100 text-amber-700'}`}>{featuredProducts.length}</span>
            )}
            {tab.id === 'cupons' && coupons.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${activeTab === tab.id ? 'bg-white/20' : 'bg-green-100 text-green-700'}`}>{coupons.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Em Destaque ── */}
      {activeTab === 'destaques' && (
        <div className="space-y-6">
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 flex items-start gap-3">
            <Star size={16} className="text-amber-500 mt-0.5 shrink-0" fill="currentColor" />
            <p className="text-sm font-medium text-amber-800">Produtos em destaque aparecem nas seções <strong>Destaques da Semana</strong> e <strong>Feirantes em Destaque</strong> na página inicial do site.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map(p => (
              <div key={p.id} className={`bg-white rounded-2xl border-2 transition-all p-4 ${p.is_featured ? 'border-amber-400 shadow-lg shadow-amber-100' : 'border-gray-100 hover:border-gray-200'}`}>
                <div className="flex gap-3 mb-3">
                  {p.image_url ? <img src={p.image_url} alt="" className="w-14 h-14 rounded-xl object-cover" /> : <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center"><Package size={20} className="text-gray-400" /></div>}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900 text-sm truncate">{p.title}</p>
                    <p className="text-xs text-green-700 font-bold">R$ {Number(p.price).toFixed(2)}{p.unit ? ` / ${p.unit}` : ''}</p>
                  </div>
                </div>
                <button onClick={() => toggleFlag(p, 'is_featured')}
                  className={`w-full py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${p.is_featured ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-gray-100 text-gray-600 hover:bg-amber-50 hover:text-amber-600'}`}>
                  <Star size={14} fill={p.is_featured ? 'white' : 'none'} />
                  {p.is_featured ? 'Em Destaque ✓' : 'Colocar em Destaque'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Promoção da Semana ── */}
      {activeTab === 'promocao' && (
        <div className="space-y-6">
          <div className="bg-orange-50 border border-orange-200 rounded-2xl px-5 py-4 flex items-start gap-3">
            <Tag size={16} className="text-[#fc6c29] mt-0.5 shrink-0" />
            <p className="text-sm font-medium text-orange-800">Produtos marcados como <strong>Promoção da Semana</strong> aparecem na seção <strong>🔥 Promoção da Semana</strong> da página inicial com destaque especial.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map(p => {
              const pct = p.promotion_price ? discountPct(p.price, p.promotion_price) : 0;
              const active = p.is_on_promotion && p.promotion_label?.toLowerCase().includes('semana');
              return (
                <div key={p.id} className={`bg-white rounded-2xl border-2 transition-all p-4 ${active ? 'border-[#fc6c29] shadow-lg shadow-orange-100' : 'border-gray-100 hover:border-gray-200'}`}>
                  <div className="flex gap-3 mb-3">
                    {p.image_url ? <img src={p.image_url} alt="" className="w-14 h-14 rounded-xl object-cover" /> : <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center"><Package size={20} className="text-gray-400" /></div>}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{p.title}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-xs text-green-700 font-bold">R$ {Number(p.price).toFixed(2)}</p>
                        {p.promotion_price && <p className="text-xs text-[#fc6c29] font-black">→ R$ {Number(p.promotion_price).toFixed(2)}</p>}
                        {pct > 0 && <span className="text-[10px] bg-[#fc6c29] text-white px-1.5 py-0.5 rounded-full font-black">-{pct}%</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { openEdit(p); setPromoLabel('Promoção da Semana'); }}
                      className="flex-1 py-2.5 rounded-xl font-bold text-sm bg-gray-100 text-gray-600 hover:bg-orange-50 hover:text-[#fc6c29] transition-all flex items-center justify-center gap-1.5">
                      <Percent size={13} /> Configurar
                    </button>
                    {active && (
                      <button onClick={() => toggleFlag(p, 'is_on_promotion')}
                        className="px-3 py-2.5 rounded-xl bg-[#fc6c29] text-white hover:bg-orange-600 transition-all text-xs font-bold">✓ Ativo</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Ofertas Especiais ── */}
      {activeTab === 'ofertas' && (
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl px-5 py-4 flex items-start gap-3">
            <Zap size={16} className="text-blue-600 mt-0.5 shrink-0" />
            <p className="text-sm font-medium text-blue-800">Produtos em <strong>Ofertas Especiais</strong> aparecem na seção de mesmo nome na página inicial. Use para liquidações, kits e bundles.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map(p => {
              const pct = p.promotion_price ? discountPct(p.price, p.promotion_price) : 0;
              const active = p.is_on_promotion && !p.promotion_label?.toLowerCase().includes('semana');
              return (
                <div key={p.id} className={`bg-white rounded-2xl border-2 transition-all p-4 ${active ? 'border-blue-500 shadow-lg shadow-blue-100' : 'border-gray-100 hover:border-gray-200'}`}>
                  <div className="flex gap-3 mb-3">
                    {p.image_url ? <img src={p.image_url} alt="" className="w-14 h-14 rounded-xl object-cover" /> : <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center"><Package size={20} className="text-gray-400" /></div>}
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{p.title}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-xs text-green-700 font-bold">R$ {Number(p.price).toFixed(2)}</p>
                        {p.promotion_price && <p className="text-xs text-blue-600 font-black">→ R$ {Number(p.promotion_price).toFixed(2)}</p>}
                        {pct > 0 && <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded-full font-black">-{pct}%</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => { openEdit(p); setPromoLabel('Oferta Especial'); }}
                      className="flex-1 py-2.5 rounded-xl font-bold text-sm bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center gap-1.5">
                      <Percent size={13} /> Configurar
                    </button>
                    {active && (
                      <button onClick={() => toggleFlag(p, 'is_on_promotion')}
                        className="px-3 py-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-all text-xs font-bold">✓ Ativo</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Cupons ── */}
      {activeTab === 'cupons' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-4 flex items-start gap-3 flex-1 mr-4">
              <Gift size={16} className="text-green-700 mt-0.5 shrink-0" />
              <p className="text-sm font-medium text-green-800">Crie cupons de desconto para seus clientes. Compartilhe o código para que usem no checkout.</p>
            </div>
            <button onClick={() => setShowCouponForm(true)}
              className="flex items-center gap-2 px-5 py-3 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all whitespace-nowrap">
              <Plus size={16} /> Criar Cupom
            </button>
          </div>

          {/* Coupon form */}
          {showCouponForm && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm animate-in slide-in-from-top-2 duration-200">
              <div className="flex justify-between items-center mb-5">
                <h3 className="font-black text-gray-900">Novo Cupom</h3>
                <button onClick={() => setShowCouponForm(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={LABEL}>Código do Cupom</label>
                  <div className="flex gap-2">
                    <input type="text" value={cpCode} onChange={e => setCpCode(e.target.value.toUpperCase())} placeholder="Ex: FEIRA10" className={`${FIELD} flex-1 uppercase`} maxLength={12} />
                    <button onClick={generateCode} className="px-3 py-2 bg-gray-100 rounded-xl text-gray-600 hover:bg-gray-200 transition-colors text-xs font-bold whitespace-nowrap">Gerar</button>
                  </div>
                </div>
                <div>
                  <label className={LABEL}>Tipo de Desconto</label>
                  <div className="flex gap-2">
                    <button onClick={() => setCpType('percent')} className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${cpType === 'percent' ? 'bg-green-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>% Percentual</button>
                    <button onClick={() => setCpType('fixed')} className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${cpType === 'fixed' ? 'bg-green-700 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>R$ Valor Fixo</button>
                  </div>
                </div>
                <div>
                  <label className={LABEL}>{cpType === 'percent' ? 'Desconto (%)' : 'Valor do Desconto (R$)'}</label>
                  <input type="number" value={cpValue} onChange={e => setCpValue(e.target.value)} placeholder={cpType === 'percent' ? 'Ex: 10' : 'Ex: 5.00'} className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Pedido Mínimo (R$) — Opcional</label>
                  <input type="number" value={cpMin} onChange={e => setCpMin(e.target.value)} placeholder="Ex: 50.00" className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Limite de Usos — Opcional</label>
                  <input type="number" value={cpMaxUses} onChange={e => setCpMaxUses(e.target.value)} placeholder="Ex: 100" className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Validade — Opcional</label>
                  <input type="date" value={cpExpiry} onChange={e => setCpExpiry(e.target.value)} className={FIELD} />
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-5">
                <button onClick={() => setShowCouponForm(false)} className="px-5 py-3 bg-gray-100 text-gray-700 rounded-2xl font-bold hover:bg-gray-200 transition-colors">Cancelar</button>
                <button onClick={saveCoupon} disabled={savingCoupon || !cpCode || !cpValue}
                  className="px-6 py-3 bg-green-700 text-white rounded-2xl font-bold hover:bg-green-800 transition-colors disabled:opacity-50 flex items-center gap-2">
                  {savingCoupon ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  Criar Cupom
                </button>
              </div>
            </div>
          )}

          {/* Coupons list */}
          <div className="space-y-3">
            {coupons.length === 0 ? (
              <div className="text-center py-16 text-gray-400 bg-white rounded-2xl border border-dashed border-gray-200">
                <Gift size={40} className="mx-auto mb-3 opacity-40" />
                <p className="font-bold">Nenhum cupom criado ainda.</p>
                <button onClick={() => setShowCouponForm(true)} className="mt-3 text-green-700 font-bold text-sm hover:underline flex items-center gap-1 mx-auto">
                  <Plus size={14} /> Criar primeiro cupom
                </button>
              </div>
            ) : coupons.map(c => (
              <div key={c.id} className={`bg-white rounded-2xl border-2 p-5 flex items-center gap-4 transition-all ${c.is_active ? 'border-green-200' : 'border-gray-100 opacity-60'}`}>
                <div className="w-16 h-16 bg-green-50 rounded-2xl flex flex-col items-center justify-center border-2 border-dashed border-green-300">
                  <p className="text-[10px] font-black text-green-700 uppercase tracking-widest">CÓDIGO</p>
                  <p className="text-sm font-black text-green-800 mt-0.5">{c.code}</p>
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-black text-gray-900">
                      {c.discount_type === 'percent' ? `${c.discount_value}% de desconto` : `R$ ${Number(c.discount_value).toFixed(2)} de desconto`}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-black ${c.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {c.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-gray-500 font-medium">
                    {c.min_order && <span>Mín. R$ {Number(c.min_order).toFixed(2)}</span>}
                    {c.max_uses && <span>{c.uses_count}/{c.max_uses} usos</span>}
                    {c.expires_at && <span className="flex items-center gap-1"><Calendar size={11} /> até {new Date(c.expires_at).toLocaleDateString('pt-BR')}</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { navigator.clipboard.writeText(c.code); }}
                    className="p-2 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-xl transition-colors" title="Copiar código">
                    <Copy size={16} />
                  </button>
                  <button onClick={() => toggleCoupon(c)}
                    className={`p-2 rounded-xl transition-colors ${c.is_active ? 'text-green-600 bg-green-50 hover:bg-green-100' : 'text-gray-400 bg-gray-50 hover:bg-gray-100'}`} title="Ativar/Desativar">
                    <Check size={16} />
                  </button>
                  <button onClick={() => deleteCoupon(c.id)}
                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Edit promo modal ── */}
      {/* createPortal pro document.body: renderizado dentro da árvore normal
          da página, este modal (fixed inset-0) ficava com a largura
          colapsada — algum ancestral (o wrapper com animate-in, comum em
          quase toda página admin/portal) vira containing block de
          position:fixed e espreme o modal. Mesmo padrão já usado em
          NovaZonaModal.tsx e no modal de notificações do admin. */}
      {editingProduct && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[28px] shadow-2xl p-8 w-[90vw] max-w-2xl relative animate-in zoom-in-95 duration-200">
            <button onClick={() => setEditingProduct(null)} className="absolute top-5 right-5 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200">
              <X size={16} />
            </button>
            <div className="flex gap-3 mb-6">
              {editingProduct.image_url ? <img src={editingProduct.image_url} alt="" className="w-12 h-12 rounded-xl object-cover" /> : <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center"><Package size={18} className="text-gray-400" /></div>}
              <div>
                <p className="font-black text-gray-900">{editingProduct.title}</p>
                <p className="text-sm text-green-700 font-bold">R$ {Number(editingProduct.price).toFixed(2)}</p>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className={LABEL}>Rótulo da Promoção</label>
                <input type="text" value={promoLabel} onChange={e => setPromoLabel(e.target.value)} className={FIELD} placeholder="Ex: Promoção da Semana" />
              </div>
              <div>
                <label className={LABEL}>Preço Promocional (R$)</label>
                <input type="text" value={promoPrice} onChange={e => setPromoPrice(e.target.value)} className={FIELD} placeholder="Ex: 9.90" />
                {promoPrice && parseFloat(promoPrice) > 0 && discountPct(editingProduct.price, parseFloat(promoPrice)) > 0 && (
                  <p className="text-xs text-[#fc6c29] font-black mt-1">-{discountPct(editingProduct.price, parseFloat(promoPrice))}% de desconto</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={LABEL}>Início</label>
                  <input type="date" value={promoStart} onChange={e => setPromoStart(e.target.value)} className={FIELD} />
                </div>
                <div>
                  <label className={LABEL}>Fim</label>
                  <input type="date" value={promoEnd} onChange={e => setPromoEnd(e.target.value)} min={promoStart} className={FIELD} />
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setEditingProduct(null)} className="flex-1 py-3 bg-gray-100 rounded-2xl font-bold text-gray-700 hover:bg-gray-200 transition-colors">Cancelar</button>
              <button onClick={saveProductPromo} disabled={saving}
                className="flex-1 py-3 bg-[#fc6c29] text-white rounded-2xl font-bold hover:bg-orange-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                Salvar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
