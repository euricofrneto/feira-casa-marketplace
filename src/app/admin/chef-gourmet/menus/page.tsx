'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { BookOpen, Plus, Search, Edit2, Trash2, Loader2, ImagePlus, ChefHat, UtensilsCrossed } from 'lucide-react';
import {
  fetchChefMenuAction,
  saveChefMenuItemAction,
  deleteChefMenuItemAction,
  fetchChefsAction,
} from '@/actions/chef_gourmet';
import { withAuthRetry } from '@/lib/clientRetry';
import { supabase } from '@/lib/supabase';
import Modal, {
  MODAL_LABEL,
  MODAL_INPUT,
  MODAL_SELECT,
  MODAL_TEXTAREA,
  MODAL_BTN_PRIMARY,
  MODAL_BTN_SECONDARY,
} from '@/components/admin/Modal';

const CATEGORIAS = ['entrada', 'prato_principal', 'sobremesa', 'bebida'];
const CATEGORIA_LABEL: Record<string, string> = {
  entrada: 'Entrada',
  prato_principal: 'Prato Principal',
  sobremesa: 'Sobremesa',
  bebida: 'Bebida',
};

const EMPTY_FORM = {
  id: '',
  chef_id: '',
  nome_prato: '',
  descricao: '',
  preco: '',
  categoria: 'prato_principal',
  imagem_url: '',
  is_active: true,
};

