'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus, Edit2, Trash2, TrendingUp, Package, ToggleLeft, ToggleRight,
  Loader2, Camera, Save
} from 'lucide-react';
import Modal from '@/components/admin/Modal';
import { supabase } from '@/lib/supabase';
import { fetchProductsAction, saveProductAction, deleteProductAction, toggleProductActiveAction, getCategoriesAction, getProducerIdAction } from '@/actions/products';

type ServiceType = 'prato' | 'servico';

// Mapear Product do banco
interface Product {
  id: string;
  title: string;
  description: string | null;
  price: number;
  unit: string;
  category_id: string | null;
  is_active: boolean;
  image_url: string | null;
  producer_id: string;
}

export default function ChefServicosPage() {
  const [services, setServices] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editService, setEditService] = useState<Product | null>(null);
  const [deleteService, setDeleteService] = useState<Product | null>(null);
  const [producerId, setProducerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);

  const emptyForm = { title: '', type: 'prato' as ServiceType, description: '', price: '', category_id: '', image_url: '' };
  const [form, setForm] = useState(emptyForm);

  const fileRef = useRef<HTMLInputElement>(null);

  // Load categories
  useEffect(() => {
    getCategoriesAction().then(res => {
      if (res.success && res.data?.length) {
        setCategories(res.data.filter((c: any) => !c.parent_id));
      }
    });
  }, []);

  // Load Producer ID
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id;
      if (!uid) return;
      const res = await getProducerIdAction();
      if (res.success) setProducerId(res.producerId);
    });
  }, []);

  // Fetch Products
  const fetchServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchProductsAction();
      if (res.success) {
        setServices((res.data || []) as Product[]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (producerId) fetchServices();
  }, [producerId, fetchServices]);

  // Handle Photo Upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const path = `products/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('product-images').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('product-images').getPublicUrl(path);
      setForm(f => ({ ...f, image_url: data.publicUrl }));
    } catch {
      const reader = new FileReader();
      reader.onloadend = () => setForm(f => ({ ...f, image_url: reader.result as string }));
      reader.readAsDataURL(file);
    }
  };

  const filtered = services; // Pode adicionar filtro por abas no futuro

  const toggleActive = async (id: string, current: boolean) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, is_active: !current } : s));
    const res = await toggleProductActiveAction(id, !current);
    if (!res.success) {
      alert('Erro ao alterar status: ' + res.error);
      setServices(prev => prev.map(s => s.id === id ? { ...s, is_active: current } : s));
    }
  };

  const handleDelete = async () => {
    if (deleteService) {
      const res = await deleteProductAction(deleteService.id);
      if (res.success) {
        setServices(s => s.filter(x => x.id !== deleteService.id));
      } else {
        alert('Erro ao excluir: ' + res.error);
      }
      setDeleteService(null);
    }
  };

  const handleSave = async (editId?: string) => {
    if (!form.title.trim() || !producerId) return;
    setSaving(true);
    try {
      const base = {
        title: form.title.trim(),
        description: form.description || null,
        category_id: form.category_id || null,
        is_active: true,
        image_url: form.image_url || null,
        producer_id: producerId,
        price: form.price ? parseFloat(form.price) : 0,
        unit: form.type === 'servico' ? 'serviço' : 'porção'
      };

      const res = await saveProductAction({ base, isVariable: false, variations: [], editId: editId || null });
      if (!res.success) throw new Error(res.error);

      await fetchServices();
      setIsAddOpen(false);
      setEditService(null);
      setForm(emptyForm);
    } catch (e: any) {
      alert('Erro ao salvar: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (p: Product) => {
    setForm({
      title: p.title,
      type: p.unit === 'serviço' ? 'servico' : 'prato',
      description: p.description || '',
      price: String(p.price || 0),
      category_id: p.category_id || '',
      image_url: p.image_url || ''
    });
    setEditService(p);
  };

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight mb-2">Minha Loja</h1>
            <p className="text-gray-500 font-medium">Gerencie seus pratos prontos e serviços gastronômicos.</p>
          </div>
          <button
            onClick={() => { setForm(emptyForm); setIsAddOpen(true); }}
            className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center gap-2"
          >
            <Plus size={20} />
            Novo Prato / Serviço
          </button>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Itens Ativos', value: services.filter(s => s.is_active).length, icon: Package, color: 'text-green-700', bg: 'bg-green-50' },
            { label: 'Itens Pausados', value: services.filter(s => !s.is_active).length, icon: Package, color: 'text-orange-600', bg: 'bg-orange-50' },
            { label: 'Total de Itens', value: services.length, icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-50' },
          ].map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="bg-white rounded-[28px] border border-gray-100 p-6 shadow-sm flex items-center gap-4">
              <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center shrink-0`}>
                <Icon size={22} className={color} />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
                <p className="text-2xl font-black text-gray-900">{loading ? '...' : value}</p>
              </div>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="animate-spin text-green-700" size={32} />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filtered.map(service => (
              <div key={service.id} className={`bg-white rounded-[32px] border overflow-hidden group shadow-sm hover:shadow-lg transition-all duration-300 ${service.is_active ? 'border-gray-100' : 'border-gray-200 opacity-70'}`}>
                <div className="aspect-video relative overflow-hidden bg-gray-100">
                  {service.image_url ? (
                    <img src={service.image_url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" alt={service.title} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Package size={32} className="text-gray-300" />
                    </div>
                  )}
                  <div className="absolute top-4 left-4">
                    <span className={`px-2.5 py-1 rounded-xl text-[9px] font-black uppercase tracking-widest ${service.unit === 'serviço' ? 'bg-purple-600 text-white' : 'bg-[#fc6c29] text-white'}`}>
                      {service.unit === 'serviço' ? 'Serviço' : 'Prato'}
                    </span>
                  </div>
                  <div className="absolute top-4 right-4">
                    <button onClick={() => toggleActive(service.id, service.is_active)} className="w-9 h-9 bg-white rounded-xl shadow-md flex items-center justify-center">
                      {service.is_active
                        ? <ToggleRight size={20} className="text-green-700" />
                        : <ToggleLeft size={20} className="text-gray-400" />}
                    </button>
                  </div>
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                    <button onClick={() => openEdit(service)} className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-gray-900 hover:bg-green-700 hover:text-white transition-all">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => setDeleteService(service)} className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-red-600 hover:bg-red-600 hover:text-white transition-all">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="p-6 space-y-3">
                  <div>
                    <h3 className="font-black text-gray-900 leading-tight">{service.title}</h3>
                    <p className="text-xs text-gray-400 font-medium mt-1 line-clamp-2">{service.description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-gray-50">
                    <div>
                      <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Preço</p>
                      <p className="text-xl font-black text-gray-900">R$ {Number(service.price).toFixed(2).replace('.', ',')}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Add card */}
            <div onClick={() => { setForm(emptyForm); setIsAddOpen(true); }} className="bg-gray-50 rounded-[32px] border-2 border-dashed border-gray-200 flex flex-col items-center justify-center p-10 text-center group hover:border-green-600 cursor-pointer transition-all">
              <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-gray-300 group-hover:text-green-700 shadow-sm mb-4 transition-all group-hover:scale-110">
                <Plus size={32} />
              </div>
              <p className="font-black text-gray-900 mb-1">Adicionar Item</p>
              <p className="text-xs text-gray-400">Prato ou serviço gastronômico</p>
            </div>
          </div>
        )}

        {/* MODAL: Adicionar */}
        <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Novo Prato / Serviço">
          <div className="space-y-6">
            <div 
              onClick={() => fileRef.current?.click()}
              className="w-full h-36 bg-gray-50 border-2 border-dashed border-gray-200 rounded-[24px] flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-green-600 transition-all group overflow-hidden relative">
              {form.image_url ? (
                <img src={form.image_url} className="w-full h-full object-cover" alt="Preview" />
              ) : (
                <>
                  <Camera size={28} className="text-gray-300 group-hover:text-green-600 transition-colors" />
                  <p className="text-xs font-black text-gray-400 uppercase tracking-widest">Adicionar Foto</p>
                </>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />

            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Nome</label>
                <input type="text" placeholder="Ex: Risoto Premium" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Tipo</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as ServiceType }))}
                  className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                  <option value="prato">Prato Pronto</option>
                  <option value="servico">Serviço</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Preço (R$)</label>
                <input type="number" step="0.01" placeholder="0,00" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="col-span-2 space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Categoria (Opcional)</label>
                <select value={form.category_id} onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                  <option value="">Selecione a categoria</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Descrição</label>
              <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Descreva seu prato ou serviço..."
                className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[24px] outline-none font-medium text-sm min-h-[100px] resize-none transition-all" />
            </div>
            <div className="flex gap-4 pt-2">
              <button onClick={() => setIsAddOpen(false)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
              <button disabled={saving} onClick={() => handleSave()} className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Publicar
              </button>
            </div>
          </div>
        </Modal>

        {/* MODAL: Editar */}
        <Modal isOpen={!!editService} onClose={() => setEditService(null)} title="Editar Item">
          {editService && (
            <div className="space-y-6">
              <div 
                onClick={() => fileRef.current?.click()}
                className="w-full h-36 bg-gray-50 border-2 border-dashed border-gray-200 rounded-[24px] flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-green-600 transition-all group overflow-hidden relative">
                {form.image_url ? (
                  <img src={form.image_url} className="w-full h-full object-cover" alt="Preview" />
                ) : (
                  <>
                    <Camera size={28} className="text-gray-300 group-hover:text-green-600 transition-colors" />
                    <p className="text-xs font-black text-gray-400 uppercase tracking-widest">Alterar Foto</p>
                  </>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Nome</label>
                  <input type="text" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                    className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Tipo</label>
                  <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as ServiceType }))}
                    className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                    <option value="prato">Prato Pronto</option>
                    <option value="servico">Serviço</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Preço (R$)</label>
                  <input type="number" step="0.01" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                    className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Descrição</label>
                <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[24px] outline-none font-medium text-sm min-h-[100px] resize-none transition-all" />
              </div>
              <div className="flex gap-4 pt-2">
                <button onClick={() => setEditService(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button disabled={saving} onClick={() => handleSave(editService.id)} className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                  {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Salvar
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* MODAL: Excluir */}
        <Modal isOpen={!!deleteService} onClose={() => setDeleteService(null)} title="Excluir Item">
          {deleteService && (
            <div className="space-y-6 text-center">
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={36} className="text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900 mb-2">Tem certeza?</h3>
                <p className="text-gray-500 font-medium">Excluir <strong className="text-gray-900">"{deleteService.title}"</strong>?</p>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setDeleteService(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button onClick={handleDelete} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Excluir</button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
