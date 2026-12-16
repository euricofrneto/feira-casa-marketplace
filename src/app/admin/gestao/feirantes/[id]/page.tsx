'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { fetchCep, formatCep } from '@/lib/cep';
import {
  ChevronRight, Store, Users, ShoppingBag, MapPin, Zap,
  ArrowUpRight, Plus, DollarSign, X, Check, Phone, Mail,
  Calendar, Clock, LayoutDashboard, Box, Truck, TrendingUp,
  Star, CheckCircle2, MoreVertical, Heart, Share2, Loader2,
  ShieldCheck, UserCheck, Lock, Settings, ExternalLink,
  Navigation, Trash2, Edit, Save, AlertCircle, Package,
  Info, Receipt, BarChart3, Camera, Send, Eye, EyeOff, Search, ChevronDown
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase, getTableName } from '@/lib/supabase';
import { fetchLogisticsConfigAction } from '@/actions/logistics_zone';
import { fetchRolesAction } from '@/actions/admin_misc';
import PosWizardModal from '@/components/admin/modals/PosWizardModal';
import { uploadImageAction } from '@/actions/upload';
import { updateFeiranteProfileAction, toggleFeiranteSponsorshipAction, changeFeiranteStatusAction, fetchAdminFeiranteDetailAction } from '@/actions/feirante';
import { fetchZoneDeliveryWindows } from '@/actions/delivery_windows';
import { slugify } from '@/lib/slugify';
import { saveMeasurementUnitAction } from '@/actions/products';
import { adminDeletePosAction, adminUpdatePosStatusAction, type AdminPosStatus } from '@/actions/pos_management';
import { toggleAdminProductActiveAction, deleteAdminCatalogProductAction } from '@/actions/products';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Vendor {
  id: string; name: string; type: string; category: string;
  email: string; phone: string; location: string; image: string;
  rating: number; sales: string; status: string; followers: number;
  joinDate: string; role_id?: string; is_verified?: boolean; is_sponsored?: boolean;
  monthlyRevenue?: number;
}
interface Product {
  id: string; name: string; category: string; price: string;
  img: string | null; unit?: string; pos_linked: boolean;
  is_hidden?: boolean;
  stock?: number | null;
  is_variable?: boolean;
  variations?: any[];
}
interface FairDayWindow {
  day: string; start: string; end: string;
  windowStart?: string; windowEnd?: string; cutoffTime?: string; method?: string; intervalMin?: number;
}
interface FairEntry {
  id: string; name: string; days: string; hours: string;
  location: string; operating_hours?: any;
  dayWindows?: FairDayWindow[];
}
interface DeliveryEntry {
  id: string; fair: string; cutoff: string; window: string;
  method: string; fair_id?: string; interval?: string;
}
interface POS {
  id: string; name: string; type: string;
  status?: string; document_status?: string;
  banner_url?: string | null; address?: string | null;
  city?: string | null; state?: string | null;
  zip_code?: string | null;
  lat?: number | null; lng?: number | null;
  schedule?: Record<string, { isOpen: boolean; time: string }> | null;
  fairs: any[];
}

type TabType = 'overview' | 'products' | 'fairs' | 'deliveries' | 'financial' | 'contact' | 'permissions' | 'settings';

const DAY_ABBR: Record<string, string> = {
  Segunda: 'Seg', Terça: 'Ter', Quarta: 'Qua', Quinta: 'Qui',
  Sexta: 'Sex', Sábado: 'Sáb', Domingo: 'Dom',
};

// Status do PDV em si (aprovação independente da feira/barraca) — diferente
// do status da conta do feirante como um todo. 'active' é o valor já gravado
// no banco pra "aprovado" desde antes deste dropdown existir.
const POS_STATUS_OPTIONS: { value: AdminPosStatus; label: string }[] = [
  { value: 'pending', label: 'Pendente' },
  { value: 'active', label: 'Aprovado' },
  { value: 'inadimplente', label: 'Inadimplente' },
  { value: 'inactive', label: 'Inativo' },
];
const POS_STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente', active: 'Aprovado', inadimplente: 'Inadimplente', inactive: 'Inativo',
};
const POS_STATUS_STYLE: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700 border-yellow-100',
  active: 'bg-green-50 text-green-700 border-green-100',
  inadimplente: 'bg-red-50 text-red-600 border-red-100',
  inactive: 'bg-gray-100 text-gray-500 border-gray-200',
};

function parseHoursLabel(raw: any): { days: string; hours: string } {
  if (!raw) return { days: '—', hours: '—' };
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(arr) && arr.length > 0) {
      const days = arr.map((h: any) => DAY_ABBR[h.day] ?? h.day).join(', ');
      const first = arr[0];
      const hours = `${first.start} - ${first.end}`;
      return { days, hours };
    }
    if (typeof arr === 'object') {
      const keys = Object.keys(arr);
      const days = keys.map(k => DAY_ABBR[k] ?? k).join(', ');
      const first = arr[keys[0]];
      const hours = first?.start ? `${first.start} - ${first.end}` : '—';
      return { days, hours };
    }
  } catch {}
  if (typeof raw === 'string' && raw.trim()) return { days: raw, hours: '—' };
  return { days: '—', hours: '—' };
}

// Combina o horário de funcionamento da própria feira (operating_hours,
// { dia: { start, end } }) com a janela de entrega configurada em Gestão de
// Rotas pra zona dessa feira (corte/entrega podem ser diferentes do
// funcionamento) — é o que alimenta a lista de "Horários e Entregas" do
// feirante vinculado a essa feira.
function buildDayWindows(operatingHours: any, zoneWindows: any[]): FairDayWindow[] {
  let hoursObj: Record<string, { start: string; end: string }> = {};
  try {
    hoursObj = typeof operatingHours === 'string' ? JSON.parse(operatingHours) : (operatingHours || {});
  } catch {
    hoursObj = {};
  }
  const windowsByDay = new Map((zoneWindows || []).map((w: any) => [w.window_day, w]));
  return Object.entries(hoursObj).map(([day, h]: [string, any]) => {
    const w = windowsByDay.get(day);
    return {
      day,
      start: h?.start || '—',
      end: h?.end || '—',
      windowStart: w?.window_start,
      windowEnd: w?.window_end,
      cutoffTime: w?.cutoff_time,
      method: w?.method,
      intervalMin: w?.interval_min,
    };
  });
}

// Quando um produto não tem foto própria, em vez de cair numa foto de estoque
// genérica (que fica errada pra qualquer produto), buscamos se algum outro
// produto já cadastrado no catálogo com o mesmo título tem foto — a mesma
// lógica usada no autocomplete de "Nome do Produto" do formulário.
async function fetchCatalogImageMap(rows: { title?: string; image_url?: string | null }[]): Promise<Record<string, string>> {
  const missingTitles = Array.from(new Set(
    rows.filter(r => !r.image_url && r.title?.trim()).map(r => r.title!.trim())
  ));
  if (missingTitles.length === 0) return {};
  const { data } = await supabase
    .from(getTableName('products'))
    .select('title, image_url')
    .in('title', missingTitles)
    .not('image_url', 'is', null);
  const map: Record<string, string> = {};
  (data || []).forEach((r: any) => {
    const key = r.title.trim().toLowerCase();
    if (!map[key] && r.image_url) map[key] = r.image_url;
  });
  return map;
}

function catalogImageFor(row: { title?: string; image_url?: string | null }, map: Record<string, string>): string | null {
  if (row.image_url) return row.image_url;
  const key = (row.title || '').trim().toLowerCase();
  return map[key] || null;
}

// Miniatura de produto — ícone neutro quando não há foto (própria ou do catálogo),
// em vez de uma foto de estoque genérica que não representa o produto real.
function ProductThumb({ src, alt, className, iconSize = 18 }: { src?: string | null; alt: string; className: string; iconSize?: number }) {
  if (src) return <img src={src} className={className} alt={alt} />;
  return (
    <div className={`${className} bg-gray-100 flex items-center justify-center text-gray-300`}>
      <Package size={iconSize} />
    </div>
  );
}

