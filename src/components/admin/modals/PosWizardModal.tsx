"use client";

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Check, ImageIcon, Package, Clock, Plus, Trash2, Loader2, Clock3, MapPin, Navigation, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { savePosAction, fetchProductSuggestionsAction } from '@/actions/pos';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { useCooldown } from '@/hooks/useCooldown';

// Mapa Leaflet clicável para selecionar coordenadas do POS
function PosPickerMap({ defaultLat, defaultLng, flyTo, onSelectCoordinates }: {
  defaultLat: string; defaultLng: string;
  flyTo: { lat: number; lng: number } | null;
  onSelectCoordinates: (lat: string, lng: string) => void;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const pickerMarkerRef = useRef<any>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if ((window as any).L) { setLoaded(true); return; }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    link.crossOrigin = '';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.crossOrigin = '';
    script.onload = () => setLoaded(true);
    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current || !flyTo) return;
    mapInstanceRef.current.flyTo([flyTo.lat, flyTo.lng], 17, { animate: true, duration: 1.2 });
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.setLatLng([flyTo.lat, flyTo.lng]);
      onSelectCoordinates(flyTo.lat.toFixed(6), flyTo.lng.toFixed(6));
    }
  }, [flyTo]);

  useEffect(() => {
    if (!loaded || !mapRef.current || mapInstanceRef.current) return;
    const L = (window as any).L;
    const lat = Number(defaultLat) || -15.793889;
    const lng = Number(defaultLng) || -47.882778;
    const map = L.map(mapRef.current, { center: [lat, lng], zoom: 15, zoomControl: true });
    L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      maxZoom: 20, subdomains: ['mt0', 'mt1', 'mt2', 'mt3'], attribution: '&copy; Google Maps'
    }).addTo(map);
    mapInstanceRef.current = map;
    const pinIcon = L.divIcon({
      className: '',
      html: `<div style="display:flex;flex-direction:column;align-items:center">
               <div style="width:32px;height:32px;border-radius:50%;background:#2563eb;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;color:#fff;animation:bounce 1s infinite">
                 <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
               </div>
               <div style="width:8px;height:8px;background:#2563eb;transform:rotate(45deg);margin-top:-4px"></div>
             </div>`,
      iconSize: [32, 44], iconAnchor: [16, 42]
    });
    const marker = L.marker([lat, lng], { icon: pinIcon, draggable: true }).addTo(map);
    pickerMarkerRef.current = marker;
    const update = (ll: any) => onSelectCoordinates(ll.lat.toFixed(6), ll.lng.toFixed(6));
    marker.on('dragend', () => update(marker.getLatLng()));
    map.on('click', (e: any) => { marker.setLatLng(e.latlng); update(e.latlng); });
  }, [loaded]);

  return (
    <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
  );
}

interface PosWizardModalProps {
  wizardFeirante: { id: string; name: string };
  allFairs: any[];
  onClose: () => void;
  onSave: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  existingProducts?: any[];
  // Edit mode — pass the POS to edit and its currently linked fair IDs
  editingPos?: {
    id: string; name: string; type: string;
    banner_url?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    zip_code?: string | null;
    lat?: number | null;
    lng?: number | null;
    schedule?: Record<string, { isOpen: boolean; time: string }> | null;
  } | null;
  editingPosLinkedFairIds?: string[];
}

