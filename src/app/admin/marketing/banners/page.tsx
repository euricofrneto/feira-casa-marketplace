'use client';

import { useState, useEffect } from 'react';
import {
  Plus, Eye, Edit2, Trash2, ToggleLeft, ToggleRight,
  Image, ArrowUp, ArrowDown, Monitor, Layers, DollarSign,
  CheckCircle2, X, Info, ChevronRight, ExternalLink,
  RefreshCw, Smartphone, Globe, Upload, Loader2, Search,
  Clock, XCircle, Store,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import {
  DEFAULT_PACKAGES,
  ANUNCIANTE_CONFIG, BADGE_STYLES, mapDbBanner, mapFormToDbBanner,
} from '@/lib/ads-data';
import type { AdBanner, AdPackage, AdBannerType, AnuncianteType, BannerPlataforma } from '@/lib/ads-data';
import { fetchBannersAction, saveBannerAction, deleteBannerAction, fetchPendingAdsAction, approveAdAction, rejectAdAction, fetchContentBannersAction, saveContentBannerAction, deleteContentBannerAction } from '@/actions/banners';
import { uploadImageAction } from '@/actions/upload';
import { supabase, getTableName } from '@/lib/supabase';

type Tab = 'rotacao' | 'conteudo' | 'aprovacao' | 'slots' | 'pacotes';

type ContentBanner = {
  id: string;
  title: string | null;
  image_url: string;
  link_url: string | null;
  position: string;
  active: boolean;
};

const BLANK_CONTENT_FORM = { title: '', image_url: '', link_url: '', position: 'mid-content', active: true };

type PendingAd = {
  id: string;
  title: string;
  subtitle: string | null;
  cta: string | null;
  image_url: string | null;
  mobile_image_url: string | null;
  link_type: string;
  platform: string;
  created_at: string;
  producer: { stall_name: string } | null;
};

const FIXED_SLOTS = [
  { id: 's1', posicao: 'Sidebar Superior', dimensao: '300×250px', anunciante: 'FazendaOrg',    valorMensal: 900,  impressoes: 22100, ctr: 3.1, ativo: true,  vigenciaFim: '2026-05-31' },
  { id: 's2', posicao: 'Sidebar Inferior', dimensao: '300×250px', anunciante: '—',              valorMensal: 0,    impressoes: 0,     ctr: 0,   ativo: false, vigenciaFim: '' },
  { id: 's3', posicao: 'Footer Banner',    dimensao: '1200×90px', anunciante: 'NutriChef',     valorMensal: 650,  impressoes: 31400, ctr: 1.8, ativo: true,  vigenciaFim: '2026-05-28' },
  { id: 's4', posicao: 'Popup Homepage',   dimensao: '600×400px', anunciante: '—',              valorMensal: 0,    impressoes: 0,     ctr: 0,   ativo: false, vigenciaFim: '' },
  { id: 's5', posicao: 'Mid-Content',      dimensao: '728×90px',  anunciante: 'Mercado Fresco', valorMensal: 480,  impressoes: 14200, ctr: 2.2, ativo: true,  vigenciaFim: '2026-05-20' },
];

const BADGE_TYPE_OPTIONS: { value: AdBannerType; label: string }[] = [
  { value: 'oferta',      label: 'Oferta do Dia (laranja)' },
  { value: 'patrocinado', label: 'Patrocinado (escuro)'    },
  { value: 'destaque',    label: 'Destaque (verde)'        },
  { value: 'novo',        label: 'Novo (azul)'             },
];

const TIPO_OPTIONS: { value: AnuncianteType; label: string }[] = [
  { value: 'feirante',    label: 'Feirante'    },
  { value: 'chef',        label: 'Chef'        },
  { value: 'restaurante', label: 'Restaurante' },
  { value: 'atacadista',  label: 'Atacadista'  },
];

const BLANK_FORM = {
  titulo: '', subtitulo: '', cta: 'Saiba Mais', badge: 'PATROCINADO',
  badgeType: 'patrocinado' as AdBannerType, imageUrl: '', linkUrl: '',
  anunciante: '', anuncianteType: 'feirante' as AnuncianteType,
  isAd: true, vigenciaFim: '', packageId: '',
  plataforma: 'web' as BannerPlataforma,
  mobileImageUrl: '', linkType: 'url', targetId: '',
};

const PLATAFORMA_CONFIG: Record<BannerPlataforma, {
  label: string; icon: React.ElementType; bg: string; text: string; border: string;
  specs: { label: string; dim: string }[];
}> = {
  web: {
    label: 'Web (Desktop)', icon: Monitor,
    bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200',
    specs: [
      { label: 'Hero Rotativo', dim: '1200 × 400 px' },
      { label: 'Sidebar', dim: '300 × 250 px' },
      { label: 'Rodapé', dim: '1200 × 90 px' },
      { label: 'Mid-content', dim: '728 × 90 px' },
    ],
  },
  mobile: {
    label: 'Mobile (App)', icon: Smartphone,
    bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200',
    specs: [
      { label: 'Card no Feed', dim: '375 × 200 px' },
      { label: 'Story', dim: '375 × 812 px' },
      { label: 'Notificação', dim: '360 × 64 px' },
      { label: 'Rodapé App', dim: '320 × 50 px' },
    ],
  },
  ambos: {
    label: 'Web + Mobile', icon: Globe,
    bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200',
    specs: [
      { label: 'Hero Web', dim: '1200 × 400 px' },
      { label: 'Feed Mobile', dim: '375 × 200 px' },
      { label: 'Sidebar Web', dim: '300 × 250 px' },
      { label: 'Notif. App', dim: '360 × 64 px' },
    ],
  },
};

export default function AdminBannersPage() {
  const [tab, setTab]         = useState<Tab>('rotacao');
  const [banners, setBanners] = useState<AdBanner[]>([]);
  const [slots, setSlots]     = useState(FIXED_SLOTS);
  const [packages]            = useState<AdPackage[]>(DEFAULT_PACKAGES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);

  const [editBanner, setEditBanner]       = useState<AdBanner | null>(null);
  const [addOpen, setAddOpen]             = useState(false);
  const [deleteTarget, setDeleteTarget]   = useState<string | null>(null);
  const [previewBanner, setPreviewBanner] = useState<AdBanner | null>(null);
  const [form, setForm] = useState(BLANK_FORM);

  const [uploadingWeb, setUploadingWeb]     = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);
  const [storeQuery, setStoreQuery]   = useState('');
  const [storeResults, setStoreResults] = useState<{ id: string; stall_name: string }[]>([]);
  const [storeSearching, setStoreSearching] = useState(false);

  const [contentBanners, setContentBanners] = useState<ContentBanner[]>([]);
  const [loadingContent, setLoadingContent] = useState(true);
  const [contentModalOpen, setContentModalOpen] = useState(false);
  const [editingContentId, setEditingContentId] = useState<string | null>(null);
  const [contentForm, setContentForm] = useState(BLANK_CONTENT_FORM);
  const [uploadingContentImage, setUploadingContentImage] = useState(false);
  const [contentDeleteTarget, setContentDeleteTarget] = useState<string | null>(null);

  const [pendingAds, setPendingAds] = useState<PendingAd[]>([]);
  const [loadingPending, setLoadingPending] = useState(true);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PendingAd | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const loadBanners = async () => {
    setLoading(true);
    const res = await fetchBannersAction();
    if (res.success) setBanners(res.banners.map(mapDbBanner));
    setLoading(false);
  };

  const loadPendingAds = async () => {
    setLoadingPending(true);
    const res = await fetchPendingAdsAction();
    if (res.success) setPendingAds(res.ads as PendingAd[]);
    setLoadingPending(false);
  };

  const loadContentBanners = async () => {
    setLoadingContent(true);
    const res = await fetchContentBannersAction();
    if (res.success) setContentBanners(res.banners as ContentBanner[]);
    setLoadingContent(false);
  };

  useEffect(() => { loadBanners(); loadPendingAds(); loadContentBanners(); }, []);

  const openAddContent = () => { setContentForm(BLANK_CONTENT_FORM); setEditingContentId(null); setContentModalOpen(true); };
  const openEditContent = (b: ContentBanner) => {
    setContentForm({ title: b.title || '', image_url: b.image_url, link_url: b.link_url || '', position: b.position, active: b.active });
    setEditingContentId(b.id);
    setContentModalOpen(true);
  };

  const handleContentImageUpload = async (file: File) => {
    setUploadingContentImage(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await uploadImageAction({ base64, fileName: file.name, folder: 'content', bucket: 'banners' });
      if (res.success && res.url) setContentForm(f => ({ ...f, image_url: res.url! }));
    } finally {
      setUploadingContentImage(false);
    }
  };

  const handleSaveContent = async () => {
    if (!contentForm.image_url) { alert('Envie uma imagem pro banner.'); return; }
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...contentForm, link_url: contentForm.link_url || null, title: contentForm.title || null };
      if (editingContentId) payload.id = editingContentId;
      const res = await saveContentBannerAction(payload);
      if (!res.success) { alert('Erro ao salvar: ' + res.error); return; }
      await loadContentBanners();
      setContentModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleContentActive = async (b: ContentBanner) => {
    setContentBanners(prev => prev.map(x => x.id === b.id ? { ...x, active: !x.active } : x));
    await saveContentBannerAction({ id: b.id, active: !b.active });
  };

  const deleteContentBanner = async (id: string) => {
    setContentBanners(prev => prev.filter(b => b.id !== id));
    setContentDeleteTarget(null);
    await deleteContentBannerAction(id);
  };

  const handleApprove = async (adId: string) => {
    setDecidingId(adId);
    const res = await approveAdAction(adId);
    setDecidingId(null);
    if (!res.success) { alert('Erro ao aprovar: ' + res.error); return; }
    setPendingAds(prev => prev.filter(a => a.id !== adId));
    loadBanners();
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setDecidingId(rejectTarget.id);
    const res = await rejectAdAction(rejectTarget.id, rejectNote.trim() || undefined);
    setDecidingId(null);
    if (!res.success) { alert('Erro ao rejeitar: ' + res.error); return; }
    setPendingAds(prev => prev.filter(a => a.id !== rejectTarget.id));
    setRejectTarget(null);
    setRejectNote('');
  };

  const toggleBanner = async (id: string) => {
    const banner = banners.find(b => b.id === id);
    if (!banner) return;
    setBanners(prev => prev.map(b => b.id === id ? { ...b, ativo: !b.ativo } : b));
    await saveBannerAction({ id, ativo: !banner.ativo });
  };

  const moveBanner = async (id: string, dir: 1 | -1) => {
    const idx = banners.findIndex(b => b.id === id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= banners.length) return;
    const arr = [...banners];
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    const reordered = arr.map((b, i) => ({ ...b, ordem: i }));
    setBanners(reordered);
    await Promise.all([
      saveBannerAction({ id: arr[idx].id, ordem: idx }),
      saveBannerAction({ id: arr[next].id, ordem: next }),
    ]);
  };

  const deleteBanner = async (id: string) => {
    setBanners(prev => prev.filter(b => b.id !== id));
    setDeleteTarget(null);
    await deleteBannerAction(id);
  };

  const openAdd = () => { setForm(BLANK_FORM); setStoreQuery(''); setStoreResults([]); setAddOpen(true); };

  const openEdit = (b: AdBanner) => {
    setForm({
      titulo: b.titulo, subtitulo: b.subtitulo, cta: b.cta,
      badge: b.badge, badgeType: b.badgeType, imageUrl: b.imageUrl,
      linkUrl: b.linkUrl, anunciante: b.anunciante ?? '',
      anuncianteType: b.anuncianteType ?? 'feirante',
      isAd: b.isAd, vigenciaFim: b.vigenciaFim ?? '', packageId: b.packageId ?? '',
      plataforma: b.plataforma ?? 'web',
      mobileImageUrl: b.mobileImageUrl ?? '', linkType: (b.linkType === 'loja' ? 'loja' : 'url'), targetId: b.targetId ?? '',
    });
    setStoreQuery('');
    setStoreResults([]);
    setEditBanner(b);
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
      const res = await uploadImageAction({ base64, fileName: file.name, folder: 'hero', bucket: 'banners' });
      if (res.success && res.url) {
        setForm(f => target === 'web' ? { ...f, imageUrl: res.url! } : { ...f, mobileImageUrl: res.url! });
      }
    } finally {
      setUploading(false);
    }
  };

  const searchStores = async (query: string) => {
    setStoreQuery(query);
    if (query.trim().length < 2) { setStoreResults([]); return; }
    setStoreSearching(true);
    const { data } = await supabase
      .from(getTableName('producers'))
      .select('id, stall_name')
      .ilike('stall_name', `%${query}%`)
      .limit(8);
    setStoreResults(data || []);
    setStoreSearching(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = mapFormToDbBanner(form);
      if (editBanner) {
        await saveBannerAction({ id: editBanner.id, ...payload });
      } else {
        await saveBannerAction({ ...payload, ativo: true, ordem: banners.length, impressoes: 0, cliques: 0 });
      }
      await loadBanners();
      setEditBanner(null);
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const activeCount   = banners.filter(b => b.ativo).length;
  const totalImp      = banners.reduce((a, b) => a + (b.impressoes ?? 0), 0);
  const totalRevenue  = slots.filter(s => s.ativo).reduce((a, s) => a + s.valorMensal, 0);

  // ── Shared form UI ──────────────────────────────────────────────────────────
  const BannerForm = (
    <div className="space-y-4">
      <div>
        <label className={MODAL_LABEL}>Título (opcional)</label>
        <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
          placeholder="Ex: Orgânicos certificados direto do campo"
          className={MODAL_INPUT} />
        <p className="text-[11px] text-gray-400 mt-1.5">
          Deixe em branco para um banner só com a imagem, sem sobreposição de texto — use quando os dizeres já estiverem na própria arte.
        </p>
      </div>
      <div>
        <label className={MODAL_LABEL}>Subtítulo</label>
        <input value={form.subtitulo} onChange={e => setForm(f => ({ ...f, subtitulo: e.target.value }))}
          placeholder="Uma frase de apoio ao título"
          className={MODAL_INPUT} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={MODAL_LABEL}>Texto do botão (CTA)</label>
          <input value={form.cta} onChange={e => setForm(f => ({ ...f, cta: e.target.value }))}
            placeholder="Ver Banca"
            className={MODAL_INPUT} />
        </div>
        <div>
          <label className={MODAL_LABEL}>Ação de clique</label>
          <select value={form.linkType || 'url'} onChange={e => setForm(f => ({ ...f, linkType: e.target.value }))} className={MODAL_SELECT}>
            <option value="url">URL Livre</option>
            <option value="loja">Loja de Feirante</option>
          </select>
        </div>
        <div>
          <label className={MODAL_LABEL}>{form.linkType === 'loja' ? 'Loja de destino' : 'URL de destino'}</label>
          {form.linkType === 'loja' ? (
            <div className="relative">
              <input value={storeQuery} onChange={e => searchStores(e.target.value)}
                placeholder="Buscar pelo nome da banca..."
                className={MODAL_INPUT} />
              {storeSearching && <Loader2 size={14} className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />}
              {storeResults.length > 0 && (
                <div className="mt-1 border border-gray-100 rounded-[14px] overflow-hidden shadow-sm">
                  {storeResults.map(s => (
                    <button key={s.id} type="button"
                      onClick={() => { setForm(f => ({ ...f, targetId: s.id })); setStoreQuery(s.stall_name); setStoreResults([]); }}
                      className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                      {s.stall_name}
                    </button>
                  ))}
                </div>
              )}
              {form.targetId && !storeResults.length && (
                <p className="text-[11px] text-green-700 font-bold mt-1.5 flex items-center gap-1">
                  <CheckCircle2 size={12} /> Loja selecionada
                </p>
              )}
            </div>
          ) : (
            <input value={form.linkUrl} onChange={e => setForm(f => ({ ...f, linkUrl: e.target.value }))}
              placeholder="/feirantes/minha-banca"
              className={MODAL_INPUT} />
          )}
        </div>
      </div>
      <div>
        <label className={MODAL_LABEL}>Imagem Desktop *</label>
        <label className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] cursor-pointer hover:border-gray-400 transition-all w-fit">
          {uploadingWeb ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          <span className="text-sm font-bold text-gray-700">{uploadingWeb ? 'Enviando...' : 'Enviar imagem (1200×400px)'}</span>
          <input type="file" accept="image/*" className="hidden" disabled={uploadingWeb}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f, 'web'); }} />
        </label>
        {form.imageUrl && (
          <div className="mt-2 rounded-xl overflow-hidden h-24 bg-gray-100">
            <img src={form.imageUrl} className="w-full h-full object-cover" alt="preview" />
          </div>
        )}
      </div>
      <div>
        <label className={MODAL_LABEL}>Imagem Mobile (Opcional)</label>
        <label className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] cursor-pointer hover:border-gray-400 transition-all w-fit">
          {uploadingMobile ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
          <span className="text-sm font-bold text-gray-700">{uploadingMobile ? 'Enviando...' : 'Enviar imagem (375×200px)'}</span>
          <input type="file" accept="image/*" className="hidden" disabled={uploadingMobile}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f, 'mobile'); }} />
        </label>
        {form.mobileImageUrl && (
          <div className="mt-2 rounded-xl overflow-hidden h-24 w-[160px] bg-gray-100">
            <img src={form.mobileImageUrl} className="w-full h-full object-cover" alt="preview mobile" />
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={MODAL_LABEL}>Tipo de badge</label>
          <select value={form.badgeType} onChange={e => setForm(f => ({ ...f, badgeType: e.target.value as AdBannerType }))}
            className={MODAL_SELECT}>
            {BADGE_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className={MODAL_LABEL}>Texto do badge</label>
          <input value={form.badge} onChange={e => setForm(f => ({ ...f, badge: e.target.value }))}
            placeholder="PATROCINADO"
            className={MODAL_INPUT} />
        </div>
      </div>
      <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-[20px]">
        <button onClick={() => setForm(f => ({ ...f, isAd: !f.isAd }))} className="shrink-0">
          {form.isAd ? <ToggleRight size={28} className="text-green-600" /> : <ToggleLeft size={28} className="text-gray-400" />}
        </button>
        <div>
          <p className="font-black text-gray-900 text-sm">Anúncio pago</p>
          <p className="text-xs text-gray-400">Exibe badge "Anúncio" e crédito do anunciante no canto</p>
        </div>
      </div>
      {form.isAd && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={MODAL_LABEL}>Nome do anunciante</label>
            <input value={form.anunciante} onChange={e => setForm(f => ({ ...f, anunciante: e.target.value }))}
              placeholder="FazendaOrg" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Tipo de anunciante</label>
            <select value={form.anuncianteType} onChange={e => setForm(f => ({ ...f, anuncianteType: e.target.value as AnuncianteType }))}
              className={MODAL_SELECT}>
              {TIPO_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className={MODAL_LABEL}>Pacote vinculado</label>
            <select value={form.packageId} onChange={e => setForm(f => ({ ...f, packageId: e.target.value }))}
              className={MODAL_SELECT}>
              <option value="">Sem pacote</option>
              {packages.map(p => <option key={p.id} value={p.id}>{p.nome} — R${p.preco}/{p.duracao}d</option>)}
            </select>
          </div>
          <div>
            <label className={MODAL_LABEL}>Vigência até</label>
            <input type="date" value={form.vigenciaFim} onChange={e => setForm(f => ({ ...f, vigenciaFim: e.target.value }))}
              className={MODAL_INPUT} />
          </div>
        </div>
      )}
      {/* Platform selector */}
      <div className="space-y-2">
        <label className={MODAL_LABEL}>Plataforma</label>
        <div className="grid grid-cols-3 gap-2">
          {(Object.entries(PLATAFORMA_CONFIG) as [BannerPlataforma, typeof PLATAFORMA_CONFIG['web']][]).map(([key, cfg]) => {
            const Icon = cfg.icon;
            const selected = form.plataforma === key;
            return (
              <button key={key} type="button"
                onClick={() => setForm(f => ({ ...f, plataforma: key }))}
                className={`flex flex-col items-center gap-1.5 p-3 rounded-[16px] border-2 transition-all ${
                  selected ? `${cfg.border} ${cfg.bg}` : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                }`}>
                <Icon size={18} className={selected ? cfg.text : 'text-gray-400'} />
                <span className={`text-xs font-black ${selected ? cfg.text : 'text-gray-500'}`}>{cfg.label}</span>
              </button>
            );
          })}
        </div>
        {/* Specs hint */}
        <div className={`mt-2 p-3 rounded-[14px] border ${PLATAFORMA_CONFIG[form.plataforma].border} ${PLATAFORMA_CONFIG[form.plataforma].bg}`}>
          <p className={`text-[10px] font-black uppercase tracking-widest mb-2 ${PLATAFORMA_CONFIG[form.plataforma].text}`}>Dimensões para esta plataforma</p>
          <div className="grid grid-cols-2 gap-1">
            {PLATAFORMA_CONFIG[form.plataforma].specs.map(s => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className={`text-[10px] font-bold ${PLATAFORMA_CONFIG[form.plataforma].text}`}>{s.label}:</span>
                <code className="text-[10px] font-black bg-white/60 px-1.5 py-0.5 rounded">{s.dim}</code>
              </div>
            ))}
          </div>
        </div>
      </div>

      <button onClick={handleSave} disabled={!form.imageUrl || saving}
        className={`${MODAL_BTN_PRIMARY} w-full`}>
        {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
        {editBanner ? 'Salvar Alterações' : 'Criar Banner'}
      </button>
    </div>
  );

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Banners & Ads</h1>
          <p className="text-gray-500 font-medium mt-1">
            Gerencie a rotação hero, slots fixos e pacotes publicitários.
          </p>
        </div>
        <div className="flex gap-3 shrink-0">
          <button onClick={loadBanners} disabled={loading}
            className="px-4 py-3 bg-white border border-gray-200 rounded-[20px] font-bold text-sm text-gray-700 flex items-center gap-2 hover:border-gray-400 transition-all shadow-sm">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Carregando…' : 'Recarregar'}
          </button>
          <button onClick={openAdd}
            className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-lg">
            <Plus size={16} /> Novo Anúncio
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Na Rotação',        value: `${activeCount} banner${activeCount !== 1 ? 's' : ''}`, sub: `de ${banners.length} cadastrados`, icon: Monitor,    bg: 'bg-green-50',  color: 'text-green-700'  },
          { label: 'Impressões (total)',value: totalImp.toLocaleString('pt-BR'),                         sub: 'todos os banners',                icon: Eye,         bg: 'bg-blue-50',   color: 'text-blue-600'   },
          { label: 'Receita de Slots',  value: `R$ ${totalRevenue.toLocaleString('pt-BR')}`,             sub: 'slots fixos/mês',                 icon: DollarSign,  bg: 'bg-purple-50', color: 'text-purple-600' },
          { label: 'Pacotes',           value: packages.length,                                          sub: 'disponíveis para venda',          icon: Layers,      bg: 'bg-orange-50', color: 'text-orange-600' },
        ].map(({ label, value, sub, icon: Icon, bg, color }) => (
          <div key={label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm flex items-center gap-3">
            <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center shrink-0`}><Icon size={18} className={color} /></div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
              <p className="text-xl font-black text-gray-900">{value}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-gray-100 p-1 rounded-[20px] w-fit">
        {([
          { id: 'rotacao',   label: 'Rotação Hero', icon: Monitor },
          { id: 'conteudo',  label: 'Banners de Conteúdo', icon: Layers },
          { id: 'aprovacao', label: 'Aprovação',     icon: Clock   },
          { id: 'slots',     label: 'Slots Fixos',  icon: Image  },
          { id: 'pacotes',   label: 'Pacotes',       icon: Layers },
        ] as { id: Tab; label: string; icon: React.ElementType }[]).map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-5 py-2.5 rounded-[16px] font-bold text-sm flex items-center gap-2 transition-all ${tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
            <t.icon size={15} /> {t.label}
            {t.id === 'aprovacao' && pendingAds.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${tab === t.id ? 'bg-orange-100 text-orange-700' : 'bg-orange-500 text-white'}`}>
                {pendingAds.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── TAB: Rotação Hero ─────────────────────────────────────────────────── */}
      {tab === 'rotacao' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex items-center justify-between">
            <div>
              <h2 className="font-black text-gray-900">Banners no Hero Rotativo</h2>
              <p className="text-xs text-gray-400 font-medium mt-0.5">Ordem define a sequência de rotação na homepage. Use ↑↓ para reordenar.</p>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 rounded-full">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span className="text-[11px] font-black text-green-700">{activeCount} ativo{activeCount !== 1 ? 's' : ''} agora</span>
            </div>
          </div>
          <div className="divide-y divide-gray-50">
            {banners.map((b, idx) => {
              const cfg = b.anuncianteType ? ANUNCIANTE_CONFIG[b.anuncianteType] : null;
              const isExpired = b.vigenciaFim ? new Date(b.vigenciaFim) < new Date() : false;
              const ctr = b.impressoes && b.cliques ? ((b.cliques / b.impressoes) * 100).toFixed(1) : null;
              return (
                <div key={b.id} className={`px-7 py-5 flex items-center gap-4 transition-colors hover:bg-gray-50/30 ${!b.ativo ? 'opacity-50' : ''}`}>
                  {/* Order controls */}
                  <div className="flex flex-col items-center gap-0.5 shrink-0">
                    <button onClick={() => moveBanner(b.id, -1)} disabled={idx === 0}
                      className="p-1 text-gray-400 hover:text-gray-900 disabled:opacity-20 transition-colors">
                      <ArrowUp size={14} />
                    </button>
                    <span className="text-[11px] font-black text-gray-400">{idx + 1}</span>
                    <button onClick={() => moveBanner(b.id, 1)} disabled={idx === banners.length - 1}
                      className="p-1 text-gray-400 hover:text-gray-900 disabled:opacity-20 transition-colors">
                      <ArrowDown size={14} />
                    </button>
                  </div>

                  {/* Thumbnail */}
                  <div className="w-24 h-14 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                    <img src={b.imageUrl} className="w-full h-full object-cover" alt={b.titulo} />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-black text-gray-900 text-sm truncate max-w-[240px]">{b.titulo}</p>
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${BADGE_STYLES[b.badgeType]}`}>{b.badge}</span>
                      {cfg && <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>}
                      {b.plataforma && (() => {
                        const pc = PLATAFORMA_CONFIG[b.plataforma];
                        const Icon = pc.icon;
                        return (
                          <span className={`flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full ${pc.bg} ${pc.text}`}>
                            <Icon size={9} /> {pc.label}
                          </span>
                        );
                      })()}
                      {isExpired && <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-700">EXPIRADO</span>}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      {b.anunciante ? `${b.anunciante} · ` : ''}
                      {(b.impressoes ?? 0).toLocaleString('pt-BR')} impressões
                      {ctr ? ` · ${ctr}% CTR` : ''}
                      {b.vigenciaFim ? ` · até ${new Date(b.vigenciaFim).toLocaleDateString('pt-BR')}` : ''}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => setPreviewBanner(b)} title="Preview"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                      <Eye size={14} />
                    </button>
                    <button onClick={() => openEdit(b)} title="Editar"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-[#125d30] hover:bg-green-50 transition-all">
                      <Edit2 size={14} />
                    </button>
                    <button onClick={() => setDeleteTarget(b.id)} title="Remover"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                      <Trash2 size={14} />
                    </button>
                    <button onClick={() => toggleBanner(b.id)} title={b.ativo ? 'Desativar' : 'Ativar'}>
                      {b.ativo
                        ? <ToggleRight size={26} className="text-green-600" />
                        : <ToggleLeft  size={26} className="text-gray-400"  />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB: Banners de Conteúdo (mid-content / sidebar na home) ───────────── */}
      {/* Tabela mktplace_feira_banners — a home já lia daqui, mas não existia
          nenhuma tela de admin pra cadastrar; ficava sempre vazia. */}
      {tab === 'conteudo' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex items-center justify-between">
            <div>
              <h2 className="font-black text-gray-900">Banners de Meio de Conteúdo e Sidebar</h2>
              <p className="text-xs text-gray-400 font-medium mt-0.5">Aparecem intercalados no conteúdo da home e na lateral — separados da rotação do topo.</p>
            </div>
            <button onClick={openAddContent}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#125d30] text-white rounded-2xl font-bold text-xs hover:bg-green-800 transition-all">
              <Plus size={16} /> Novo Banner
            </button>
          </div>
          {loadingContent ? (
            <div className="flex items-center justify-center py-16 text-gray-400"><Loader2 size={24} className="animate-spin" /></div>
          ) : contentBanners.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-gray-400">
              <Image size={28} className="opacity-40" />
              <p className="font-bold text-sm">Nenhum banner cadastrado ainda.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {contentBanners.map(b => (
                <div key={b.id} className={`px-7 py-5 flex items-center gap-4 transition-colors hover:bg-gray-50/30 ${!b.active ? 'opacity-50' : ''}`}>
                  <div className="w-24 h-14 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                    <img src={b.image_url} className="w-full h-full object-cover" alt={b.title || ''} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-black text-gray-900 text-sm truncate max-w-[240px]">{b.title || '(sem título)'}</p>
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 uppercase">{b.position}</span>
                    </div>
                    {b.link_url && <p className="text-[11px] text-gray-400 mt-0.5 truncate max-w-[320px]">{b.link_url}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => openEditContent(b)} title="Editar"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-[#125d30] hover:bg-green-50 transition-all">
                      <Edit2 size={14} />
                    </button>
                    <button onClick={() => setContentDeleteTarget(b.id)} title="Remover"
                      className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                      <Trash2 size={14} />
                    </button>
                    <button onClick={() => toggleContentActive(b)} title={b.active ? 'Desativar' : 'Ativar'}>
                      {b.active
                        ? <ToggleRight size={26} className="text-green-600" />
                        : <ToggleLeft size={26} className="text-gray-400" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal isOpen={contentModalOpen} onClose={() => setContentModalOpen(false)} title={editingContentId ? 'Editar Banner de Conteúdo' : 'Novo Banner de Conteúdo'}>
        <div className="space-y-4">
          <div>
            <label className={MODAL_LABEL}>Título (opcional)</label>
            <input value={contentForm.title} onChange={e => setContentForm(f => ({ ...f, title: e.target.value }))}
              placeholder="Ex: Feira de Orgânicos" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Posição</label>
            <select value={contentForm.position} onChange={e => setContentForm(f => ({ ...f, position: e.target.value }))} className={MODAL_SELECT}>
              <option value="mid-content">Meio de conteúdo (home)</option>
              <option value="sidebar">Sidebar</option>
            </select>
          </div>
          <div>
            <label className={MODAL_LABEL}>URL de destino (opcional)</label>
            <input value={contentForm.link_url} onChange={e => setContentForm(f => ({ ...f, link_url: e.target.value }))}
              placeholder="/search?category=frutas" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Imagem</label>
            {contentForm.image_url && (
              <img src={contentForm.image_url} className="w-full h-32 object-cover rounded-xl mb-2 border border-gray-100" alt="" />
            )}
            <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-gray-300 rounded-xl text-xs font-bold text-gray-500 hover:bg-gray-50 cursor-pointer transition-all">
              {uploadingContentImage ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {uploadingContentImage ? 'Enviando...' : contentForm.image_url ? 'Trocar imagem' : 'Enviar imagem'}
              <input type="file" accept="image/*" className="hidden" disabled={uploadingContentImage}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleContentImageUpload(f); }} />
            </label>
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-sm font-bold text-gray-700">Ativo</span>
            <button type="button" onClick={() => setContentForm(f => ({ ...f, active: !f.active }))}>
              {contentForm.active
                ? <ToggleRight size={26} className="text-green-600" />
                : <ToggleLeft size={26} className="text-gray-400" />}
            </button>
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
            <button onClick={() => setContentModalOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleSaveContent} disabled={saving || uploadingContentImage} className={MODAL_BTN_PRIMARY}>
              {saving && <Loader2 size={16} className="animate-spin" />} Salvar
            </button>
          </div>
        </div>
      </Modal>

      {contentDeleteTarget && (
        <Modal isOpen onClose={() => setContentDeleteTarget(null)} title="Remover banner?">
          <div className="space-y-5">
            <p className="text-sm text-gray-600">Essa ação não pode ser desfeita.</p>
            <div className="flex items-center justify-end gap-3">
              <button onClick={() => setContentDeleteTarget(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
              <button onClick={() => deleteContentBanner(contentDeleteTarget)} className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold">Remover</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── TAB: Aprovação ────────────────────────────────────────────────────── */}
      {/* Feirantes enviam anúncio em "Divulgue Sua Loja" → fica com status "Em
          Análise" em mktplace_feira_ads. approveAdAction/rejectAdAction já
          existiam prontos em src/actions/banners.ts (com requireAdmin) mas
          nenhuma tela chamava — o anúncio ficava pra sempre em análise. */}
      {tab === 'aprovacao' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex items-center justify-between">
            <div>
              <h2 className="font-black text-gray-900">Anúncios Aguardando Aprovação</h2>
              <p className="text-xs text-gray-400 font-medium mt-0.5">Enviados pelos feirantes em Portal → Divulgue Sua Loja. Aprovar cria o banner na Rotação Hero.</p>
            </div>
            <button onClick={loadPendingAds} disabled={loadingPending}
              className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 transition-all">
              <RefreshCw size={15} className={loadingPending ? 'animate-spin' : ''} />
            </button>
          </div>

          {loadingPending ? (
            <div className="flex items-center justify-center py-20 text-gray-400 gap-3">
              <Loader2 size={24} className="animate-spin" />
              <span className="font-bold text-sm">Carregando…</span>
            </div>
          ) : pendingAds.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-gray-50 rounded-[20px] flex items-center justify-center mb-4">
                <CheckCircle2 size={28} className="text-gray-300" />
              </div>
              <p className="font-black text-gray-400 text-lg">Nada pendente</p>
              <p className="text-sm text-gray-400 mt-1 font-medium">Anúncios enviados por feirantes aparecerão aqui.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {pendingAds.map(ad => (
                <div key={ad.id} className="px-7 py-5 flex items-center gap-4">
                  <div className="w-24 h-14 rounded-xl overflow-hidden shrink-0 bg-gray-100">
                    {ad.image_url && <img src={ad.image_url} className="w-full h-full object-cover" alt={ad.title} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-black text-gray-900 text-sm truncate max-w-[280px]">{ad.title}</p>
                      <span className="flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 uppercase">
                        <Clock size={9} /> Em Análise
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
                      <Store size={11} /> {ad.producer?.stall_name || 'Feirante'} · {ad.platform} · enviado {new Date(ad.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => setRejectTarget(ad)} disabled={decidingId === ad.id}
                      className="px-4 py-2.5 bg-red-50 text-red-600 rounded-xl font-bold text-xs hover:bg-red-100 transition-all flex items-center gap-1.5 disabled:opacity-50">
                      <XCircle size={14} /> Rejeitar
                    </button>
                    <button onClick={() => handleApprove(ad.id)} disabled={decidingId === ad.id}
                      className="px-4 py-2.5 bg-green-700 text-white rounded-xl font-bold text-xs hover:bg-green-800 transition-all flex items-center gap-1.5 disabled:opacity-50">
                      {decidingId === ad.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Aprovar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB: Slots Fixos ──────────────────────────────────────────────────── */}
      {tab === 'slots' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50">
            <h2 className="font-black text-gray-900">Slots de Publicidade Fixa</h2>
            <p className="text-xs text-gray-400 font-medium mt-0.5">Posições permanentes (sidebar, footer, popup, mid-content) — não fazem parte da rotação hero.</p>
          </div>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {slots.map(s => (
              <div key={`card-${s.id}`} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-black text-gray-900 text-sm truncate">{s.posicao}</p>
                    <span className="inline-block mt-1 text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-lg">{s.dimensao}</span>
                  </div>
                  <button onClick={() => setSlots(prev => prev.map(ss => ss.id === s.id ? { ...ss, ativo: !ss.ativo } : ss))} className="shrink-0">
                    {s.ativo
                      ? <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-green-50 text-green-700"><span className="w-1.5 h-1.5 bg-green-500 rounded-full" />Ativo</span>
                      : <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-gray-100 text-gray-400">Vago</span>}
                  </button>
                </div>
                <p className="text-sm font-bold text-gray-700">{s.anunciante}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {s.valorMensal > 0
                    ? <span className="font-black text-green-700">R$ {s.valorMensal.toLocaleString('pt-BR')}/mês</span>
                    : <span className="font-bold text-gray-300">Vago</span>}
                  <span className="font-black text-gray-900">{s.impressoes.toLocaleString('pt-BR')} impressões</span>
                  <span className="font-bold text-gray-600">{s.ctr > 0 ? `${s.ctr}% CTR` : '—'}</span>
                  <span className="font-bold text-gray-500">{s.vigenciaFim ? `até ${new Date(s.vigenciaFim).toLocaleDateString('pt-BR')}` : '—'}</span>
                </div>
                <button className="flex items-center gap-1.5 text-xs font-bold text-gray-400">
                  <Edit2 size={13} /> Editar
                </button>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-50 bg-gray-50/50">
                  {['Posição', 'Dimensão', 'Anunciante', 'R$/mês', 'Impressões', 'CTR', 'Vigência', 'Status', ''].map(h => (
                    <th key={h} className="text-left px-7 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {slots.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50/30 transition-colors">
                    <td className="px-7 py-5"><p className="font-black text-gray-900 text-sm">{s.posicao}</p></td>
                    <td className="px-7 py-5"><span className="text-xs font-bold text-gray-500 bg-gray-100 px-2 py-1 rounded-lg">{s.dimensao}</span></td>
                    <td className="px-7 py-5"><p className="text-sm font-bold text-gray-700">{s.anunciante}</p></td>
                    <td className="px-7 py-5">
                      {s.valorMensal > 0
                        ? <p className="font-black text-green-700">R$ {s.valorMensal.toLocaleString('pt-BR')}</p>
                        : <p className="font-bold text-gray-300">Vago</p>}
                    </td>
                    <td className="px-7 py-5"><p className="font-black text-gray-900">{s.impressoes.toLocaleString('pt-BR')}</p></td>
                    <td className="px-7 py-5"><p className="font-bold text-gray-600">{s.ctr > 0 ? `${s.ctr}%` : '—'}</p></td>
                    <td className="px-7 py-5"><p className="text-sm font-bold text-gray-500">{s.vigenciaFim ? new Date(s.vigenciaFim).toLocaleDateString('pt-BR') : '—'}</p></td>
                    <td className="px-7 py-5">
                      <button onClick={() => setSlots(prev => prev.map(ss => ss.id === s.id ? { ...ss, ativo: !ss.ativo } : ss))}>
                        {s.ativo
                          ? <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-green-50 text-green-700"><span className="w-1.5 h-1.5 bg-green-500 rounded-full" />Ativo</span>
                          : <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black bg-gray-100 text-gray-400">Vago</span>}
                      </button>
                    </td>
                    <td className="px-7 py-5">
                      <button className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-[#125d30] hover:bg-green-50 transition-all">
                        <Edit2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB: Pacotes ─────────────────────────────────────────────────────── */}
      {tab === 'pacotes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {packages.map(pkg => (
            <div key={pkg.id} className={`relative bg-white rounded-[28px] border-2 shadow-sm overflow-hidden transition-all hover:shadow-md ${pkg.destaque ? 'border-[#125d30]' : 'border-gray-100'}`}>
              {pkg.destaque && (
                <div className="bg-[#125d30] text-white text-[10px] font-black uppercase tracking-widest text-center py-2 flex items-center justify-center gap-1">
                  <span>⭐</span> Mais Popular
                </div>
              )}
              <div className={`p-6 ${pkg.cor}`}>
                <p className="font-black text-gray-900 text-lg">{pkg.nome}</p>
                <p className="text-xs text-gray-500 font-medium mt-0.5">{pkg.descricao}</p>
                <div className="mt-4 flex items-end gap-1">
                  <span className="text-3xl font-black text-gray-900">R$ {pkg.preco.toLocaleString('pt-BR')}</span>
                  <span className="text-sm text-gray-400 font-bold mb-0.5">/ {pkg.duracao} dias</span>
                </div>
                <p className="text-[11px] font-black text-gray-500 mt-1 uppercase tracking-widest">
                  {pkg.impressoesGarantidas.toLocaleString('pt-BR')} impressões garantidas
                </p>
              </div>
              <div className="p-6 space-y-4">
                <ul className="space-y-2">
                  {pkg.beneficios.map(b => (
                    <li key={b} className="flex gap-2 text-sm text-gray-700">
                      <CheckCircle2 size={14} className="text-green-600 shrink-0 mt-0.5" />
                      {b}
                    </li>
                  ))}
                </ul>
                <div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Para quem</p>
                  <div className="flex gap-1 flex-wrap">
                    {pkg.publicoAlvo.map(t => {
                      const cfg = ANUNCIANTE_CONFIG[t];
                      return <span key={t} className={`text-[10px] font-black px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>;
                    })}
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1.5">Posições incluídas</p>
                  {pkg.slots.map(s => (
                    <span key={s} className="flex items-center gap-1 text-[11px] font-bold text-gray-400 mb-1">
                      <Monitor size={10} /> {s}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <button className="flex-1 py-3 bg-[#125d30] text-white rounded-[16px] font-bold text-sm hover:bg-green-800 transition-all">
                    Ativar / Vender
                  </button>
                  <button className="p-3 bg-gray-50 rounded-[16px] text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                    <Edit2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: Add / Edit banner */}
      <Modal isOpen={addOpen || !!editBanner} onClose={() => { setAddOpen(false); setEditBanner(null); }}
        title={editBanner ? `Editar — ${(editBanner.anunciante ?? editBanner.titulo).substring(0, 30)}` : 'Novo Anúncio / Banner'}>
        {BannerForm}
      </Modal>

      {/* MODAL: Preview */}
      <Modal isOpen={!!previewBanner} onClose={() => setPreviewBanner(null)} title="Preview do Banner">
        {previewBanner && (
          <div className="space-y-4">
            <div className="relative rounded-[20px] overflow-hidden bg-gray-100" style={{ aspectRatio: '3/1' }}>
              <img src={previewBanner.imageUrl} className="w-full h-full object-cover" alt={previewBanner.titulo} />
              <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to right,rgba(0,0,0,.7) 0%,rgba(0,0,0,.3) 60%,transparent 100%)' }} />
              <div className="absolute inset-0 flex items-center px-8 py-6">
                <div>
                  <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-widest ${BADGE_STYLES[previewBanner.badgeType]}`}>{previewBanner.badge}</span>
                  <p className="font-black text-white text-xl mt-2 leading-tight max-w-xs">{previewBanner.titulo}</p>
                  <p className="text-white/70 text-xs mt-1 max-w-xs">{previewBanner.subtitulo}</p>
                  <div className="mt-3 inline-flex items-center gap-1.5 px-5 py-2 bg-white text-gray-900 rounded-full font-bold text-sm">
                    {previewBanner.cta} <ChevronRight size={14} />
                  </div>
                </div>
              </div>
            </div>
            <a href={previewBanner.linkUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm font-bold text-[#125d30] hover:underline">
              <ExternalLink size={14} /> Testar link de destino
            </a>
          </div>
        )}
      </Modal>

      {/* MODAL: Rejeitar anúncio */}
      <Modal isOpen={!!rejectTarget} onClose={() => { setRejectTarget(null); setRejectNote(''); }} title="Rejeitar Anúncio" subtitle={rejectTarget?.title}>
        <div className="space-y-5">
          <div>
            <label className={MODAL_LABEL}>Motivo (opcional, visível pro feirante)</label>
            <textarea value={rejectNote} onChange={e => setRejectNote(e.target.value)} rows={3}
              placeholder="Ex: imagem em baixa resolução, ajuste o texto do CTA..."
              className={`${MODAL_INPUT} resize-none`} />
          </div>
          <div className="flex gap-3">
            <button onClick={() => { setRejectTarget(null); setRejectNote(''); }} className={`${MODAL_BTN_SECONDARY} flex-1`}>Cancelar</button>
            <button onClick={handleReject} disabled={decidingId === rejectTarget?.id}
              className="flex-1 py-3 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2">
              {decidingId === rejectTarget?.id ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />}
              Rejeitar
            </button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Delete confirm */}
      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Remover Banner">
        <div className="space-y-5">
          <div className="p-4 bg-red-50 border border-red-100 rounded-[20px] flex gap-3">
            <Info size={16} className="text-red-600 shrink-0 mt-0.5" />
            <p className="text-sm text-red-800 font-medium">Este banner será removido da rotação. O anunciante não será notificado automaticamente.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setDeleteTarget(null)} className={`${MODAL_BTN_SECONDARY} flex-1`}>Cancelar</button>
            <button onClick={() => deleteTarget && deleteBanner(deleteTarget)} className="flex-1 py-3 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Remover</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