// ─── Modal wrapper — 90% viewport ─────────────────────────────────────────────
function Modal({ onClose, children, widthClass = 'sm:w-[90vw]', maxWidthClass = 'sm:max-w-[1800px]' }: { onClose: () => void; children: React.ReactNode; widthClass?: string; maxWidthClass?: string }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative bg-white w-full h-full sm:h-[90vh] ${widthClass} ${maxWidthClass} rounded-none sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-300 border border-gray-100`}
      >
        {children}
      </div>
    </div>
  );
}
function ModalHead({ title, subtitle, onClose, accent = 'gray' }: { title: string; subtitle?: string; onClose: () => void; accent?: string }) {
  const bg: Record<string, string> = { gray: 'bg-gray-50/50', green: 'bg-green-50/60', blue: 'bg-blue-50/60', red: 'bg-red-50/60' };
  return (
    <header className={`px-8 py-6 border-b border-gray-100 flex justify-between items-start ${bg[accent] ?? bg.gray} flex-shrink-0`}>
      <div>
        <h2 className="text-xl font-black text-gray-900">{title}</h2>
        {subtitle && <p className="text-sm font-medium text-gray-400 mt-1">{subtitle}</p>}
      </div>
      <button onClick={onClose} className="w-8 h-8 rounded-full hover:bg-gray-200 flex items-center justify-center text-gray-500 mt-0.5 flex-shrink-0">
        <X size={20} />
      </button>
    </header>
  );
}
function ModalBody({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 overflow-y-auto p-8 space-y-6">{children}</div>;
}
function ModalFoot({ children }: { children: React.ReactNode }) {
  return <footer className="px-8 py-5 border-t border-gray-100 flex justify-end gap-4 bg-gray-50/50 flex-shrink-0">{children}</footer>;
}

// Local aliases onto the shared admin modal field styles (see src/components/admin/Modal.tsx)
// so every input/select/label in this file's bespoke modals matches the rest of /admin.
const FIELD = MODAL_INPUT;
const SELECT_FIELD = MODAL_SELECT;
const LABEL = MODAL_LABEL;

// ─── Main Component ────────────────────────────────────────────────────────────
export default function AdminFeirantePerfilPage() {
  const params = useParams();
  const vendorId = params.id as string;

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [loading, setLoading] = useState(true);
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [roles, setRoles] = useState<any[]>([]);
  const [isSavingRole, setIsSavingRole] = useState(false);
  const [logisticsConfig, setLogisticsConfig] = useState<any>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [fairs, setFairs] = useState<FairEntry[]>([]);
  const [posList, setPosList] = useState<POS[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryEntry[]>([]);

  // Edit profile modal
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  
  const toggleSponsorship = async () => {
    if (!vendor) return;
    try {
      const newStatus = !vendor.is_sponsored;
      const res = await toggleFeiranteSponsorshipAction(vendor.id, newStatus);
      if (!res.success) throw new Error(res.error);
      setVendor({ ...vendor, is_sponsored: newStatus });
    } catch (e: any) {
      alert("Erro ao alterar destaque: " + e.message);
    }
  };

  const deleteProduct = async (productId: string) => {
    if (!confirm('Deseja realmente excluir este produto? A ação não pode ser desfeita.')) return;
    try {
      const res = await deleteAdminCatalogProductAction(productId);
      if (!res.success) throw new Error(res.error);
      setProducts(p => p.filter(x => x.id !== productId));
    } catch (err: any) {
      alert('Erro ao excluir produto: ' + err.message);
    }
  };

  const deletePos = async (posId: string) => {
    if (!confirm('Deseja realmente excluir este ponto de venda? A ação não pode ser desfeita e os produtos vinculados perderão a associação.')) return;
    try {
      const res = await adminDeletePosAction(posId);
      if (!res.success) throw new Error(res.error);
      setPosList(p => p.filter(x => x.id !== posId));
    } catch (err: any) {
      alert('Erro ao excluir PDV: ' + err.message);
    }
  };

  const [openPosStatusId, setOpenPosStatusId] = useState<string | null>(null);
  const [updatingPosStatusId, setUpdatingPosStatusId] = useState<string | null>(null);

  const updatePosStatus = async (posId: string, status: AdminPosStatus) => {
    setOpenPosStatusId(null);
    setUpdatingPosStatusId(posId);
    try {
      const res = await adminUpdatePosStatusAction(posId, status);
      if (!res.success) throw new Error(res.error);
      setPosList(p => p.map(x => x.id === posId ? { ...x, status } : x));
    } catch (err: any) {
      alert('Erro ao atualizar status do PDV: ' + err.message);
    } finally {
      setUpdatingPosStatusId(null);
    }
  };

  const toggleProductVisibility = async (productId: string, currentHidden: boolean) => {
    // currentHidden=true significa que o produto está oculto (is_active=false);
    // ativar de volta -> is_active=true, e vice-versa.
    const res = await toggleAdminProductActiveAction(productId, currentHidden);
    if (!res.success) {
      alert('Erro ao atualizar produto: ' + res.error);
      return;
    }
    setProducts(p => p.map(x => x.id === productId ? { ...x, is_hidden: !currentHidden } : x));
  };

  const [editProfileTab, setEditProfileTab] = useState('visao');
  const [editProfileForm, setEditProfileForm] = useState({
    full_name: '', business_name: '', email: '', phone: '',
    cpf_cnpj: '', specialty: '', user_type: 'varejista', status: 'pending',
    avatar_url: '', banner_url: '',
    country: 'Brasil', city: '', state: '', address: '', zip: '',
    pix_key: '', pix_key_type: 'aleatoria', bank_name: '', account_iban: '', payment_method: 'PIX',
    instagram: '', facebook: '', twitter: '',
  });
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Modal states
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [isLinkFairOpen, setIsLinkFairOpen] = useState(false);
  const [isPosWizardOpen, setIsPosWizardOpen] = useState(false);
  const [allFairs, setAllFairs] = useState<any[]>([]);
  const [editFairModal, setEditFairModal] = useState<FairEntry | null>(null);
  const [isAddDeliveryOpen, setIsAddDeliveryOpen] = useState(false);
  const [editDeliveryModal, setEditDeliveryModal] = useState<DeliveryEntry | null>(null);

  // Edit POS — uses PosWizardModal in edit mode
  const [editingPosForWizard, setEditingPosForWizard] = useState<POS | null>(null);
  const [editingPosLinkedFairIds, setEditingPosLinkedFairIds] = useState<string[]>([]);
  const [editingPosProducts, setEditingPosProducts] = useState<any[]>([]);

  const openEditPos = async (pos: POS) => {
    // Load current fair links for this POS
    const { data: pf } = await supabase
      .from('mktplace_feira_pos_fairs')
      .select('fair_id')
      .eq('pos_id', pos.id);
    setEditingPosLinkedFairIds((pf || []).map((r: any) => r.fair_id));

    // Load ALL products of this feirante so the wizard shows the full catalog.
    // The modal will pre-populate Step 3 with these; on save, pos_id is updated.
    const { data: prods } = await supabase
      .from('mktplace_feira_products')
      .select('id, title, image_url, price, unit, is_organic, tags, stock, low_stock_threshold, is_variable, variations, pos_id')
      .eq('producer_id', vendorId)
      .order('created_at');
    const posEditCatalogMap = await fetchCatalogImageMap(prods || []);
    setEditingPosProducts((prods || []).map((p: any) => ({
      id: p.id,                       // real DB id — edit mode usa para UPDATE/DELETE
      name: p.title,
      category: p.category || '—',
      price: p.price ? Number(p.price).toFixed(2) : '0,00',
      img: catalogImageFor(p, posEditCatalogMap),
      unit: p.unit || 'un',
      pos_linked: !!p.pos_id,
      is_organic: p.is_organic,
      tags: p.tags,
      stock: p.stock,
      low_stock_threshold: p.low_stock_threshold,
      is_variable: p.is_variable,
      variations: p.variations,
    })));

    // Ensure allFairs is populated
    if (allFairs.length === 0) {
      const { data: fairs } = await supabase
        .from('mktplace_feira_fairs')
        .select('id, name, city, state, operating_days')
        .eq('is_active', true)
        .order('name');
      if (fairs) setAllFairs(fairs);
    }

    setEditingPosForWizard(pos);
    setIsPosWizardOpen(true);
  };

  // Financial states
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [financialStats, setFinancialStats] = useState({ balance: 0, futureReleases: 0, totalTransferred: 0, commissionFee: 0, platformFee: 0, gross: 0 });

  // ── Produto form (POS-style) ──────────────────────────────────────────────
  const [npName, setNpName] = useState('');
  const [npImageUrl, setNpImageUrl] = useState('');
  const [npPrice, setNpPrice] = useState('');
  const [npUnit, setNpUnit] = useState('');
  const [npOrganic, setNpOrganic] = useState(false);
  const [npFresh, setNpFresh] = useState(false);
  const [npStock, setNpStock] = useState('');
  const [npThreshold, setNpThreshold] = useState('');
  const [npIsVariable, setNpIsVariable] = useState(false);
  const [npVariations, setNpVariations] = useState<{ tempId: string; name: string; amount: string; unit: string; price: string }[]>([]);
  const [npVarName, setNpVarName] = useState('');
  const [npVarAmount, setNpVarAmount] = useState('');
  const [npVarUnit, setNpVarUnit] = useState('');
  const [npVarPrice, setNpVarPrice] = useState('');
  const [npEditingVariationId, setNpEditingVariationId] = useState<string | null>(null);
  const [npSuggestions, setNpSuggestions] = useState<any[]>([]);
  const [npSearching, setNpSearching] = useState(false);
  const [globalUnits, setGlobalUnits] = useState<any[]>([]);
  const [isSavingNewProduct, setIsSavingNewProduct] = useState(false);

  // Form states
  const [newDelivery, setNewDelivery] = useState({ fair: '', cutoffDay: 'Sexta', cutoffTime: '18:00', windowDay: 'Sábado', windowStart: '07:00', windowEnd: '10:00', method: 'Retirada na Barraca', interval: '30' });

  const modules = [
    { key: 'dashboard', name: 'Dashboard & Overview' },
    { key: 'usuarios', name: 'Usuários & Perfis' },
    { key: 'feirantes', name: 'Gestão de Feirantes' },
    { key: 'logistica', name: 'Logística & Hub' },
    { key: 'financeiro', name: 'Financeiro & ERP' },
    { key: 'marketing', name: 'Marketing & CRM' },
    { key: 'configuracoes', name: 'Configurações do Sistema' },
  ];
  const actions = [
    { key: 'view', name: 'Ver' }, { key: 'create', name: 'Criar' },
    { key: 'edit', name: 'Editar' }, { key: 'delete', name: 'Excluir' },
  ];

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // Try mktplace_feira_partners first (primary table used by the directory)
      const [fetchedRoles, partnerResult] = await Promise.all([
        fetchRolesAction(),
        fetchAdminFeiranteDetailAction(vendorId),
      ]);
      const partnerRow = partnerResult.success ? partnerResult.data : null;

      setRoles(fetchedRoles || []);

      // Fallback: try mktplace_feira_producers if not found in partners
      let partner: any = partnerRow;
      let fromProducers = false;
      if (!partner) {
        const { data: prod } = await supabase
          .from('mktplace_feira_producers')
          .select(`id, stall_name, is_verified, status, created_at, rating,
            mktplace_feira_profiles ( email, full_name, avatar_url, user_type ),
            mktplace_feira_fairs ( id, name, city, state, neighborhood, address, operating_days, operating_hours, delivery_zone_id )`)
          .eq('id', vendorId)
          .maybeSingle();
        partner = prod;
        fromProducers = !!prod;
      }

      if (!partner) { setLoading(false); return; }

      const joinDate = new Date(partner.created_at).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });

      if (fromProducers) {
        const profile = partner.mktplace_feira_profiles;
        const fair = partner.mktplace_feira_fairs;
        setVendor({
          id: partner.id, name: partner.stall_name || profile?.full_name || 'Banca sem nome',
          type: profile?.user_type === 'chef' ? 'Chef' : 'Varejista',
          category: '—', email: profile?.email || '—', phone: '—',
          location: fair ? `${fair.city} - ${fair.neighborhood || fair.state || 'Centro'}` : '—',
          image: profile?.avatar_url || `https://i.pravatar.cc/150?u=${partner.id}`,
          rating: partner.rating || 0, sales: '—',
          status: partner.status === 'approved' ? 'Ativo' : partner.status === 'pending' ? 'Pendente' : 'Suspenso',
          followers: 0, joinDate, is_verified: partner.is_verified,
          role_id: partner.role_id || fetchedRoles[0]?.id,
        });
      } else {
        const p = partner;
        const typeLabel = p.user_type === 'chef' ? 'Chef' : p.user_type === 'atacadista' ? 'Atacadista' : 'Varejista';
        setVendor({
          id: p.id, name: p.business_name || p.full_name || 'Feirante sem nome',
          type: typeLabel, category: p.specialty || '—',
          email: p.email || '—', phone: p.phone || '—', location: '—',
          image: p.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(p.business_name || p.full_name || 'F')}&background=random`,
          rating: 0, sales: '—',
          status: p.status === 'approved' ? 'Ativo' : p.status === 'pending' ? 'Pendente' : 'Suspenso',
          followers: 0, joinDate, is_verified: false,
          role_id: fetchedRoles[0]?.id,
          is_sponsored: p.is_sponsored,
        });
        const baseForm = {
          full_name: p.full_name || '', business_name: p.business_name || '',
          email: p.email || '', phone: p.phone || '',
          cpf_cnpj: p.cpf_cnpj || '', specialty: p.specialty || '',
          user_type: p.user_type || 'varejista', status: p.status || 'pending',
          avatar_url: p.avatar_url || '', banner_url: '',
          country: 'Brasil', city: '', state: '', address: '', zip: '',
          pix_key: '', pix_key_type: 'aleatoria', bank_name: '', account_iban: '', payment_method: 'PIX',
          instagram: '', facebook: '', twitter: '',
        };
        // Load extra fields stored in site_settings
        const { data: extras } = await supabase
          .from(getTableName('site_settings'))
          .select('key, value')
          .like('key', `partner_${vendorId}_%`);
        if (extras?.length) {
          extras.forEach((row: any) => {
            const shortKey = row.key.replace(`partner_${vendorId}_`, '');
            if (shortKey in baseForm) (baseForm as any)[shortKey] = row.value || '';
          });
        }
        // Fallback: se banner_url não veio do site_settings, lê direto de producers
        if (!baseForm.banner_url) {
          const { data: prod } = await supabase
            .from('mktplace_feira_producers')
            .select('banner_url')
            .eq('id', vendorId)
            .maybeSingle();
          if (prod?.banner_url) baseForm.banner_url = prod.banner_url;
        }
        // Fallback 2: lê banner do primeiro POS ativo do feirante (salvo via POS Wizard)
        if (!baseForm.banner_url) {
          const { data: posWithBanner } = await supabase
            .from('mktplace_feira_pos')
            .select('banner_url')
            .eq('producer_id', vendorId)
            .not('banner_url', 'is', null)
            .order('updated_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (posWithBanner?.banner_url) baseForm.banner_url = posWithBanner.banner_url;
        }
        setEditProfileForm(baseForm);
      }

      // Load products linked to this vendor
      const { data: prods } = await supabase
        .from(getTableName('products'))
        .select('id, title, image_url, price, unit, category, pos_id, is_organic, tags, stock, low_stock_threshold, is_variable, variations, is_active')
        .eq('producer_id', vendorId);

      if (prods?.length) {
        const catalogMap = await fetchCatalogImageMap(prods);
        setProducts(prods.map((pp: any) => ({
          id: pp.id, name: pp.title, category: pp.category || '—',
          price: pp.price ? Number(pp.price).toFixed(2) : '0,00',
          img: catalogImageFor(pp, catalogMap),
          unit: pp.unit || 'un', pos_linked: !!pp.pos_id,
          is_organic: pp.is_organic, tags: pp.tags, stock: pp.stock, low_stock_threshold: pp.low_stock_threshold,
          is_variable: pp.is_variable, variations: pp.variations,
          is_hidden: pp.is_active === false,
        })));
      } else {
        setProducts([]);
      }

      // Vendas Totais / Faturamento (Mês) reais, a partir dos itens de pedido do produtor.
      const { data: orderItems } = await supabase
        .from(getTableName('order_items'))
        .select('total_price, quantity, created_at')
        .eq('producer_id', vendorId);

      if (orderItems) {
        const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
        const monthlyRevenue = orderItems
          .filter((o: any) => o.created_at >= monthStart)
          .reduce((s: number, o: any) => s + (Number(o.total_price) || 0), 0);
        const salesCount = orderItems.reduce((s: number, o: any) => s + (Number(o.quantity) || 0), 0);
        setVendor(prev => prev ? { ...prev, sales: String(salesCount), monthlyRevenue } : prev);
      }

      // Load fairs linked to this vendor:
      // pos_fairs has no producer_id — must go through pos first.
      // producers.id = profiles.id = vendorId (same UUID, no user_id column).
      const { data: vendorPosIds } = await supabase
        .from('mktplace_feira_pos')
        .select('id')
        .eq('producer_id', vendorId);

      if (vendorPosIds?.length) {
        const { data: posFairs } = await supabase
          .from('mktplace_feira_pos_fairs')
          .select('fair_id, mktplace_feira_fairs ( id, name, city, state, neighborhood, address, operating_days, operating_hours, delivery_zone_id )')
          .in('pos_id', vendorPosIds.map((p: any) => p.id));

        if (posFairs?.length) {
          const fairsMap = new Map<string, FairEntry & { deliveryZoneId?: string }>();
          for (const pf of posFairs) {
            const f = (pf as any).mktplace_feira_fairs ?? {};
            if (f.id && !fairsMap.has(f.id)) {
              const parsed = parseHoursLabel(f.operating_days);
              fairsMap.set(f.id, {
                id: f.id, name: f.name || '—', days: parsed.days, hours: parsed.hours,
                location: f.city || '—', operating_hours: f.operating_hours,
                deliveryZoneId: f.delivery_zone_id,
              });
            }
          }

          // Busca as janelas de entrega (corte/início/fim) de cada zona de
          // entrega distinta vinculada às feiras deste feirante — configuradas
          // em Gestão de Rotas — e mescla no horário de funcionamento de cada feira.
          const zoneIds = [...new Set([...fairsMap.values()].map(f => f.deliveryZoneId).filter(Boolean))] as string[];
          const windowsByZone = new Map<string, any[]>();
          await Promise.all(zoneIds.map(async (zoneId) => {
            const res = await fetchZoneDeliveryWindows(zoneId);
            if (res.success) windowsByZone.set(zoneId, res.data || []);
          }));

          setFairs([...fairsMap.values()].map(f => ({
            ...f,
            dayWindows: buildDayWindows(f.operating_hours, f.deliveryZoneId ? (windowsByZone.get(f.deliveryZoneId) || []) : []),
          })));
        } else {
          setFairs([]);
        }
      } else if (fromProducers && (partner as any).mktplace_feira_fairs) {
        const producerFair = (partner as any).mktplace_feira_fairs;
        const parsed = parseHoursLabel(producerFair.operating_days);
        let dayWindows: FairDayWindow[] = [];
        if (producerFair.delivery_zone_id) {
          const res = await fetchZoneDeliveryWindows(producerFair.delivery_zone_id);
          if (res.success) dayWindows = buildDayWindows(producerFair.operating_hours, res.data || []);
        }
        setFairs([{ id: producerFair.id, name: producerFair.name, days: parsed.days, hours: parsed.hours, location: producerFair.city, operating_hours: producerFair.operating_hours, dayWindows }]);
      } else {
        setFairs([]);
      }

      // Load POS List with their Fairs.
      const { data: posData, error: posErr } = await supabase
        .from('mktplace_feira_pos')
        .select(`
          id, name, type, banner_url, address, city, state, zip_code, lat, lng, status, document_status, schedule,
          mktplace_feira_pos_fairs (
            fair_id,
            mktplace_feira_fairs ( id, name, city, state, neighborhood, address, operating_days )
          )
        `)
        .eq('producer_id', vendorId);

      if (posErr) console.error('[loadData] posData error:', posErr.message);

      if (posData?.length) {
        setPosList(posData.map((pos: any) => ({
          id: pos.id,
          name: pos.name,
          type: pos.type || 'barraca',
          status: pos.status || 'inactive',
          document_status: pos.document_status || 'pending',
          banner_url: pos.banner_url ?? null,
          address: pos.address ?? null,
          city: pos.city ?? null,
          state: pos.state ?? null,
          zip_code: pos.zip_code ?? null,
          lat: pos.lat ?? null,
          lng: pos.lng ?? null,
          schedule: pos.schedule ?? null,
          fairs: (pos.mktplace_feira_pos_fairs || []).map((pf: any) => {
            const f = pf.mktplace_feira_fairs || {};
            const parsed = parseHoursLabel(f.operating_days);
            return {
              id: f.id,
              name: f.name || '—',
              days: parsed.days,
              hours: parsed.hours,
              location: f.city || '—',
            };
          })
        })));
      } else {
        setPosList([]);
      }

      // Load deliveries / logistics config
      const logRes = await fetchLogisticsConfigAction();
      if (logRes.success && logRes.data) setLogisticsConfig(logRes.data);

      setDeliveries([]);

      // Fetch financial data
      let historyData: any[] = [];
      let totalTransferred = 0;
      let totalSales = 0;
      let futureReleases = 0;

      try {
        const { data: hist } = await supabase
          .from('mktplace_feira_withdrawals')
          .select('*')
          .eq('producer_id', vendorId)
          .order('requested_at', { ascending: false });
        if (hist) {
          historyData = hist;
          hist.forEach(h => {
            if (h.status === 'concluido' || h.status === 'concluído') totalTransferred += Number(h.amount);
          });
        }
      } catch(e) {}

      try {
        const { data: orderItems } = await supabase
          .from('mktplace_feira_order_items')
          .select('total_price, mktplace_feira_user_orders!inner(status)')
          .eq('producer_id', vendorId);
        
        if (orderItems) {
          orderItems.forEach((item: any) => {
             const status = item.mktplace_feira_user_orders?.status || 'concluido';
             const price = Number(item.total_price) || 0;
             if (status === 'concluido' || status === 'entregue' || status === 'paid') {
               totalSales += price;
             } else {
               futureReleases += price;
             }
          });
        }
      } catch(e) {}

      const commissionFee = totalSales * 0.12;
      const platformFee = totalSales * 0.03;
      const balance = totalSales - commissionFee - platformFee - totalTransferred;

      setFinancialStats({
        balance: Math.max(balance, 0),
        futureReleases,
        totalTransferred,
        commissionFee,
        platformFee,
        gross: totalSales
      });
      setWithdrawals(historyData);

    } catch (err) {
      console.error('Error loading vendor profile:', err);
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => { loadData(); }, [loadData]);

  // Load units when add-product modal opens
  const fetchGlobalUnits = useCallback(async () => {
    const { data } = await supabase.from('mktplace_feira_measurement_units').select('*').order('name');
    if (data?.length) {
      setGlobalUnits(data);
      setNpUnit(prev => prev || data[0].abbreviation);
    }
    return data || [];
  }, []);

  useEffect(() => {
    if (!isAddProductOpen) return;
    fetchGlobalUnits();
  }, [isAddProductOpen, fetchGlobalUnits]);

  // Quick-add de Unidade de Medida direto do formulário de produto — evita
  // ter que sair pra /admin/gestao/produtos/categorias só pra cadastrar uma
  // unidade que faltou (a mesma lista alimenta Unidade Base e Unidade de
  // Medida das variações).
  const [isAddUnitOpen, setIsAddUnitOpen] = useState(false);
  const [newUnitTarget, setNewUnitTarget] = useState<'base' | 'variation' | null>(null);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitAbbr, setNewUnitAbbr] = useState('');
  const [isSavingNewUnit, setIsSavingNewUnit] = useState(false);

  const openAddUnit = (target: 'base' | 'variation') => {
    setNewUnitTarget(target);
    setNewUnitName('');
    setNewUnitAbbr('');
    setIsAddUnitOpen(true);
  };

  const handleQuickAddUnit = async () => {
    if (!newUnitName.trim() || !newUnitAbbr.trim()) return;
    setIsSavingNewUnit(true);
    try {
      const result = await saveMeasurementUnitAction({
        name: newUnitName.trim(),
        abbreviation: newUnitAbbr.trim(),
        has_variations: false,
        variations_options: [],
      });
      if (!result.success) throw new Error(result.error);
      const units = await fetchGlobalUnits();
      const created = units.find((u: any) => u.abbreviation === newUnitAbbr.trim()) || units[units.length - 1];
      if (created) {
        if (newUnitTarget === 'variation') setNpVarUnit(created.abbreviation);
        else setNpUnit(created.abbreviation);
      }
      setIsAddUnitOpen(false);
    } catch (e: any) {
      alert('Erro ao criar unidade: ' + e.message);
    } finally {
      setIsSavingNewUnit(false);
    }
  };

  // Autocomplete search as user types
  useEffect(() => {
    if (npName.trim().length < 2) { setNpSuggestions([]); return; }
    const timer = setTimeout(async () => {
      setNpSearching(true);
      try {
        const { data } = await supabase
          .from('mktplace_feira_products')
          .select('title, image_url, unit')
          .ilike('title', `%${npName.trim()}%`)
          .is('pos_id', null)
          .limit(8);
        const seen = new Set<string>();
        setNpSuggestions((data ?? []).filter((r: any) => {
          const k = r.title.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k); return true;
        }));
      } catch { /* ignore */ } finally { setNpSearching(false); }
    }, 300);
    return () => clearTimeout(timer);
  }, [npName]);

  const addVariation = () => {
    if (!npVarAmount || !npVarPrice) return;
    if (npEditingVariationId) {
      setNpVariations(npVariations.map(v => v.tempId === npEditingVariationId
        ? { ...v, name: npVarName, amount: npVarAmount, unit: npVarUnit || npUnit, price: npVarPrice.replace(',', '.') }
        : v
      ));
      setNpEditingVariationId(null);
    } else {
      setNpVariations([...npVariations, {
        tempId: Math.random().toString(36).substring(7),
        name: npVarName,
        amount: npVarAmount,
        unit: npVarUnit || npUnit,
        price: npVarPrice.replace(',', '.')
      }]);
    }
    setNpVarName('');
    setNpVarAmount('');
    setNpVarUnit('');
    setNpVarPrice('');
  };

  const editVariation = (v: { tempId: string; name: string; amount: string; unit: string; price: string }) => {
    setNpEditingVariationId(v.tempId);
    setNpVarName(v.name);
    setNpVarAmount(v.amount);
    setNpVarUnit(v.unit);
    setNpVarPrice(v.price);
  };

  const cancelEditVariation = () => {
    setNpEditingVariationId(null);
    setNpVarName('');
    setNpVarAmount('');
    setNpVarUnit('');
    setNpVarPrice('');
  };

  const removeVariation = (id: string) => {
    setNpVariations(npVariations.filter(v => v.tempId !== id));
    if (npEditingVariationId === id) cancelEditVariation();
  };

  function resetNpForm() {
    setEditingProductId(null);
    setNpName(''); setNpImageUrl(''); setNpPrice(''); setNpUnit(globalUnits[0]?.abbreviation ?? '');
    setNpOrganic(false); setNpFresh(false); setNpStock(''); setNpThreshold('');
    setNpIsVariable(false); setNpVariations([]);
    setNpVarName(''); setNpVarAmount(''); setNpVarUnit(''); setNpVarPrice('');
    setNpEditingVariationId(null);
    setNpSuggestions([]);
  }

  function openEditProduct(prod: any) {
    setEditingProductId(prod.id);
    setNpName(prod.name || prod.title || '');
    setNpPrice(prod.price?.toString().replace(',', '.') || '');
    setNpUnit(prod.unit || '');
    setNpOrganic(prod.is_organic || false);
    setNpFresh(prod.tags?.includes('Frescor Diário') || false);
    setNpStock(prod.stock?.toString() || '');
    setNpThreshold(prod.low_stock_threshold?.toString() || '');
    setNpImageUrl(prod.img || prod.image_url || '');
    setNpIsVariable(prod.is_variable || false);
    setNpVariations(prod.variations?.map((v: any) => ({ ...v, tempId: Math.random().toString(36).substring(7) })) || []);
    setIsAddProductOpen(true);
  }

  async function saveNewProduct() {
    if (!npName.trim()) return;
    if (npIsVariable && npVariations.length === 0) {
      alert("Adicione pelo menos uma variação (peso e valor) para o produto variável!");
      return;
    }
    setIsSavingNewProduct(true);
    try {
      // Ensure profile exists first (producer references profile)
      await supabase.from('mktplace_feira_profiles').upsert(
        { 
          id: vendorId, 
          email: vendor?.email || `${vendorId}@placeholder.com`,
          full_name: vendor?.name || 'Vendedor'
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );

      // Ensure producer record exists to satisfy foreign key constraints
      const { error: upsertErr } = await supabase.from('mktplace_feira_producers').upsert(
        { id: vendorId, stall_name: vendor?.name || 'Nova Banca' },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (upsertErr) {
        console.error("Erro no upsert do producer:", upsertErr);
        throw new Error("Erro ao criar registro de produtor: " + upsertErr.message);
      }

      const baseRow = {
        producer_id: vendorId,
        title: npName,
        price: parseFloat(npPrice) || 0,
        promotion_price: null,
        unit: npUnit,
        is_organic: npOrganic,
        tags: npFresh ? ['Frescor Diário'] : [],
        stock: parseInt(npStock) || 0,
        low_stock_threshold: parseInt(npThreshold) || 0,
        image_url: npImageUrl || null,
        is_variable: npIsVariable,
        variations: npIsVariable ? [...npVariations] : []
      };

      if (editingProductId) {
        // Update
        const { error } = await supabase.from(getTableName('products')).update(baseRow).eq('id', editingProductId);
        if (error) throw error;
      } else {
        // Create - one product row per feirante (not one per POS)
        // Linking to all POS was the original intent but created N duplicates for N POS.
        const { data: poses } = await supabase.from('mktplace_feira_pos').select('id').eq('producer_id', vendorId);
        const primaryPosId = poses?.[0]?.id ?? null;
        const { error } = await supabase.from(getTableName('products')).insert([{ ...baseRow, pos_id: primaryPosId }]);
        if (error) throw error;
      }

      // Refresh product list
      const { data: prods } = await supabase
        .from(getTableName('products'))
        .select('id, title, image_url, price, unit, category, pos_id, is_organic, tags, stock, low_stock_threshold, is_variable, variations')
        .eq('producer_id', vendorId);
      if (prods) {
        const catalogMap = await fetchCatalogImageMap(prods);
        setProducts(prods.map((pp: any) => ({
          id: pp.id, name: pp.title, category: pp.category || '—',
          price: pp.price ? Number(pp.price).toFixed(2) : '0,00',
          img: catalogImageFor(pp, catalogMap),
          unit: pp.unit || 'un', pos_linked: !!pp.pos_id,
          is_organic: pp.is_organic, tags: pp.tags, stock: pp.stock, low_stock_threshold: pp.low_stock_threshold,
          is_variable: pp.is_variable, variations: pp.variations
        })));
      }
      resetNpForm();
      setIsAddProductOpen(false); // Fix: close the modal after saving successfully
    } catch (err: any) {
      alert('Erro ao salvar: ' + (err.message ?? err));
    } finally { setIsSavingNewProduct(false); }
  }

  async function approveFeirante() {
    if (!vendor) return;
    const result = await changeFeiranteStatusAction(vendor.id, 'approved');
    if (result.success) setVendor(prev => prev ? { ...prev, status: 'Ativo', is_verified: true } : null);
    else alert(result.error || 'Erro ao aprovar feirante');
  }

  async function handleProfileZip(raw: string) {
    const formatted = formatCep(raw);
    setEditProfileForm(f => ({ ...f, zip: formatted }));
    const data = await fetchCep(formatted);
    if (data) {
      setEditProfileForm(f => ({
        ...f,
        address: data.logradouro || f.address,
        city: data.localidade,
        state: data.uf,
      }));
    }
  }

  async function uploadVendorImage(file: File, type: 'avatar' | 'banner'): Promise<string | null> {
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const ext = file.name.split('.').pop() ?? 'jpg';
      const fileName = `${type}-${Date.now()}.${ext}`;
      const res = await uploadImageAction({ base64, fileName, folder: `vendor-assets/${vendorId}` });
      if (res.success && res.url) return res.url;
      throw new Error(res.error || 'Upload falhou');
    } catch (e: any) {
      console.error('Upload falhou:', e);
      alert('Erro ao fazer upload da imagem: ' + (e.message || 'Erro desconhecido'));
      return null;
    }
  }

  async function saveEditProfile() {
    if (!vendor) return;
    setIsSavingProfile(true);
    try {
      const result = await updateFeiranteProfileAction(vendor.id, editProfileForm);
      if (!result.success) throw new Error(result.error);

      const typeLabel = editProfileForm.user_type === 'chef' ? 'Chef' : editProfileForm.user_type === 'atacadista' ? 'Atacadista' : 'Varejista';
      setVendor(prev => prev ? {
        ...prev,
        name: editProfileForm.business_name || editProfileForm.full_name || prev.name,
        type: typeLabel, category: editProfileForm.specialty || prev.category,
        email: editProfileForm.email, phone: editProfileForm.phone || '—',
        status: editProfileForm.status === 'approved' ? 'Ativo' : editProfileForm.status === 'pending' ? 'Pendente' : 'Suspenso',
        image: editProfileForm.avatar_url || prev.image,
      } : null);
      setIsEditProfileOpen(false);
    } catch (err: any) {
      alert('Erro ao salvar: ' + (err.message ?? err));
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function saveRoleId(roleId: string) {
    setIsSavingRole(true);
    setVendor(prev => prev ? { ...prev, role_id: roleId } : null);
    setIsSavingRole(false);
  }

  function addDeliveryFromForm() {
    const d = newDelivery;
    const intervalStr = d.interval ? ` (Intervalo: ${d.interval} min)` : '';
    const entry: DeliveryEntry = {
      id: Date.now().toString(),
      fair: d.fair || (fairs[0]?.name ?? '—'),
      cutoff: `${d.cutoffDay} ${d.cutoffTime}`,
      window: `${d.windowDay} ${d.windowStart} - ${d.windowEnd}${intervalStr}`,
      method: d.method,
      interval: d.interval
    };
    setDeliveries(prev => [...prev, entry]);
    setIsAddDeliveryOpen(false);
    setNewDelivery({ fair: '', cutoffDay: 'Sexta', cutoffTime: '18:00', windowDay: 'Sábado', windowStart: '07:00', windowEnd: '10:00', method: 'Retirada na Barraca', interval: '30' });
  }

  function saveEditDelivery() {
    if (!editDeliveryModal) return;
    setDeliveries(prev => prev.map(d => d.id === editDeliveryModal.id ? editDeliveryModal : d));
    setEditDeliveryModal(null);
  }

  if (loading) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-green-700" size={48} />
        <p className="text-gray-500 font-bold uppercase tracking-widest text-xs">Carregando Perfil do Feirante...</p>
      </div>
    );
  }
  if (!vendor) return <div className="p-10 text-gray-500 font-bold">Feirante não encontrado.</div>;

  const TABS = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', label: 'Catálogo', icon: Box },
    { id: 'fairs', label: 'Feiras', icon: MapPin },
    { id: 'deliveries', label: 'Horários / Entregas', icon: Truck },
    { id: 'financial', label: 'Financeiro', icon: DollarSign },
    { id: 'contact', label: 'Contatos', icon: Phone },
    { id: 'permissions', label: 'Acessos', icon: ShieldCheck },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/gestao/feirantes" className="hover:text-green-700 transition-colors">Gestão de Feirantes</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Perfil: {vendor.name}</span>
      </div>

      {/* Profile Header */}
      <div className="bg-white rounded-[48px] border border-gray-100 shadow-sm overflow-hidden p-10">
        <div className="flex flex-col lg:flex-row gap-10 items-start lg:items-center">
          <div className="relative">
            <div className="w-32 h-32 rounded-[40px] overflow-hidden border-4 border-green-50 shadow-xl">
              <img src={vendor.image} className="w-full h-full object-cover" alt={vendor.name} />
            </div>
            <div className="absolute -bottom-2 -right-2 bg-green-600 text-white p-2 rounded-xl shadow-lg">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="flex-1 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center gap-4">
              <h1 className="text-4xl font-black text-gray-900 tracking-tight">{vendor.name}</h1>
              <span className="px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest w-fit bg-blue-50 text-blue-600">{vendor.type}</span>
            </div>
            <div className="flex flex-wrap gap-6 text-sm font-bold text-gray-500">
              <div className="flex items-center gap-2"><MapPin size={16} className="text-green-700" />{vendor.location}</div>
              <div className="flex items-center gap-2"><Users size={16} className="text-green-700" />{vendor.followers} Seguidores</div>
              <div className="flex items-center gap-2"><Calendar size={16} className="text-green-700" />No portal desde {vendor.joinDate}</div>
            </div>
          </div>
          <div className="flex flex-col gap-3 w-full lg:w-auto">
            <div className="grid grid-cols-2 gap-3 lg:flex lg:gap-4">
              <button onClick={toggleSponsorship} className={`px-6 py-4 rounded-2xl transition-all flex items-center justify-center ${vendor.is_sponsored ? 'bg-red-50 text-red-500 hover:text-red-600' : 'bg-gray-50 text-gray-400 hover:text-red-500 hover:bg-red-50'}`}>
                <Heart size={20} fill={vendor.is_sponsored ? "currentColor" : "none"} />
              </button>
              <button className="px-6 py-4 bg-gray-50 text-gray-400 rounded-2xl hover:text-green-700 hover:bg-green-50 transition-all flex items-center justify-center"><Share2 size={20} /></button>

              {vendor.is_sponsored ? (
                <button onClick={toggleSponsorship} className="px-6 py-4 bg-yellow-50 text-yellow-600 rounded-2xl hover:text-yellow-700 hover:bg-yellow-100 transition-all flex items-center justify-center gap-2 font-bold text-sm">
                  <Star size={16} fill="currentColor" /> Destaque
                </button>
              ) : (
                <button onClick={toggleSponsorship} className="px-6 py-4 bg-gray-50 text-gray-400 rounded-2xl hover:text-yellow-600 hover:bg-yellow-50 transition-all flex items-center justify-center gap-2 font-bold text-sm">
                  <Star size={16} /> Destacar
                </button>
              )}

              <button
                onClick={() => setIsEditProfileOpen(true)}
                className="px-6 py-4 bg-gray-50 text-gray-600 rounded-2xl hover:text-green-700 hover:bg-green-50 transition-all flex items-center justify-center gap-2 font-bold text-sm"
              >
                <Edit size={16} /> Editar
              </button>
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:gap-4">
              {vendor.status === 'Pendente' && (
                <button onClick={approveFeirante} className="w-full lg:w-auto px-8 py-4 bg-green-700 text-white rounded-[24px] font-bold shadow-lg hover:bg-green-600 transition-all active:scale-95 flex items-center justify-center gap-2">
                  <CheckCircle2 size={18} /> Aprovar
                </button>
              )}
              <Link href="/portal/feirante" className="w-full lg:w-auto px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg hover:bg-green-800 transition-all active:scale-95 flex items-center justify-center gap-2" target="_blank">
                <ExternalLink size={18} /> Acessar Portal
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-2 bg-white border border-gray-100 rounded-[32px] shadow-sm">
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id as TabType)}
            className={`w-full min-w-0 px-4 sm:px-6 py-4 rounded-[24px] text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${activeTab === tab.id ? 'bg-green-700 text-white shadow-lg' : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'}`}>
            <tab.icon size={16} className="shrink-0" />
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="animate-in fade-in duration-500">

        {/* ── OVERVIEW ── */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              {[
                { label: 'Vendas Totais', value: vendor.sales || '0', icon: ShoppingBag, color: 'text-blue-600', bg: 'bg-blue-50' },
                { label: 'Avaliação Média', value: vendor.rating?.toString() || '0', icon: Star, color: 'text-yellow-500', bg: 'bg-yellow-50' },
                { label: 'Faturamento (Mês)', value: (vendor.monthlyRevenue ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), icon: DollarSign, color: 'text-green-700', bg: 'bg-green-50' },
                { label: 'Acompanhamento', value: '—', icon: TrendingUp, color: 'text-purple-600', bg: 'bg-purple-50' },
              ].map((stat, i) => (
                <div key={i} className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm">
                  <div className={`w-12 h-12 ${stat.bg} ${stat.color} rounded-2xl flex items-center justify-center mb-6`}><stat.icon size={24} /></div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{stat.label}</p>
                  <h3 className="text-2xl font-black text-gray-900">{stat.value}</h3>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
                <div className="flex justify-between items-center">
                  <h3 className="text-xl font-black text-gray-900">Atividades Recentes</h3>
                  <button className="text-[10px] font-black text-green-700 uppercase tracking-widest hover:underline">Ver Todas</button>
                </div>
                <div className="space-y-6">
                  <p className="text-xs text-gray-400 font-medium">Nenhuma atividade recente.</p>
                </div>
              </div>
              <div className="bg-[#125d30] p-10 rounded-[48px] text-white shadow-xl relative overflow-hidden">
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div className="flex justify-between items-start">
                    <div className="p-3 bg-white/10 rounded-2xl"><Users size={24} /></div>
                    <span className="px-3 py-1 bg-white/20 rounded-lg text-[10px] font-black uppercase tracking-widest">Growth +24%</span>
                  </div>
                  <div className="mt-8">
                    <p className="text-sm opacity-60 font-medium">Comunidade e Seguidores</p>
                    <h3 className="text-5xl font-black mt-2">{vendor.followers || 0}</h3>
                    <p className="text-xs opacity-40 mt-4 leading-relaxed max-w-[250px]">Pessoas que acompanham seus produtos e são notificadas em cada nova oferta.</p>
                  </div>
                </div>
                <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-white/5 blur-3xl rounded-full" />
              </div>
            </div>
          </div>
        )}

        {/* ── CATÁLOGO ── */}
        {activeTab === 'products' && (
          <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h3 className="text-2xl font-black text-gray-900 leading-tight">Catálogo de Produtos</h3>
                <p className="text-gray-400 font-medium text-sm">
                  Todos os produtos de {vendor.name}. Ao criar um ponto de venda, os produtos são vinculados automaticamente.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <button onClick={() => setIsAddProductOpen(true)} className="w-full sm:w-auto justify-center px-8 py-4 bg-gray-900 text-white rounded-[24px] font-bold shadow-lg hover:bg-black transition-all flex items-center gap-2 whitespace-nowrap">
                  <Plus size={20} /> Adicionar Produto
                </button>
                <Link
                  href={`/feirantes/${slugify(vendor?.name || 'feirante')}`}
                  target="_blank"
                  className="w-full sm:w-auto justify-center px-6 py-3 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all flex items-center gap-2 shadow-md whitespace-nowrap"
                >
                  <Store size={18} /> Acessar Loja
                </Link>
              </div>
            </div>

            {/* Info banner */}
            <div className="flex items-start gap-3 bg-blue-50 border border-blue-100 rounded-2xl px-5 py-4">
              <Info size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <p className="text-sm font-medium text-blue-700">
                Produtos marcados com <span className="font-black">PDV</span> já estão vinculados a um ponto de venda ativo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {products.map(prod => (
                <div key={prod.id} className="p-6 bg-gray-50 rounded-[32px] border border-transparent hover:border-green-600/20 transition-all group relative">
                  <div className="w-full h-40 bg-white rounded-2xl mb-6 overflow-hidden">
                    <ProductThumb src={prod.img} className="w-full h-full object-cover group-hover:scale-110 transition-all duration-700" alt={prod.name} iconSize={40} />
                  </div>
                  {prod.pos_linked && (
                    <span className="absolute top-8 left-8 bg-green-700 text-white text-[9px] font-black px-2 py-1 rounded-lg uppercase tracking-widest">PDV</span>
                  )}
                  {prod.is_hidden && (
                    <span className="absolute top-8 right-8 bg-gray-900 text-white text-[9px] font-black px-2 py-1 rounded-lg uppercase tracking-widest">Oculto</span>
                  )}
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="text-[10px] font-black text-green-700 uppercase tracking-widest">{prod.category}</p>
                      <h4 className={`text-lg font-black leading-tight ${prod.is_hidden ? 'text-gray-400' : 'text-gray-900'}`}>{prod.name}</h4>
                      <p className="text-xs font-bold text-gray-500 mt-1">Estoque: <span className="text-gray-900">{prod.stock ?? 0} {prod.unit || 'un'}</span></p>
                    </div>
                    <div className="flex gap-1 relative z-20">
                      <button onClick={() => toggleProductVisibility(prod.id, !!prod.is_hidden)} className="p-1.5 text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors" title={prod.is_hidden ? "Mostrar Produto" : "Ocultar Produto"}>
                        {prod.is_hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                      <button onClick={() => openEditProduct(prod)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Editar Produto">
                        <Edit size={16} />
                      </button>
                      <button onClick={() => deleteProduct(prod.id)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Excluir Produto">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-end mt-6">
                    <div>
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">PREÇO</p>
                      <p className={`text-xl font-black ${prod.is_hidden ? 'text-gray-400' : 'text-gray-900'}`}>
                        {prod.is_variable && prod.variations && prod.variations.length > 0
                          ? <span className="text-sm">A partir de <br/><span className="text-xl">R$ {parseFloat(prod.variations[0].price).toFixed(2).replace('.', ',')}</span></span>
                          : `R$ ${prod.price}`}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest ${prod.is_hidden ? 'bg-gray-100 text-gray-500' : 'bg-green-100 text-green-700'}`}>{prod.is_hidden ? 'Inativo' : Number(prod.stock ?? 0) > 0 ? 'Em Estoque' : 'Sem Estoque'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── FEIRAS ── */}
        {activeTab === 'fairs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
              <div className="space-y-6 animate-in slide-in-from-right-8 fade-in duration-500">
                <div className="flex justify-between items-end mb-6">
                  <div>
                    <h3 className="text-2xl font-black text-gray-900 mb-2">Pontos de Venda (PDV)</h3>
                    <p className="text-gray-500 font-medium">Onde este feirante opera e vende seus produtos.</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setIsLinkFairOpen(true)} className="px-6 py-3 bg-gray-50 text-gray-700 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-gray-100 transition-all flex items-center gap-2">
                      <Store size={14} /> Gerenciar PDVs
                    </button>
                    <button onClick={() => {
                      setIsPosWizardOpen(true);
                      if (allFairs.length === 0) {
                        supabase.from('mktplace_feira_fairs').select('id, name, city, state, operating_days')
                          .then(({ data }) => { if (data) setAllFairs(data); });
                      }
                    }} className="px-6 py-3 bg-blue-50 text-blue-700 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-blue-100 transition-all flex items-center gap-2">
                      <MapPin size={14} /> Criar PDV
                    </button>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                {posList.length === 0 && (
                  <p className="text-gray-500 font-medium text-sm text-center py-6">Nenhum PDV cadastrado.</p>
                )}
                {posList.map(pos => (
                  <div key={pos.id} className="p-8 bg-gray-50 rounded-[32px] flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="flex items-center gap-6">
                      <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-green-700 shadow-sm border border-gray-100">
                        <Store size={32} />
                      </div>
                      <div>
                        <h4 className="text-lg font-black text-gray-900">{pos.name}</h4>
                        <p className="text-sm font-bold text-gray-400">
                          {pos.type === 'loja_fisica' ? 'Loja Física' : pos.type === 'feira_livre' ? 'Feira Livre' : 'Outro'}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-4 w-full md:w-auto items-center">
                      <div className="flex-1 md:flex-none p-4 bg-white rounded-2xl shadow-sm border border-gray-100 min-w-[130px]">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-1"><Store size={11} /> VÍNCULOS</p>
                        {pos.type === 'loja_fisica' ? (
                          <p className="text-xs font-black text-orange-600">1 Loja Física</p>
                        ) : (
                          <p className="text-xs font-black text-gray-900">{pos.fairs?.length || 0} feira{(pos.fairs?.length || 0) !== 1 ? 's' : ''}</p>
                        )}
                      </div>
                      <div className="relative flex-1 md:flex-none min-w-[150px]">
                        <button
                          type="button"
                          disabled={updatingPosStatusId === pos.id}
                          onClick={() => setOpenPosStatusId(openPosStatusId === pos.id ? null : pos.id)}
                          className={`w-full p-4 rounded-2xl shadow-sm border text-left transition-all disabled:opacity-60 ${POS_STATUS_STYLE[pos.status || 'pending'] || POS_STATUS_STYLE.pending}`}
                        >
                          <p className="text-[10px] font-black uppercase tracking-widest mb-1 flex items-center gap-1 opacity-70"><Store size={11} /> STATUS</p>
                          <p className="text-xs font-black flex items-center gap-1.5">
                            {updatingPosStatusId === pos.id ? <Loader2 size={12} className="animate-spin" /> : null}
                            {POS_STATUS_LABEL[pos.status || 'pending'] || 'Pendente'}
                            <ChevronDown size={12} className="ml-auto shrink-0" />
                          </p>
                        </button>
                        {openPosStatusId === pos.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setOpenPosStatusId(null)} />
                            <div className="absolute left-0 top-full mt-1.5 w-44 bg-white rounded-2xl shadow-xl border border-gray-100 z-20 overflow-hidden">
                              {POS_STATUS_OPTIONS.map(opt => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => updatePosStatus(pos.id, opt.value)}
                                  className={`w-full text-left px-4 py-2.5 text-sm font-bold transition-colors flex items-center justify-between ${
                                    (pos.status || 'pending') === opt.value ? 'bg-gray-50 text-gray-900' : 'text-gray-600 hover:bg-gray-50'
                                  }`}
                                >
                                  {opt.label}
                                  {(pos.status || 'pending') === opt.value && <Check size={14} />}
                                </button>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => openEditPos(pos)} className="p-3 bg-white border border-gray-200 rounded-xl text-gray-400 hover:text-green-700 hover:border-green-300 transition-all flex-shrink-0" title="Editar PDV">
                          <Edit size={16} />
                        </button>
                        <button onClick={() => deletePos(pos.id)} className="p-3 bg-white border border-gray-200 rounded-xl text-gray-400 hover:text-red-500 hover:border-red-300 transition-all flex-shrink-0" title="Excluir PDV">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Raio / Freight */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-gray-900 p-8 rounded-[40px] text-white shadow-2xl relative overflow-hidden">
                <div className="relative z-10 space-y-5">
                  <div className="p-3 bg-white/10 rounded-2xl w-fit"><Truck size={28} className="text-blue-400" /></div>
                  <h4 className="text-xl font-black">Raio de Operação</h4>
                  <p className="text-sm opacity-60 font-medium leading-relaxed">Distância máxima para entregas próprias ou via 3PL.</p>
                  <div className="space-y-3">
                    <div className="flex justify-between text-xs font-black uppercase tracking-widest opacity-50">
                      <span>Raio Atual</span>
                      <span>{logisticsConfig?.raio_km ?? 24} KM</span>
                    </div>
                    <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full shadow-[0_0_20px_rgba(59,130,246,0.5)]"
                        style={{ width: `${Math.min(100, ((logisticsConfig?.raio_km ?? 24) / 100) * 100)}%` }} />
                    </div>
                  </div>
                  {logisticsConfig?.tipos_frete?.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <p className="text-[10px] font-black opacity-50 uppercase tracking-widest">Modalidades de Frete</p>
                      <div className="flex flex-wrap gap-2">
                        {logisticsConfig.tipos_frete.map((t: string) => (
                          <span key={t} className="px-2 py-1 bg-white/10 rounded-lg text-[10px] font-black uppercase tracking-widest">{t}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 blur-3xl rounded-full" />
              </div>
              <Link href="/admin/logistica/rotas" className="flex items-center justify-between p-6 bg-white border border-gray-100 rounded-[28px] shadow-sm hover:border-green-300 hover:shadow-md transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-50 text-green-700 rounded-xl flex items-center justify-center"><Navigation size={18} /></div>
                  <div>
                    <p className="text-sm font-black text-gray-900">Gestão de Rotas</p>
                    <p className="text-xs text-gray-400 font-medium">Ver tabela completa de frete</p>
                  </div>
                </div>
                <ExternalLink size={16} className="text-gray-300 group-hover:text-green-700 transition-colors" />
              </Link>
            </div>
          </div>
        )}

        {/* ── HORÁRIOS / ENTREGAS ── */}
        {activeTab === 'deliveries' && (
          <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
              <div>
                <h3 className="text-2xl font-black text-gray-900 leading-tight">Horários e Entregas</h3>
                <p className="text-gray-400 font-medium text-sm">Janelas de retirada e entrega vinculadas aos seus Pontos de Venda (Loja Física).</p>
              </div>
              {posList.some(p => p.type === 'loja_fisica') && (
                <button onClick={() => setIsAddDeliveryOpen(true)} className="px-8 py-4 bg-gray-900 text-white rounded-[24px] font-bold shadow-lg hover:bg-black transition-all flex items-center gap-2">
                  <Plus size={20} /> Novo Horário
                </button>
              )}
            </div>

            {!posList.some(p => p.type === 'loja_fisica') ? (
              <div className="space-y-6">
                <div className="p-8 bg-blue-50/50 rounded-[32px] border border-blue-100 flex items-start gap-4">
                  <div className="mt-1">
                     <Clock size={24} className="text-blue-600" />
                  </div>
                  <div>
                     <h4 className="text-lg font-black text-blue-900 mb-2">Horários Gerenciados Automaticamente</h4>
                     <p className="text-sm font-medium text-blue-900/80 leading-relaxed max-w-2xl">
                       Seus horários de corte e entrega são definidos pelas configurações das <strong>Zonas de Entrega (Cidades)</strong> das feiras em que você atua.
                       Somente Pontos de Venda do tipo <em>'Loja Física' (Quiosques)</em> podem configurar horários de entrega independentes neste painel.
                     </p>
                  </div>
                </div>

                {fairs.length === 0 ? (
                  <p className="text-gray-400 font-medium text-sm px-2">Nenhuma feira vinculada ainda.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {fairs.map(fair => (
                      <div key={fair.id} className="p-6 bg-gray-50 rounded-[32px] border border-gray-100">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-green-100 text-green-700 rounded-2xl flex items-center justify-center shrink-0"><MapPin size={18} /></div>
                          <div>
                            <h5 className="font-black text-gray-900 leading-tight">{fair.name}</h5>
                            <p className="text-[11px] font-bold text-gray-400">{fair.location}</p>
                          </div>
                        </div>
                        {!fair.dayWindows || fair.dayWindows.length === 0 ? (
                          <p className="text-xs text-gray-400 font-medium">Horário de funcionamento não configurado ainda.</p>
                        ) : (
                          <div className="space-y-2">
                            {fair.dayWindows.map(dw => (
                              <div key={dw.day} className="bg-white rounded-2xl border border-gray-100 px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                                <span className="text-xs font-black text-gray-900 w-20 shrink-0">{dw.day}</span>
                                <span className="text-[11px] font-bold text-gray-500">Feira {dw.start} - {dw.end}</span>
                                {dw.windowStart && dw.windowEnd && (
                                  <span className="text-[11px] font-bold text-green-700">Entrega {dw.windowStart} - {dw.windowEnd}</span>
                                )}
                                {dw.intervalMin != null && (
                                  <span className="text-[11px] font-bold text-gray-500">Intervalo {dw.intervalMin}min</span>
                                )}
                                {dw.cutoffTime && (
                                  <span className="text-[11px] font-bold text-orange-600">Corte {dw.cutoffTime}</span>
                                )}
                                {dw.method && (
                                  <span className="text-[10px] font-black text-blue-600 uppercase tracking-wide bg-blue-50 px-2 py-0.5 rounded-md">{dw.method}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {deliveries.map(del => (
                  <div key={del.id} className="p-8 bg-gray-50 rounded-[32px] border border-gray-100 hover:border-green-600/20 transition-all">
                    <div className="flex justify-between items-start mb-6">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-100 text-blue-700 rounded-2xl flex items-center justify-center"><Truck size={24} /></div>
                        <div>
                          <h4 className="font-black text-gray-900">{del.fair}</h4>
                          <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest bg-blue-50 px-2 py-1 rounded-md">{del.method}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => setEditDeliveryModal({ ...del })} className="p-2 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-xl transition-all">
                          <Edit size={16} />
                        </button>
                        <button onClick={() => setDeliveries(prev => prev.filter(d => d.id !== del.id))} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-1"><Clock size={10} /> Corte de Pedidos</p>
                        <p className="text-sm font-black text-gray-900">{del.cutoff}</p>
                      </div>
                      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1 flex items-center gap-1"><Calendar size={10} /> Janela de Entrega</p>
                        <p className="text-sm font-black text-gray-900">{del.window}</p>
                      </div>
                    </div>
                  </div>
                ))}
                {deliveries.length === 0 && (
                  <p className="text-gray-500 font-medium col-span-2 text-center py-4">Nenhum horário de entrega cadastrado para suas lojas físicas.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── FINANCEIRO ── */}
        {activeTab === 'financial' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { label: 'Saldo Disponível', value: `R$ ${financialStats.balance.toFixed(2).replace('.', ',')}`, icon: DollarSign, color: 'text-green-700', bg: 'bg-green-50', dark: false },
                { label: 'Lançamentos Futuros', value: `R$ ${financialStats.futureReleases.toFixed(2).replace('.', ',')}`, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50', dark: false },
                { label: 'Total Repassado (Mês)', value: `R$ ${financialStats.totalTransferred.toFixed(2).replace('.', ',')}`, icon: TrendingUp, color: 'text-white', bg: 'bg-white/10', dark: true },
              ].map((s, i) => (
                <div key={i} className={`p-8 rounded-[40px] flex flex-col justify-between relative overflow-hidden ${s.dark ? 'bg-gray-900 text-white shadow-xl' : 'bg-white border border-gray-100 shadow-sm'}`}>
                  <div className={`w-12 h-12 ${s.bg} ${s.color} rounded-2xl flex items-center justify-center mb-6`}><s.icon size={24} /></div>
                  <div>
                    <p className={`text-[10px] font-black uppercase tracking-widest mb-1 ${s.dark ? 'text-white/50' : 'text-gray-400'}`}>{s.label}</p>
                    <h3 className={`text-3xl font-black ${s.dark ? 'text-white' : 'text-gray-900'}`}>{s.value}</h3>
                  </div>
                  {s.dark && <div className="absolute -bottom-8 -right-8 w-32 h-32 bg-white/5 blur-2xl rounded-full" />}
                </div>
              ))}
            </div>

            {/* Commission breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { label: 'Comissão Feira.Casa (12%)', value: `R$ ${financialStats.commissionFee.toFixed(2).replace('.', ',')}`, icon: Receipt, color: 'text-purple-600' },
                { label: 'Taxa de Plataforma (3%)', value: `R$ ${financialStats.platformFee.toFixed(2).replace('.', ',')}`, icon: BarChart3, color: 'text-orange-500' },
                { label: 'Bruto do Período', value: `R$ ${financialStats.gross.toFixed(2).replace('.', ',')}`, icon: Package, color: 'text-blue-600' },
              ].map((s, i) => (
                <div key={i} className="bg-white border border-gray-100 p-6 rounded-[32px] shadow-sm flex items-center gap-5">
                  <div className={`w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center ${s.color}`}><s.icon size={22} /></div>
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{s.label}</p>
                    <h4 className="text-xl font-black text-gray-900">{s.value}</h4>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm">
              <h3 className="text-xl font-black text-gray-900 mb-6">Últimos Repasses</h3>

              {/* Cards — mobile/tablet */}
              <div className="md:hidden divide-y divide-gray-50">
                {withdrawals.length === 0 ? (
                  <p className="px-1 py-8 text-center text-sm font-bold text-gray-500">Nenhum repasse encontrado.</p>
                ) : (
                  withdrawals.map((row, i) => (
                    <div key={`card-${i}`} className="py-4 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-black text-gray-900">{row.id.split('-')[0].toUpperCase()}</p>
                        <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${row.status === 'concluido' ? 'bg-green-50 text-green-700' : row.status === 'rejeitado' ? 'bg-red-50 text-red-700' : 'bg-yellow-50 text-yellow-700'}`}>
                          {row.status}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-gray-500">{new Date(row.requested_at).toLocaleDateString('pt-BR')} · PIX: {row.pix_key || '—'}</p>
                      <p className="text-sm font-black text-green-700">R$ {Number(row.amount).toFixed(2).replace('.', ',')}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Tabela — md e acima */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50/50">
                    <tr>
                      {['Data', 'Transação', 'Chave PIX', 'Líquido', 'Status'].map(h => (
                        <th key={h} className="px-5 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {withdrawals.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-8 text-center text-sm font-bold text-gray-500">Nenhum repasse encontrado.</td>
                      </tr>
                    ) : (
                      withdrawals.map((row, i) => (
                        <tr key={i} className="hover:bg-gray-50/50">
                          <td className="px-5 py-4 text-sm font-bold text-gray-500">{new Date(row.requested_at).toLocaleDateString('pt-BR')}</td>
                          <td className="px-5 py-4 text-sm font-black text-gray-900">{row.id.split('-')[0].toUpperCase()}</td>
                          <td className="px-5 py-4 text-sm font-bold text-gray-600">{row.pix_key || '—'}</td>
                          <td className="px-5 py-4 text-sm font-black text-green-700">R$ {Number(row.amount).toFixed(2).replace('.', ',')}</td>
                          <td className="px-5 py-4">
                            <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${row.status === 'concluido' ? 'bg-green-50 text-green-700' : row.status === 'rejeitado' ? 'bg-red-50 text-red-700' : 'bg-yellow-50 text-yellow-700'}`}>
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── CONTATOS ── */}
        {activeTab === 'contact' && (
          <div className="space-y-6">
            {/* Internal badge */}
            <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4">
              <Lock size={16} className="text-amber-600 shrink-0" />
              <p className="text-sm font-bold text-amber-700">
                <strong>Uso Interno:</strong> Estes dados de contato são visíveis apenas para a equipe da Feira.Casa e nunca são exibidos ao usuário final.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-50 text-green-700 rounded-2xl"><Phone size={24} /></div>
                  <h3 className="text-2xl font-black text-gray-900">Canais de Contato</h3>
                </div>
                <div className="space-y-6">
                  <div className="p-6 bg-gray-50 rounded-3xl flex items-center gap-6 group hover:bg-green-50 transition-all cursor-pointer">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-gray-400 group-hover:text-green-700 shadow-sm"><Phone size={20} /></div>
                    <div className="flex-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">WhatsApp / Telefone</p>
                      <p className="text-lg font-black text-gray-900">{vendor.phone}</p>
                    </div>
                    <ArrowUpRight size={20} className="text-gray-300 group-hover:text-green-700" />
                  </div>
                  <div className="p-6 bg-gray-50 rounded-3xl flex items-center gap-6 group hover:bg-blue-50 transition-all cursor-pointer">
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-gray-400 group-hover:text-blue-600 shadow-sm"><Mail size={20} /></div>
                    <div className="flex-1">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">E-mail Corporativo</p>
                      <p className="text-lg font-black text-gray-900">{vendor.email}</p>
                    </div>
                    <ArrowUpRight size={20} className="text-gray-300 group-hover:text-blue-600" />
                  </div>
                </div>
              </div>

              <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl"><MapPin size={24} /></div>
                  <h3 className="text-2xl font-black text-gray-900">Endereço da Sede</h3>
                </div>
                <div className="p-6 bg-gray-50 rounded-3xl space-y-4">
                  <p className="text-sm font-bold text-gray-600 leading-relaxed">
                    {vendor.location || 'Endereço não cadastrado'}
                  </p>
                  <div className="pt-4 border-t border-gray-200">
                    <button className="text-[11px] font-black text-purple-600 uppercase tracking-widest flex items-center gap-2 hover:underline">
                      <Navigation size={14} /> Abrir no Google Maps
                    </button>
                  </div>
                </div>
                <div className="p-5 bg-amber-50 border border-amber-100 rounded-2xl flex items-start gap-3">
                  <AlertCircle size={15} className="text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-xs font-medium text-amber-700">Este endereço não é exibido ao cliente. É para uso interno e logística da plataforma.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── ACESSOS ── */}
        {activeTab === 'permissions' && (
          <div className="space-y-8">
            <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-green-50 text-green-700 rounded-2xl"><UserCheck size={24} /></div>
                  <div>
                    <h3 className="text-2xl font-black text-gray-900 leading-tight">Perfil de Acesso</h3>
                    <p className="text-gray-400 font-medium text-sm">Vincule este feirante a um perfil de permissões.</p>
                  </div>
                </div>
                <Link href="/admin/usuarios/permissoes" className="px-6 py-3 bg-blue-50 text-blue-700 rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-blue-100 transition-all flex items-center gap-2">
                  <Settings size={14} /> Gerenciar Perfis
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {roles.map(role => (
                  <button key={role.id} onClick={() => saveRoleId(role.id)} disabled={isSavingRole}
                    className={`p-6 rounded-[32px] border-2 text-left transition-all disabled:opacity-60 ${vendor.role_id === role.id ? 'border-green-600 bg-green-50/20 shadow-md' : 'border-gray-50 bg-gray-50/50 hover:border-gray-200'}`}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: role.color || '#15803d' }}><ShieldCheck size={20} /></div>
                      {vendor.role_id === role.id && <CheckCircle2 size={20} className="text-green-600" />}
                    </div>
                    <h4 className="font-black text-gray-900 mb-1">{role.name}</h4>
                    <p className="text-[10px] text-gray-500 font-medium leading-relaxed">{role.description || 'Sem descrição.'}</p>
                  </button>
                ))}
              </div>
            </div>
            {vendor.role_id && (() => {
              const selectedRole = roles.find(r => r.id === vendor.role_id);
              if (!selectedRole) return null;
              const isAll = selectedRole.permissions?.all;
              return (
                <div className="bg-white rounded-[48px] border border-gray-100 shadow-sm overflow-hidden">
                  <div className="p-10 border-b border-gray-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gray-50/30">
                    <div className="flex items-center gap-4">
                      <div className="p-3 bg-blue-50 text-blue-700 rounded-2xl"><Lock size={24} /></div>
                      <div>
                        <h3 className="text-2xl font-black text-gray-900">Permissões Herdadas</h3>
                        <p className="text-sm text-gray-400 font-medium">Matriz do perfil <span className="font-black text-gray-700">"{selectedRole.name}"</span> — somente leitura.</p>
                      </div>
                    </div>
                    <Link href="/admin/usuarios/permissoes" className="flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-2xl font-black text-[11px] uppercase tracking-widest hover:bg-black transition-all">
                      <ExternalLink size={14} /> Editar Permissões do Perfil
                    </Link>
                  </div>
                  {/* Cards — mobile/tablet */}
                  <div className="md:hidden divide-y divide-gray-50">
                    {modules.map(module => {
                      const mp = selectedRole.permissions?.[module.key] || {};
                      return (
                        <div key={module.key} className="px-6 py-5 space-y-3">
                          <p className="text-sm font-black text-gray-900">{module.name}</p>
                          <div className="flex flex-wrap gap-2">
                            {actions.map(action => {
                              const active = isAll || (typeof mp === 'boolean' ? mp : mp[action.key]);
                              return (
                                <div key={action.key} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest ${active ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-50 text-gray-300 border border-gray-100'}`}>
                                  {active ? <Check size={12} strokeWidth={4} /> : <X size={12} strokeWidth={4} />}
                                  {action.name}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tabela — md e acima */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-gray-50/50">
                        <tr>
                          <th className="px-10 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Módulo</th>
                          {actions.map(a => <th key={a.key} className="px-6 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest text-center">{a.name}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {modules.map(module => {
                          const mp = selectedRole.permissions?.[module.key] || {};
                          return (
                            <tr key={module.key} className="hover:bg-gray-50/30 transition-all">
                              <td className="px-10 py-5"><p className="text-sm font-black text-gray-900">{module.name}</p></td>
                              {actions.map(action => {
                                const active = isAll || (typeof mp === 'boolean' ? mp : mp[action.key]);
                                return (
                                  <td key={action.key} className="px-6 py-5 text-center">
                                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center mx-auto ${active ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-50 text-gray-300 border border-gray-100'}`}>
                                      {active ? <Check size={16} strokeWidth={4} /> : <X size={16} strokeWidth={4} />}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {isAll && (
                    <div className="px-10 py-6 bg-green-50/50 border-t border-green-100 flex items-center gap-3">
                      <CheckCircle2 size={18} className="text-green-600" />
                      <p className="text-xs font-black text-green-700 uppercase tracking-widest">Este perfil tem Acesso Total a todos os módulos.</p>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* ── CONFIGURAÇÕES ── */}
        {activeTab === 'settings' && (
          <div className="bg-white p-10 rounded-[48px] border border-gray-100 shadow-sm space-y-8">
            <div className="flex items-center gap-4 border-b border-gray-100 pb-6">
              <div className="p-3 bg-gray-50 text-gray-600 rounded-2xl"><Settings size={24} /></div>
              <h3 className="text-2xl font-black text-gray-900">Configurações da Loja</h3>
            </div>
            <div className="space-y-6">
              <div className="flex items-center justify-between p-6 bg-gray-50 rounded-3xl">
                <div>
                  <h4 className="font-black text-gray-900">Pausar Loja Temporariamente</h4>
                  <p className="text-xs text-gray-500 font-medium">Oculta os produtos do catálogo para clientes.</p>
                </div>
                <div className="w-14 h-8 bg-gray-300 rounded-full relative cursor-pointer">
                  <div className="w-6 h-6 bg-white rounded-full absolute left-1 top-1 shadow-sm" />
                </div>
              </div>
              <div className="flex items-center justify-between p-6 bg-red-50 rounded-3xl border border-red-100">
                <div>
                  <h4 className="font-black text-red-900">Banir/Suspender Feirante</h4>
                  <p className="text-xs text-red-700 font-medium">Bloqueia o acesso e remove todos os produtos do ar.</p>
                </div>
                <button className="px-6 py-2 bg-red-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-red-700 transition-all">
                  Suspender Conta
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL: Editar Perfil — layout Dokan ── */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsEditProfileOpen(false)} />
          <div className="relative bg-gray-100 w-full h-full sm:h-[90vh] sm:w-[90vw] sm:max-w-[1800px] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col">

            {/* ── Banner ── */}
            <div
              className="relative h-44 flex-shrink-0 bg-gray-900 overflow-hidden cursor-pointer group"
              onClick={() => bannerInputRef.current?.click()}
            >
              {editProfileForm.banner_url
                ? <img src={editProfileForm.banner_url} className="w-full h-full object-cover" alt="banner" />
                : <div className="w-full h-full bg-gradient-to-br from-gray-700 to-gray-950 flex flex-col items-center justify-center gap-1">
                    <p className="text-sm font-bold text-gray-500">Clique para adicionar banner</p>
                    <p className="text-xs text-gray-600">1200 × 400 px · JPG/PNG · máx. 2 MB</p>
                  </div>
              }
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                <div className="bg-white/90 rounded-2xl px-4 py-2 flex items-center gap-2 text-xs font-black text-gray-800">
                  <Camera size={14} /> Alterar Banner
                </div>
              </div>
              {/* Remover banner */}
              {editProfileForm.banner_url && (
                <button onClick={e => { e.stopPropagation(); setEditProfileForm(f => ({ ...f, banner_url: '' })); }}
                  className="absolute top-4 left-4 bg-red-500/80 hover:bg-red-600 text-white rounded-full px-3 py-1 text-xs font-bold flex items-center gap-1 z-10 transition-all">
                  <X size={11} /> Remover
                </button>
              )}
              {/* Dica de tamanho quando há imagem */}
              {editProfileForm.banner_url && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/50 text-white text-[10px] px-2 py-0.5 rounded-full pointer-events-none">
                  1200 × 400 px
                </div>
              )}
              {/* Close */}
              <button onClick={e => { e.stopPropagation(); setIsEditProfileOpen(false); }}
                className="absolute top-4 right-4 bg-black/40 hover:bg-black/70 text-white rounded-full p-2 transition-all z-10">
                <X size={16} />
              </button>
              <input ref={bannerInputRef} type="file" accept="image/*" className="hidden" onChange={async e => {
                const file = e.target.files?.[0]; if (!file) return;
                const originalBanner = editProfileForm.banner_url;
                const localUrl = URL.createObjectURL(file);
                setEditProfileForm(f => ({ ...f, banner_url: localUrl }));
                const url = await uploadVendorImage(file, 'banner');
                if (url) {
                  setEditProfileForm(f => ({ ...f, banner_url: url }));
                } else {
                  setEditProfileForm(f => ({ ...f, banner_url: originalBanner }));
                }
              }} />
            </div>

            {/* ── Profile header ── */}
            <div className="bg-white flex-shrink-0 px-8 pb-3 border-b border-gray-100">
              <div className="flex items-end justify-between">
                <div className="flex items-end gap-5">
                  {/* Avatar */}
                  <div className="relative -mt-14">
                    <div className="w-24 h-24 rounded-full border-4 border-white shadow-xl overflow-hidden bg-gray-200 cursor-pointer"
                      onClick={() => avatarInputRef.current?.click()}>
                      <img
                        src={editProfileForm.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(editProfileForm.business_name || editProfileForm.full_name || 'F')}&background=random`}
                        className="w-full h-full object-cover" alt="avatar" />
                    </div>
                    <button onClick={() => avatarInputRef.current?.click()}
                      className="absolute bottom-0 right-0 bg-gray-800 text-white rounded-full p-1.5 shadow-lg"
                      title="Alterar foto (400×400 px · máx. 1 MB)">
                      <Camera size={11} />
                    </button>
                    {editProfileForm.avatar_url && (
                      <button onClick={e => { e.stopPropagation(); setEditProfileForm(f => ({ ...f, avatar_url: '' })); }}
                        className="absolute -bottom-1 -left-1 bg-red-500 text-white rounded-full p-1 shadow-lg"
                        title="Remover foto">
                        <X size={9} />
                      </button>
                    )}
                    <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={async e => {
                      const file = e.target.files?.[0]; if (!file) return;
                      const localUrl = URL.createObjectURL(file);
                      setEditProfileForm(f => ({ ...f, avatar_url: localUrl }));
                      const url = await uploadVendorImage(file, 'avatar');
                      if (url) {
                        setEditProfileForm(f => ({ ...f, avatar_url: url }));
                      } else {
                        setEditProfileForm(f => ({ ...f, avatar_url: vendor.image || '' }));
                      }
                    }} />
                  </div>
                  <div className="pb-2">
                    <h2 className="text-base font-black text-gray-900 leading-tight">
                      {editProfileForm.business_name || editProfileForm.full_name || vendor.name}
                    </h2>
                    <div className="flex items-center gap-1 text-yellow-400 my-0.5">
                      {[1,2,3,4,5].map(i => <Star key={i} size={11} fill="currentColor" />)}
                      <span className="text-gray-400 text-[10px] ml-1">0.0 (0)</span>
                    </div>
                    <p className="text-xs text-gray-400">{editProfileForm.specialty || 'Uncategorized'}</p>
                  </div>
                </div>
                <span className={`mb-2 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                  editProfileForm.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                }`}>
                  {editProfileForm.status === 'approved' ? 'Habilitado' : 'Pendente'}
                </span>
              </div>
            </div>

            {/* ── Body: sidebar + tabs ── */}
            <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">

              {/* Left sidebar — grade 2 colunas no mobile (info acima das abas), coluna única no desktop */}
              <div className="w-full md:w-52 bg-white border-b md:border-b-0 md:border-r border-gray-100 md:flex-shrink-0 md:overflow-y-auto p-5">
                <div className="grid grid-cols-2 gap-4 md:block md:space-y-5">
                  <div>
                    <p className={LABEL}>Registrado Desde:</p>
                    <p className="text-xs font-bold text-gray-700">{vendor.joinDate}</p>
                  </div>
                  <div>
                    <p className={LABEL}>Contato:</p>
                    <p className="text-xs font-bold text-gray-700 flex items-center gap-1.5 mb-1"><Phone size={10} className="text-gray-400 shrink-0" /> <span className="truncate">{editProfileForm.phone || '—'}</span></p>
                    <p className="text-xs font-bold text-gray-700 flex items-center gap-1.5"><Mail size={10} className="text-gray-400 shrink-0" /> <span className="truncate">{editProfileForm.email || '—'}</span></p>
                  </div>
                  <div>
                    <p className={LABEL}>Tipo De Comissão:</p>
                    <p className="text-xs font-bold text-green-700">Baseado Em Categoria</p>
                  </div>
                  <div>
                    <p className={LABEL}>Publicação De Produtos:</p>
                    <p className="text-xs font-bold text-gray-600 flex items-center gap-1.5"><Clock size={10} className="text-gray-400 shrink-0" /> Requer Revisão</p>
                  </div>
                  <div>
                    <p className={LABEL}>Subscription:</p>
                    <p className="text-xs text-gray-400">No Subscription Added</p>
                  </div>
                  <div>
                    <p className={LABEL}>Forma De Pagamento:</p>
                    <p className="text-xs font-bold text-green-700">{editProfileForm.payment_method || 'PIX'}</p>
                  </div>
                  <div className="col-span-2 md:col-span-1">
                    <p className={LABEL}>Links Sociais:</p>
                    {editProfileForm.instagram || editProfileForm.facebook || editProfileForm.twitter
                      ? <div className="space-y-0.5">
                          {editProfileForm.instagram && <p className="text-xs text-green-700 truncate">Instagram</p>}
                          {editProfileForm.facebook && <p className="text-xs text-green-700 truncate">Facebook</p>}
                          {editProfileForm.twitter && <p className="text-xs text-green-700 truncate">Twitter</p>}
                        </div>
                      : <p className="text-xs text-gray-400">Nenhum Link Social Adicionado</p>
                    }
                  </div>
                  <button className="col-span-2 md:col-span-1 w-full py-2.5 bg-indigo-50 text-indigo-600 rounded-2xl text-[10px] font-black flex items-center justify-center gap-2 hover:bg-indigo-100 transition-all uppercase tracking-widest">
                    <Send size={11} /> Send Email
                  </button>
                </div>
              </div>

              {/* Right: tabs */}
              <div className="flex-1 flex flex-col md:overflow-hidden">
                <div className="flex border-b border-gray-200 bg-white px-4 flex-shrink-0 overflow-x-auto">
                  {[
                    { id: 'visao', label: 'Visão geral' },
                    { id: 'geral', label: 'Geral' },
                    { id: 'verification', label: 'Verification' },
                    { id: 'subscription', label: 'Subscription' },
                    { id: 'retirar', label: 'Retirar' },
                    { id: 'badges', label: 'Badges' },
                    { id: 'produtos', label: 'Produtos' },
                    { id: 'horarios', label: 'Horários' },
                  ].map(tab => (
                    <button key={tab.id} onClick={() => setEditProfileTab(tab.id)}
                      className={`px-4 py-3.5 text-[11px] font-black whitespace-nowrap border-b-2 transition-all ${
                        editProfileTab === tab.id ? 'border-green-700 text-green-700' : 'border-transparent text-gray-500 hover:text-gray-800'
                      }`}>
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 md:overflow-y-auto p-4 sm:p-6 bg-gray-50">

                  {/* Visão geral */}
                  {editProfileTab === 'visao' && (
                    <div className="space-y-5">
                      <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Store</h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                          { label: 'Total Products', value: products.length.toString() },
                          { label: 'Item Sold', value: '0' },
                          { label: 'Order Processed', value: '0' },
                          { label: 'Store Visitors', value: '0' },
                        ].map((s, i) => (
                          <div key={i} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                            <p className="text-[9px] font-medium text-gray-400 mb-2">{s.label}</p>
                            <p className="text-2xl font-black text-gray-900">{s.value}</p>
                          </div>
                        ))}
                      </div>
                      <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Sales</h3>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {[
                          { label: 'Current Balance', value: 'R$ 0,00' },
                          { label: 'Total Earning', value: 'R$ 0,00' },
                          { label: 'Gross Sales', value: 'R$ 0,00' },
                          { label: 'Refund amount', value: 'R$ 0,00' },
                        ].map((s, i) => (
                          <div key={i} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                            <p className="text-[9px] font-medium text-gray-400 mb-2">{s.label}</p>
                            <p className="text-lg font-black text-gray-900">{s.value}</p>
                          </div>
                        ))}
                      </div>
                      {products.length > 0 && (
                        <>
                          <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Produto Mais Vendido</h3>
                          <div className="grid grid-cols-2 gap-3">
                            {products.slice(0, 4).map(p => (
                              <div key={p.id} className="bg-white rounded-2xl p-4 border border-gray-100 flex items-center gap-3 shadow-sm">
                                <ProductThumb src={p.img} className="w-11 h-11 rounded-xl object-cover flex-shrink-0" alt={p.name} />
                                <div className="flex-1 min-w-0">
                                  <p className="font-black text-xs text-gray-900 truncate">{p.name}</p>
                                  <p className="text-[10px] text-gray-400 truncate">{p.category}</p>
                                </div>
                                <div className="text-right flex-shrink-0">
                                  <p className="font-black text-sm text-gray-900">0</p>
                                  <span className="text-[9px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded-full font-bold">Vendido</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Geral */}
                  {editProfileTab === 'geral' && (
                    <div className="space-y-5">
                      {/* Perfil & Endereço */}
                      <div>
                        <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <Users size={12} /> Perfil & Endereço
                        </h4>
                        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                            {[
                              { label: 'Nome', field: 'full_name', ph: 'Nome completo' },
                              { label: 'País', field: 'country', ph: 'Brasil' },
                              { label: 'Cidade', field: 'city', ph: 'Ex: São Paulo' },
                            ].map(({ label, field, ph }) => (
                              <div key={field} className="p-4">
                                <label className={LABEL}>{label}</label>
                                <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                  value={(editProfileForm as any)[field]} placeholder={ph}
                                  onChange={e => setEditProfileForm(f => ({ ...f, [field]: e.target.value }))} />
                              </div>
                            ))}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 border-t border-gray-100">
                            <div className="p-4">
                              <label className={LABEL}>Estado</label>
                              <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                value={editProfileForm.state} placeholder="Ex: SP"
                                onChange={e => setEditProfileForm(f => ({ ...f, state: e.target.value }))} />
                            </div>
                            <div className="p-4">
                              <label className={LABEL}>Endereço</label>
                              <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                value={editProfileForm.address} placeholder="Rua, número, bairro"
                                onChange={e => setEditProfileForm(f => ({ ...f, address: e.target.value }))} />
                            </div>
                            <div className="p-4">
                              <label className={LABEL}>CEP</label>
                              <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                value={editProfileForm.zip} placeholder="00000-000" maxLength={9}
                                onChange={e => handleProfileZip(e.target.value)} />
                            </div>
                          </div>
                        </div>
                      </div>
                      {/* Bank Info */}
                      <div>
                        <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <Receipt size={12} /> Bank Info
                        </h4>
                        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                            {[
                              { label: 'Nome Da Empresa', field: 'business_name', ph: 'Razão social' },
                              { label: 'CNPJ / CPF', field: 'cpf_cnpj', ph: '000.000.000-00' },
                              { label: 'Chave Pix', field: 'pix_key', ph: '—' },
                            ].map(({ label, field, ph }) => (
                              <div key={field} className="p-4">
                                <label className={LABEL}>{label}</label>
                                <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                  value={(editProfileForm as any)[field]} placeholder={ph}
                                  onChange={e => setEditProfileForm(f => ({ ...f, [field]: e.target.value }))} />
                              </div>
                            ))}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-100 border-t border-gray-100">
                            {[
                              { label: 'Nome do banco', field: 'bank_name', ph: 'Ex: Itaú, Nubank' },
                              { label: 'Conta / IBAN', field: 'account_iban', ph: 'Número da conta' },
                            ].map(({ label, field, ph }) => (
                              <div key={field} className="p-4">
                                <label className={LABEL}>{label}</label>
                                <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                  value={(editProfileForm as any)[field]} placeholder={ph}
                                  onChange={e => setEditProfileForm(f => ({ ...f, [field]: e.target.value }))} />
                              </div>
                            ))}
                            <div className="p-4">
                              <label className={LABEL}>Tipo de Chave</label>
                              <select className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-1 transition-colors"
                                value={editProfileForm.pix_key_type}
                                onChange={e => setEditProfileForm(f => ({ ...f, pix_key_type: e.target.value }))}>
                                <option value="email">E-mail</option>
                                <option value="telefone">Telefone</option>
                                <option value="cpf">CPF</option>
                                <option value="aleatoria">Aleatória</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>
                      {/* Dados Básicos + Links Sociais */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3">Dados Básicos</h4>
                          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm divide-y divide-gray-50">
                            {[
                              { label: 'Nome da Banca', field: 'business_name', ph: 'Ex: Sítio Verde' },
                              { label: 'E-mail', field: 'email', ph: 'email@exemplo.com' },
                              { label: 'Telefone / WhatsApp', field: 'phone', ph: '(11) 99999-9999' },
                              { label: 'Especialidade', field: 'specialty', ph: 'Ex: Frutas Tropicais' },
                            ].map(({ label, field, ph }) => (
                              <div key={field} className="p-3">
                                <label className={LABEL}>{label}</label>
                                <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-0.5 transition-colors"
                                  value={(editProfileForm as any)[field]} placeholder={ph}
                                  onChange={e => setEditProfileForm(f => ({ ...f, [field]: e.target.value }))} />
                              </div>
                            ))}
                            <div className="p-3">
                              <label className={LABEL}>Tipo de Parceiro</label>
                              <select className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none"
                                value={editProfileForm.user_type} onChange={e => setEditProfileForm(f => ({ ...f, user_type: e.target.value }))}>
                                <option value="varejista">Varejista</option>
                                <option value="atacadista">Atacadista</option>
                                <option value="chef">Chef</option>
                              </select>
                            </div>
                            <div className="p-3">
                              <label className={LABEL}>Status</label>
                              <select className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none"
                                value={editProfileForm.status} onChange={e => setEditProfileForm(f => ({ ...f, status: e.target.value }))}>
                                <option value="pending">Pendente</option>
                                <option value="approved">Ativo</option>
                                <option value="suspended">Suspenso</option>
                                <option value="rejected">Rejeitado</option>
                              </select>
                            </div>
                          </div>
                        </div>
                        <div>
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-3">Links Sociais</h4>
                          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm divide-y divide-gray-50">
                            {[
                              { label: 'Instagram', field: 'instagram', ph: 'https://instagram.com/...' },
                              { label: 'Facebook', field: 'facebook', ph: 'https://facebook.com/...' },
                              { label: 'Twitter / X', field: 'twitter', ph: 'https://x.com/...' },
                            ].map(({ label, field, ph }) => (
                              <div key={field} className="p-3">
                                <label className={LABEL}>{label}</label>
                                <input className="w-full text-sm font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-0.5 transition-colors"
                                  value={(editProfileForm as any)[field]} placeholder={ph}
                                  onChange={e => setEditProfileForm(f => ({ ...f, [field]: e.target.value }))} />
                              </div>
                            ))}
                          </div>
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mt-4 mb-3">Imagens (URL)</h4>
                          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm divide-y divide-gray-50">
                            <div className="p-3">
                              <label className={LABEL}>URL do Avatar</label>
                              <input className="w-full text-xs font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-0.5 transition-colors"
                                value={editProfileForm.avatar_url} placeholder="https://..."
                                onChange={e => setEditProfileForm(f => ({ ...f, avatar_url: e.target.value }))} />
                            </div>
                            <div className="p-3">
                              <label className={LABEL}>URL do Banner</label>
                              <input className="w-full text-xs font-bold text-gray-900 bg-transparent outline-none border-b border-transparent focus:border-green-500 pb-0.5 transition-colors"
                                value={editProfileForm.banner_url} placeholder="https://..."
                                onChange={e => setEditProfileForm(f => ({ ...f, banner_url: e.target.value }))} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verification */}
                  {editProfileTab === 'verification' && (
                    <div className="flex flex-col items-center justify-center h-56 text-center">
                      <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center mb-4">
                        <AlertCircle size={24} className="text-purple-300" />
                      </div>
                      <p className="font-black text-gray-600">Nenhuma Informação Disponível</p>
                      <p className="text-sm text-gray-400 mt-1">As informações precisam ser atualizadas</p>
                    </div>
                  )}

                  {/* Subscription */}
                  {editProfileTab === 'subscription' && (
                    <div className="flex items-center gap-4 p-6 bg-white rounded-2xl border border-gray-100 shadow-sm">
                      <div className="w-14 h-14 bg-purple-50 rounded-2xl flex items-center justify-center flex-shrink-0">
                        <LayoutDashboard size={22} className="text-purple-400" />
                      </div>
                      <div>
                        <p className="font-black text-gray-700">No Subscription Purchased</p>
                        <p className="text-sm text-gray-400 mt-0.5">Once subscription purchased, it will appear</p>
                      </div>
                    </div>
                  )}

                  {/* Retirar */}
                  {editProfileTab === 'retirar' && (
                    <div className="space-y-4">
                      <div>
                        <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-2">Conectado</p>
                        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-sm text-blue-700 font-medium flex items-center gap-2">
                          <Info size={15} /> Não foram encontrados métodos de pagamento conectados
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Não Conectado</p>
                        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
                          <div className="flex-1 flex items-center gap-3">
                            <div>
                              <p className="font-black text-gray-800">PIX</p>
                              <p className="text-xs text-gray-400">Método de pagamento personalizado</p>
                            </div>
                            <span className="text-[9px] font-black px-3 py-1.5 bg-purple-100 text-purple-600 rounded-full uppercase tracking-widest shrink-0">CUSTOM</span>
                          </div>
                          <input type="text" className={FIELD + ' w-full sm:max-w-[200px] py-2 text-sm'}
                            placeholder="Chave PIX" value={editProfileForm.pix_key}
                            onChange={e => setEditProfileForm(f => ({ ...f, pix_key: e.target.value }))} />
                          <button className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-50 transition-all">
                            + Adicionar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Badges */}
                  {editProfileTab === 'badges' && (
                    <div className="flex flex-col items-center justify-center h-56 text-center">
                      <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center mb-4">
                        <CheckCircle2 size={24} className="text-purple-300" />
                      </div>
                      <p className="font-black text-gray-600">No Badge Acquired</p>
                      <p className="text-sm text-gray-400 mt-1">Badges will appear once acquired</p>
                    </div>
                  )}

                  {/* Produtos */}
                  {editProfileTab === 'produtos' && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Catálogo de Produtos</h3>
                        <span className="text-[10px] bg-gray-200 text-gray-600 px-3 py-1 rounded-full font-black">{products.length} produtos</span>
                      </div>
                      {products.length === 0
                        ? <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center shadow-sm">
                            <Package size={28} className="text-gray-300 mx-auto mb-3" />
                            <p className="font-black text-gray-400 text-sm">Nenhum produto cadastrado</p>
                          </div>
        : <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {products.map(p => (
                              <div key={p.id} className="bg-white rounded-2xl border border-gray-100 flex items-center gap-3 p-4 shadow-sm">
                                <ProductThumb src={p.img} className="w-12 h-12 rounded-xl object-cover flex-shrink-0" alt={p.name} />
                                <div className="flex-1 min-w-0">
                                  <p className="font-black text-sm text-gray-900 truncate">{p.name}</p>
                                  <p className="text-[10px] text-gray-400">{p.category}</p>
                                  <p className="text-sm font-black text-green-700">R$ {p.price}</p>
                                </div>
                                {p.pos_linked && <span className="text-[9px] font-black px-2 py-1 bg-green-100 text-green-700 rounded-full">PDV</span>}
                              </div>
                            ))}
                          </div>
                      }
                    </div>
                  )}

                  {/* Horários */}
                  {editProfileTab === 'horarios' && (
                    <div className="space-y-5">
                      {fairs.length === 0
                        ? <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center shadow-sm">
                            <Calendar size={28} className="text-gray-300 mx-auto mb-3" />
                            <p className="font-black text-gray-400 text-sm">Nenhuma feira vinculada</p>
                          </div>
                        : fairs.map(fair => {
                            const fairDeliveries = deliveries.filter(d => d.fair === fair.name || d.fair_id === fair.id);
                            return (
                              <div key={fair.id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 bg-green-50 border-b border-green-100 flex items-center gap-3">
                                  <div className="w-8 h-8 bg-green-700 rounded-xl flex items-center justify-center flex-shrink-0">
                                    <Store size={13} className="text-white" />
                                  </div>
                                  <div>
                                    <p className="font-black text-gray-900 text-sm">{fair.name}</p>
                                    <p className="text-[10px] text-gray-500">{fair.location} · {fair.days} · {fair.hours}</p>
                                  </div>
                                </div>
                                {fairDeliveries.length === 0
                                  ? <p className="p-5 text-xs text-gray-400 text-center">Nenhum horário de entrega cadastrado para esta feira</p>
                                  : <div className="divide-y divide-gray-50">
                                      {fairDeliveries.map(d => (
                                        <div key={d.id} className="px-5 py-4 flex items-center justify-between">
                                          <div>
                                            <p className="text-sm font-black text-gray-900">{d.method}</p>
                                            <p className="text-[10px] text-gray-500">Corte: {d.cutoff} · Janela: {d.window}</p>
                                          </div>
                                          <span className="text-[9px] font-black px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full uppercase tracking-widest">{d.method}</span>
                                        </div>
                                      ))}
                                    </div>
                                }
                              </div>
                            );
                          })
                      }
                    </div>
                  )}

                </div>
              </div>
            </div>

            {/* ── Footer actions ── */}
            <div className="flex-shrink-0 bg-white border-t border-gray-100 px-8 py-4 flex items-center justify-between">
              <p className="text-xs text-gray-400">Última atualização: {vendor.joinDate}</p>
              <div className="flex gap-3">
                <button onClick={() => setIsEditProfileOpen(false)} className={MODAL_BTN_SECONDARY}>
                  Cancelar
                </button>
                <button onClick={saveEditProfile} disabled={isSavingProfile}
                  className={MODAL_BTN_PRIMARY}>
                  {isSavingProfile ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Salvar Alterações
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: Adicionar/Editar Produto (POS-style) ── */}
      {isAddProductOpen && (
        <Modal onClose={() => { setIsAddProductOpen(false); resetNpForm(); }}>
          <ModalHead title={editingProductId ? "Editar Produto" : "Adicionar Produto"} subtitle={`Catálogo de ${vendor.name}`} onClose={() => { setIsAddProductOpen(false); resetNpForm(); }} accent="gray" />
          <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">

            {/* ── Formulário (POS-style) ── */}
            <div className="order-2 md:order-1 flex-1 md:overflow-y-auto p-6 md:p-8 bg-[#fbfaf5]">
              <div className="bg-white p-6 rounded-[24px] border border-[#efeee9] shadow-sm flex flex-col gap-4 transition-all overflow-visible">
                <div className="flex flex-wrap md:flex-nowrap items-end gap-4 relative z-50">
                  <div className="shrink-0 flex flex-col space-y-2">
                     <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Foto</label>
                     <div className="w-[46px] h-[46px] bg-[#fbfaf5] border border-[#efeee9] rounded-[16px] flex items-center justify-center overflow-hidden">
                        {npImageUrl ? (
                           <img src={npImageUrl} alt="Preview" className="w-full h-full object-cover" />
                        ) : (
                           <Package size={18} className="text-gray-300" />
                        )}
                     </div>
                  </div>

                  <div className="w-full md:flex-1 space-y-2 relative">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Nome do Produto</label>
                    <div className="relative">
                      <input 
                        type="text" 
                        value={npName}
                        onChange={(e) => setNpName(e.target.value)}
                        placeholder="Ex: Tomate Carmem"
                        className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                      />
                      {npSearching && (
                        <div className="absolute right-4 top-1/2 -translate-y-1/2">
                          <Loader2 size={16} className="animate-spin text-gray-400" />
                        </div>
                      )}
                    </div>
                    {npSuggestions.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-60 overflow-y-auto z-[60] animate-in fade-in slide-in-from-top-2">
                        {npSuggestions.map((s, i) => (
                          <div 
                            key={i} 
                            className="flex items-center gap-3 p-3 hover:bg-orange-50 cursor-pointer border-b border-gray-50 last:border-0"
                            onClick={() => { setNpName(s.title); setNpImageUrl(s.image_url || ''); setNpUnit(s.unit || 'un'); setNpSuggestions([]); }}
                          >
                            {s.image_url ? (
                              <div className="relative shrink-0">
                                <img src={s.image_url} alt={s.title} className="w-10 h-10 object-cover rounded-lg bg-gray-100 border border-gray-200" />
                                <span className="absolute -bottom-0.5 -right-0.5 text-[6px] font-black bg-black/60 text-white px-0.5 rounded leading-none">ilustrativa</span>
                              </div>
                            ) : (
                              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center text-gray-400">
                                <Package size={16}/>
                              </div>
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
                  
                  <div className="w-40 space-y-2 animate-in fade-in">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1 flex items-center justify-between gap-1">
                      Unidade Base
                      <button type="button" onClick={() => openAddUnit('base')} className="text-[#fc6c29] hover:text-[#e35a1e] normal-case font-black text-xs" title="Cadastrar nova unidade">
                        + Nova
                      </button>
                    </label>
                    <select
                      value={npUnit}
                      onChange={(e) => setNpUnit(e.target.value)}
                      className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                    >
                      {globalUnits.map(u => (
                         <option key={u.id} value={u.abbreviation}>{u.name} ({u.abbreviation})</option>
                      ))}
                      {!globalUnits.length && <option value="kg">kg</option>}
                    </select>
                  </div>

                  {!npIsVariable && (
                    <div className="w-32 space-y-2 animate-in fade-in">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Preço</label>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R$</span>
                        <input 
                          type="number" 
                          value={npPrice}
                          onChange={(e) => setNpPrice(e.target.value)}
                          placeholder="0.00"
                          className="w-full bg-[#fbfaf5] rounded-[16px] pl-10 pr-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                        />
                      </div>
                    </div>
                  )}

                  <div className="mb-0">
                    <label className={`flex items-center gap-2 cursor-pointer px-4 py-3 h-[46px] rounded-[16px] border transition-colors ${npIsVariable ? 'bg-orange-100 border-orange-300' : 'bg-orange-50 border-orange-100 hover:bg-orange-100'}`}>
                      <input 
                        type="checkbox" 
                        checked={npIsVariable}
                        onChange={(e) => {
                          setNpIsVariable(e.target.checked);
                          if (e.target.checked) setNpPrice('');
                        }}
                        className="w-4 h-4 accent-orange-500 rounded"
                      />
                      <span className="text-xs font-bold text-orange-800">Produto Variável?</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2 z-40 relative">
                  <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">URL da Foto (Opcional)</label>
                  <input type="text" placeholder="https://..." className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                    value={npImageUrl} onChange={e => setNpImageUrl(e.target.value)} />
                </div>
                
                <div className="flex flex-col sm:flex-row gap-4">
                   <div className="flex-1 space-y-2">
                     <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Estoque Inicial (Opcional)</label>
                     <input 
                       type="number" 
                       value={npStock}
                       onChange={(e) => setNpStock(e.target.value)}
                       placeholder="Ex: 10"
                       className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                     />
                   </div>
                   <div className="flex-1 space-y-2">
                     <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Alerta WhatsApp Qtd. (&lt;=)</label>
                     <input 
                       type="number" 
                       value={npThreshold}
                       onChange={(e) => setNpThreshold(e.target.value)}
                       placeholder="Ex: 2"
                       className="w-full bg-[#fbfaf5] rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none font-bold text-sm text-[#1b1c19]"
                     />
                   </div>
                </div>

                <div className="flex gap-4">
                   <label className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${npOrganic ? 'border-green-600 bg-green-50' : 'border-gray-100 bg-white hover:border-green-200'}`}>
                      <input 
                        type="checkbox" 
                        className="hidden" 
                        checked={npOrganic}
                        onChange={e => setNpOrganic(e.target.checked)}
                      />
                      <div className={`p-2 rounded-lg ${npOrganic ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                         <CheckCircle2 size={16} />
                      </div>
                      <div>
                         <p className={`text-xs font-black ${npOrganic ? 'text-green-800' : 'text-gray-900'}`}>Orgânico</p>
                         <p className="text-[9px] font-bold text-gray-400 uppercase">Certificado</p>
                      </div>
                   </label>

                   <label className={`flex-1 p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-3 ${npFresh ? 'border-orange-500 bg-orange-50' : 'border-gray-100 bg-white hover:border-orange-200'}`}>
                      <input 
                        type="checkbox" 
                        className="hidden" 
                        checked={npFresh}
                        onChange={e => setNpFresh(e.target.checked)}
                      />
                      <div className={`p-2 rounded-lg ${npFresh ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-400'}`}>
                         <Clock size={16} />
                      </div>
                      <div>
                         <p className={`text-xs font-black ${npFresh ? 'text-orange-800' : 'text-gray-900'}`}>Frescor Diário</p>
                         <p className="text-[9px] font-bold text-gray-400 uppercase">Colheita Dia</p>
                      </div>
                   </label>
                </div>

                {/* Variações Dinâmicas */}
                {npIsVariable && (
                  <div className="w-full mt-2 bg-orange-50/50 p-5 rounded-[20px] border border-orange-200 flex flex-col gap-4 animate-in slide-in-from-top-2">
                    {npName && (
                      <div className="flex items-center gap-4 bg-white p-4 rounded-[16px] border border-orange-200 shadow-sm">
                        {npImageUrl ? (
                          <div className="relative shrink-0">
                            <img src={npImageUrl} alt={npName} className="w-16 h-16 object-cover rounded-xl border border-orange-100" />
                            <span className="absolute bottom-0 left-0 right-0 text-center text-[7px] font-black bg-black/50 text-white py-0.5 rounded-b-xl leading-none">ilustrativa</span>
                          </div>
                        ) : (
                          <div className="w-16 h-16 bg-orange-50 rounded-xl flex items-center justify-center text-orange-300 shrink-0 border border-orange-100">
                            <Package size={28} />
                          </div>
                        )}
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-widest text-orange-400 mb-0.5">Produto Selecionado</p>
                          <h6 className="font-black text-[#1b1c19] text-lg leading-tight">{npName}</h6>
                          <p className="text-[10px] font-black uppercase tracking-wider text-orange-600 mt-1">Unidade típica: {npUnit}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between items-center">
                      <h6 className="font-bold text-sm text-orange-800 flex items-center gap-2">
                        <Plus size={16} /> Adicionar Variações (ex: 12 unidades = R$ 10,00)
                      </h6>
                    </div>
                    
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                        <div className="space-y-1 col-span-2 md:col-span-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1 flex items-center gap-1 h-7 leading-tight">
                            Opções de Produto <span className="normal-case font-semibold text-orange-400">(opcional)</span>
                            <span className="relative group inline-flex shrink-0">
                              <Info size={12} className="text-orange-400 cursor-help" />
                              <span className="pointer-events-none hidden group-hover:block absolute z-20 bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-gray-900 text-white text-[11px] font-medium normal-case rounded-lg p-3 shadow-xl leading-relaxed">
                                Não é obrigatório — só quantidade, unidade e preço ativam o "+ Inserir". Use este campo pra diferenciar tamanhos/embalagens do mesmo produto. Exemplos:
                                <br />• Tamanho: <strong>P, M, G</strong>
                                <br />• Peso: <strong>300g, 500g, 1kg</strong>
                                <br />• Embalagem do feirante: <strong>Cartela de ovos, Pack, Bandeja, Maço, Dúzia</strong>
                                <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
                              </span>
                            </span>
                          </label>
                          <input
                            type="text"
                            value={npVarName}
                            onChange={e => setNpVarName(e.target.value)}
                            placeholder="Ex: Grande, Pack 6 un"
                            className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1 block h-7 leading-tight">Quantidade *</label>
                          <input
                            type="number"
                            value={npVarAmount}
                            onChange={e => setNpVarAmount(e.target.value)}
                            placeholder="Ex: 12"
                            className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1 flex items-center justify-between gap-1 h-7 leading-tight">
                            Unidade de Medida *
                            <button type="button" onClick={() => openAddUnit('variation')} className="text-orange-600 hover:text-orange-800 normal-case font-black" title="Cadastrar nova unidade">
                              + Nova
                            </button>
                          </label>
                          <select
                            value={npVarUnit || npUnit}
                            onChange={e => setNpVarUnit(e.target.value)}
                            className="w-full bg-white rounded-xl px-3 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                          >
                            {globalUnits.map(u => <option key={u.id} value={u.abbreviation}>{u.abbreviation}</option>)}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black uppercase text-orange-700/70 ml-1 block h-7 leading-tight">Preço (R$) *</label>
                          <input
                            type="number"
                            value={npVarPrice}
                            onChange={e => setNpVarPrice(e.target.value)}
                            placeholder="0.00"
                            className="w-full bg-white rounded-xl px-4 py-3 border border-orange-100 outline-none font-bold text-sm shadow-sm focus:border-orange-300"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 self-end">
                        {npEditingVariationId && (
                          <button
                            onClick={cancelEditVariation}
                            className="bg-white text-gray-500 px-4 py-3 rounded-xl font-bold text-sm border border-gray-200 hover:bg-gray-50 transition-colors"
                          >
                            Cancelar
                          </button>
                        )}
                        <button
                          onClick={addVariation}
                          disabled={!npVarAmount || !npVarPrice}
                          className="bg-orange-500 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-orange-600 transition-colors shadow-md disabled:opacity-50"
                        >
                          {npEditingVariationId ? 'Salvar Alterações' : '+ Inserir'}
                        </button>
                      </div>
                    </div>
                    
                    {npVariations.length > 0 && (
                      <div className="mt-2 space-y-2">
                        {npVariations.map(v => (
                          <div key={v.tempId} className={`flex justify-between items-center bg-white px-4 py-3 rounded-xl border text-sm font-bold shadow-sm transition-colors ${npEditingVariationId === v.tempId ? 'border-orange-400 ring-2 ring-orange-100' : 'border-orange-100'}`}>
                            <span className="text-[#1b1c19]">
                              {v.name && <span className="text-orange-600 mr-2">{v.name} -</span>}
                              {v.amount} {v.unit || npUnit}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-green-700">R$ {parseFloat(v.price).toFixed(2)}</span>
                              <button onClick={() => editVariation(v)} className="text-gray-400 hover:text-blue-600 transition-colors" title="Editar variação">
                                <Edit size={16}/>
                              </button>
                              <button onClick={() => removeVariation(v.tempId)} className="text-gray-400 hover:text-red-500 transition-colors" title="Excluir variação">
                                <Trash2 size={16}/>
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


            {/* ── Lista de produtos já cadastrados — acima no mobile, coluna fixa à direita no desktop ── */}
            <div className="order-1 md:order-2 w-full md:w-96 md:flex-shrink-0 flex flex-col bg-gray-50 border-b md:border-b-0 md:border-l border-gray-100">
              <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white">
                <h4 className="font-black text-gray-700 text-sm flex items-center gap-2"><Package size={15} /> Produtos na Barraca</h4>
                <span className="text-[10px] font-black bg-green-600 text-white px-2.5 py-1 rounded-full">{products.length} itens</span>
              </div>
              <div className="max-h-56 md:max-h-none md:flex-1 overflow-y-auto p-4 space-y-3">
                {products.length === 0
                  ? <div className="flex flex-col items-center justify-center h-40 text-center text-gray-400">
                      <Package size={32} className="mb-2 text-gray-200" />
                      <p className="text-sm font-bold">Nenhum produto ainda</p>
                    </div>
                  : products.map(p => (
                      <div key={p.id} className="group flex items-center gap-3 p-3 bg-white rounded-2xl border border-gray-100 shadow-sm hover:border-blue-200 transition-colors">
                        <ProductThumb src={p.img} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" alt={p.name} />
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-xs text-gray-900 truncate">{p.name}</p>
                          <p className="text-[10px] text-gray-500">
                            {p.is_variable && p.variations && p.variations.length > 0 
                              ? `A partir de R$ ${parseFloat(p.variations[0].price).toFixed(2).replace('.', ',')}` 
                              : `R$ ${p.price} / ${p.unit}`}
                          </p>
                        </div>
                        {p.pos_linked && <span className="text-[9px] font-black px-2 py-0.5 bg-green-100 text-green-700 rounded-full">PDV</span>}
                        <button onClick={() => openEditProduct(p)} className="opacity-0 group-hover:opacity-100 p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all ml-1 shrink-0" title="Editar Produto">
                          <Edit size={14} />
                        </button>
                      </div>
                    ))
                }
              </div>
            </div>
          </div>
          <ModalFoot>
            <button onClick={() => { setIsAddProductOpen(false); resetNpForm(); }} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={saveNewProduct} disabled={!npName.trim() || isSavingNewProduct || (npIsVariable && npVariations.length === 0)}
              className={MODAL_BTN_PRIMARY}>
              {isSavingNewProduct ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Salvar Produto
            </button>
          </ModalFoot>
        </Modal>
      )}


      {/* ── MODAL: Gerenciar PDVs e Feiras ── */}
      {isLinkFairOpen && (
        <Modal onClose={() => setIsLinkFairOpen(false)}>
          <ModalHead title="Gerenciar PDVs e Feiras" subtitle={`PDVs de ${vendor.name}`} onClose={() => setIsLinkFairOpen(false)} accent="blue" />
          <ModalBody>
            <div className="space-y-6">
              {posList.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-2xl border border-gray-100">
                  <Store size={32} className="mx-auto text-gray-400 mb-3" />
                  <p className="text-gray-500 font-bold">Nenhum PDV cadastrado para este feirante.</p>
                </div>
              ) : (
                posList.map((pos) => (
                  <div key={pos.id} className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h4 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                          <Store size={20} className="text-blue-600" />
                          {pos.name}
                        </h4>
                        <p className="text-sm text-gray-500 capitalize">{pos.type}</p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold border ${POS_STATUS_STYLE[pos.status || 'pending'] || POS_STATUS_STYLE.pending}`}>
                          {POS_STATUS_LABEL[pos.status || 'pending'] || 'Pendente'}
                        </span>
                        {pos.document_status !== 'Aprovado' && (
                          <span className="text-[10px] bg-red-50 text-red-600 px-2 py-0.5 rounded-md font-medium border border-red-100 flex items-center gap-1">
                            <AlertCircle size={10} /> Docs: {pos.document_status}
                          </span>
                        )}
                      </div>
                    </div>
                    
                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                      <div className="flex justify-between items-center mb-3">
                        <h5 className="font-semibold text-sm text-gray-700 flex items-center gap-2">
                          <MapPin size={16} /> Feiras Vinculadas ({pos.fairs.length})
                        </h5>
                        <button className="text-sm font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-lg transition-colors">
                          <Plus size={14} /> Adicionar Feira
                        </button>
                      </div>
                      
                      {pos.fairs.length === 0 ? (
                        <p className="text-sm text-gray-400 italic">Nenhuma feira vinculada a este PDV ainda.</p>
                      ) : (
                        <div className="space-y-2">
                          {pos.fairs.map((fair: any) => (
                            <div key={fair.id} className="flex justify-between items-center bg-white p-3 rounded-lg border border-gray-200">
                              <div>
                                <p className="font-bold text-sm text-gray-900">{fair.name}</p>
                                <p className="text-xs text-gray-500">{fair.location} • {fair.days}</p>
                              </div>
                              <button className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                                <Trash2 size={16} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ModalBody>
          <ModalFoot>
            <button onClick={() => setIsLinkFairOpen(false)} className={`${MODAL_BTN_SECONDARY} w-full`}>Fechar</button>
          </ModalFoot>
        </Modal>
      )}

      {/* 🚀 MODAL: PosWizardModal — criação E edição 🚀 */}
      {isPosWizardOpen && vendor && (
        <PosWizardModal
          key={editingPosForWizard?.id || 'new-pos'}
          wizardFeirante={{ id: vendor.id, name: vendor.name }}
          allFairs={allFairs}
          existingProducts={editingPosForWizard ? editingPosProducts : products}
          editingPos={editingPosForWizard}
          editingPosLinkedFairIds={editingPosForWizard ? editingPosLinkedFairIds : undefined}
          onClose={() => {
            setIsPosWizardOpen(false);
            setEditingPosForWizard(null);
            setEditingPosProducts([]);
            setEditingPosLinkedFairIds([]);
          }}
          onSave={() => {
            setIsPosWizardOpen(false);
            setEditingPosForWizard(null);
            setEditingPosProducts([]);
            setEditingPosLinkedFairIds([]);
            // Refresh POS list + fairs after save
            supabase.from('mktplace_feira_pos')
              .select(`id, name, type, banner_url, bio, address, city, state, zip_code, lat, lng, status, document_status, schedule,
                mktplace_feira_pos_fairs(fair_id, mktplace_feira_fairs(id,name,city,state,operating_days))`)
              .eq('producer_id', vendorId)
              .then(({ data }) => {
                if (data) {
                  const mapped = data.map((pos: any) => ({
                    id: pos.id, name: pos.name, type: pos.type || 'barraca',
                    status: pos.status || 'inactive', document_status: pos.document_status || 'pending',
                    banner_url: pos.banner_url, schedule: pos.schedule ?? null,
                    fairs: (pos.mktplace_feira_pos_fairs || []).map((pf: any) => {
                      const f = pf.mktplace_feira_fairs || {};
                      return { id: f.id, name: f.name || '—', days: '', hours: '', location: f.city || '—' };
                    })
                  }));
                  setPosList(mapped);
                  // Rebuild fairs list from all pos fairs
                  const fairMap = new Map<string, FairEntry>();
                  mapped.forEach((p: any) => p.fairs.forEach((f: any) => {
                    if (f.id && !fairMap.has(f.id)) fairMap.set(f.id, { id: f.id, name: f.name, days: '', hours: '', location: f.location, operating_hours: null });
                  }));
                  setFairs([...fairMap.values()]);
                }
              });
          }}
          showToast={(msg, type) => {
            if (type === 'error') alert(`Erro: ${msg}`);
            // Success toasts are visible via the wizard itself
          }}
        />
      )}

      {/* ── MODAL: Editar Feira ── */}
      {editFairModal && (
        <Modal onClose={() => setEditFairModal(null)}>
          <ModalHead title={`Editar: ${editFairModal.name}`} subtitle="Horários e informações da banca" onClose={() => setEditFairModal(null)} accent="green" />
          <ModalBody>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className={LABEL}>Nome da Feira</label>
                <input type="text" className={FIELD} value={editFairModal.name} onChange={e => setEditFairModal(f => f ? { ...f, name: e.target.value } : null)} />
              </div>
              <div>
                <label className={LABEL}>Dia(s) de Operação</label>
                <input type="text" className={FIELD} value={editFairModal.days} onChange={e => setEditFairModal(f => f ? { ...f, days: e.target.value } : null)} placeholder="Ex: Sáb, Dom" />
              </div>
              <div>
                <label className={LABEL}>Horário</label>
                <input type="text" className={FIELD} value={editFairModal.hours} onChange={e => setEditFairModal(f => f ? { ...f, hours: e.target.value } : null)} placeholder="Ex: 07:00 - 14:00" />
              </div>
              <div className="md:col-span-2">
                <label className={LABEL}>Localização / Endereço</label>
                <input type="text" className={FIELD} value={editFairModal.location} onChange={e => setEditFairModal(f => f ? { ...f, location: e.target.value } : null)} />
              </div>
            </div>
          </ModalBody>
          <ModalFoot>
            <button onClick={() => setEditFairModal(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={() => { setFairs(prev => prev.map(f => f.id === editFairModal!.id ? editFairModal! : f)); setEditFairModal(null); }}
              className={MODAL_BTN_PRIMARY}>
              <Save size={18} /> Salvar Alterações
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ── MODAL: Novo Horário de Entrega ── */}
      {isAddDeliveryOpen && (
        <Modal onClose={() => setIsAddDeliveryOpen(false)}>
          <ModalHead title="Novo Horário de Entrega" subtitle="Defina corte de pedidos e janela de retirada/entrega" onClose={() => setIsAddDeliveryOpen(false)} accent="green" />
          <ModalBody>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className={LABEL}>Feira / Ponto de Venda</label>
                <select className={SELECT_FIELD} value={newDelivery.fair} onChange={e => setNewDelivery(d => ({ ...d, fair: e.target.value }))}>
                  <option value="">Selecione uma feira ou loja...</option>
                  {fairs.length > 0 && (
                    <optgroup label="Feiras">
                      {fairs.map(f => <option key={f.id} value={f.name}>{f.name}</option>)}
                    </optgroup>
                  )}
                  {posList.filter(p => p.type === 'loja_fisica').length > 0 && (
                    <optgroup label="Lojas Físicas">
                      {posList.filter(p => p.type === 'loja_fisica').map(p => (
                        <option key={p.id} value={p.name}>{p.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div>
                <label className={LABEL}>Dia de Corte (Cut-off)</label>
                <select className={SELECT_FIELD} value={newDelivery.cutoffDay} onChange={e => setNewDelivery(d => ({ ...d, cutoffDay: e.target.value }))}>
                  {['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL}>Horário do Corte</label>
                <input type="time" className={FIELD} value={newDelivery.cutoffTime} onChange={e => setNewDelivery(d => ({ ...d, cutoffTime: e.target.value }))} />
              </div>
              <div>
                <label className={LABEL}>Dia da Janela de Entrega</label>
                <select className={SELECT_FIELD} value={newDelivery.windowDay} onChange={e => setNewDelivery(d => ({ ...d, windowDay: e.target.value }))}>
                  {['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'].map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL}>Início da Janela</label>
                <input type="time" className={FIELD} value={newDelivery.windowStart} onChange={e => setNewDelivery(d => ({ ...d, windowStart: e.target.value }))} />
              </div>
              <div>
                <label className={LABEL}>Fim da Janela</label>
                <input type="time" className={FIELD} value={newDelivery.windowEnd} onChange={e => setNewDelivery(d => ({ ...d, windowEnd: e.target.value }))} />
              </div>
              <div>
                <label className={LABEL}>Intervalo (min)</label>
                <input type="number" className={FIELD} value={newDelivery.interval} onChange={e => setNewDelivery(d => ({ ...d, interval: e.target.value }))} placeholder="Ex: 30" />
              </div>
              <div className="md:col-span-1">
                <label className={LABEL}>Método de Entrega</label>
                <select className={SELECT_FIELD} value={newDelivery.method} onChange={e => setNewDelivery(d => ({ ...d, method: e.target.value }))}>
                  {['Retirada na Barraca', 'Retirada na Loja', 'Frota Própria', 'PicknGo', 'Loggi Express', 'Uber Direct', 'Motoboy Parceiro'].map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
            </div>
          </ModalBody>
          <ModalFoot>
            <button onClick={() => setIsAddDeliveryOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={addDeliveryFromForm} className={MODAL_BTN_PRIMARY}>
              <Save size={18} /> Salvar Horário
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ── MODAL: Nova Unidade de Medida (quick-add) ── */}
      {isAddUnitOpen && (
        <Modal onClose={() => setIsAddUnitOpen(false)}>
          <ModalHead title="Nova Unidade de Medida" subtitle="Fica disponível pra qualquer produto/variação a partir de agora" onClose={() => setIsAddUnitOpen(false)} accent="green" />
          <ModalBody>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={LABEL}>Nome</label>
                <input type="text" className={FIELD} value={newUnitName} onChange={e => setNewUnitName(e.target.value)} placeholder="Ex: Cartela" />
              </div>
              <div>
                <label className={LABEL}>Abreviação</label>
                <input type="text" className={FIELD} value={newUnitAbbr} onChange={e => setNewUnitAbbr(e.target.value)} placeholder="Ex: ctl" />
              </div>
            </div>
          </ModalBody>
          <ModalFoot>
            <button onClick={() => setIsAddUnitOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleQuickAddUnit} disabled={!newUnitName.trim() || !newUnitAbbr.trim() || isSavingNewUnit} className={MODAL_BTN_PRIMARY}>
              <Save size={18} /> {isSavingNewUnit ? 'Salvando...' : 'Criar Unidade'}
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ── MODAL: Editar Horário de Entrega ── */}
      {editDeliveryModal && (
        <Modal onClose={() => setEditDeliveryModal(null)}>
          <ModalHead title="Editar Horário de Entrega" subtitle={editDeliveryModal.fair} onClose={() => setEditDeliveryModal(null)} accent="green" />
          <ModalBody>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className={LABEL}>Feira / Ponto de Venda</label>
                <input type="text" className={FIELD} value={editDeliveryModal.fair} onChange={e => setEditDeliveryModal(d => d ? { ...d, fair: e.target.value } : null)} />
              </div>
              <div>
                <label className={LABEL}>Corte de Pedidos</label>
                <input type="text" className={FIELD} value={editDeliveryModal.cutoff} onChange={e => setEditDeliveryModal(d => d ? { ...d, cutoff: e.target.value } : null)} placeholder="Ex: Sexta 18:00" />
              </div>
              <div>
                <label className={LABEL}>Janela de Entrega</label>
                <input type="text" className={FIELD} value={editDeliveryModal.window} onChange={e => setEditDeliveryModal(d => d ? { ...d, window: e.target.value } : null)} placeholder="Ex: Sáb 07:00 - 10:00" />
              </div>
              <div>
                <label className={LABEL}>Intervalo (min)</label>
                <input type="number" className={FIELD} value={editDeliveryModal.interval || ''} onChange={e => setEditDeliveryModal(d => d ? { ...d, interval: e.target.value } : null)} placeholder="Ex: 30" />
              </div>
              <div className="md:col-span-1">
                <label className={LABEL}>Método de Entrega</label>
                <select className={SELECT_FIELD} value={editDeliveryModal.method} onChange={e => setEditDeliveryModal(d => d ? { ...d, method: e.target.value } : null)}>
                  {['Retirada na Barraca', 'Retirada na Loja', 'Frota Própria', 'PicknGo', 'Loggi Express', 'Uber Direct', 'Motoboy Parceiro'].map(m => <option key={m}>{m}</option>)}
                </select>
              </div>
            </div>
          </ModalBody>
          <ModalFoot>
            <button onClick={() => setEditDeliveryModal(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={saveEditDelivery} className={MODAL_BTN_PRIMARY}>
              <Save size={18} /> Salvar Alterações
            </button>
          </ModalFoot>
        </Modal>
      )}

    </div>
  );
}
