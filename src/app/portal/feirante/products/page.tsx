'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus, Search, Pencil, Trash2, X, Save, Loader2,
  Package, ToggleLeft, ToggleRight, ImagePlus, Leaf,
  AlertCircle, CheckCircle2, ChevronDown, Clock, History,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchProductSuggestionsAction } from '@/actions/pos';
import { fetchProductsAction, getProducerIdAction, saveProductAction, deleteProductAction, toggleProductActiveAction, getCategoriesAction } from '@/actions/products';
import { rankByRelevance } from '@/lib/searchScore';
import { createStockAdjustmentAction, fetchStockAdjustmentHistoryAction } from '@/actions/estoque';
import { ADJUSTMENT_REASONS } from '@/lib/stock';

// ── Types ─────────────────────────────────────────────────────────────────────

type Product = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  unit: string;
  category: string;
  category_id: string | null;
  stock: number | null;
  is_organic: boolean;
  is_active: boolean;
  image_url: string | null;
  producer_id: string;
  created_at: string;
};

type ProductVariation = { tempId: string; label: string; amount: string; price: string };

type ProductForm = {
  title: string;
  description: string;
  price: string;
  unit: string;
  category_id: string;
  subcategory_id: string;
  stock: string;
  threshold: string;
  is_organic: boolean;
  is_fresh: boolean;
  is_active: boolean;
  is_variable: boolean;
  image_url: string;
  variations: ProductVariation[];
};

const EMPTY_FORM: ProductForm = {
  title: '', description: '', price: '', unit: 'kg',
  category_id: '', subcategory_id: '', stock: '', threshold: '',
  is_organic: false, is_fresh: false, is_active: true, is_variable: false,
  image_url: '', variations: [],
};

const UNITS = ['kg', 'g', 'unidade', 'maço', 'caixa', 'litro', 'ml', 'dúzia', 'bandeja', 'saca'];

// ── Product Card ──────────────────────────────────────────────────────────────

