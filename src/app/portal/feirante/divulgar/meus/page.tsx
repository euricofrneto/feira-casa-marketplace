'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { StatusBadge, PlatformBadge } from '../shared';
import type { PlatformId, StatusType } from '../shared';
import { Megaphone, BarChart2, TrendingUp, Image, X, Eye, Trash2, Loader2, Plus, Edit2, Upload, Check } from 'lucide-react';
import { fetchAdsAction, deleteAdAction, updateAdAction } from '@/actions/feirante_pages';
import { uploadImageAction } from '@/actions/upload';
import Link from 'next/link';

interface DbAd {
  id: string;
  title: string;
  subtitle: string | null;
  cta: string | null;
  link_type: 'loja' | 'url';
  target_id: string | null;
  platform: PlatformId;
  status: StatusType;
  impressoes: number;
  ctr: number | null;
  starts_at: string | null;
  ends_at: string | null;
  updated_at: string;
  note: string | null;
  image_url: string | null;
  mobile_image_url: string | null;
}

const FIELD = 'w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none font-bold text-sm focus:border-[#125d30]/50 transition-colors';
const LABEL = 'text-[11px] font-black uppercase tracking-widest text-gray-400 block mb-1.5';

function computeVigencia(ad: DbAd): string {
  if (ad.status === 'Encerrado') {
    const date = ad.ends_at
      ? new Date(ad.ends_at).toLocaleDateString('pt-BR')
      : ad.updated_at
        ? new Date(ad.updated_at).toLocaleDateString('pt-BR')
        : '—';
    return `encerrado ${date}`;
  }
  if (ad.status === 'Rejeitado') {
    const date = ad.updated_at
      ? new Date(ad.updated_at).toLocaleDateString('pt-BR')
      : '—';
    return `rejeitado ${date}`;
  }
  if (ad.ends_at) {
    return `até ${new Date(ad.ends_at).toLocaleDateString('pt-BR')}`;
  }
  return 'vigência não definida';
}

