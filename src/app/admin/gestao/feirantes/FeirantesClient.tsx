'use client';

import React, { useState, useEffect } from 'react';
import {
  Store, Search, Plus, ChevronRight, MoreVertical, Star, MapPin,
  TrendingUp, CheckCircle2, CheckCircle, Clock, ArrowUpRight, ShoppingBag,
  X, Check, Loader2, AlertTriangle, Trash2, Settings, Edit, ShieldAlert,
  Package, Image as ImageIcon, Leaf, Zap, ArrowRight, ArrowLeft, UserCheck, ShieldCheck, XCircle, FileText,
} from 'lucide-react';
import Link from 'next/link';
import { supabase, getTableName } from '@/lib/supabase';
import { changeFeiranteStatusAction, fetchAdminFeirantesListAction, adminDeleteFeiranteAction } from '@/actions/feirante';
import { adminDeletePosAction } from '@/actions/pos_management';
import CreateFeiranteModal from '@/components/admin/modals/CreateFeiranteModal';
import EditFeiranteModal from '@/components/admin/modals/EditFeiranteModal';
import EditPosModal from '@/components/admin/modals/EditPosModal';
import PosWizardModal from '@/components/admin/modals/PosWizardModal';


// ─── Types ────────────────────────────────────────────────────────────────────

interface DBPartner {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
  business_name: string | null;
  specialty: string | null;
  user_type: string;
  status: string;
  avatar_url: string | null;
  created_at: string;
  financial_status: string;
  is_hidden: boolean;
  risk_level: string;
  rejection_reason: string | null;
}

interface DBPos {
  id: string;
  producer_id: string;
  name: string;
  type: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
  mktplace_feira_pos_fairs?: any[];
  mktplace_feira_products?: any[];
}

interface FeiranteItem {
  id: string;
  name: string;
  type: string;
  category: string;
  rating: number;
  sales: string;
  status: string;
  location: string;
  locations: string[];
  image: string;
  financial_status: string;
  is_hidden: boolean;
  risk_level: string;
  raw?: DBPartner;
}

interface DBFair {
  id: string;
  name: string;
  city: string;
  state: string;
  neighborhood: string;
  cep: string;
  operating_hours: string;
  operating_days: string[];
  image_url: string;
}

type ModalType = 'atacadista' | 'varejista' | null;
type Step = 1 | 2;
type FairTab = 'lista' | 'cep';

const INPUT =
  'w-full px-5 py-3.5 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-2xl outline-none font-bold text-sm transition-all text-gray-900';
const SELECT =
  'w-full pl-5 pr-12 py-3.5 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-2xl outline-none appearance-none font-bold text-sm transition-all text-gray-900';

const emptyVarejista = () => ({
  name: '', cpfCnpj: '', email: '', phone: '',
  category: 'Folhas & Temperos',
  deliveryFee: '', serviceRadius: '',
  welcomeCoupon: false, image: '',
  fairIds: [] as string[],
});

const emptyAtacadista = () => ({
  name: '', fantasyName: '', cnpj: '', email: '', phone: '',
  category: 'Frutas & Legumes',
  creditLimit: '', minOrder: '', billingTerms: 'À vista', image: '',
  fairIds: [] as string[],
});

// ─── Component ────────────────────────────────────────────────────────────────