function ProductCard({
  product, onEdit, onDelete, onToggle, onAdjust,
}: {
  product: Product;
  onEdit: (p: Product) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string, active: boolean) => void;
  onAdjust: (p: Product) => void;
}) {
  return (
    <div className={`bg-white rounded-[24px] border shadow-sm transition-all hover:shadow-md overflow-hidden ${
      product.is_active ? 'border-gray-100' : 'border-orange-100 opacity-70'
    }`}>
      {/* Image */}
      <div className="relative w-full h-40 bg-gray-50">
        {product.image_url ? (
          <img src={product.image_url} alt={product.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Package size={32} className="text-gray-200" />
          </div>
        )}
        {product.is_organic && (
          <span className="absolute top-2 left-2 bg-green-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 uppercase tracking-widest">
            <Leaf size={9} /> Orgânico
          </span>
        )}
        {!product.is_active && (
          <span className="absolute top-2 right-2 bg-orange-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest">
            Pausado
          </span>
        )}
      </div>

      {/* Body */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-1">
          <h3 className="text-sm font-black text-gray-900 leading-snug">{product.title}</h3>
          <span className="text-xs font-black text-green-700 bg-green-50 px-2 py-0.5 rounded-lg shrink-0">
            R$ {Number(product.price).toFixed(2).replace('.', ',')}
            <span className="text-[9px] text-gray-400 font-bold">/{product.unit}</span>
          </span>
        </div>
        {product.category && (
          <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">{product.category}</span>
        )}
        {product.description && (
          <p className="text-[11px] text-gray-500 mt-1 line-clamp-2 leading-relaxed">{product.description}</p>
        )}
        <p className="text-[10px] font-bold text-gray-400 mt-2">
          Estoque: <span className={`font-black ${Number(product.stock ?? 0) === 0 ? 'text-red-500' : 'text-gray-700'}`}>{Number(product.stock ?? 0)}</span>
        </p>

        {/* Actions */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50">
          <button
            onClick={() => onToggle(product.id, !product.is_active)}
            className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest transition-colors ${
              product.is_active ? 'text-green-600 hover:text-orange-600' : 'text-orange-500 hover:text-green-600'
            }`}
          >
            {product.is_active
              ? <><ToggleRight size={16} /> Ativo</>
              : <><ToggleLeft size={16} /> Pausado</>
            }
          </button>
          <div className="flex gap-1.5">
            <button
              onClick={() => onAdjust(product)}
              className="p-1.5 text-gray-300 hover:text-green-700 hover:bg-green-50 rounded-lg transition-all"
              title="Ajustar estoque e consultar histórico"
            >
              <History size={14} />
            </button>
            <button
              onClick={() => onEdit(product)}
              className="p-1.5 text-gray-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
            >
              <Pencil size={14} />
            </button>
            <button
              onClick={() => onDelete(product.id)}
              className="p-1.5 text-gray-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Product Modal (POS-style) ─────────────────────────────────────────────────

function ProductModal({
  form, setForm, saving, onSave, onClose, editId, products, allCategories, categories
}: {
  form: ProductForm;
  setForm: (f: ProductForm) => void;
  saving: boolean;
  onSave: () => void;
  onClose: () => void;
  editId: string | null;
  products: Product[];
  allCategories: any[];
  categories: any[];
}) {
  const [globalUnits, setGlobalUnits] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [newVarLabel, setNewVarLabel] = useState('');
  const [newVarAmount, setNewVarAmount] = useState('');
  const [newVarPrice, setNewVarPrice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (k: keyof ProductForm, v: any) => setForm({ ...form, [k]: v });

  useEffect(() => {
    supabase.from('mktplace_feira_measurement_units').select('*').order('name').then(({ data }) => {
      if (data?.length) setGlobalUnits(data);
    });
  }, []);

  useEffect(() => {
    if (form.title.trim().length < 2) { setSuggestions([]); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      const res = await fetchProductSuggestionsAction(form.title.trim());
      if (!res.success) console.error('autocomplete error:', res.error);
      const seen = new Set<string>();
      const results: any[] = [];
      for (const r of (res.data ?? [])) {
        const key = r.title.toLowerCase();
        if (!seen.has(key)) { seen.add(key); results.push(r); }
      }
      setSuggestions(results);
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [form.title]);

  const addVar = () => {
    if (!newVarAmount || !newVarPrice) return;
    setForm({ ...form, variations: [...form.variations, { tempId: Date.now().toString(), label: newVarLabel, amount: newVarAmount, price: newVarPrice }] });
    setNewVarLabel(''); setNewVarAmount(''); setNewVarPrice('');
  };

  const removeVar = (id: string) =>
    setForm({ ...form, variations: form.variations.filter(v => v.tempId !== id) });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const path = `products/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('product-images').getPublicUrl(path);
      set('image_url', data.publicUrl);
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => set('image_url', reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const F = "w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-green-700/50 outline-none font-bold text-sm text-[#1b1c19]";
  const L = "text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1";

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-[#fcfbf9] w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[92vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-8 py-4 sm:py-5 border-b border-[#efeee9] shrink-0 bg-white gap-2">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-black text-[#1b1c19]">
              {editId ? 'Editar Produto' : 'Adicione seus Produtos'}
            </h3>
            {!editId && (
              <p className="text-sm text-[#707a6f] font-medium mt-0.5">
                Coloque os produtos que você vende. Você poderá gerenciar os detalhes complexos depois.
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-100 shrink-0">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6">

          {/* ── Form box ── */}
          <div className="bg-white p-6 rounded-[24px] border border-[#efeee9] shadow-sm flex flex-col gap-4 overflow-visible">

            {/* Row 1: photo · name · unit · price · variable · + */}
            <div className="flex items-end gap-3 relative z-50 flex-wrap">

              {/* Photo */}
              <div className="flex flex-col gap-2 shrink-0">
                <label className={L}>Foto</label>
                <div
                  onClick={() => fileRef.current?.click()}
                  className="w-[46px] h-[46px] bg-[#fbfaf5] border border-[#efeee9] rounded-[16px] flex items-center justify-center overflow-hidden cursor-pointer hover:border-green-400 transition-colors"
                >
                  {form.image_url
                    ? <img src={form.image_url} alt="preview" className="w-full h-full object-cover" />
                    : <ImagePlus size={18} className="text-gray-300" />
                  }
                </div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
              </div>

              {/* Name + autocomplete */}
              <div className="flex-1 min-w-[180px] space-y-2 relative">
                <label className={L}>Nome do Produto</label>
                <div className="relative">
                  <input
                    value={form.title}
                    onChange={e => set('title', e.target.value)}
                    placeholder="Ex: Tomate Carmem"
                    className={F}
                  />
                  {searching && <Loader2 size={14} className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-gray-400" />}
                </div>
                {suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-64 overflow-y-auto z-[60]">
                    <div className="px-3 py-2 border-b border-gray-50 bg-gray-50/80">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Selecione para preencher automaticamente</p>
                    </div>
                    {suggestions.map((s, i) => (
                      <div
                        key={i}
                        onClick={() => {
                          const suggestedPrice = s.price ?? s.promotion_price;
                          let catId = '';
                          let subcatId = '';
                          if (s.category_id) {
                            const cat = allCategories.find(c => c.id === s.category_id);
                            if (cat && cat.parent_id) {
                              catId = cat.parent_id;
                              subcatId = cat.id;
                            } else if (cat) {
                              catId = cat.id;
                            }
                          }
                          setForm({
                            ...form,
                            title: s.title,
                            image_url: s.image_url || form.image_url,
                            unit: s.unit || form.unit,
                            price: suggestedPrice != null && suggestedPrice > 0 ? String(suggestedPrice) : form.price,
                            description: s.description || form.description,
                            category_id: catId || form.category_id,
                            subcategory_id: subcatId || form.subcategory_id,
                            is_organic: s.is_organic ?? form.is_organic,
                            is_fresh: Array.isArray(s.tags) && s.tags.includes('Frescor Diário'),
                          });
                          setSuggestions([]);
                        }}
                        className="flex items-center gap-3 p-3 hover:bg-green-50 cursor-pointer border-b border-gray-50 last:border-0 group"
                      >
                        {s.image_url
                          ? <img src={s.image_url} alt={s.title} className="w-10 h-10 object-cover rounded-lg border border-gray-200 shrink-0" />
                          : <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center shrink-0"><ImagePlus size={14} className="text-gray-400" /></div>
                        }
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-[#1b1c19] truncate">{s.title}</p>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {s.unit && <span className="text-[10px] text-gray-400 font-bold uppercase">{s.unit}</span>}
                            {(s.price ?? s.promotion_price) != null && <span className="text-[10px] font-black text-green-700">R$ {Number(s.price ?? s.promotion_price).toFixed(2)}</span>}
                            {s.category_id && allCategories.find(c => c.id === s.category_id) && <span className="text-[10px] text-gray-400">{allCategories.find(c => c.id === s.category_id)?.name}</span>}
                            {s.is_organic && <span className="text-[10px] font-black text-green-600 bg-green-50 px-1.5 rounded">Orgânico</span>}
                            {Array.isArray(s.tags) && s.tags.includes('Frescor Diário') && (
                              <span className="text-[10px] font-black text-orange-500 bg-orange-50 px-1.5 rounded">Frescor</span>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          Preencher ↵
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Unit */}
              <div className="w-36 space-y-2 shrink-0">
                <label className={L}>Unidade Base</label>
                <select value={form.unit} onChange={e => set('unit', e.target.value)} className={F}>
                  {(globalUnits.length > 0 ? globalUnits : UNITS.map(u => ({ id: u, abbreviation: u, name: u }))).map(u =>
                    <option key={u.id ?? u.abbreviation} value={u.abbreviation}>{u.name} ({u.abbreviation})</option>
                  )}
                </select>
              </div>

              {/* Price (hidden when variable) */}
              {!form.is_variable && (
                <div className="w-28 space-y-2 shrink-0">
                  <label className={L}>Preço</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number" value={form.price} onChange={e => set('price', e.target.value)} placeholder="0.00"
                      className="w-full bg-[#fbfaf5] rounded-[16px] pl-9 pr-3 py-3 border border-[#efeee9] focus:border-green-700/50 outline-none font-bold text-sm text-[#1b1c19]"
                    />
                  </div>
                </div>
              )}

              {/* Variable checkbox */}
              <div className="shrink-0">
                <label className={`flex items-center gap-2 cursor-pointer px-3 py-3 h-[46px] rounded-[16px] border transition-colors ${form.is_variable ? 'bg-orange-100 border-orange-300' : 'bg-orange-50 border-orange-100 hover:bg-orange-100'}`}>
                  <input
                    type="checkbox" checked={form.is_variable}
                    onChange={e => {
                      if (e.target.checked) {
                        setForm({ ...form, is_variable: true, price: '' });
                      } else {
                        set('is_variable', false);
                      }
                    }}
                    className="w-4 h-4 accent-orange-500 rounded"
                  />
                  <span className="text-xs font-bold text-orange-800 whitespace-nowrap">Produto Variável?</span>
                </label>
              </div>

              {/* + button (not variable) */}
              {!form.is_variable && (
                <button
                  onClick={onSave}
                  disabled={saving || !form.title.trim() || !form.price}
                  className="bg-[#125d30] text-white w-[46px] h-[46px] flex items-center justify-center rounded-[16px] hover:bg-[#0e4724] transition-colors disabled:opacity-50 shrink-0"
                  title={editId ? 'Salvar' : 'Adicionar produto'}
                >
                  {saving ? <Loader2 size={18} className="animate-spin" /> : (editId ? <Save size={18} /> : <Plus size={20} />)}
                </button>
              )}
            </div>

            {/* Row 2: stock + threshold */}
            <div className="flex gap-4">
              <div className="flex-1 space-y-2">
                <label className={L}>Estoque Inicial (Opcional)</label>
                <input type="number" value={form.stock} onChange={e => set('stock', e.target.value)} placeholder="Ex: 10" className={F} />
              </div>
              <div className="flex-1 space-y-2">
                <label className={L}>Alerta WhatsApp Qtd. (&lt;=)</label>
                <input type="number" value={form.threshold} onChange={e => set('threshold', e.target.value)} placeholder="Ex: 2" className={F} />
              </div>
            </div>

            {/* Row 3: organic + fresh */}
            <div className="flex gap-4">
              <label className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${form.is_organic ? 'border-green-600 bg-green-50' : 'border-gray-100 bg-white hover:border-green-200'}`}>
                <input type="checkbox" className="hidden" checked={form.is_organic} onChange={e => set('is_organic', e.target.checked)} />
                <div className={`p-2 rounded-lg ${form.is_organic ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-400'}`}><CheckCircle2 size={16} /></div>
                <div>
                  <p className={`text-xs font-black ${form.is_organic ? 'text-green-800' : 'text-gray-900'}`}>Orgânico</p>
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Certificado</p>
                </div>
              </label>
              <label className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${form.is_fresh ? 'border-orange-500 bg-orange-50' : 'border-gray-100 bg-white hover:border-orange-200'}`}>
                <input type="checkbox" className="hidden" checked={form.is_fresh} onChange={e => set('is_fresh', e.target.checked)} />
                <div className={`p-2 rounded-lg ${form.is_fresh ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-400'}`}><Clock size={16} /></div>
                <div>
                  <p className={`text-xs font-black ${form.is_fresh ? 'text-orange-800' : 'text-gray-900'}`}>Frescor Diário</p>
                  <p className="text-[9px] font-bold text-gray-400 uppercase">Colheita Dia</p>
                </div>
              </label>
            </div>

            {/* Image URL */}
            <div className="space-y-2">
              <label className={`${L} flex items-center gap-1.5`}><ImagePlus size={12} /> URL da Imagem (ou clique na foto acima para upload)</label>
              <input value={form.image_url} onChange={e => set('image_url', e.target.value)} placeholder="https://..."
                className={F} />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <label className={L}>Descrição</label>
              <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
                placeholder="Variedade, origem, características..."
                className={`${F} resize-none`} />
            </div>

            {/* Category */}
            <div className="flex gap-4">
              <div className="flex-1 space-y-2">
                <label className={L}>Categoria</label>
                <select value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value, subcategory_id: '' })} className={F}>
                  <option value="">Selecione uma categoria</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="flex-1 space-y-2">
                <label className={L}>Subcategoria</label>
                {(() => {
                  const subs = allCategories.filter(c => c.parent_id === form.category_id);
                  return (
                    <select value={form.subcategory_id} onChange={e => set('subcategory_id', e.target.value)} disabled={!form.category_id || subs.length === 0} className={F + (subs.length === 0 ? ' opacity-50' : '')}>
                      <option value="">{subs.length === 0 ? (form.category_id ? 'Sem subcategorias' : 'Selecione a categoria') : 'Selecione a subcategoria'}</option>
                      {subs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  );
                })()}
              </div>
            </div>

            {/* Active toggle */}
            <div>
              <button
                type="button"
                onClick={() => set('is_active', !form.is_active)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-black transition-all border ${form.is_active ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-orange-50 text-orange-600 border-orange-200'}`}
              >
                {form.is_active ? <><ToggleRight size={15} /> Ativo</> : <><ToggleLeft size={15} /> Pausado</>}
              </button>
            </div>

            {/* Variations section */}
            {form.is_variable && (
              <div className="bg-orange-50/50 p-5 rounded-[20px] border border-orange-200 flex flex-col gap-4">
                <h6 className="font-bold text-sm text-orange-800 flex items-center gap-2">
                  <Plus size={16} /> Adicionar Variações (ex: 100g = R$ 5,00)
                </h6>
                <div className="flex items-end gap-3 flex-wrap">
                  <div className="flex-1 min-w-[120px] space-y-1">
                    <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Tamanho / Rótulo</label>
                    <input type="text" value={newVarLabel} onChange={e => setNewVarLabel(e.target.value)} placeholder="Ex: Pequeno"
                      className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm focus:border-orange-300" />
                  </div>
                  <div className="flex-1 min-w-[100px] space-y-1">
                    <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Quantidade ({form.unit})</label>
                    <input type="number" value={newVarAmount} onChange={e => setNewVarAmount(e.target.value)} placeholder="Ex: 12"
                      className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm focus:border-orange-300" />
                  </div>
                  <div className="flex-1 min-w-[100px] space-y-1">
                    <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Preço (R$)</label>
                    <input type="number" value={newVarPrice} onChange={e => setNewVarPrice(e.target.value)} placeholder="0.00"
                      className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm focus:border-orange-300" />
                  </div>
                  <button onClick={addVar} disabled={!newVarAmount || !newVarPrice}
                    className="bg-orange-500 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-600 transition-colors disabled:opacity-50">
                    + Inserir
                  </button>
                </div>
                {form.variations.length > 0 && (
                  <div className="space-y-2">
                    {form.variations.map(v => (
                      <div key={v.tempId} className="flex justify-between items-center bg-white px-4 py-3 rounded-xl border border-orange-100 text-sm font-bold">
                        <span>
                          {v.label ? <span className="text-orange-700 mr-2">{v.label}</span> : null}
                          {v.amount} {form.unit}
                        </span>
                        <div className="flex items-center gap-4">
                          <span className="text-green-700">R$ {parseFloat(v.price).toFixed(2)}</span>
                          <button onClick={() => removeVar(v.tempId)} className="text-gray-400 hover:text-red-500"><Trash2 size={16} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <button onClick={onSave} disabled={saving || form.variations.length === 0}
                  className="w-full bg-[#125d30] text-white py-3 rounded-[16px] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#0e4724] transition-colors disabled:opacity-50">
                  {saving ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                  {form.variations.length === 0 ? 'Adicione uma variação acima' : 'Finalizar e Publicar Produto Variável'}
                </button>
              </div>
            )}
          </div>

          {/* ── Current products list ── */}
          <div className="bg-white rounded-[24px] border border-[#efeee9] shadow-sm overflow-hidden">
            <div className="p-4 bg-gray-50 border-b border-[#efeee9] flex justify-between items-center">
              <h5 className="font-bold text-[#1b1c19] text-sm flex items-center gap-2"><Package size={16} /> Produtos no Catálogo</h5>
              <span className="text-xs font-bold text-white bg-green-600 px-3 py-1 rounded-full">{products.length} itens</span>
            </div>
            <div className="p-4 space-y-2 max-h-[280px] overflow-y-auto">
              {products.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  <Package size={32} className="mx-auto mb-3 text-gray-200" />
                  <p className="font-medium text-sm">Nenhum produto ainda.</p>
                </div>
              ) : (
                products.map(p => (
                  <div key={p.id} className="flex items-center gap-3 p-3 border border-gray-100 rounded-[14px] hover:border-green-200 transition-colors">
                    <div className="w-10 h-10 bg-gray-100 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border border-gray-200">
                      {p.image_url
                        ? <img src={p.image_url} className="w-full h-full object-cover" alt={p.title} />
                        : <Package size={14} className="text-gray-400" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-sm text-[#1b1c19] truncate">{p.title}</p>
                      <p className="text-xs text-green-700 font-bold">R$ {Number(p.price).toFixed(2)} / {p.unit}</p>
                    </div>
                    {!p.is_active && <span className="text-[9px] font-black text-orange-500 bg-orange-50 px-2 py-0.5 rounded-full uppercase">Pausado</span>}
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-8 py-4 sm:py-5 border-t border-gray-100 bg-gray-50/50 gap-3">
          <button onClick={onClose} className="px-4 sm:px-6 py-3 border border-gray-200 text-gray-500 rounded-2xl font-black text-sm hover:bg-gray-100 transition-colors">
            Cancelar
          </button>
          {editId && !form.is_variable && (
            <button onClick={onSave} disabled={saving || !form.title.trim() || !form.price}
              className="px-5 sm:px-8 py-3 bg-green-700 text-white rounded-2xl font-black text-sm hover:bg-green-800 transition-colors flex items-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Salvar Alterações
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FeiranteProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [producerId, setProducerId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('todas');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'ativo' | 'pausado'>('todos');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [allCategories, setAllCategories] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [adjustmentReason, setAdjustmentReason] = useState('perda');
  const [adjustmentQuantity, setAdjustmentQuantity] = useState('');
  const [adjustmentNotes, setAdjustmentNotes] = useState('');
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState('');
  const [adjustmentHistory, setAdjustmentHistory] = useState<any[]>([]);

  // ── Load categories ────────────────────────────────────────────────────────

  useEffect(() => {
    getCategoriesAction().then(res => {
      if (res.success && res.data?.length) {
        setAllCategories(res.data);
        setCategories(res.data.filter((c: any) => !c.parent_id));
      }
    });
  }, []);

  // ── Load producer ID from session ──────────────────────────────────────────

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id;
      if (!uid) return;

      const res = await getProducerIdAction();
      if (res.success) {
        setProducerId(res.producerId);
      }
    });
  }, []);

  // ── Fetch products ─────────────────────────────────────────────────────────

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchProductsAction();
      if (res.success) setProducts(res.data as Product[]);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (producerId) fetchProducts();
  }, [producerId, fetchProducts]);

  // ── Open modal ─────────────────────────────────────────────────────────────

  const openNew = () => { setEditId(null); setForm(EMPTY_FORM); setIsModalOpen(true); };
  const openEdit = (p: Product) => {
    let catId = '';
    let subcatId = '';
    if (p.category_id) {
      const cat = allCategories.find(c => c.id === p.category_id);
      if (cat && cat.parent_id) {
        catId = cat.parent_id;
        subcatId = cat.id;
      } else if (cat) {
        catId = cat.id;
      }
    }

    setEditId(p.id);
    setForm({
      title: p.title,
      description: p.description ?? '',
      price: String(p.price),
      unit: p.unit,
      category_id: catId,
      subcategory_id: subcatId,
      stock: p.stock !== null ? String(p.stock) : '',
      threshold: '',
      is_organic: p.is_organic,
      is_fresh: false,
      is_active: p.is_active,
      is_variable: false,
      image_url: p.image_url ?? '',
      variations: [],
    });
    setIsModalOpen(true);
  };

  // ── Save product ───────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!form.title.trim() || !producerId) return;
    if (!form.is_variable && !form.price) return;
    setSaving(true);
    try {
      // Build payload with only columns guaranteed to exist
      // price / unit / stock require migration_products_catalog_fields.sql
      const base: Record<string, any> = {
        title: form.title.trim(),
        description: form.description || null,
        category_id: form.subcategory_id || form.category_id || null,
        is_organic: form.is_organic,
        is_active: form.is_active,
        image_url: form.image_url || null,
        tags: form.is_fresh ? ['Frescor Diário'] : [],
        low_stock_threshold: form.threshold !== '' ? parseInt(form.threshold) : 0,
        producer_id: producerId,
        updated_at: new Date().toISOString(),
        promotion_price: form.price ? parseFloat(form.price) : null,
        price: form.price ? parseFloat(form.price) : null,
        unit: form.unit || null,
        stock: form.stock !== '' ? parseInt(form.stock) : null,
      };

      const variationsPayload = form.variations.map(v => {
        const varDesc = v.label ? `${v.label} - ${v.amount} ${form.unit || ''}` : `${v.amount} ${form.unit || ''}`;
        return {
          amount: v.amount,
          label: v.label || null,
          title: `${form.title.trim()} - ${varDesc}`,
          price: parseFloat(v.price) || 0,
          description: `Variação: ${varDesc}`,
        };
      });

      const res = await saveProductAction({ base, isVariable: form.is_variable, variations: variationsPayload, editId });
      if (!res.success) throw new Error(res.error);

      await fetchProducts();
      setIsModalOpen(false);
      setForm(EMPTY_FORM);
    } catch (e: any) {
      alert('Erro ao salvar produto: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  // ── Stock adjustment and history ───────────────────────────────────────────

  const openAdjustment = async (product: Product) => {
    setAdjustingProduct(product);
    setAdjustmentReason('perda');
    setAdjustmentQuantity('');
    setAdjustmentNotes('');
    setAdjustmentError('');
    const result = await fetchStockAdjustmentHistoryAction(product.id);
    if (result.success) setAdjustmentHistory(result.data);
    else setAdjustmentError(result.error || 'Não foi possível carregar o histórico.');
  };

  const handleStockAdjustment = async () => {
    if (!adjustingProduct) return;
    const quantity = Number(adjustmentQuantity.replace(',', '.'));
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setAdjustmentError('Informe uma quantidade inteira maior que zero.');
      return;
    }
    setAdjustmentSaving(true);
    setAdjustmentError('');
    const result = await createStockAdjustmentAction({
      productId: adjustingProduct.id,
      quantity,
      reason: adjustmentReason,
      notes: adjustmentNotes,
    });
    if (!result.success) {
      setAdjustmentError(result.error || 'Não foi possível registrar o ajuste.');
      setAdjustmentSaving(false);
      return;
    }
    const stockDelta = adjustmentReason === 'sobra_feira' ? quantity : -quantity;
    setAdjustingProduct(prev => prev ? { ...prev, stock: Math.max(0, Number(prev.stock ?? 0) + stockDelta) } : prev);
    await fetchProducts();
    const history = await fetchStockAdjustmentHistoryAction(adjustingProduct.id);
    if (history.success) setAdjustmentHistory(history.data);
    setAdjustmentQuantity('');
    setAdjustmentNotes('');
    setAdjustmentSaving(false);
  };

  // ── Delete product ─────────────────────────────────────────────────────────

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir este produto permanentemente?')) return;
    const res = await deleteProductAction(id);
    if (!res.success) {
      alert('Erro ao excluir: ' + res.error);
      return;
    }
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  // ── Toggle active ──────────────────────────────────────────────────────────

  const handleToggle = async (id: string, active: boolean) => {
    setProducts(prev => prev.map(p => p.id === id ? { ...p, is_active: active } : p));
    const res = await toggleProductActiveAction(id, active);
    if (!res.success) {
      alert('Erro ao alterar status: ' + res.error);
      // Revert optimism
      setProducts(prev => prev.map(p => p.id === id ? { ...p, is_active: !active } : p));
    }
  };

  // ── Filter ─────────────────────────────────────────────────────────────────

  const rankedProducts = search
    ? rankByRelevance(products, p => p.title, p => [p.description ?? ''], search)
    : products;

  const filtered = rankedProducts.filter(p => {
    const matchSearch = true; // ranking already handles text filtering
    const matchCat = categoryFilter === 'todas' || p.category_id === categoryFilter;
    const matchStatus = statusFilter === 'todos' || (statusFilter === 'ativo' ? p.is_active : !p.is_active);
    return matchSearch && matchCat && matchStatus;
  });

  const activeCount  = products.filter(p => p.is_active).length;
  const pausedCount  = products.filter(p => !p.is_active).length;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 px-4 sm:px-8 py-6 sm:py-10 pb-20">

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h2 className="text-2xl sm:text-[32px] font-bold text-gray-900 leading-tight tracking-tight">Meus Produtos</h2>
          <p className="text-gray-500 mt-1 font-medium text-sm">Gerencie o catálogo da sua banca.</p>
        </div>
        <button
          onClick={openNew}
          className="px-6 py-3 bg-green-700 hover:bg-green-800 text-white rounded-2xl font-black text-sm flex items-center gap-2 shadow-lg shadow-green-900/10 transition-all active:scale-95 w-full md:w-auto justify-center"
        >
          <Plus size={18} /> Novo Produto
        </button>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[
          { label: 'Total', value: products.length, color: 'bg-gray-50 text-gray-700' },
          { label: 'Ativos', value: activeCount, color: 'bg-green-50 text-green-700' },
          { label: 'Pausados', value: pausedCount, color: 'bg-orange-50 text-orange-700' },
        ].map(s => (
          <div key={s.label} className={`${s.color} rounded-[16px] sm:rounded-[24px] p-3 sm:p-5 font-black`}>
            <p className="text-[9px] sm:text-[10px] uppercase tracking-widest opacity-60 mb-1 truncate">{s.label}</p>
            <p className="text-xl sm:text-3xl">{loading ? '—' : s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-center gap-4 w-full">
        {/* Barra de Busca */}
        <div className="relative w-full md:flex-1 md:min-w-[200px]">
          <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-[#707a6f]" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar produto..."
            className="w-full pl-12 pr-6 py-4 bg-white border border-[#efeee9] rounded-2xl shadow-sm text-[15px] font-bold text-[#1b1c19] placeholder:text-[#a0a8a0] focus:outline-none focus:ring-2 focus:ring-green-700/20 focus:border-green-700 transition-all"
          />
        </div>
        
        {/* Filtros em Botões Menores */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {(['todos', 'ativo', 'pausado'] as const).map(s => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={`px-4 py-3 rounded-2xl text-[11px] font-black uppercase tracking-widest transition-all ${
                statusFilter === s
                  ? 'bg-green-700 text-white shadow-lg shadow-green-900/10'
                  : 'bg-white border border-[#efeee9] text-[#707a6f] hover:border-green-700/30'
              }`}>
              {s === 'todos' ? 'Todos' : s === 'ativo' ? 'Ativos' : 'Pausados'}
            </button>
          ))}
          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="px-4 py-3 rounded-2xl text-[11px] font-black uppercase tracking-widest bg-white border border-[#efeee9] text-[#707a6f] outline-none hover:border-green-700/30 transition-all cursor-pointer"
          >
            <option value="todas">Todas as categorias</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => (
            <div key={i} className="h-64 bg-white rounded-[24px] border border-gray-100 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-[40px] border border-gray-100 py-20 text-center">
          <Package size={40} className="text-gray-200 mx-auto mb-4" />
          <p className="text-sm font-black text-gray-400 uppercase tracking-widest">
            {products.length === 0 ? 'Nenhum produto cadastrado ainda' : 'Nenhum produto encontrado'}
          </p>
          {products.length === 0 && (
            <button onClick={openNew} className="mt-4 px-6 py-3 bg-green-700 text-white rounded-2xl font-black text-sm hover:bg-green-800 transition-colors">
              Cadastrar primeiro produto
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(p => (
            <ProductCard
              key={p.id}
              product={p}
              onEdit={openEdit}
              onDelete={handleDelete}
              onToggle={handleToggle}
              onAdjust={openAdjustment}
            />
          ))}
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <ProductModal
          form={form}
          setForm={setForm}
          saving={saving}
          onSave={handleSave}
          onClose={() => { setIsModalOpen(false); setForm(EMPTY_FORM); }}
          editId={editId}
          products={products}
          allCategories={allCategories}
          categories={categories}
        />
      )}

      {adjustingProduct && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[28px] shadow-2xl">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-gray-900">Ajustar estoque</h3>
                <p className="text-sm text-gray-500 mt-1">{adjustingProduct.title} · Estoque atual: {adjustingProduct.stock ?? 0} {adjustingProduct.unit}</p>
              </div>
              <button onClick={() => setAdjustingProduct(null)} className="p-2 rounded-xl hover:bg-gray-100 text-gray-500"><X size={20} /></button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Motivo</span>
                  <select value={adjustmentReason} onChange={e => setAdjustmentReason(e.target.value)} className="w-full p-3 rounded-xl bg-gray-50 border border-gray-200 text-sm font-bold">
                    {Object.entries(ADJUSTMENT_REASONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Quantidade ({adjustingProduct.unit})</span>
                  <input type="number" min="1" step="1" value={adjustmentQuantity} onChange={e => setAdjustmentQuantity(e.target.value)} placeholder="Ex.: 2" className="w-full p-3 rounded-xl bg-gray-50 border border-gray-200 text-sm font-bold" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Observação</span>
                <textarea value={adjustmentNotes} onChange={e => setAdjustmentNotes(e.target.value)} rows={2} placeholder="Descreva o motivo do ajuste..." className="w-full p-3 rounded-xl bg-gray-50 border border-gray-200 text-sm resize-none" />
              </label>
              <p className="text-xs text-gray-500 bg-green-50 rounded-xl p-3">Perda, doação e outro retiram a quantidade do estoque. Sobra adiciona a quantidade informada.</p>
              {adjustmentError && <p className="text-sm font-semibold text-red-600 bg-red-50 p-3 rounded-xl">{adjustmentError}</p>}
              <button onClick={handleStockAdjustment} disabled={adjustmentSaving} className="w-full bg-[#125d30] hover:bg-[#0e4724] disabled:opacity-60 text-white font-black py-3 rounded-xl flex items-center justify-center gap-2">
                {adjustmentSaving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />} Registrar ajuste
              </button>
              <div className="pt-2 border-t border-gray-100">
                <h4 className="font-black text-sm text-gray-900 flex items-center gap-2 mb-3"><History size={16} /> Histórico de ajustes</h4>
                {adjustmentHistory.length === 0 ? <p className="text-xs text-gray-400">Nenhum ajuste registrado para este produto.</p> : (
                  <div className="space-y-2">
                    {adjustmentHistory.map(item => (
                      <div key={item.id} className="p-3 bg-gray-50 rounded-xl flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-800">{ADJUSTMENT_REASONS[item.reason] || item.reason}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{item.notes || 'Sem observação'} · Responsável: você</p>
                          <p className="text-[10px] text-gray-400 mt-1">{new Date(item.created_at).toLocaleString('pt-BR')}</p>
                        </div>
                        <span className="text-sm font-black text-gray-800 shrink-0">{item.quantity} {adjustingProduct.unit}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