export default function MeusAnunciosPage() {
  const [ads, setAds] = useState<DbAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editingAd, setEditingAd] = useState<DbAd | null>(null);
  const [editForm, setEditForm] = useState({ title: '', subtitle: '', cta: '', imageUrlWeb: '', imageUrlMobile: '' });
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingWeb, setUploadingWeb] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);

  const openEdit = (ad: DbAd) => {
    setEditForm({
      title: ad.title,
      subtitle: ad.subtitle || '',
      cta: ad.cta || '',
      imageUrlWeb: ad.image_url || '',
      imageUrlMobile: ad.mobile_image_url || '',
    });
    setEditingAd(ad);
  };

  const handleFileUpload = async (file: File, target: 'web' | 'mobile') => {
    const setUploading = target === 'web' ? setUploadingWeb : setUploadingMobile;
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await uploadImageAction({ base64, fileName: file.name, folder: 'ads', bucket: 'banners' });
      if (res.success && res.url) {
        setEditForm(f => target === 'web' ? { ...f, imageUrlWeb: res.url! } : { ...f, imageUrlMobile: res.url! });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingAd || !editForm.title.trim()) return;
    setSavingEdit(true);
    try {
      const res = await updateAdAction(editingAd.id, editForm);
      if (!res.success) throw new Error(res.error);
      setAds(prev => prev.map(a => a.id === editingAd.id ? {
        ...a,
        title: editForm.title,
        subtitle: editForm.subtitle || null,
        cta: editForm.cta || null,
        image_url: editForm.imageUrlWeb || null,
        mobile_image_url: editForm.imageUrlMobile || null,
        status: 'Em Análise' as StatusType,
        note: null,
      } : a));
      setEditingAd(null);
    } catch (error: any) {
      alert(error.message || 'Erro ao salvar edição.');
    } finally {
      setSavingEdit(false);
    }
  };

  useEffect(() => {
    fetchAdsAction().then(res => {
      if (res.success) setAds(res.ads as DbAd[]);
      setLoading(false);
    });
  }, []);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const res = await deleteAdAction(id);
    if (res.success) setAds(prev => prev.filter(a => a.id !== id));
    setDeletingId(null);
  };

  const totalImpress = ads.reduce((s, a) => s + (a.impressoes || 0), 0);
  const ctrValues = ads.filter(a => a.ctr !== null).map(a => a.ctr as number);
  const ctrMedio = ctrValues.length
    ? (ctrValues.reduce((s, v) => s + v, 0) / ctrValues.length).toFixed(1)
    : '0';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={28} className="animate-spin text-[#125d30]" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3 mb-6">
        {[
          { label: 'Total de Anúncios', value: String(ads.length), icon: Megaphone },
          { label: 'Impressões Acumuladas', value: totalImpress.toLocaleString('pt-BR'), icon: BarChart2 },
          { label: 'CTR Médio', value: `${ctrMedio}%`, icon: TrendingUp },
        ].map(stat => (
          <div key={stat.label} className="flex items-center gap-3 bg-white border border-gray-100 rounded-[18px] px-4 py-3 shadow-sm">
            <div className="w-8 h-8 rounded-full bg-[#125d30]/10 flex items-center justify-center shrink-0">
              <stat.icon size={16} className="text-[#125d30]" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">{stat.label}</p>
              <p className="text-lg font-black text-gray-900">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      {ads.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-[24px] border border-dashed border-gray-200">
          <div className="w-16 h-16 bg-[#125d30]/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Megaphone size={28} className="text-[#125d30]" />
          </div>
          <p className="font-bold text-gray-700 mb-1">Nenhum anúncio criado ainda.</p>
          <p className="text-sm text-gray-400 mb-5">Crie seu primeiro anúncio para aumentar a visibilidade da sua banca.</p>
          <Link
            href="/portal/feirante/divulgar/criar"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#125d30] text-white rounded-2xl font-bold text-sm hover:bg-[#0e4a26] transition-colors"
          >
            <Plus size={16} /> Criar Anúncio
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {ads.map(ad => (
            <div key={ad.id} className="bg-white border border-gray-100 rounded-[20px] shadow-sm p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-20 h-10 rounded-[10px] bg-gradient-to-br from-green-100 to-emerald-200 flex items-center justify-center shrink-0">
                <Image size={18} className="text-[#125d30]/40" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900 text-sm truncate">{ad.title}</p>
                {ad.note && (
                  <p className="text-[11px] text-red-500 font-medium mt-0.5 flex items-center gap-1">
                    <X size={10} /> {ad.note}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mt-2">
                  <PlatformBadge platform={ad.platform} />
                  <StatusBadge status={ad.status} />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-center shrink-0">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Impressões</p>
                  <p className="text-base font-black text-gray-800">
                    {ad.impressoes > 0 ? ad.impressoes.toLocaleString('pt-BR') : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">CTR</p>
                  <p className="text-base font-black text-gray-800">
                    {ad.ctr !== null ? `${ad.ctr}%` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Vigência</p>
                  <p className="text-[11px] font-bold text-gray-500 whitespace-nowrap">{computeVigencia(ad)}</p>
                </div>
              </div>

              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => {
                    const imageUrl = ad.image_url || ad.mobile_image_url;
                    if (imageUrl) window.open(imageUrl, '_blank');
                    else alert('Este anúncio ainda não tem uma imagem enviada.');
                  }}
                  className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors flex items-center justify-center"
                  title="Visualizar"
                >
                  <Eye size={16} className="text-gray-500" />
                </button>
                {ad.status !== 'Encerrado' && (
                  <button
                    onClick={() => openEdit(ad)}
                    className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors flex items-center justify-center"
                    title="Editar"
                  >
                    <Edit2 size={15} className="text-gray-500" />
                  </button>
                )}
                {(ad.status === 'Encerrado' || ad.status === 'Rejeitado') && (
                  <button
                    onClick={() => handleDelete(ad.id)}
                    disabled={deletingId === ad.id}
                    className="w-9 h-9 rounded-full bg-red-50 hover:bg-red-100 transition-colors flex items-center justify-center disabled:opacity-50"
                    title="Remover"
                  >
                    {deletingId === ad.id
                      ? <Loader2 size={14} className="animate-spin text-red-500" />
                      : <Trash2 size={16} className="text-red-500" />
                    }
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: Editar anúncio — createPortal pro document.body (mesmo
          motivo do modal de "Solicitação enviada" nesta mesma área: um
          ancestral vira containing block e espreme um modal fixed renderizado
          in-place). */}
      {editingAd && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setEditingAd(null)}>
          <div onClick={e => e.stopPropagation()} className="bg-white rounded-[28px] shadow-2xl p-8 w-[90vw] max-w-2xl relative animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <button onClick={() => setEditingAd(null)} className="absolute top-6 right-6 w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200">
              <X size={16} />
            </button>
            <h3 className="text-xl font-black text-gray-900 mb-1">Editar Anúncio</h3>
            <p className="text-xs text-gray-400 font-medium mb-6">Editar reenvia o anúncio para análise do admin antes de voltar a ficar ativo.</p>

            <div className="space-y-4">
              <div>
                <label className={LABEL}>Título</label>
                <input value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} className={FIELD} />
              </div>
              <div>
                <label className={LABEL}>Subtítulo</label>
                <input value={editForm.subtitle} onChange={e => setEditForm(f => ({ ...f, subtitle: e.target.value }))} className={FIELD} />
              </div>
              <div>
                <label className={LABEL}>Texto do botão (CTA)</label>
                <input value={editForm.cta} onChange={e => setEditForm(f => ({ ...f, cta: e.target.value }))} placeholder="Ver Banca" className={FIELD} />
              </div>
              <div>
                <label className={LABEL}>Imagem Desktop</label>
                <label className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] cursor-pointer hover:border-gray-400 transition-all w-fit">
                  {uploadingWeb ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                  <span className="text-sm font-bold text-gray-700">{uploadingWeb ? 'Enviando...' : 'Trocar imagem'}</span>
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingWeb}
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f, 'web'); }} />
                </label>
                {editForm.imageUrlWeb && (
                  <div className="mt-2 rounded-xl overflow-hidden h-24 bg-gray-100">
                    <img src={editForm.imageUrlWeb} className="w-full h-full object-cover" alt="preview" />
                  </div>
                )}
              </div>
              <div>
                <label className={LABEL}>Imagem Mobile</label>
                <label className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] cursor-pointer hover:border-gray-400 transition-all w-fit">
                  {uploadingMobile ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                  <span className="text-sm font-bold text-gray-700">{uploadingMobile ? 'Enviando...' : 'Trocar imagem'}</span>
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingMobile}
                    onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f, 'mobile'); }} />
                </label>
                {editForm.imageUrlMobile && (
                  <div className="mt-2 rounded-xl overflow-hidden h-24 w-[160px] bg-gray-100">
                    <img src={editForm.imageUrlMobile} className="w-full h-full object-cover" alt="preview mobile" />
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button onClick={() => setEditingAd(null)} className="flex-1 py-3 bg-gray-100 rounded-2xl font-bold text-gray-700 hover:bg-gray-200 transition-colors">Cancelar</button>
              <button onClick={handleSaveEdit} disabled={savingEdit || !editForm.title.trim()}
                className="flex-1 py-3 bg-[#125d30] text-white rounded-2xl font-bold hover:bg-[#0e4a26] transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {savingEdit ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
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