export default function PosWizardModal({ wizardFeirante, allFairs, existingProducts, onClose, onSave, showToast, editingPos, editingPosLinkedFairIds }: PosWizardModalProps) {
  const isEditMode = !!editingPos;
  const { isCoolingDown, cooldownRemaining, triggerCooldown } = useCooldown('save_pos', 60);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [savingWizard, setSavingWizard] = useState(false);

  // Step 1
  const [wPosName, setWPosName] = useState(editingPos?.name || '');
  const [wPosType, setWPosType] = useState<'barraca' | 'loja_fisica'>((editingPos?.type as any) || 'barraca');
  const [wBannerUrl, setWBannerUrl] = useState(editingPos?.banner_url || '');
  
  // Step 2
  const [wSelectedFairIds, setWSelectedFairIds] = useState<string[]>(editingPosLinkedFairIds || []);
  const [wFairSearch, setWFairSearch] = useState('');
  const [wFilterState, setWFilterState] = useState('');
  const [wFilterCity, setWFilterCity] = useState('');
  const [wZipCode, setWZipCode] = useState(editingPos?.zip_code || '');
  const [wCity, setWCity] = useState(editingPos?.city || '');
  const [wState, setWState] = useState(editingPos?.state || '');
  const [wStreet, setWStreet] = useState(editingPos?.address || '');
  const [wNeighborhood, setWNeighborhood] = useState('');
  const [wComplement, setWComplement] = useState('');
  const [wLat, setWLat] = useState(editingPos?.lat?.toString() || '');
  const [wLng, setWLng] = useState(editingPos?.lng?.toString() || '');
  const [wIsFetchingCep, setWIsFetchingCep] = useState(false);
  // Skip CEP geocode on initial render when editing an existing POS (coordinates already populated)
  const skipCepRef = React.useRef(isEditMode && !!editingPos?.zip_code);
  const [wSaleMode, setWSaleMode] = useState('Varejo');
  const [wPeriodicity, setWPeriodicity] = useState('Semanal');
  const [wLojaStatus, setWLojaStatus] = useState('Ativo');
  const DEFAULT_SCHEDULE = {
    domingo: { isOpen: false, time: '08:00 - 18:00' },
    segunda: { isOpen: true, time: '08:00 - 18:00' },
    terca: { isOpen: true, time: '08:00 - 18:00' },
    quarta: { isOpen: true, time: '08:00 - 18:00' },
    quinta: { isOpen: true, time: '08:00 - 18:00' },
    sexta: { isOpen: true, time: '08:00 - 18:00' },
    sabado: { isOpen: true, time: '08:00 - 12:00' },
  };
  const [wSchedule, setWSchedule] = useState<Record<string, { isOpen: boolean; time: string }>>(() =>
    (editingPos?.schedule && typeof editingPos.schedule === 'object' && Object.keys(editingPos.schedule).length > 0)
      ? editingPos.schedule as Record<string, { isOpen: boolean; time: string }>
      : DEFAULT_SCHEDULE
  );

  // Step 3
  type WProd = { tempId: string; title: string; price: string; unit: string; organic: boolean; fresh: boolean; stock: string; imageUrl: string; isVariable?: boolean; variations?: any[]; threshold?: string };

  const mapProds = (list: any[]): WProd[] => list.map(p => ({
    tempId: p.id || Math.random().toString(36).substring(7),
    title: p.name || p.title,
    price: p.price?.toString() || '0',
    unit: p.unit || 'kg',
    organic: p.is_organic || false,
    fresh: p.tags?.includes('Frescor Diário') || false,
    stock: p.stock?.toString() || '',
    imageUrl: p.img || p.image_url || '',
    isVariable: p.is_variable || false,
    variations: p.variations || [],
    threshold: p.low_stock_threshold?.toString() || ''
  }));

  const [wProducts, setWProducts] = useState<WProd[]>(() => mapProds(existingProducts || []));

  // Sync when existingProducts arrives asynchronously (edit mode timing issue).
  // Only run once: when products first populate and the list is still empty.
  useEffect(() => {
    if (existingProducts && existingProducts.length > 0 && wProducts.length === 0) {
      setWProducts(mapProds(existingProducts));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingProducts]);
  const [wProdName, setWProdName] = useState('');
  const [wProdPrice, setWProdPrice] = useState('');
  const [wProdUnit, setWProdUnit] = useState('kg');
  const [wProdOrganic, setWProdOrganic] = useState(false);
  const [wProdFresh, setWProdFresh] = useState(false);
  const [wProdStock, setWProdStock] = useState('');
  const [wProdImageUrl, setWProdImageUrl] = useState('');
  const [wProdIsVariable, setWProdIsVariable] = useState(false);
  const [wProdThreshold, setWProdThreshold] = useState('');
  const [wProdVariations, setWProdVariations] = useState<any[]>([]);
  const [wVariationName, setWVariationName] = useState('');
  const [wVariationAmount, setWVariationAmount] = useState('');
  const [wVariationUnit, setWVariationUnit] = useState('');
  const [wVariationPrice, setWVariationPrice] = useState('');
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);
  const [wProdSuggestions, setWProdSuggestions] = useState<any[]>([]);

  const wAddProduct = () => {
    if (!wProdName.trim()) return;
    setWProducts(prev => [...prev, {
      tempId: Date.now().toString(),
      title: wProdName.trim(),
      price: wProdPrice,
      unit: wProdUnit,
      organic: wProdOrganic,
      fresh: wProdFresh,
      stock: wProdStock,
      imageUrl: wProdImageUrl,
      isVariable: wProdIsVariable,
      variations: wProdVariations,
      threshold: wProdThreshold
    }]);
    setWProdName(''); setWProdPrice(''); setWProdOrganic(false); setWProdFresh(false); setWProdStock('');
    setWProdImageUrl(''); setWProdIsVariable(false); setWProdThreshold(''); setWProdVariations([]);
    setWProdSuggestions([]);
  };

  const wRemoveProduct = (id: string) => {
    setWProducts(prev => prev.filter(p => p.tempId !== id));
  };

  const wEditProduct = (id: string) => {
    const prod = wProducts.find(p => p.tempId === id);
    if (!prod) return;
    setWProdName(prod.title);
    setWProdPrice(prod.price);
    setWProdUnit(prod.unit);
    setWProdOrganic(prod.organic);
    setWProdFresh(prod.fresh);
    setWProdStock(prod.stock);
    setWProdImageUrl(prod.imageUrl);
    setWProdIsVariable(prod.isVariable || false);
    setWProdVariations(prod.variations || []);
    setWProdThreshold(prod.threshold || '');
    wRemoveProduct(id);
  };

  const addVariation = () => {
    if (!wVariationAmount || !wVariationPrice) return;
    const newVar = {
      tempId: Date.now().toString(),
      name: wVariationName,
      amount: wVariationAmount,
      unit: wVariationUnit || wProdUnit,
      price: wVariationPrice
    };
    setWProdVariations([...wProdVariations, newVar]);
    setWVariationName(''); setWVariationAmount(''); setWVariationPrice('');
  };

  const removeVariation = (id: string) => {
    setWProdVariations(wProdVariations.filter(v => v.tempId !== id));
  };

  const handleSavePosWizard = async () => {
    if (!wPosName.trim() || !wizardFeirante) return;
    setSavingWizard(true);
    try {
      const payload = {
        wizardFeirante,
        isEditMode,
        editingPos,
        wPosName,
        wPosType,
        wBannerUrl,
        wSelectedFairIds,
        wProducts,
        existingProducts,
        wStreet,
        wNeighborhood,
        wCity,
        wState,
        wZipCode,
        wLat,
        wLng,
        wSchedule,
        wSaleMode,
        wPeriodicity,
      };

      const result = await savePosAction(payload);
      if (!result.success) throw new Error(result.error);

      triggerCooldown(); // Dispara o cooldown de 60s
      showToast(`Ponto de Venda "${wPosName}" ${isEditMode ? 'atualizado' : 'criado'} com sucesso!`);
      onSave();
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Erro ao salvar ponto de venda', 'error');
    } finally {
      setSavingWizard(false);
    }
  };

  useEffect(() => {
    if (wProdName.trim().length < 2) { setWProdSuggestions([]); return; }
    const t = setTimeout(async () => {
      const res = await fetchProductSuggestionsAction(wProdName);
      setWProdSuggestions(res.data || []);
    }, 250);
    return () => clearTimeout(t);
  }, [wProdName]);

  useEffect(() => {
    if (skipCepRef.current) { skipCepRef.current = false; return; }
    const clean = wZipCode.replace(/\D/g, '');
    if (clean.length !== 8) return;
    setWIsFetchingCep(true);
    fetch(`https://viacep.com.br/ws/${clean}/json/`)
      .then(r => r.json())
      .then(d => {
        if (!d.erro) {
          setWCity(d.localidade || '');
          setWState(d.uf || '');
          setWNeighborhood(d.bairro || '');
          setWStreet(d.logradouro || '');
          const addr = [d.logradouro, d.bairro, d.localidade, d.uf].filter(Boolean).join(', ');
          const params = new URLSearchParams({ cep: clean, address: addr, neighborhood: d.bairro || '', city: d.localidade || '', state: d.uf || '' });
          fetch(`/api/geocode?${params}`)
            .then(r2 => r2.ok ? r2.json() : null)
            .then(geo => { if (geo?.lat) { setWLat(geo.lat); setWLng(geo.lon); } })
            .catch(() => { });
        }
      })
      .catch(() => { })
      .finally(() => setWIsFetchingCep(false));
  }, [wZipCode]);

  const [wIsGeocodingManual, setWIsGeocodingManual] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapSearchTerm, setMapSearchTerm] = useState('');
  const [mapSearching, setMapSearching] = useState(false);
  const [mapFlyTo, setMapFlyTo] = useState<{ lat: number; lng: number } | null>(null);

  const handleMapSearch = async () => {
    if (!mapSearchTerm.trim()) return;
    setMapSearching(true);
    try {
      const params = new URLSearchParams({ address: mapSearchTerm, city: '', state: '', neighborhood: '', cep: '' });
      const r = await fetch(`/api/geocode?${params}`);
      if (r.ok) {
        const geo = await r.json();
        if (geo?.lat) setMapFlyTo({ lat: Number(geo.lat), lng: Number(geo.lon) });
      }
    } catch { }
    setMapSearching(false);
  };

  const handleReGeocode = async () => {
    setWIsGeocodingManual(true);
    // Use full address (rua + complemento + bairro + cidade + UF) for precision
    const fullAddr = [wStreet, wComplement, wNeighborhood, wCity, wState].filter(Boolean).join(', ');
    if (!fullAddr) { setWIsGeocodingManual(false); return; }
    try {
      const params = new URLSearchParams({ address: fullAddr, cep: wZipCode.replace(/\D/g, ''), city: wCity, state: wState, neighborhood: wNeighborhood });
      const r = await fetch(`/api/geocode?${params}`);
      if (r.ok) {
        const geo = await r.json();
        if (geo?.lat) { setWLat(String(geo.lat)); setWLng(String(geo.lon)); }
      }
    } catch { }
    setWIsGeocodingManual(false);
  };

  const handleWBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setWBannerUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
  <>
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm font-['Be_Vietnam_Pro'] animate-in fade-in duration-200 p-0 sm:p-4 md:p-6">
      <div className="bg-white w-full h-full sm:h-[90vh] md:w-[90vw] max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 border border-gray-100 animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-300 flex flex-col overflow-hidden">
        
        {/* Header do Modal / Stepper */}
        <div className="flex-none px-10 pt-10 pb-6 border-b border-[#efeee9] bg-white relative z-10">
          <button onClick={onClose} className="absolute top-8 right-8 text-gray-400 hover:text-gray-600 bg-gray-100 w-10 h-10 rounded-full flex items-center justify-center transition-colors">
            <X size={24} />
          </button>
          <h3 className="text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight mb-2">{isEditMode ? 'Editar Ponto de Venda' : 'Novo Ponto de Venda'}</h3>
          <p className="text-[#707a6f] font-medium mb-6">{wizardFeirante.name}</p>
          
          <div className="flex gap-4">
            <div className={`flex-1 h-2 rounded-full ${wizardStep >= 1 ? 'bg-[#fc6c29]' : 'bg-gray-100'} transition-colors duration-300`}></div>
            <div className={`flex-1 h-2 rounded-full ${wizardStep >= 2 ? 'bg-[#fc6c29]' : 'bg-gray-100'} transition-colors duration-300`}></div>
            <div className={`flex-1 h-2 rounded-full ${wizardStep >= 3 ? 'bg-[#fc6c29]' : 'bg-gray-100'} transition-colors duration-300`}></div>
          </div>
          <div className="flex justify-between mt-2 px-1">
            <span className={`text-xs font-bold uppercase tracking-widest ${wizardStep >= 1 ? 'text-[#fc6c29]' : 'text-gray-400'}`}>1. Identidade</span>
            <span className={`text-xs font-bold uppercase tracking-widest ${wizardStep >= 2 ? 'text-[#fc6c29]' : 'text-gray-400'}`}>2. Sincronização</span>
            <span className={`text-xs font-bold uppercase tracking-widest ${wizardStep >= 3 ? 'text-[#fc6c29]' : 'text-gray-400'}`}>3. Produtos</span>
          </div>
        </div>

        {/* Corpo do Modal - Rolável */}
        <div className="flex-1 overflow-y-auto p-10 bg-[#fbfaf5]/30">

          {/* ─ Step 1: Identidade ─ */}
          {wizardStep === 1 && (
            <div className="animate-in fade-in slide-in-from-right-8 duration-500 w-full mx-auto">
              <h4 className="text-2xl font-black text-[#1b1c19] mb-8 font-['Plus_Jakarta_Sans']">Crie a identidade do seu Ponto</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <label className={MODAL_LABEL}>Nome da Barraca / Loja</label>
                    <input type="text" value={wPosName} onChange={e => setWPosName(e.target.value)} placeholder="Ex: Barraca do Zé (Asa Norte)" className={MODAL_INPUT} />
                  </div>
                  <div className="space-y-2">
                    <label className={MODAL_LABEL}>Tipo de Ponto</label>
                    <select value={wPosType} onChange={e => setWPosType(e.target.value as any)} className={MODAL_SELECT}>
                      <option value="barraca">Barraca em Feira Livre</option>
                      <option value="loja_fisica">Loja Física / Ponto Fixo</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className={MODAL_LABEL}>Foto / Banner</label>
                  <div className="bg-white border-2 border-dashed border-gray-200 rounded-[24px] h-[200px] flex flex-col items-center justify-center relative overflow-hidden group hover:border-[#fc6c29] transition-colors cursor-pointer">
                    {wBannerUrl ? (
                      <>
                        <img src={wBannerUrl} className="w-full h-full object-cover absolute inset-0" alt="Preview" />
                        <button
                          type="button"
                          onClick={e => { e.stopPropagation(); e.preventDefault(); setWBannerUrl(''); }}
                          className="absolute top-2 left-2 z-20 bg-red-500/80 hover:bg-red-600 text-white rounded-full px-2 py-1 text-xs font-bold flex items-center gap-1"
                        >
                          <X size={10} /> Remover
                        </button>
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/50 text-white text-[10px] px-2 py-0.5 rounded-full pointer-events-none z-10">
                          1200 × 400 px
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="w-16 h-16 bg-orange-50 rounded-full flex items-center justify-center text-orange-500 mb-4 group-hover:scale-110 transition-transform">
                          <ImageIcon size={28} />
                        </div>
                        <span className="font-bold text-gray-500">Clique para fazer upload</span>
                        <span className="text-xs text-gray-400 mt-1">1200 × 400 px · JPG/PNG · máx. 2 MB</span>
                      </>
                    )}
                    <input type="file" accept="image/*" onChange={handleWBannerUpload} className="absolute inset-0 opacity-0 cursor-pointer z-10" />
                  </div>
                  <input type="text" value={wBannerUrl} onChange={e => setWBannerUrl(e.target.value)} placeholder="Ou cole o link (URL) da imagem aqui..." className={`${MODAL_INPUT} mt-2`} />
                </div>
              </div>
            </div>
          )}

          {/* ─ Step 2: Sincronização ─ */}
          {wizardStep === 2 && (
            <div className="w-full mx-auto">
              {wPosType === 'loja_fisica' ? (
                <>
                  <h3 className="text-2xl font-black text-gray-900 mb-2">Onde sua loja fica?</h3>
                  <p className="text-gray-500 font-medium mb-6">Preencha o endereço físico do seu estabelecimento.</p>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-6">
                    <div className="md:col-span-3">
                      <label className={MODAL_LABEL}>CEP</label>
                      <input type="text" value={wZipCode} onChange={e => setWZipCode(e.target.value)} placeholder="00000-000" className={MODAL_INPUT} />
                      {wIsFetchingCep && <p className="text-xs text-orange-500 mt-1">Buscando...</p>}
                    </div>
                    <div className="md:col-span-4">
                      <label className={MODAL_LABEL}>Cidade</label>
                      <input type="text" value={wCity} onChange={e => setWCity(e.target.value)} className={MODAL_INPUT} />
                    </div>
                    <div className="md:col-span-2">
                      <label className={MODAL_LABEL}>UF</label>
                      <input type="text" value={wState} onChange={e => setWState(e.target.value)} className={`${MODAL_INPUT} uppercase`} maxLength={2} />
                    </div>
                    <div className="md:col-span-3">
                      <label className={MODAL_LABEL}>Bairro</label>
                      <input type="text" value={wNeighborhood} onChange={e => setWNeighborhood(e.target.value)} className={MODAL_INPUT} />
                    </div>
                    <div className="md:col-span-8">
                      <label className={MODAL_LABEL}>Rua / Logradouro</label>
                      <input type="text" value={wStreet} onChange={e => setWStreet(e.target.value)} className={MODAL_INPUT} />
                    </div>
                    <div className="md:col-span-4">
                      <label className={MODAL_LABEL}>Complemento</label>
                      <input type="text" value={wComplement} onChange={e => setWComplement(e.target.value)} className={MODAL_INPUT} />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 mb-8">
                    <div>
                      <label className={MODAL_LABEL}>Modalidade</label>
                      <select value={wSaleMode} onChange={e => setWSaleMode(e.target.value)} className={MODAL_SELECT}>
                        <option>Varejo</option><option>Atacado</option><option>Ambos</option>
                      </select>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Periodicidade</label>
                      <select value={wPeriodicity} onChange={e => setWPeriodicity(e.target.value)} className={MODAL_SELECT}>
                        <option>Diária</option><option>Semanal</option><option>Quinzenal</option><option>Mensal</option>
                      </select>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Status Comercial</label>
                      <select value={wLojaStatus} onChange={e => setWLojaStatus(e.target.value)} className={MODAL_SELECT}>
                        <option>Ativo</option><option>Inativo</option>
                      </select>
                    </div>
                  </div>

                  {/* Coordenadas geográficas */}
                  <div className="bg-blue-50 border border-blue-100 rounded-[24px] p-5 mb-2">
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <MapPin size={16} className="text-blue-600" />
                        <span className="text-sm font-black text-blue-800">Posição no Mapa</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleReGeocode}
                          disabled={wIsGeocodingManual}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-100 hover:bg-blue-200 disabled:opacity-50 text-blue-700 rounded-xl text-xs font-bold transition-all"
                        >
                          {wIsGeocodingManual ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
                          Re-geocodificar
                        </button>
                        <button
                          type="button"
                          onClick={() => { setMapFlyTo(null); setMapSearchTerm(''); setShowMapPicker(true); }}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all"
                        >
                          <MapPin size={12} />
                          DETECTAR NO MAPA
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mb-3">
                      <div>
                        <label className={MODAL_LABEL}>Latitude</label>
                        <input
                          type="text"
                          value={wLat}
                          onChange={e => setWLat(e.target.value)}
                          placeholder="-18.456789"
                          className={MODAL_INPUT}
                        />
                      </div>
                      <div>
                        <label className={MODAL_LABEL}>Longitude</label>
                        <input
                          type="text"
                          value={wLng}
                          onChange={e => setWLng(e.target.value)}
                          placeholder="-50.123456"
                          className={MODAL_INPUT}
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-blue-600 font-medium leading-relaxed">
                      Se o pin aparecer no lugar errado, abra o{' '}
                      <a href="https://maps.google.com" target="_blank" rel="noopener noreferrer" className="underline font-bold">Google Maps</a>,
                      clique com o botão direito no local correto → "O que tem aqui?" e cole as coordenadas acima.
                      Ou clique em <strong>Re-geocodificar</strong> após preencher rua e número.
                    </p>
                  </div>

                  <div className="bg-white p-6 rounded-[24px] border border-gray-200 shadow-sm">
                    <label className={`${MODAL_LABEL} mb-3`}>Horários de Funcionamento</label>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {(['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'] as const).map(day => (
                        <div key={day} className="flex items-center justify-between p-3 border border-gray-100 rounded-xl">
                          <label className="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={wSchedule[day].isOpen} onChange={e => setWSchedule(prev => ({ ...prev, [day]: { ...prev[day], isOpen: e.target.checked, time: e.target.checked ? prev[day].time || '08:00 - 18:00' : 'FECHADO' } }))} className="w-4 h-4 accent-[#fc6c29]" />
                            <span className="font-bold text-sm text-gray-900 capitalize">{day.replace('terca', 'terça').replace('sabado', 'sábado')}</span>
                          </label>
                          {wSchedule[day].isOpen ? (
                            <input type="text" value={wSchedule[day].time} onChange={e => setWSchedule(prev => ({ ...prev, [day]: { ...prev[day], time: e.target.value } }))} className="text-sm font-bold text-gray-700 bg-transparent text-right outline-none w-[120px]" />
                          ) : (
                            <span className="text-xs font-bold text-gray-300 uppercase">Fechado</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="text-2xl font-black text-gray-900 mb-2">Onde esta barraca vai operar?</h3>
                  <p className="text-gray-500 font-medium mb-6">Vincule às feiras em que este feirante participa.</p>
                  <div className="flex flex-col md:flex-row gap-3 mb-4">
                    <div className="flex-1 relative">
                      <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input type="text" value={wFairSearch} onChange={e => setWFairSearch(e.target.value)} placeholder="Buscar feira por nome..." className={`${MODAL_INPUT} pl-11`} />
                    </div>
                    <select
                      value={wFilterState}
                      onChange={e => { setWFilterState(e.target.value); setWFilterCity(''); }}
                      className={`${MODAL_SELECT} md:w-32`}
                    >
                      <option value="">Estado (Todos)</option>
                      {Array.from(new Set(allFairs.map(f => f.state).filter(Boolean))).sort().map(st => (
                        <option key={st as string} value={st as string}>{st as string}</option>
                      ))}
                    </select>
                    <select
                      value={wFilterCity}
                      onChange={e => setWFilterCity(e.target.value)}
                      disabled={!wFilterState}
                      className={`${MODAL_SELECT} md:w-48 disabled:opacity-50`}
                    >
                      <option value="">Cidade (Todas)</option>
                      {wFilterState && Array.from(new Set(allFairs.filter(f => f.state === wFilterState).map(f => f.city).filter(Boolean))).sort().map(city => (
                        <option key={city as string} value={city as string}>{city as string}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                    {allFairs
                      .filter(f => !wFilterState || f.state === wFilterState)
                      .filter(f => !wFilterCity || f.city === wFilterCity)
                      .filter(f => !wFairSearch || f.name.toLowerCase().includes(wFairSearch.toLowerCase()))
                      .sort((a, b) => {
                        const aSelected = wSelectedFairIds.includes(a.id);
                        const bSelected = wSelectedFairIds.includes(b.id);
                        if (aSelected && !bSelected) return -1;
                        if (!aSelected && bSelected) return 1;
                        return a.name.localeCompare(b.name);
                      })
                      .map(f => {
                        const checked = wSelectedFairIds.includes(f.id);
                        return (
                          <button key={f.id} type="button" onClick={() => setWSelectedFairIds(prev => checked ? prev.filter(id => id !== f.id) : [...prev, f.id])} className={`w-full flex items-center gap-3 p-4 rounded-[16px] border transition-all text-left ${checked ? 'border-[#fc6c29] bg-orange-50/50' : 'border-gray-200 bg-white hover:bg-gray-50'}`}>
                            <div className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center flex-shrink-0 transition-colors ${checked ? 'bg-[#fc6c29] border-[#fc6c29]' : 'border-gray-300'}`}>
                              {checked && <Check size={12} className="text-white" />}
                            </div>
                            <div className="flex-1">
                              <p className="font-bold text-sm text-gray-900">{f.name}</p>
                              <p className="text-xs text-gray-500">{f.city}/{f.state}</p>
                            </div>
                            {f.operating_days?.length > 0 && (
                              <span className="text-[10px] bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full font-bold">{f.operating_days.slice(0, 2).join(', ')}{f.operating_days.length > 2 ? '...' : ''}</span>
                            )}
                          </button>
                        );
                      })}
                    {allFairs.length === 0 && <p className="text-center text-sm text-gray-400 py-8">Nenhuma feira cadastrada ainda.</p>}
                  </div>
                  {wSelectedFairIds.length > 0 && <p className="text-sm text-[#fc6c29] font-bold mt-3">👉 {wSelectedFairIds.length} feira{wSelectedFairIds.length > 1 ? 's' : ''} selecionada{wSelectedFairIds.length > 1 ? 's' : ''}</p>}
                </>
              )}
            </div>
          )}

          {/* ─ Step 3: Produtos ─ */}
          {wizardStep === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-black text-gray-900">Adicione os Produtos</h3>
                <p className="text-sm text-gray-500 mt-1">Produtos que este ponto vende. Você pode gerenciar depois.</p>
              </div>

              {/* Formulário de Inserção Rápida */}
              <div className="bg-white p-6 rounded-[24px] border border-[#efeee9] shadow-sm mb-6 flex flex-col gap-4 transition-all overflow-visible">
                <div className="flex flex-col md:flex-row md:items-end gap-4 relative z-50">
                  <div className="shrink-0 flex flex-col items-center md:items-start space-y-2 w-full md:w-auto">
                     <label className={`${MODAL_LABEL} w-full text-center md:text-left`}>Foto</label>
                     <div className="w-[80px] h-[80px] md:w-[46px] md:h-[46px] bg-[#fbfaf5] border border-[#efeee9] rounded-[16px] flex items-center justify-center overflow-hidden relative group">
                        {wProdImageUrl ? (
                           <img src={wProdImageUrl} alt="Preview" className="w-full h-full object-cover" />
                        ) : (
                           <ImageIcon size={18} className="text-gray-300" />
                        )}
                     </div>
                  </div>

                  <div className="flex-1 w-full space-y-2 relative">
                    <label className={MODAL_LABEL}>Nome do Produto</label>
                    <div className="relative">
                      <input type="text" value={wProdName} onChange={(e) => setWProdName(e.target.value)} placeholder="Ex: Tomate Carmem" className={MODAL_INPUT} />
                      {isSearchingProducts && <div className="absolute right-4 top-1/2 -translate-y-1/2"><Loader2 size={16} className="animate-spin text-gray-400" /></div>}
                    </div>
                    {wProdSuggestions.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-60 overflow-y-auto z-[60] animate-in fade-in slide-in-from-top-2">
                        {wProdSuggestions.map((s, i) => (
                          <div key={i} className="flex items-center gap-3 p-3 hover:bg-orange-50 cursor-pointer border-b border-gray-50 last:border-0" onClick={() => { setWProdName(s.title); setWProdImageUrl(s.image_url || ''); setWProdUnit(s.unit || 'kg'); setWProdSuggestions([]); }}>
                            {s.image_url ? (
                              <div className="relative shrink-0">
                                <img src={s.image_url} alt={s.title} className="w-10 h-10 object-cover rounded-lg bg-gray-100 border border-gray-200" />
                                <span className="absolute -bottom-0.5 -right-0.5 text-[6px] font-black bg-black/60 text-white px-0.5 rounded leading-none">ilustrativa</span>
                              </div>
                            ) : (
                              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400"><Package size={16}/></div>
                            )}
                            <div>
                              <h6 className="font-bold text-sm text-[#1b1c19]">{s.title}</h6>
                              <p className="text-[10px] font-black uppercase tracking-wider text-gray-400">Unidade típica: {s.unit}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="w-full md:w-[180px] space-y-2">
                    <label className={MODAL_LABEL}>Unidade Base</label>
                    <select value={wProdUnit} onChange={(e) => setWProdUnit(e.target.value)} className={`${MODAL_SELECT} w-full`}>
                      <option value="kg">kg (quilo)</option>
                      <option value="g">g (grama)</option>
                      <option value="un">un (unidade)</option>
                      <option value="dz">dz (dúzia)</option>
                      <option value="mao">mão (maço)</option>
                      <option value="cx">cx (caixa)</option>
                      <option value="bdj">bdj (bandeja)</option>
                      <option value="pct">pct (pacote)</option>
                      <option value="L">L (litro)</option>
                    </select>
                  </div>

                  <div className="w-full md:w-[120px] space-y-2">
                    <label className={MODAL_LABEL}>Preço</label>
                    <input type="text" value={wProdPrice} onChange={(e) => setWProdPrice(e.target.value)} placeholder="R$ 0.00" disabled={wProdIsVariable} className={`${MODAL_INPUT} w-full text-green-700 ${wProdIsVariable ? 'bg-gray-100 opacity-50 cursor-not-allowed' : ''}`} />
                  </div>
                  
                  <div className="mb-0 w-full md:w-auto">
                    <label className={`flex items-center justify-center md:justify-start gap-2 cursor-pointer px-4 py-3 h-[46px] rounded-[16px] border transition-colors ${wProdIsVariable ? 'bg-orange-100 border-orange-300' : 'bg-orange-50 border-orange-100 hover:bg-orange-100'}`}>
                      <input type="checkbox" checked={wProdIsVariable} onChange={(e) => { setWProdIsVariable(e.target.checked); if (e.target.checked) setWProdPrice(''); }} className="w-4 h-4 text-orange-500 focus:ring-orange-500 border-orange-300 rounded accent-orange-600" />
                      <span className="font-bold text-xs text-orange-800">Produto Variável?</span>
                    </label>
                  </div>

                  <button onClick={wAddProduct} disabled={!wProdName || (!wProdIsVariable && !wProdPrice) || (wProdIsVariable && wProdVariations.length === 0)} className="bg-[#8dbb9a] text-white w-full md:w-[46px] h-[46px] rounded-[16px] flex items-center justify-center hover:bg-[#7aa987] transition-colors shrink-0 shadow-sm disabled:opacity-50 mt-2 md:mt-0">
                    <Plus size={20} />
                    <span className="md:hidden font-bold ml-2">Adicionar Produto</span>
                  </button>
                </div>

                <div className="flex flex-col md:flex-row gap-4 mt-2">
                  <div className="flex-1 space-y-2">
                    <label className={MODAL_LABEL}>Estoque Inicial (Opcional)</label>
                    <input type="number" value={wProdStock} onChange={(e) => setWProdStock(e.target.value)} placeholder="Ex: 10" className={`${MODAL_INPUT} w-full`} />
                  </div>
                  <div className="flex-1 space-y-2">
                    <label className={MODAL_LABEL}>Alerta WhatsApp Qtd. (&lt;=)</label>
                    <input type="number" value={wProdThreshold} onChange={(e) => setWProdThreshold(e.target.value)} placeholder="Ex: 2" className={`${MODAL_INPUT} w-full`} />
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-4">
                  <label className={`flex-1 flex items-center gap-3 p-4 rounded-[16px] border cursor-pointer transition-colors ${wProdOrganic ? 'bg-green-50 border-green-200' : 'bg-[#fbfaf5] border-[#efeee9] hover:border-green-200'}`}>
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${wProdOrganic ? 'bg-green-600 border-green-600 text-white' : 'border-gray-300 bg-white'}`}>
                      {wProdOrganic && <Check size={12} />}
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${wProdOrganic ? 'text-green-800' : 'text-[#1b1c19]'}`}>Orgânico</p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black mt-0.5">Certificado</p>
                    </div>
                    <input type="checkbox" checked={wProdOrganic} onChange={(e) => setWProdOrganic(e.target.checked)} className="hidden" />
                  </label>

                  <label className={`flex-1 flex items-center gap-3 p-4 rounded-[16px] border cursor-pointer transition-colors ${wProdFresh ? 'bg-blue-50 border-blue-200' : 'bg-[#fbfaf5] border-[#efeee9] hover:border-blue-200'}`}>
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${wProdFresh ? 'bg-blue-600 border-blue-600 text-white' : 'border-gray-300 bg-white'}`}>
                      {wProdFresh ? <Check size={12} /> : <Clock size={12} className="text-gray-400" />}
                    </div>
                    <div>
                      <p className={`font-bold text-sm ${wProdFresh ? 'text-blue-800' : 'text-[#1b1c19]'}`}>Frescor Diário</p>
                      <p className="text-[10px] text-gray-500 uppercase tracking-widest font-black mt-0.5">Colheita Dia</p>
                    </div>
                    <input type="checkbox" checked={wProdFresh} onChange={(e) => setWProdFresh(e.target.checked)} className="hidden" />
                  </label>
                </div>

                {wProdIsVariable && (
                  <div className="w-full mt-2 bg-orange-50/50 p-5 rounded-[20px] border border-orange-200 flex flex-col gap-4 animate-in slide-in-from-top-2">
                    <div className="flex justify-between items-center">
                      <h6 className="font-bold text-sm text-orange-800 flex items-center gap-2">Adicionar Variações</h6>
                    </div>
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Descrição do Pack/Tamanho</label>
                          <input type="text" value={wVariationName} onChange={e => setWVariationName(e.target.value)} placeholder="Ex: Grande, Pack 6 un" className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Quantidade no Pack</label>
                          <input type="number" value={wVariationAmount} onChange={e => setWVariationAmount(e.target.value)} placeholder="Ex: 12" className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Unidade de Medida</label>
                          <input type="text" value={wVariationUnit} onChange={e => setWVariationUnit(e.target.value)} placeholder="Ex: un, kg" className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1">Preço (R$)</label>
                          <input type="number" value={wVariationPrice} onChange={e => setWVariationPrice(e.target.value)} placeholder="0.00" className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300" />
                        </div>
                      </div>
                      <button onClick={addVariation} disabled={!wVariationAmount || !wVariationPrice} className={`${MODAL_BTN_PRIMARY} self-end`}>+ Inserir</button>
                    </div>
                    {wProdVariations.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {wProdVariations.map(v => (
                          <div key={v.tempId} className="flex justify-between items-center bg-white px-4 py-3 rounded-xl border border-orange-100 text-sm font-bold shadow-sm">
                            <span className="text-[#1b1c19]">{v.name && <span className="text-orange-600 mr-2">{v.name} -</span>} {v.amount} {v.unit || wProdUnit}</span>
                            <div className="flex items-center gap-4">
                              <span className="text-green-700">R$ {parseFloat(v.price).toFixed(2)}</span>
                              <button onClick={() => removeVariation(v.tempId)} className="text-gray-400 hover:text-red-500 transition-colors"><Trash2 size={16}/></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Lista dos adicionados */}
              <div className="space-y-3">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">Produtos Adicionados ({wProducts.length})</h4>
                {wProducts.map((p, i) => (
                  <div key={p.tempId} className="bg-white p-4 rounded-[20px] border border-gray-100 shadow-sm flex items-center justify-between group">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center text-gray-400 font-black relative overflow-hidden">
                        {p.imageUrl ? <img src={p.imageUrl} alt="" className="w-full h-full object-cover" /> : <Package size={16} />}
                      </div>
                      <div>
                        <p className="font-bold text-[#1b1c19]">{p.title}</p>
                        <p className="text-xs text-gray-500 flex items-center gap-2">
                          {p.isVariable ? <span className="text-orange-600">Variável ({p.variations?.length} opções)</span> : `R$ ${p.price} / ${p.unit}`}
                          {p.organic && <span className="text-green-600 flex items-center gap-0.5"><Check size={10} /> Orgânico</span>}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => wEditProduct(p.tempId)} className="p-2 text-gray-400 hover:text-blue-600 bg-gray-50 hover:bg-blue-50 rounded-xl transition-colors">Editar</button>
                      <button onClick={() => wRemoveProduct(p.tempId)} className="p-2 text-gray-400 hover:text-red-600 bg-gray-50 hover:bg-red-50 rounded-xl transition-colors"><Trash2 size={16}/></button>
                    </div>
                  </div>
                ))}
                {wProducts.length === 0 && (
                  <div className="p-8 border-2 border-dashed border-gray-200 rounded-[24px] text-center text-gray-400">Nenhum produto adicionado ainda.</div>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="flex-none p-6 border-t border-[#efeee9] bg-white flex justify-between items-center rounded-b-[32px] relative z-10">
          <button onClick={() => wizardStep > 1 ? setWizardStep((s) => (s - 1) as any) : onClose()} className={MODAL_BTN_SECONDARY}>
            {wizardStep === 1 ? 'Cancelar' : 'Voltar'}
          </button>

          <button onClick={() => wizardStep < 3 ? setWizardStep((s) => (s + 1) as any) : handleSavePosWizard()} disabled={savingWizard || (wizardStep === 1 && !wPosName) || (wizardStep === 3 && isCoolingDown)} className={MODAL_BTN_PRIMARY}>
            {savingWizard ? <Loader2 className="animate-spin" size={18} /> : (wizardStep === 3 ? <Check size={18} /> : null)}
            {wizardStep === 3 ? (isCoolingDown ? `Aguarde ${cooldownRemaining}s...` : savingWizard ? 'Salvando...' : isEditMode ? 'Salvar Alterações' : 'Concluir Criação') : 'Próxima Etapa'}
          </button>
        </div>

      </div>
    </div>

    {/* ── Picker de Mapa ── */}
    {showMapPicker && typeof window !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
        <div className="bg-white w-full h-full sm:w-[90vw] sm:h-[90vh] sm:max-w-[1400px] rounded-none sm:rounded-[40px] shadow-2xl overflow-hidden border border-white/20 flex flex-col">
          {/* Header */}
          <header className="p-6 border-b border-gray-100 bg-gray-50/30">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-xl font-black text-gray-900 leading-tight">Seletor de Localização</h3>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-1">Clique no mapa ou pesquise para identificar as coordenadas</p>
              </div>
              <button onClick={() => { setShowMapPicker(false); setMapSearchTerm(''); setMapFlyTo(null); }} className="p-3 hover:bg-red-50 hover:text-red-500 rounded-2xl transition-all">
                <X size={20} />
              </button>
            </div>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 bg-white border border-gray-200 rounded-2xl px-4 py-2.5 focus-within:border-blue-500/40 transition-all">
                <Search size={16} className="text-gray-400 flex-shrink-0" />
                <input
                  type="text"
                  value={mapSearchTerm}
                  onChange={e => setMapSearchTerm(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleMapSearch()}
                  placeholder="CEP, rua, bairro, cidade..."
                  className="flex-1 text-sm font-semibold outline-none bg-transparent text-gray-800 placeholder:text-gray-400 placeholder:font-normal"
                />
                {mapSearchTerm && (
                  <button onClick={() => setMapSearchTerm('')} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
                )}
              </div>
              <button
                onClick={handleMapSearch}
                disabled={mapSearching || !mapSearchTerm.trim()}
                className="px-5 py-2.5 bg-green-700 hover:bg-green-800 disabled:opacity-50 text-white rounded-2xl font-black text-xs transition-all flex items-center gap-2 whitespace-nowrap"
              >
                {mapSearching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                Buscar
              </button>
            </div>
          </header>

          {/* Map */}
          <div className="flex-1 relative">
            <PosPickerMap
              defaultLat={wLat}
              defaultLng={wLng}
              flyTo={mapFlyTo}
              onSelectCoordinates={(lat, lng) => { setWLat(lat); setWLng(lng); }}
            />
            <div className="absolute bottom-6 left-6 right-6" style={{ zIndex: 1000 }}>
              <div className="bg-white/90 backdrop-blur-md p-5 rounded-[28px] shadow-2xl border border-white flex flex-col md:flex-row items-center gap-4">
                <div className="flex-1 grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-1">Latitude</label>
                    <input type="text" value={wLat} onChange={e => setWLat(e.target.value)} placeholder="-18.456789" className={MODAL_INPUT} />
                  </div>
                  <div>
                    <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest block mb-1">Longitude</label>
                    <input type="text" value={wLng} onChange={e => setWLng(e.target.value)} placeholder="-50.123456" className={MODAL_INPUT} />
                  </div>
                </div>
                <button
                  onClick={() => { setShowMapPicker(false); setMapSearchTerm(''); setMapFlyTo(null); }}
                  className="px-6 py-3 bg-green-700 hover:bg-green-800 text-white rounded-2xl font-black text-sm flex items-center gap-2 whitespace-nowrap transition-all"
                >
                  <CheckCircle2 size={18} />
                  CONFIRMAR PONTO NO MAPA
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>,
      document.body
    )}
  </>
  );
}