export default function ChefGourmetMenus() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [chefs, setChefs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadData() {
    setLoading(true);
    const [menuRes, chefsRes] = await Promise.all([
      withAuthRetry(fetchChefMenuAction),
      withAuthRetry(fetchChefsAction),
    ]);
    if (menuRes.success) setItems(menuRes.data);
    if (chefsRes.success) setChefs(chefsRes.data);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return items;
    const q = search.toLowerCase();
    return items.filter((i) => i.nome_prato?.toLowerCase().includes(q));
  }, [items, search]);

  function openNew() {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(item: any) {
    setForm({
      id: item.id,
      chef_id: item.chef_id || '',
      nome_prato: item.nome_prato || '',
      descricao: item.descricao || '',
      preco: String(item.preco ?? ''),
      categoria: item.categoria || 'prato_principal',
      imagem_url: item.imagem_url || '',
      is_active: item.is_active !== false,
    });
    setModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const path = `pratos/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      let { error } = await supabase.storage.from('chef-images').upload(path, file, { upsert: true });
      if (error?.message?.toLowerCase().includes('not found')) {
        await supabase.storage.createBucket('chef-images', { public: true, fileSizeLimit: 10485760 });
        ({ error } = await supabase.storage.from('chef-images').upload(path, file, { upsert: true }));
      }
      if (error) {
        alert('Erro ao enviar imagem: ' + error.message);
        return;
      }
      const url = supabase.storage.from('chef-images').getPublicUrl(path).data.publicUrl;
      setForm((f: any) => ({ ...f, imagem_url: url }));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSave() {
    if (!form.nome_prato.trim() || !form.preco) return;
    setSaving(true);
    const payload = {
      ...(form.id ? { id: form.id } : {}),
      chef_id: form.chef_id || null,
      nome_prato: form.nome_prato.trim(),
      descricao: form.descricao.trim() || null,
      preco: Number(form.preco),
      categoria: form.categoria,
      imagem_url: form.imagem_url || null,
      is_active: form.is_active,
    };
    const res = await withAuthRetry(() => saveChefMenuItemAction(payload));
    setSaving(false);
    if (res.success) {
      setModalOpen(false);
      loadData();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este prato do cardápio?')) return;
    const res = await withAuthRetry(() => deleteChefMenuItemAction(id));
    if (res.success) loadData();
  }

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-[36px] font-black text-gray-900 leading-none">Gestão de Menus</h1>
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-widest bg-orange-50 text-orange-700 border border-orange-200">
                <BookOpen size={12} /> Chef Gourmet
              </span>
            </div>
            <p className="text-gray-500 font-medium">Gerencie os pratos, categorias e preços do Chef Gourmet.</p>
          </div>
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-[20px] font-bold shadow hover:bg-orange-700 transition-all"
          >
            <Plus size={17} />
            Novo Prato
          </button>
        </div>

        <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-gray-50">
            <div className="relative max-w-xl">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar pratos..."
                className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-transparent focus:border-orange-600/30 focus:bg-white rounded-[16px] outline-none font-bold text-sm transition-all"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-orange-600" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum prato cadastrado ainda.</p>
          ) : (
            <>
            {/* Cards — mobile/tablet */}
            <div className="md:hidden divide-y divide-gray-50">
              {filtered.map((item) => (
                <div key={`card-${item.id}`} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 truncate">{item.nome_prato}</p>
                      {item.chef?.full_name && (
                        <p className="text-xs text-gray-400 font-medium mt-0.5">{item.chef.full_name}</p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-widest ${
                        item.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {item.is_active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-600">
                      {CATEGORIA_LABEL[item.categoria] || item.categoria || '—'}
                    </span>
                    <span className="text-sm font-bold text-gray-900">R$ {Number(item.preco).toFixed(2)}</span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => openEdit(item)}
                      className="p-2 text-gray-400 hover:text-orange-600 bg-white hover:bg-orange-50 rounded-lg transition-colors border border-gray-100 shadow-sm"
                    >
                      <Edit2 size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-2 text-gray-400 hover:text-red-600 bg-white hover:bg-red-50 rounded-lg transition-colors border border-gray-100 shadow-sm"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabela — md e acima */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Prato</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Categoria</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Preço</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Status</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{item.nome_prato}</p>
                      {item.chef?.full_name && (
                        <p className="text-xs text-gray-400 font-medium mt-0.5">{item.chef.full_name}</p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-600">
                      {CATEGORIA_LABEL[item.categoria] || item.categoria || '—'}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">R$ {Number(item.preco).toFixed(2)}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-widest ${
                          item.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {item.is_active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(item)}
                          className="p-2 text-gray-400 hover:text-orange-600 bg-white hover:bg-orange-50 rounded-lg transition-colors border border-gray-100 shadow-sm"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-2 text-gray-400 hover:text-red-600 bg-white hover:bg-red-50 rounded-lg transition-colors border border-gray-100 shadow-sm"
                        >
                          <Trash2 size={16} />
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
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar Prato' : 'Novo Prato'}
        subtitle="Chef Gourmet"
        size="xl"
        footer={
          <>
            <button onClick={() => setModalOpen(false)} className={MODAL_BTN_SECONDARY}>
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving} className={MODAL_BTN_PRIMARY}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              Salvar
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-10">
          {/* ── Formulário ───────────────────────────────────────── */}
          <div className="space-y-5">
            <div>
              <label className={MODAL_LABEL}>Foto do Prato</label>
              <div className="flex items-center gap-3 mb-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="flex items-center gap-2 px-5 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-100 rounded-2xl font-bold text-sm text-gray-700 transition-all disabled:opacity-60"
                >
                  {uploadingImage ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
                  {uploadingImage ? 'Enviando...' : 'Enviar foto'}
                </button>
                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                {form.imagem_url && (
                  <button type="button" onClick={() => setForm({ ...form, imagem_url: '' })} className="text-xs font-bold text-red-500 hover:text-red-700">
                    Remover
                  </button>
                )}
              </div>
              <input
                type="text"
                value={form.imagem_url}
                onChange={(e) => setForm({ ...form, imagem_url: e.target.value })}
                className={`${MODAL_INPUT} font-mono text-xs`}
                placeholder="Ou cole a URL da imagem..."
              />
            </div>
            <div>
              <label className={MODAL_LABEL}>Nome do Prato</label>
              <input
                type="text"
                value={form.nome_prato}
                onChange={(e) => setForm({ ...form, nome_prato: e.target.value })}
                className={MODAL_INPUT}
                placeholder="Ex: Risoto de Funghi"
              />
            </div>
            <div>
              <label className={MODAL_LABEL}>Descrição</label>
              <textarea
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                className={MODAL_TEXTAREA}
                rows={3}
                placeholder="Ingredientes e detalhes do prato"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={MODAL_LABEL}>Preço (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.preco}
                  onChange={(e) => setForm({ ...form, preco: e.target.value })}
                  className={MODAL_INPUT}
                  placeholder="0,00"
                />
              </div>
              <div>
                <label className={MODAL_LABEL}>Categoria</label>
                <select
                  value={form.categoria}
                  onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                  className={MODAL_SELECT}
                >
                  {CATEGORIAS.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORIA_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className={MODAL_LABEL}>Chef Responsável</label>
              <select
                value={form.chef_id}
                onChange={(e) => setForm({ ...form, chef_id: e.target.value })}
                className={MODAL_SELECT}
              >
                <option value="">Sem chef definido</option>
                {chefs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || c.business_name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="w-5 h-5 rounded accent-orange-600"
              />
              <span className="text-sm font-bold text-gray-700">Prato ativo no cardápio</span>
            </label>
          </div>

          {/* ── Preview: como vai aparecer no cardápio ──────────────── */}
          <div className="lg:sticky lg:top-0">
            <p className={MODAL_LABEL}>Preview no Cardápio</p>
            <div className="bg-[#f8f9f8] rounded-[28px] border border-gray-100 overflow-hidden shadow-sm">
              <div className="aspect-[4/3] bg-gradient-to-br from-orange-50 to-orange-100 relative flex items-center justify-center overflow-hidden">
                {form.imagem_url ? (
                  <img src={form.imagem_url} alt={form.nome_prato || 'Prato'} className="w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
                ) : (
                  <UtensilsCrossed size={40} className="text-orange-300" />
                )}
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/90 text-orange-700 shadow-sm">
                  {CATEGORIA_LABEL[form.categoria] || form.categoria}
                </span>
                {!form.is_active && (
                  <span className="absolute top-3 right-3 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-gray-900/80 text-white shadow-sm">
                    Indisponível
                  </span>
                )}
              </div>
              <div className="p-6 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-gray-400">
                  <ChefHat size={13} />
                  {chefs.find((c) => c.id === form.chef_id)?.full_name ||
                    chefs.find((c) => c.id === form.chef_id)?.business_name ||
                    'Sem chef definido'}
                </div>
                <h3 className="text-xl font-black text-gray-900 leading-tight">
                  {form.nome_prato || 'Nome do prato'}
                </h3>
                <p className="text-sm text-gray-500 font-medium leading-relaxed line-clamp-3">
                  {form.descricao || 'A descrição do prato aparecerá aqui.'}
                </p>
                <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                  <span className="text-lg font-black text-orange-700">
                    R$ {form.preco ? Number(form.preco).toFixed(2) : '0,00'}
                  </span>
                  <span className="px-5 py-2.5 bg-orange-600 text-white rounded-2xl font-bold text-sm">
                    Pedir
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