export default function FeirantesClient({ initialFeirantes, initialFairs }: { initialFeirantes: FeiranteItem[], initialFairs: DBFair[] }) {
  const [activeTab, setActiveTab] = useState<'todos' | 'atacadistas' | 'varejistas' | 'pendentes' | 'aprovados'>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [editingFeirante, setEditingFeirante] = useState<DBPartner | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // POS State
  const [expandedPosId, setExpandedPosId] = useState<string | null>(null);
  const [posList, setPosList] = useState<DBPos[]>([]);
  const [loadingPos, setLoadingPos] = useState(false);
  const [editingPos, setEditingPos] = useState<DBPos | null>(null);

  // POS Wizard (admin-side) ────────────────────────────────────────────────────
  const [isPosWizardOpen, setIsPosWizardOpen] = useState(false);
  const [wizardFeirante, setWizardFeirante] = useState<FeiranteItem | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [savingWizard, setSavingWizard] = useState(false);
  const [wEditingPosId, setWEditingPosId] = useState<string | null>(null);
  // Step 1
  const [wPosName, setWPosName] = useState('');
  const [wPosType, setWPosType] = useState<'barraca' | 'loja_fisica'>('barraca');
  const [wBannerUrl, setWBannerUrl] = useState('');
  // Step 2
  const [wSelectedFairIds, setWSelectedFairIds] = useState<string[]>([]);
  const [wFairSearch, setWFairSearch] = useState('');
  // Step 2 — loja_física address fields
  const [wZipCode, setWZipCode] = useState('');
  const [wCity, setWCity] = useState('');
  const [wState, setWState] = useState('');
  const [wStreet, setWStreet] = useState('');
  const [wNeighborhood, setWNeighborhood] = useState('');
  const [wComplement, setWComplement] = useState('');
  const [wLat, setWLat] = useState('');
  const [wLng, setWLng] = useState('');
  const [wIsFetchingCep, setWIsFetchingCep] = useState(false);
  const [wSaleMode, setWSaleMode] = useState('Varejo');
  const [wPeriodicity, setWPeriodicity] = useState('Semanal');
  const [wLojaStatus, setWLojaStatus] = useState('Ativo');
  const [wSelectedStateFilter, setWSelectedStateFilter] = useState('');
  const [wSelectedCityFilter, setWSelectedCityFilter] = useState('');
  const [wSchedule, setWSchedule] = useState<Record<string, { isOpen: boolean; time: string }>>({
    domingo: { isOpen: false, time: '08:00 - 18:00' },
    segunda: { isOpen: true, time: '08:00 - 18:00' },
    terca: { isOpen: true, time: '08:00 - 18:00' },
    quarta: { isOpen: true, time: '08:00 - 18:00' },
    quinta: { isOpen: true, time: '08:00 - 18:00' },
    sexta: { isOpen: true, time: '08:00 - 18:00' },
    sabado: { isOpen: true, time: '08:00 - 12:00' },
  });

  // Step 3
  type WProd = { tempId: string; title: string; price: string; unit: string; organic: boolean; fresh: boolean; stock: string; imageUrl: string; isVariable?: boolean; variations?: any[]; threshold?: string };
  const [wProducts, setWProducts] = useState<WProd[]>([]);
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

  const openPosWizard = async (feirante: FeiranteItem, posToEdit?: any) => {
    setWizardFeirante(feirante);
    setWizardStep(1);
    if (posToEdit) {
      setWEditingPosId(posToEdit.id);
      setWPosName(posToEdit.name || '');
      setWPosType(posToEdit.type || 'barraca');
      setWBannerUrl(posToEdit.banner_url || '');
      setWSelectedFairIds(posToEdit.mktplace_feira_pos_fairs?.map((pf: any) => pf.fair_id || pf.mktplace_feira_fairs?.id).filter(Boolean) || []);
      setWFairSearch('');
      const { data: feiranteProducts } = await supabase
        .from(getTableName('products'))
        .select('*')
        .eq('producer_id', feirante.id);

      const uniqueProducts: any[] = [];
      const seenTitles = new Set();
      if (feiranteProducts) {
        for (const p of feiranteProducts) {
          if (!seenTitles.has(p.title)) {
            uniqueProducts.push(p);
            seenTitles.add(p.title);
          }
        }
      }

      setWProducts(uniqueProducts.map((p: any) => ({
        tempId: Date.now().toString() + Math.random(),
        title: p.title || '',
        price: p.price?.toString() || '',
        unit: p.unit || 'kg',
        organic: p.is_organic || false,
        fresh: p.tags?.includes('Frescor Diário') || false,
        stock: p.stock?.toString() || '',
        imageUrl: p.image_url || '',
        isVariable: p.is_variable || false,
        variations: p.variations || [],
        threshold: p.low_stock_threshold?.toString() || ''
      })));

      setWZipCode(posToEdit.zip_code || '');
      setWCity(posToEdit.city || '');
      setWState(posToEdit.state || '');
      setWStreet(posToEdit.address?.split(',')[0] || '');
      setWNeighborhood(posToEdit.address?.split(',')[1]?.trim() || '');
      setWLat(posToEdit.lat?.toString() || '');
      setWLng(posToEdit.lng?.toString() || '');
    } else {
      setWEditingPosId(null);
      setWPosName('');
      setWPosType('barraca');
      setWBannerUrl('');
      setWSelectedFairIds([]);
      setWFairSearch('');

      const { data: feiranteProducts } = await supabase
        .from(getTableName('products'))
        .select('*')
        .eq('producer_id', feirante.id);

      const uniqueProducts: any[] = [];
      const seenTitles = new Set();
      if (feiranteProducts) {
        for (const p of feiranteProducts) {
          if (!seenTitles.has(p.title)) {
            uniqueProducts.push(p);
            seenTitles.add(p.title);
          }
        }
      }

      setWProducts(uniqueProducts.map((p: any) => ({
        tempId: Date.now().toString() + Math.random(),
        title: p.title || '',
        price: p.price?.toString() || '',
        unit: p.unit || 'kg',
        organic: p.is_organic || false,
        fresh: p.tags?.includes('Frescor Diário') || false,
        stock: p.stock?.toString() || '',
        imageUrl: p.image_url || '',
        isVariable: p.is_variable || false,
        variations: p.variations || [],
        threshold: p.low_stock_threshold?.toString() || ''
      })));

      setWZipCode(''); setWCity(''); setWState(''); setWStreet('');
      setWNeighborhood(''); setWComplement(''); setWLat(''); setWLng('');
    }
    setWProdName(''); setWProdPrice(''); setWProdUnit('kg');
    setWProdOrganic(false); setWProdFresh(false); setWProdStock('');
    setWProdImageUrl(''); setWProdIsVariable(false); setWProdThreshold(''); setWProdVariations([]);
    setWProdSuggestions([]);
    setWSaleMode('Varejo'); setWPeriodicity('Semanal'); setWLojaStatus('Ativo');
    setWSchedule({ domingo: { isOpen: false, time: '08:00 - 18:00' }, segunda: { isOpen: true, time: '08:00 - 18:00' }, terca: { isOpen: true, time: '08:00 - 18:00' }, quarta: { isOpen: true, time: '08:00 - 18:00' }, quinta: { isOpen: true, time: '08:00 - 18:00' }, sexta: { isOpen: true, time: '08:00 - 18:00' }, sabado: { isOpen: true, time: '08:00 - 12:00' } });
    setIsPosWizardOpen(true);
    // Load fairs if not yet loaded
    if (allFairs.length === 0) {
      supabase.from(getTableName('fairs')).select('id, name, city, state, neighborhood, cep, operating_hours, operating_days, image_url')
        .eq('is_active', true).order('name')
        .then(({ data }) => setAllFairs((data as DBFair[]) || []));
    }
  };

  const closePosWizard = () => { setIsPosWizardOpen(false); setWizardFeirante(null); setWEditingPosId(null); };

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
      const uid = wizardFeirante.id;

      // Schema: producers.id FK → profiles.id.
      // Run migration_pos_fk_fix.sql to backfill profiles/producers for all partners.
      // Here we still try to ensure both records exist (silent fail if already present).
      const profilePayload: Record<string, any> = { id: uid, user_type: 'feirante' };
      if (wizardFeirante.raw?.email) profilePayload.email = wizardFeirante.raw.email;
      if (wizardFeirante.raw?.full_name || wizardFeirante.name) {
        profilePayload.full_name = wizardFeirante.raw?.full_name || wizardFeirante.name;
      }
      // Silently ignore FK/column errors — the trigger in migration_pos_fk_fix.sql handles this
      await supabase.from(getTableName('profiles')).upsert(profilePayload, { onConflict: 'id', ignoreDuplicates: true });
      await supabase.from(getTableName('producers')).upsert({ id: uid, stall_name: wPosName }, { onConflict: 'id', ignoreDuplicates: true });

      const producerId = uid;
      // Um POS só fica visível/ativo no site publico depois que o feirante for aprovado.
      const posStatus = wizardFeirante.status === 'Ativo' ? 'active' : 'inactive';

      let finalPosId = wEditingPosId;

      if (wEditingPosId) {
        const { error: posErr } = await supabase
          .from('mktplace_feira_pos')
          .update({
            name: wPosName,
            type: wPosType,
            banner_url: wBannerUrl || null,
            address: wPosType === 'loja_fisica' ? [wStreet, wNeighborhood].filter(Boolean).join(', ') || null : null,
            city: wPosType === 'loja_fisica' ? wCity || null : null,
            state: wPosType === 'loja_fisica' ? wState || null : null,
            zip_code: wPosType === 'loja_fisica' ? wZipCode || null : null,
            lat: wPosType === 'loja_fisica' && wLat ? parseFloat(wLat) : null,
            lng: wPosType === 'loja_fisica' && wLng ? parseFloat(wLng) : null,
            status: posStatus,
          })
          .eq('id', wEditingPosId);
        if (posErr) throw new Error(posErr.message);

        // Delete old fair links
        await supabase.from('mktplace_feira_pos_fairs').delete().eq('pos_id', wEditingPosId);
      } else {
        const { data: posData, error: posErr } = await supabase
          .from('mktplace_feira_pos')
          .insert({
            producer_id: producerId,
            name: wPosName,
            type: wPosType,
            banner_url: wBannerUrl || null,
            address: wPosType === 'loja_fisica' ? [wStreet, wNeighborhood].filter(Boolean).join(', ') || null : null,
            city: wPosType === 'loja_fisica' ? wCity || null : null,
            state: wPosType === 'loja_fisica' ? wState || null : null,
            zip_code: wPosType === 'loja_fisica' ? wZipCode || null : null,
            lat: wPosType === 'loja_fisica' && wLat ? parseFloat(wLat) : null,
            lng: wPosType === 'loja_fisica' && wLng ? parseFloat(wLng) : null,
            status: posStatus,
          })
          .select('id')
          .single();
        if (posErr) throw new Error(posErr.message);
        finalPosId = posData.id;
      }

      // Link fairs
      if (wSelectedFairIds.length > 0 && finalPosId) {
        await supabase.from('mktplace_feira_pos_fairs').insert(
          wSelectedFairIds.map(fairId => ({ pos_id: finalPosId, fair_id: fairId }))
        );
      }

      // Insert products
      if (wEditingPosId) {
        await supabase.from(getTableName('products')).delete().eq('pos_id', wEditingPosId);
      }
      if (wProducts.length > 0 && finalPosId) {
        await supabase.from(getTableName('products')).insert(
          wProducts.map(p => ({
            producer_id: producerId,
            pos_id: finalPosId,
            title: p.title,
            price: p.isVariable ? (parseFloat(p.variations?.[0]?.price) || parseFloat(p.price) || 0) : (parseFloat(p.price) || 0),
            unit: p.isVariable ? (p.variations?.[0]?.unit || p.unit) : p.unit,
            is_organic: p.organic,
            tags: p.fresh ? ['Frescor Diário'] : [],
            stock: parseInt(p.stock) || 0,
            low_stock_threshold: parseInt(p.threshold || '0') || 0,
            is_active: true,
            description: '',
            image_url: p.imageUrl || null,
            is_variable: p.isVariable || false,
            variations: p.isVariable ? p.variations : []
          }))
        );
      }

      showToast(`Ponto de Venda "${wPosName}" ${wEditingPosId ? 'atualizado' : 'criado'} com sucesso!`);
      closePosWizard();
      // Refresh POS list for this feirante
      if (expandedPosId === wizardFeirante.id) {
        const { data } = await supabase.from('mktplace_feira_pos').select('*').eq('producer_id', producerId);
        setPosList((data as DBPos[]) || []);
      }
    } catch (err: any) {
      showToast(err.message || 'Erro ao criar ponto de venda', 'error');
    } finally {
      setSavingWizard(false);
    }
  };

  // Search product suggestions for wizard
  useEffect(() => {
    if (wProdName.trim().length < 2) { setWProdSuggestions([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from(getTableName('products'))
        .select('title, image_url, unit')
        .ilike('title', `%${wProdName}%`)
        .is('producer_id', null)
        .limit(8);
      setWProdSuggestions(data || []);
    }, 250);
    return () => clearTimeout(t);
  }, [wProdName]);

  // CEP auto-fill for loja_física
  useEffect(() => {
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
          // Geocode via our API route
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

  // Image upload → base64 preview for wizard banner
  const handleWBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => setWBannerUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  // Forms
  const [varejista, setVarejista] = useState(emptyVarejista());
  const [atacadista, setAtacadista] = useState(emptyAtacadista());

  // Fairs from DB
  const [allFairs, setAllFairs] = useState<DBFair[]>(initialFairs);
  const [fairTab, setFairTab] = useState<FairTab>('lista');
  const [cepSearch, setCepSearch] = useState('');
  const [cepCity, setCepCity] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [fairSearch, setFairSearch] = useState('');

  const [feirantesList, setFeirantesList] = useState<FeiranteItem[]>(initialFeirantes);
  const [loadingFeirantes, setLoadingFeirantes] = useState(false);

  // ─── Load partners from DB ─────────────────────────────────────────────────

  function mapPartner(p: DBPartner, fairNames: string[] = []): FeiranteItem {
    const bName = p.business_name && p.business_name !== 'null' ? p.business_name : null;
    const fName = p.full_name && p.full_name !== 'null' ? p.full_name : null;
    const displayName = bName || fName || 'Feirante sem nome';
    const avatarUrl = p.avatar_url && p.avatar_url !== 'null' ? p.avatar_url : `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`;

    return {
      id: p.id,
      name: displayName,
      type: p.user_type === 'atacadista' ? 'Atacadista' : p.user_type === 'chef' ? 'Chef' : 'Varejista',
      category: p.specialty || 'Geral',
      rating: Number((p as any).rating) || 5.0,
      sales: (p as any).sales_label || 'R$ 0 (0)',
      status: p.status === 'approved' ? 'Ativo' : p.status === 'pending' ? 'Pendente' : 'Suspenso',
      location: fairNames.length ? fairNames.join(', ') : '—',
      locations: fairNames,
      image: avatarUrl,
      financial_status: p.financial_status || 'adimplente',
      is_hidden: p.is_hidden || false,
      risk_level: p.risk_level || 'low',
      raw: p, // adding this so we can edit the raw DB fields
    };
  }

  // For each producer, the distinct fairs served across all of their points of sale
  async function fetchFairNamesByProducer(producerIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (!producerIds.length) return map;

    const { data } = await supabase
      .from('mktplace_feira_pos')
      .select('producer_id, mktplace_feira_pos_fairs(mktplace_feira_fairs(name))')
      .in('producer_id', producerIds);

    (data || []).forEach((row: any) => {
      const names: string[] = (row.mktplace_feira_pos_fairs || [])
        .map((pf: any) => pf.mktplace_feira_fairs?.name)
        .filter(Boolean);
      if (!names.length) return;
      const existing = map.get(row.producer_id) || [];
      names.forEach((n: string) => { if (!existing.includes(n)) existing.push(n); });
      map.set(row.producer_id, existing);
    });

    return map;
  }

  async function loadPartners() {
    setLoadingFeirantes(true);
    const result = await fetchAdminFeirantesListAction();

    if (!result.success) {
      console.error('Error fetching partners:', result.error);
      setFeirantesList([]);
    } else {
      const partners = (result.data as DBPartner[]) || [];
      const fairNamesByProducer = await fetchFairNamesByProducer(partners.map((p) => p.id));
      setFeirantesList(partners.map((p) => mapPartner(p, fairNamesByProducer.get(p.id) || [])));
    }
    setLoadingFeirantes(false);
  }

  async function approveFeirante(id: string) {
    if (id.startsWith('local-')) {
      showToast('Feirante aprovado! (Simulado localmente)');
      setFeirantesList(prev => prev.map(f => f.id === id ? { ...f, status: 'Ativo' } : f));
      return;
    }
    try {
      const result = await changeFeiranteStatusAction(id, 'approved');
      if (!result.success) throw new Error(result.error);

      showToast('Feirante aprovado com sucesso!');
      await loadPartners();
    } catch (err: any) {
      console.error('Error approving vendor:', err);
      showToast(err?.message || 'Erro ao aprovar feirante', 'error');
    }
  }

  async function revokeFeirante(id: string) {
    if (id.startsWith('local-')) {
      showToast('Aprovação retirada! (Simulado localmente)');
      setFeirantesList(prev => prev.map(f => f.id === id ? { ...f, status: 'Pendente' } : f));
      return;
    }
    try {
      if (!confirm('Tem certeza que deseja retirar a aprovação deste feirante?')) return;
      
      const result = await changeFeiranteStatusAction(id, 'pending');
      if (!result.success) throw new Error(result.error);

      showToast('Aprovação retirada com sucesso!');
      await loadPartners();
    } catch (err: any) {
      console.error('Error revoking vendor:', err);
      showToast(err?.message || 'Erro ao retirar aprovação', 'error');
    }
  }

  async function togglePosAccordion(producerId: string) {
    if (expandedPosId === producerId) {
      setExpandedPosId(null);
      return;
    }
    setExpandedPosId(producerId);
    setLoadingPos(true);
    const { data } = await supabase
      .from('mktplace_feira_pos')
      .select(`
        *,
        mktplace_feira_pos_fairs (
          fair_id,
          mktplace_feira_fairs ( id, name, city, state, neighborhood, address )
        ),
        mktplace_feira_products (
          id, title, price, unit, is_organic, tags, stock, image_url, is_variable, variations, low_stock_threshold
        )
      `)
      .eq('producer_id', producerId);
    setPosList((data as any[]) || []);
    setLoadingPos(false);
  }

  async function savePosEdit() {
    if (!editingPos) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('mktplace_feira_pos')
        .update({
          name: editingPos.name,
          type: editingPos.type,
          status: editingPos.status,
          address: editingPos.address,
          city: editingPos.city,
          state: editingPos.state,
          zip_code: editingPos.zip_code,
        })
        .eq('id', editingPos.id);

      if (error) throw error;
      showToast('Ponto de Venda atualizado com sucesso!');

      // Update local list
      setPosList(prev => prev.map(p => p.id === editingPos.id ? editingPos : p));
      setEditingPos(null);
    } catch (err: any) {
      console.error('Error updating POS:', err);
      showToast('Erro ao atualizar Ponto de Venda', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleHidden(id: string, currentHidden: boolean) {
    try {
      const { error } = await supabase
        .from('mktplace_feira_partners')
        .update({ is_hidden: !currentHidden })
        .eq('id', id);
      if (error) throw error;

      setFeirantesList(prev => prev.map(f => f.id === id ? { ...f, is_hidden: !currentHidden, raw: f.raw ? { ...f.raw, is_hidden: !currentHidden } : undefined } : f));
      showToast(!currentHidden ? 'Feirante ocultado do sistema.' : 'Feirante visível novamente.');
    } catch (err) {
      showToast('Erro ao alterar visibilidade', 'error');
    }
  }

  async function updateFinancialStatus(id: string, newStatus: string) {
    try {
      const { error } = await supabase
        .from('mktplace_feira_partners')
        .update({ financial_status: newStatus })
        .eq('id', id);
      if (error) throw error;

      setFeirantesList(prev => prev.map(f => f.id === id ? { ...f, financial_status: newStatus, raw: f.raw ? { ...f.raw, financial_status: newStatus } : undefined } : f));
      showToast('Status financeiro atualizado.');
    } catch (err) {
      showToast('Erro ao atualizar status', 'error');
    }
  }

  // ─── Load fairs ────────────────────────────────────────────────────────────

  // Initial load is now handled by SSR in page.tsx
  // useEffect(() => {
  //   loadPartners();
  // }, []);

  // ─── Helpers ───────────────────────────────────────────────────────────────

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  async function handleDeleteVendor(id: string, name: string) {
    if (!confirm(`Tem certeza que deseja excluir o feirante "${name}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    try {
      if (!id.startsWith('local-')) {
        const res = await adminDeleteFeiranteAction(id);
        if (!res.success) throw new Error(res.error);
      }
      setFeirantesList(prev => prev.filter(f => f.id !== id));
      showToast('Feirante excluído com sucesso!');
    } catch (err: any) {
      console.error('Error deleting vendor:', err);
      showToast('Erro ao excluir feirante', 'error');
    }
  }

  async function deletePos(posId: string) {
    if (!confirm('Deseja realmente excluir este ponto de venda? A ação não pode ser desfeita.')) return;
    try {
      const res = await adminDeletePosAction(posId);
      if (!res.success) throw new Error(res.error);
      setPosList(prev => prev.filter(p => p.id !== posId));
      showToast('PDV excluído com sucesso!');
    } catch (err: any) {
      console.error('Error deleting pos:', err);
      showToast('Erro ao excluir PDV', 'error');
    }
  }

  function openModal(type: ModalType) {
    setActiveModal(type);
    setStep(1);
    setFairTab('lista');
    setCepSearch('');
    setCepCity('');
    setFairSearch('');
    if (type === 'varejista') setVarejista(emptyVarejista());
    else setAtacadista(emptyAtacadista());
  }

  function closeModal() {
    setActiveModal(null);
    setStep(1);
  }

  async function lookupCep(cep: string) {
    const clean = cep.replace(/\D/g, '');
    if (clean.length !== 8) { setCepCity(''); return; }
    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (!data.erro) setCepCity(data.localidade || '');
      else setCepCity('');
    } catch { setCepCity(''); }
    setLoadingCep(false);
  }

  // Fairs filtered for the linking step
  const fairsByCity: DBFair[] = (() => {
    if (fairTab === 'cep' && cepCity) {
      return allFairs.filter((f) =>
        f.city.toLowerCase().includes(cepCity.toLowerCase()) ||
        (f.cep || '').startsWith(cepSearch.replace(/\D/g, '').slice(0, 5))
      );
    }
    return allFairs;
  })();

  const filteredFairs = fairsByCity.filter((f) =>
    `${f.name} ${f.city} ${f.neighborhood}`.toLowerCase().includes(fairSearch.toLowerCase())
  );

  const otherFairs = fairTab === 'cep' && cepCity
    ? allFairs.filter((f) => !fairsByCity.find((x) => x.id === f.id))
    : [];

  function toggleFair(ids: string[], id: string): string[] {
    return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  }

  // ─── Submit ────────────────────────────────────────────────────────────────

  function submitAtacadista() {
    setSaving(true);
    const fair = allFairs.find((f) => atacadista.fairIds[0] === f.id);
    const localId = `local-${Date.now()}`;
    setFeirantesList([{
      id: localId,
      name: atacadista.fantasyName || atacadista.name,
      type: 'Atacadista',
      category: atacadista.category,
      rating: 0,
      sales: '0',
      status: 'Pendente',
      location: fair ? `${fair.city}, ${fair.state}` : '—',
      locations: fair ? [`${fair.city}, ${fair.state}`] : [],
      image: atacadista.image || `https://i.pravatar.cc/150?u=${localId}`,
      financial_status: 'adimplente',
      is_hidden: false,
      risk_level: 'low',
    }, ...feirantesList]);
    setSaving(false);
    closeModal();
    showToast('Feirante Atacadista cadastrado com sucesso!');
  }

  function submitVarejista() {
    setSaving(true);
    const fair = allFairs.find((f) => varejista.fairIds[0] === f.id);
    const localId = `local-${Date.now()}`;
    setFeirantesList([{
      id: localId,
      name: varejista.name,
      type: 'Varejista',
      category: varejista.category,
      rating: 0,
      sales: '0',
      status: 'Pendente',
      location: fair ? `${fair.city}, ${fair.state}` : '—',
      locations: fair ? [`${fair.city}, ${fair.state}`] : [],
      image: varejista.image || `https://i.pravatar.cc/150?u=${localId}`,
      financial_status: 'adimplente',
      is_hidden: false,
      risk_level: 'low',
    }, ...feirantesList]);
    setSaving(false);
    closeModal();
    showToast('Feirante Varejista cadastrado com sucesso!');
  }

  async function saveFeiranteEdit() {
    if (!editingFeirante) return;
    setSaving(true);
    try {
      // status NÃO entra aqui de propósito: mudar aprovação precisa sincronizar
      // partners + producers + pos juntos (ver changeFeiranteStatusAction em
      // src/actions/feirante.ts) — esse modal genérico gravando status direto
      // só em partners é o que causava feirantes aprovados sumirem do site
      // (producer ficava "pending" pra sempre, travado fora do catálogo público).
      const { error } = await supabase
        .from('mktplace_feira_partners')
        .update({
          business_name: editingFeirante.business_name,
          full_name: editingFeirante.full_name,
          email: editingFeirante.email,
          phone: editingFeirante.phone,
          cpf_cnpj: editingFeirante.cpf_cnpj,
          specialty: editingFeirante.specialty,
          user_type: editingFeirante.user_type,
        })
        .eq('id', editingFeirante.id);

      if (error) throw error;
      showToast('Perfil atualizado com sucesso!');
      setEditingFeirante(null);
      loadPartners();
    } catch (err: any) {
      console.error('Error updating profile:', err);
      showToast('Erro ao atualizar perfil', 'error');
    } finally {
      setSaving(false);
    }
  }

  const filteredFeirantes = feirantesList.filter((f) => {
    let matchTab = true;
    if (activeTab === 'atacadistas') matchTab = f.type === 'Atacadista';
    else if (activeTab === 'varejistas') matchTab = f.type === 'Varejista';
    else if (activeTab === 'pendentes') matchTab = f.status === 'Pendente';
    else if (activeTab === 'aprovados') matchTab = f.status === 'Ativo';

    const matchSearch = f.name.toLowerCase().includes(searchQuery.toLowerCase()) || f.category.toLowerCase().includes(searchQuery.toLowerCase()) || f.location.toLowerCase().includes(searchQuery.toLowerCase());
    return matchTab && matchSearch;
  });

  // ─── Fair linking step (shared) ────────────────────────────────────────────

  function FairLinkingStep({ selectedIds, onChange }: { selectedIds: string[]; onChange: (ids: string[]) => void }) {
    return (
      <div className="space-y-6">
        {/* Section header */}
        <div className="flex items-center gap-2">
          <MapPin size={16} className="text-green-700" />
          <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest">Vincular à Unidade (Feira)</h3>
        </div>

        {/* Method tabs */}
        <div className="flex gap-0 border-b border-gray-200">
          {(['lista', 'cep'] as FairTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setFairTab(t); setCepCity(''); setCepSearch(''); }}
              className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 -mb-px ${fairTab === t ? 'border-green-700 text-green-700' : 'border-transparent text-gray-400 hover:text-gray-700'
                }`}
            >
              {t === 'lista' ? 'Selecionar da Lista' : 'Vincular por CEP'}
            </button>
          ))}
        </div>

        {/* CEP search */}
        {fairTab === 'cep' && (
          <div className="space-y-3">
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest">CEP do Feirante</label>
            <div className="relative max-w-xs">
              <input
                type="text"
                value={cepSearch}
                onChange={(e) => { setCepSearch(e.target.value); lookupCep(e.target.value); }}
                placeholder="00000-000"
                maxLength={9}
                className={INPUT + ' pr-10'}
              />
              {loadingCep && <Loader2 size={14} className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />}
            </div>
            {cepCity && (
              <p className="text-xs font-bold text-green-700 flex items-center gap-1">
                <Check size={12} /> Mostrando feiras em <span className="underline">{cepCity}</span>
              </p>
            )}
            {cepSearch.replace(/\D/g, '').length === 8 && !cepCity && !loadingCep && (
              <p className="text-xs font-bold text-gray-400 flex items-center gap-1">
                <AlertTriangle size={12} /> CEP não encontrado — mostrando todas as feiras
              </p>
            )}
          </div>
        )}

        {/* Search box */}
        <div className="relative">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={fairSearch}
            onChange={(e) => setFairSearch(e.target.value)}
            placeholder="Filtrar por nome ou cidade..."
            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-medium outline-none focus:ring-2 focus:ring-green-500/20 transition-all"
          />
        </div>

        {/* Selected pills */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {selectedIds.map((id) => {
              const f = allFairs.find((x) => x.id === id);
              if (!f) return null;
              return (
                <span key={id} className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 bg-green-100 text-green-800 rounded-full text-xs font-bold">
                  {f.name}
                  <button type="button" onClick={() => onChange(selectedIds.filter((x) => x !== id))} className="w-4 h-4 rounded-full bg-green-200 hover:bg-green-300 flex items-center justify-center text-green-700 transition-colors">
                    <X size={10} />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        {/* Fair list — nearby */}
        {filteredFairs.length === 0 && (
          <p className="text-sm text-gray-400 font-medium text-center py-6">
            {allFairs.length === 0 ? 'Nenhuma feira cadastrada. Cadastre feiras em Gestão → Cadastro de Feiras.' : 'Nenhuma feira encontrada para este filtro.'}
          </p>
        )}

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {fairTab === 'cep' && cepCity && filteredFairs.length > 0 && (
            <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-3">Feiras próximas</p>
          )}
          {filteredFairs.map((fair) => {
            const selected = selectedIds.includes(fair.id);
            return (
              <button
                key={fair.id}
                type="button"
                onClick={() => onChange(toggleFair(selectedIds, fair.id))}
                className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 text-left transition-all ${selected ? 'border-green-700 bg-green-50' : 'border-gray-100 bg-white hover:border-gray-300'
                  }`}
              >
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${selected ? 'bg-green-700 border-green-700' : 'border-gray-300'
                  }`}>
                  {selected && <Check size={11} className="text-white" />}
                </div>
                {fair.image_url
                  ? <img src={fair.image_url} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0" />
                  : <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center text-green-700 shrink-0"><MapPin size={18} /></div>
                }
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-black truncate ${selected ? 'text-green-800' : 'text-gray-900'}`}>{fair.name}</p>
                  <p className="text-xs text-gray-400 font-medium truncate">{fair.neighborhood ? `${fair.neighborhood}, ` : ''}{fair.city} — {fair.state}</p>
                </div>
                {fair.operating_hours && (
                  <span className="text-[10px] font-bold text-gray-400 whitespace-nowrap hidden md:block">{fair.operating_hours}</span>
                )}
              </button>
            );
          })}

          {/* Other fairs (CEP mode, different city) */}
          {otherFairs.length > 0 && (
            <>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-4 mb-2">Outras regiões</p>
              {otherFairs.filter((f) => `${f.name} ${f.city}`.toLowerCase().includes(fairSearch.toLowerCase())).map((fair) => {
                const selected = selectedIds.includes(fair.id);
                return (
                  <button
                    key={fair.id}
                    type="button"
                    onClick={() => onChange(toggleFair(selectedIds, fair.id))}
                    className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 text-left transition-all opacity-70 hover:opacity-100 ${selected ? 'border-green-700 bg-green-50 opacity-100' : 'border-gray-100 bg-white hover:border-gray-200'
                      }`}
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${selected ? 'bg-green-700 border-green-700' : 'border-gray-300'}`}>
                      {selected && <Check size={11} className="text-white" />}
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-400 shrink-0"><MapPin size={18} /></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black truncate text-gray-700">{fair.name}</p>
                      <p className="text-xs text-gray-400 font-medium">{fair.city} — {fair.state}</p>
                    </div>
                  </button>
                );
              })}
            </>
          )}
        </div>

        {selectedIds.length === 0 && (
          <p className="text-xs text-amber-600 font-bold flex items-center gap-1.5 bg-amber-50 border border-amber-100 px-4 py-3 rounded-2xl">
            <AlertTriangle size={14} /> Selecione ao menos uma feira para vincular o feirante
          </p>
        )}
      </div>
    );
  }

  // ─── Step indicator ────────────────────────────────────────────────────────

  function StepBar({ labels }: { labels: string[] }) {
    return (
      <div className="flex items-center gap-0 mb-6">
        {labels.map((label, i) => (
          <React.Fragment key={i}>
            <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-black transition-all ${step === i + 1 ? 'bg-green-700 text-white' : step > i + 1 ? 'text-green-700' : 'text-gray-300'
              }`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs border-2 font-black shrink-0 ${step === i + 1 ? 'bg-white text-green-700 border-white' : step > i + 1 ? 'bg-green-700 text-white border-green-700' : 'border-current'
                }`}>
                {step > i + 1 ? <Check size={12} /> : i + 1}
              </span>
              {label}
            </div>
            {i < labels.length - 1 && (
              <div className={`flex-1 h-0.5 mx-2 ${step > i + 1 ? 'bg-green-300' : 'bg-gray-100'}`} />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Diretório de Feirantes</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Gerencie todos os produtores e lojistas do ecossistema.
          </p>
        </div>
        <div className="flex flex-wrap gap-4 mt-4 lg:mt-0 justify-start lg:justify-end">
          <Link href="/admin/gestao/feirantes/contratos" className="px-6 md:px-8 py-3 md:py-4 bg-blue-50 border border-blue-200 text-blue-700 rounded-[24px] font-bold shadow-sm hover:bg-blue-100 transition-all flex items-center gap-2 active:scale-95 text-sm">
            <FileText size={20} /> <span className="hidden md:inline">Contratos</span><span className="md:hidden">Contratos</span>
          </Link>
          <Link href="/admin/gestao/feirantes/risco-aprovacao" className="px-6 md:px-8 py-3 md:py-4 bg-orange-50 border border-orange-200 text-orange-600 rounded-[24px] font-bold shadow-sm hover:bg-orange-100 transition-all flex items-center gap-2 active:scale-95 text-sm">
            <ShieldAlert size={20} /> <span className="hidden md:inline">Risco & Aprovação</span><span className="md:hidden">Triagem</span>
          </Link>
          <button onClick={() => openModal('atacadista')} className="px-6 md:px-8 py-3 md:py-4 bg-white border border-gray-200 rounded-[24px] font-bold text-gray-900 shadow-sm hover:bg-gray-50 transition-all flex items-center gap-2 active:scale-95 text-sm">
            <Plus size={20} /> <span className="hidden md:inline">Novo Atacadista</span><span className="md:hidden">Atacadista</span>
          </button>
          <button onClick={() => openModal('varejista')} className="px-6 md:px-8 py-3 md:py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg shadow-green-900/10 hover:bg-green-800 transition-all flex items-center gap-2 active:scale-95 text-sm">
            <Plus size={20} /> <span className="hidden md:inline">Novo Varejista</span><span className="md:hidden">Varejista</span>
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {[
          { label: 'Total de Feirantes', value: loadingFeirantes ? '...' : String(feirantesList.length), change: 'Cadastrados', icon: Store, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Aprovações Pendentes', value: loadingFeirantes ? '...' : String(feirantesList.filter(f => f.status === 'Pendente').length), change: feirantesList.filter(f => f.status === 'Pendente').length > 0 ? 'Urgente' : 'Em dia', icon: Clock, color: 'text-orange-600', bg: 'bg-orange-50' },
          { label: 'Volume de Vendas (Mês)', value: 'R$ 0', change: 'Em breve', icon: TrendingUp, color: 'text-green-700', bg: 'bg-green-50' },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm space-y-4 hover:shadow-xl transition-all">
            <div className="flex justify-between items-center">
              <div className={`p-4 ${stat.bg} ${stat.color} rounded-2xl`}><stat.icon size={24} /></div>
              <span className={`text-[10px] font-black px-3 py-1 rounded-full ${stat.color} ${stat.bg}`}>{stat.change}</span>
            </div>
            <div>
              <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">{stat.label}</p>
              <h3 className="text-3xl font-black text-gray-900 mt-1">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 lg:gap-6">
        <div className="order-2 lg:order-1 flex flex-wrap gap-1 lg:gap-2 p-1 bg-white border border-gray-100 rounded-[24px] w-full lg:w-fit justify-center lg:justify-start shrink-0">
          {['Todos', 'Atacadistas', 'Varejistas', 'Pendentes', 'Aprovados'].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab.toLowerCase() as any)} className={`px-3 lg:px-6 py-2 lg:py-3 rounded-[20px] text-[10px] lg:text-sm font-black transition-all ${activeTab === tab.toLowerCase() ? 'bg-green-700 text-white shadow-md' : 'text-gray-400 hover:text-gray-900'}`}>{tab}</button>
          ))}
        </div>

        <div className="order-1 lg:order-2 w-full flex-1 relative max-w-full min-w-[200px]">
          <Search size={20} className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Buscar feirante..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-16 pr-6 py-3 lg:py-4 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all" />
        </div>
      </div>

      {/* Grid */}
      {loadingFeirantes && (
        <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
          <Loader2 className="animate-spin" size={24} />
          <span className="font-bold text-sm">Carregando feirantes...</span>
        </div>
      )}
      {!loadingFeirantes && filteredFeirantes.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
          <Store size={40} className="opacity-30" />
          <p className="font-bold text-sm">Nenhum feirante encontrado.</p>
          <p className="text-xs font-medium">Cadastre feirantes pelo botão acima ou via <a href="/cadastro/feirante" className="text-green-700 underline">/cadastro/feirante</a>.</p>
        </div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-10">
        {!loadingFeirantes && filteredFeirantes.map((feirante) => (
          <div key={feirante.id} className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm hover:shadow-xl transition-all group">
            <div className="flex justify-between items-start mb-8">
              <div className="flex items-center gap-6">
                <div className="w-20 h-20 rounded-[32px] overflow-hidden border-4 border-gray-50 group-hover:border-green-100 transition-all">
                  <img src={feirante.image} className="w-full h-full object-cover" alt={feirante.name} />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-2xl font-black text-gray-900">{feirante.name}</h3>
                    {feirante.status === 'Ativo' && <CheckCircle2 size={18} className="text-green-600" />}
                    {feirante.is_hidden && <span className="px-2 py-0.5 bg-gray-200 text-gray-500 rounded-lg text-[10px] font-black uppercase">Oculto</span>}
                  </div>
                  <div className="flex items-center gap-4 flex-wrap">
                    <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${feirante.type === 'Atacadista' ? 'bg-orange-50 text-orange-600' : 'bg-blue-50 text-blue-600'}`}>{feirante.type}</span>
                  </div>
                  {/* Uma feira só cabe do lado do badge; duas ou mais viram
                      lista, uma por linha, em vez de espremer tudo numa
                      linha só truncada com "..." */}
                  {feirante.locations.length > 1 ? (
                    <div className="mt-1.5 space-y-1">
                      {feirante.locations.map((loc, i) => (
                        <p key={i} className="text-[11px] font-bold text-gray-400 flex items-center gap-1">
                          <MapPin size={12} className="shrink-0" />{loc}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p title={feirante.location} className="mt-1.5 text-[11px] font-bold text-gray-400 flex items-center gap-1">
                      <MapPin size={12} className="shrink-0" />{feirante.location}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-2">
                    <button
                      onClick={() => updateFinancialStatus(feirante.id, feirante.financial_status === 'adimplente' ? 'inadimplente' : 'adimplente')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${feirante.financial_status === 'adimplente' ? 'bg-green-50 text-green-700 hover:bg-green-100' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}
                    >
                      {feirante.financial_status}
                    </button>
                    <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${feirante.risk_level === 'low' ? 'bg-blue-50 text-blue-600' : feirante.risk_level === 'medium' ? 'bg-orange-50 text-orange-600' : 'bg-red-50 text-red-600'}`}>
                      Risco: {feirante.risk_level === 'low' ? 'Baixo' : feirante.risk_level === 'medium' ? 'Médio' : 'Alto'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDeleteVendor(feirante.id, feirante.name)}
                  className="p-3 bg-gray-50 rounded-2xl text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all"
                  title="Excluir Feirante"
                >
                  <Trash2 size={20} />
                </button>
                <div className="relative">
                  <button
                    onClick={() => setOpenDropdownId(openDropdownId === feirante.id ? null : feirante.id)}
                    className="p-3 bg-gray-50 rounded-2xl text-gray-400 hover:text-gray-900 transition-all"
                  >
                    <MoreVertical size={20} />
                  </button>
                  {openDropdownId === feirante.id && (
                    <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-100 rounded-2xl shadow-xl z-10 overflow-hidden py-2 animate-in fade-in zoom-in-95 duration-200">
                      <button
                        onClick={() => {
                          if (feirante.raw) setEditingFeirante(feirante.raw);
                          else showToast('Dados insuficientes para editar (feirante local/simulado)', 'error');
                          setOpenDropdownId(null);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-green-700 transition-all flex items-center gap-2"
                      >
                        <Search size={16} /> Editar Perfil Completo
                      </button>
                      <Link
                        href={`/admin/gestao/feirantes/menus?id=${feirante.id}`}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-green-700 transition-all flex items-center gap-2"
                      >
                        <ShoppingBag size={16} /> Menus do Feirante
                      </Link>
                      {feirante.status === 'Ativo' && (
                        <button
                          onClick={() => {
                            revokeFeirante(feirante.id);
                            setOpenDropdownId(null);
                          }}
                          className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-orange-600 transition-all flex items-center gap-2"
                        >
                          <XCircle size={16} /> Retirar Aprovação
                        </button>
                      )}
                      <button
                        onClick={() => toggleHidden(feirante.id, feirante.is_hidden)}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-green-700 transition-all flex items-center gap-2"
                      >
                        <Settings size={16} /> {feirante.is_hidden ? 'Exibir no Sistema' : 'Ocultar do Sistema'}
                      </button>
                      <Link
                        href={`/admin/gestao/feirantes/implementacao?id=${feirante.id}`}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 hover:text-green-700 transition-all flex items-center gap-2"
                      >
                        <Settings size={16} /> Modo de Implementação
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="p-4 bg-gray-50 rounded-3xl text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">VENDAS</p>
                <p className="text-lg font-black text-gray-900">{feirante.sales}</p>
              </div>
              <div className="p-4 bg-gray-50 rounded-3xl text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">AVALIAÇÃO</p>
                <div className="flex items-center justify-center gap-1">
                  <Star size={14} className={feirante.rating > 0 ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'} />
                  <p className="text-lg font-black text-gray-900">{feirante.rating > 0 ? feirante.rating : '—'}</p>
                </div>
              </div>
              <div className="p-4 bg-gray-50 rounded-3xl text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">STATUS</p>
                <p className={`text-[11px] font-black uppercase ${feirante.status === 'Ativo' ? 'text-green-700' : 'text-orange-600'}`}>{feirante.status}</p>
              </div>
            </div>
            <div className="flex gap-4">
              {feirante.status === 'Pendente' && (
                <button onClick={() => approveFeirante(feirante.id)} className="flex-1 py-4 bg-green-700 text-white rounded-[24px] font-black text-sm text-center hover:bg-green-600 transition-all flex items-center justify-center gap-2">
                  <CheckCircle2 size={18} /> Aprovar
                </button>
              )}
              <Link href={`/admin/gestao/feirantes/${feirante.id}`} className="flex-1 py-4 bg-gray-900 text-white rounded-[24px] font-black text-sm text-center hover:bg-black transition-all flex items-center justify-center gap-2">
                Gerenciar Perfil <ArrowUpRight size={18} />
              </Link>
            </div>


            {/* Accordion Toggle */}
            <div className="mt-6 border-t border-gray-100 pt-4">
              <div className="flex gap-2">
                <button onClick={() => togglePosAccordion(feirante.id)} className="flex-1 py-3 bg-gray-50 text-gray-600 rounded-2xl font-bold text-sm hover:bg-gray-100 transition-all flex items-center justify-center gap-2">
                  <Store size={18} /> {expandedPosId === feirante.id ? 'Ocultar Pontos de Venda' : 'Gerenciar Pontos de Venda'}
                </button>
                <button
                  onClick={() => openPosWizard(feirante)}
                  className="py-3 px-4 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all flex items-center gap-2"
                  title="Adicionar Ponto de Venda"
                >
                  <Plus size={16} /> Novo POS
                </button>
              </div>

              {/* Accordion Content */}
              {expandedPosId === feirante.id && (
                <div className="mt-4 space-y-3 animate-in slide-in-from-top-2 duration-300">
                  {loadingPos ? (
                    <div className="flex justify-center p-4"><Loader2 className="animate-spin text-green-700" size={24} /></div>
                  ) : posList.length === 0 ? (
                    <div className="text-center py-6">
                      <p className="text-sm text-gray-400 mb-3">Nenhum ponto de venda encontrado.</p>
                      <button
                        onClick={() => openPosWizard(feirante)}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-green-50 text-green-700 rounded-xl text-sm font-bold hover:bg-green-100 transition-colors"
                      >
                        <Plus size={15} /> Adicionar Primeiro POS
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {posList.map(pos => (
                        <div key={pos.id} className="p-4 bg-white border border-gray-200 rounded-2xl flex justify-between items-center shadow-sm hover:shadow-md transition-all">
                          <div>
                            <p className="font-bold text-gray-900 flex items-center gap-2">
                              {pos.name}
                              <span className={`text-[10px] uppercase px-2 py-0.5 rounded-md ${pos.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-orange-100 text-orange-800'}`}>
                                {pos.status === 'active' ? 'Ativo' : 'Inativo'}
                              </span>
                            </p>
                            {pos.type === 'barraca' && (pos.mktplace_feira_pos_fairs?.length || 0) > 0 ? (
                              <div className="mt-2 space-y-1">
                                {(pos.mktplace_feira_pos_fairs || []).map((pf: any, idx: number) => {
                                  const f = pf.mktplace_feira_fairs;
                                  if (!f) return null;
                                  return (
                                    <div key={idx} className="flex flex-col">
                                      <span className="text-xs font-bold text-gray-700">{f.name}</span>
                                      <span className="text-xs text-gray-500">{[f.address, f.neighborhood, f.city, f.state].filter(Boolean).join(', ')}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-xs text-gray-500 mt-1">{pos.address || 'Sem endereço'} · {pos.city || ''}{pos.state ? `/${pos.state}` : ''}</p>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => openPosWizard(feirante, pos)} className="p-2 bg-green-50 text-green-700 rounded-xl hover:bg-green-100 transition-all">
                              <Edit size={16} />
                            </button>
                            <button onClick={() => deletePos(pos.id)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 transition-all">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

            <CreateFeiranteModal
        type={activeModal as any}
        allFairs={allFairs}
        onClose={closeModal}
        onSuccess={(newFeirante) => {
          setFeirantesList([newFeirante, ...feirantesList]);
          closeModal();
          showToast('Feirante cadastrado com sucesso!', 'success');
        }}
      />

      <EditFeiranteModal
        feirante={editingFeirante}
        onClose={() => setEditingFeirante(null)}
        onSuccess={(updated) => {
          setFeirantesList(feirantesList.map(f => f.id === updated.id ? updated : f));
          setEditingFeirante(null);
          showToast('Feirante atualizado com sucesso!', 'success');
        }}
      />

      <EditPosModal
        pos={editingPos}
        onClose={() => setEditingPos(null)}
        onSuccess={(updated) => {
          setPosList(posList.map(p => p.id === updated.id ? updated : p));
          setEditingPos(null);
          showToast('PDV atualizado com sucesso!', 'success');
        }}
      />

      {isPosWizardOpen && wizardFeirante && (
        <PosWizardModal
          wizardFeirante={wizardFeirante as any}
          allFairs={allFairs}
          onClose={closePosWizard}
          onSave={async () => {
            closePosWizard();
            showToast('Ponto de venda salvo!', 'success');
            if (expandedPosId === wizardFeirante.id) {
              setLoadingPos(true);
              const { data } = await supabase
                .from('mktplace_feira_pos')
                .select(`
                  *,
                  mktplace_feira_pos_fairs (
                    fair_id,
                    mktplace_feira_fairs ( id, name, city, state, neighborhood, address )
                  ),
                  mktplace_feira_products (
                    id, title, price, unit, is_organic, tags, stock, image_url, is_variable, variations, low_stock_threshold
                  )
                `)
                .eq('producer_id', wizardFeirante.id);
              setPosList((data as any[]) || []);
              setLoadingPos(false);
            }
          }}
          showToast={showToast}
          existingProducts={wProducts}
          editingPos={wEditingPosId ? { id: wEditingPosId, name: wPosName, type: wPosType, banner_url: wBannerUrl } : null}
          editingPosLinkedFairIds={wSelectedFairIds}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl text-sm font-bold text-white animate-in fade-in slide-in-from-bottom-5 duration-300 ${toast.type === 'success' ? 'bg-green-700' : 'bg-red-600'}`}>
          {toast.type === 'success' ? <Check size={18} /> : <AlertTriangle size={18} />}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
