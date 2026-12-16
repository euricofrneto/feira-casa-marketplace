'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, Filter, Plus, Users, UserCheck, ChefHat, ShoppingBag,
  Truck, MoreVertical, Mail, Phone, Calendar, CheckCircle2,
  XCircle, Clock, Loader2, ArrowUpRight, Eye, Ban, RefreshCw,
  Download, Shield, X, Star, Copy, LogIn, MapPin, Tag, Info, KeyRound,
} from 'lucide-react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { fetchAllUsersAction, updateUserStatusAction, toggleSponsorAction, resetUserPasswordAction } from '@/actions/admin_users';

// ─── Types ────────────────────────────────────────────────────────────────────

interface UnifiedUser {
  id: string;
  display_id: string | null;
  full_name: string | null;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  user_kind: 'UC' | 'US' | 'UR';  // consumer | seller | recipes(chef)
  user_type: string;               // raw: b2c | feirante | chef | atacadista …
  status: string;
  created_at: string;
  last_login_at: string | null;
  terms_accepted: boolean | null;
  marketing_consent: boolean | null;
  is_sponsored?: boolean;
}

type FilterKind = 'all' | 'UC' | 'US' | 'UR';
type FilterStatus = 'all' | 'active' | 'pending' | 'suspended';

const KIND_LABEL: Record<string, { label: string; bg: string; text: string; icon: React.ElementType }> = {
  UC: { label: 'Comprador',  bg: 'bg-orange-100', text: 'text-orange-700', icon: ShoppingBag },
  US: { label: 'Feirante',   bg: 'bg-green-100',  text: 'text-green-700',  icon: UserCheck   },
  UR: { label: 'Chef/Rest.', bg: 'bg-red-100',     text: 'text-red-700',    icon: ChefHat     },
};

function resolveKind(userType: string): 'UC' | 'US' | 'UR' {
  if (userType === 'b2c' || userType === 'cliente' || userType === 'comprador') return 'UC';
  if (userType === 'chef' || userType === 'restaurante') return 'UR';
  return 'US';
}

function resolveStatus(raw: string): string {
  if (raw === 'approved' || raw === 'active' || raw === 'ativo') return 'active';
  if (raw === 'pending' || raw === 'pendente') return 'pending';
  if (raw === 'suspended' || raw === 'banned' || raw === 'suspense') return 'suspended';
  return raw || 'active';
}

function timeAgo(iso: string | null): string {
  if (!iso) return '—';
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'Agora';
  if (diff < 3600) return `${Math.floor(diff / 60)}min atrás`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h atrás`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d atrás`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' });
}

// ─── Component ────────────────────────────────────────────────────────────────

// ─── User Detail Modal ────────────────────────────────────────────────────────

function UserDetailModal({ user, onClose, onStatusChange, onToggleSponsor, onImpersonate, onResetPassword }: {
  user: UnifiedUser;
  onClose: () => void;
  onStatusChange: (user: UnifiedUser, status: string) => void;
  onToggleSponsor: (user: UnifiedUser) => void;
  onImpersonate: (user: UnifiedUser) => void;
  onResetPassword: (user: UnifiedUser) => void;
}) {
  const kindCfg = KIND_LABEL[user.user_kind];
  const KindIcon = kindCfg.icon;
  const initials = (user.full_name || user.email).slice(0, 2).toUpperCase();
  const isActive = user.status === 'active';
  const isPending = user.status === 'pending';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className="relative bg-white rounded-3xl shadow-2xl w-[90vw] max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-100 rounded-t-3xl px-8 py-5 flex items-center justify-between z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl overflow-hidden flex-shrink-0 flex items-center justify-center bg-gray-100 font-black text-base text-gray-600">
              {user.avatar_url ? <img src={user.avatar_url} alt="" className="w-full h-full object-cover" /> : initials}
            </div>
            <div>
              <p className="font-black text-gray-900 text-lg leading-tight">{user.full_name || <span className="text-gray-400 italic font-medium">Sem nome</span>}</p>
              <p className="text-sm text-gray-500">{user.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

          {/* Identificação */}
          <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Identificação</p>
            <div className="space-y-2">
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">ID Público</p>
                <p className="font-mono font-bold text-gray-800 text-sm">{user.display_id || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">UUID</p>
                <p className="font-mono text-xs text-gray-500 break-all">{user.id}</p>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Tipo de Conta</p>
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black ${kindCfg.bg} ${kindCfg.text}`}>
                  <KindIcon size={11} /> {kindCfg.label}
                </span>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">user_type (DB)</p>
                <p className="text-xs font-bold text-gray-600">{user.user_type}</p>
              </div>
            </div>
          </div>

          {/* Contato */}
          <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Contato</p>
            <div className="space-y-2">
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">E-mail</p>
                <p className="text-sm font-bold text-gray-800 break-all">{user.email}</p>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Telefone</p>
                <p className="text-sm font-bold text-gray-800">{user.phone || <span className="text-gray-400 font-medium italic">Não informado</span>}</p>
              </div>
            </div>
          </div>

          {/* Status & Datas */}
          <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Status & Datas</p>
            <div className="space-y-2">
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Status</p>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-black ${
                  isActive ? 'bg-green-50 text-green-700' : isPending ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-700'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : isPending ? 'bg-yellow-500' : 'bg-red-500'}`} />
                  {isActive ? 'Ativo' : isPending ? 'Pendente' : 'Suspenso'}
                </span>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Cadastrado em</p>
                <p className="text-sm font-bold text-gray-800">
                  {new Date(user.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider">Último login</p>
                <p className="text-sm font-bold text-gray-800">{timeAgo(user.last_login_at)}</p>
              </div>
            </div>
          </div>

          {/* Consentimentos */}
          <div className="bg-gray-50 rounded-2xl p-5 space-y-3">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Consentimentos & Flags</p>
            <div className="space-y-2">
              {[
                { label: 'Termos aceitos', value: user.terms_accepted, icon: '📋' },
                { label: 'Consentimento marketing', value: user.marketing_consent, icon: '📱' },
                { label: 'Feirante em destaque', value: user.is_sponsored, icon: '⭐' },
              ].map(item => (
                <div key={item.label} className="flex items-center justify-between">
                  <p className="text-xs text-gray-600 font-medium">{item.icon} {item.label}</p>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${item.value ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                    {item.value ? 'Sim' : 'Não'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Ações */}
          <div className="bg-gray-50 rounded-2xl p-5 space-y-3 md:col-span-2 lg:col-span-2">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Ações</p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => onImpersonate(user)}
                className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-2xl font-bold text-sm hover:bg-blue-700 transition-all shadow-sm"
              >
                <LogIn size={14} /> Simular Login
              </button>
              {user.user_kind !== 'UC' && (
                <a
                  href={`/admin/gestao/feirantes/${user.id}`}
                  className="flex items-center gap-2 px-4 py-2.5 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all shadow-sm"
                >
                  <Eye size={14} /> Ver Perfil Completo
                </a>
              )}
              {isActive ? (
                <button
                  onClick={() => { onStatusChange(user, 'suspended'); onClose(); }}
                  className="flex items-center gap-2 px-4 py-2.5 bg-red-100 text-red-700 rounded-2xl font-bold text-sm hover:bg-red-200 transition-all"
                >
                  <Ban size={14} /> Suspender
                </button>
              ) : (
                <button
                  onClick={() => { onStatusChange(user, 'active'); onClose(); }}
                  className="flex items-center gap-2 px-4 py-2.5 bg-green-100 text-green-700 rounded-2xl font-bold text-sm hover:bg-green-200 transition-all"
                >
                  <CheckCircle2 size={14} /> Ativar
                </button>
              )}
              {user.user_kind !== 'UC' && (
                <button
                  onClick={() => onToggleSponsor(user)}
                  className="flex items-center gap-2 px-4 py-2.5 bg-orange-100 text-orange-700 rounded-2xl font-bold text-sm hover:bg-orange-200 transition-all"
                >
                  <Star size={14} /> {user.is_sponsored ? 'Remover Destaque' : 'Destacar Feirante'}
                </button>
              )}
              <button
                onClick={() => navigator.clipboard.writeText(user.id)}
                className="flex items-center gap-2 px-4 py-2.5 bg-gray-200 text-gray-700 rounded-2xl font-bold text-sm hover:bg-gray-300 transition-all"
              >
                <Copy size={14} /> Copiar UUID
              </button>
              <button
                onClick={() => { onResetPassword(user); onClose(); }}
                className="flex items-center gap-2 px-4 py-2.5 bg-purple-100 text-purple-700 rounded-2xl font-bold text-sm hover:bg-purple-200 transition-all"
              >
                <KeyRound size={14} /> Enviar Link de Senha
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AdminUsuariosPage() {
  const [users, setUsers] = useState<UnifiedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterKind, setFilterKind] = useState<FilterKind>('all');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const [selectedUser, setSelectedUser] = useState<UnifiedUser | null>(null);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const [toast, setToast] = useState<{ msg: string; type?: 'ok' | 'err' } | null>(null);
  const [resetPasswordResult, setResetPasswordResult] = useState<{ email: string; tempPassword: string | null; emailSent?: boolean; emailError?: string; recoveryLink?: string } | null>(null);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => { setToast({ msg, type }); setTimeout(() => setToast(null), 3500); };

  const openActionMenu = (e: React.MouseEvent<HTMLButtonElement>, userId: string) => {
    if (actionMenuId === userId) {
      setActionMenuId(null);
      setMenuPosition(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      const MENU_HEIGHT = 220;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < MENU_HEIGHT) {
        setMenuPosition({ bottom: window.innerHeight - rect.top + 4, right: window.innerWidth - rect.right });
      } else {
        setMenuPosition({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
      }
      setActionMenuId(userId);
    }
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      // Server action bypasses RLS (service role key only available server-side)
      let res = await fetchAllUsersAction();
      if (!res.success) {
        await supabase.auth.getSession();
        res = await fetchAllUsersAction();
      }
      if (!res.success) console.warn('[admin/usuarios] fetch error:', res.errors);
      if (res.errors?.b2c) console.warn('[admin/usuarios] b2c error:', res.errors.b2c);
      if (res.errors?.partners) console.warn('[admin/usuarios] partners error:', res.errors.partners);

      const b2c = res.b2c;
      const partners = (res.partners || []).filter((p: any) => !p.is_hidden);

      const rawMerged: UnifiedUser[] = [
        ...(partners || []).map((p: any) => ({
          id: p.id,
          display_id: p.display_id || null,
          full_name: p.business_name || p.full_name || null,
          email: p.email || '—',
          phone: p.phone || null,
          avatar_url: p.avatar_url || null,
          user_kind: resolveKind(p.user_type || ''),
          user_type: p.user_type || 'feirante',
          status: resolveStatus(p.status || 'active'),
          created_at: p.created_at,
          last_login_at: p.last_login_at || null,
          terms_accepted: p.terms_accepted ?? null,
          marketing_consent: p.marketing_consent ?? null,
          is_sponsored: p.is_sponsored || false,
        })),
        ...(b2c || []).map((u: any) => ({
          id: u.id,
          display_id: u.display_id || null,
          full_name: u.full_name || null,
          email: u.email || '—',
          phone: u.phone || null,
          avatar_url: u.avatar_url || null,
          user_kind: 'UC' as const,
          user_type: u.user_type || 'b2c',
          status: resolveStatus('active'),
          created_at: u.created_at,
          last_login_at: u.last_login_at || null,
          terms_accepted: u.terms_accepted ?? null,
          marketing_consent: u.marketing_consent ?? null,
          is_sponsored: false,
        })),
      ];

      // Deduplicar por id, e-mail normalizado e telefone normalizado
      const seenIds = new Set<string>();
      const seenEmails = new Set<string>();
      const seenPhones = new Set<string>();
      const merged: UnifiedUser[] = [];

      for (const u of rawMerged) {
        if (seenIds.has(u.id)) continue;
        const emailNorm = u.email && u.email !== '—' ? u.email.trim().toLowerCase() : '';
        const phoneNorm = u.phone ? u.phone.replace(/\D/g, '') : '';
        if (emailNorm && seenEmails.has(emailNorm)) continue;
        if (phoneNorm && phoneNorm.length >= 8 && seenPhones.has(phoneNorm)) continue;
        seenIds.add(u.id);
        if (emailNorm) seenEmails.add(emailNorm);
        if (phoneNorm && phoneNorm.length >= 8) seenPhones.add(phoneNorm);
        merged.push(u);
      }

      merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setUsers(merged);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleStatusChange = async (user: UnifiedUser, newStatus: string) => {
    const res = await updateUserStatusAction(user.id, user.user_kind, newStatus);
    if (!res.success) {
      showToast(res.error || 'Erro ao alterar status.', 'err');
      return;
    }
    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, status: resolveStatus(newStatus) } : u));
    setActionMenuId(null);
    showToast(`Usuário ${newStatus === 'active' ? 'ativado' : 'suspenso'} com sucesso.`);
  };

  const handleToggleSponsor = async (user: UnifiedUser) => {
    const newState = !user.is_sponsored;
    const res = await toggleSponsorAction(user.id, user.user_kind, newState);
    if (res.success) {
      setUsers(prev => prev.map(u => u.id === user.id ? { ...u, is_sponsored: newState } : u));
      setActionMenuId(null);
      showToast(`Usuário ${newState ? 'destacado' : 'removido dos destaques'}.`);
    } else {
      showToast('Erro ao alterar destaque.', 'err');
    }
  };

  const handleImpersonate = (user: UnifiedUser) => {
    localStorage.setItem('admin_real_id', localStorage.getItem('user_id') || '');
    localStorage.setItem('admin_real_name', localStorage.getItem('user_name') || '');
    localStorage.setItem('admin_real_role', 'admin');
    localStorage.setItem('user_id', user.id);
    localStorage.setItem('user_name', user.full_name || user.email);
    localStorage.setItem('user_role', user.user_kind === 'UC' ? 'cliente' : 'feirante');
    localStorage.setItem('is_impersonating', 'true');
    document.cookie = `feira_role=${user.user_kind === 'UC' ? 'usuario' : 'feirante'}; path=/; max-age=86400`;
    window.location.href = user.user_kind === 'UC' ? '/account' : '/portal/feirante';
  };

  const handleResetPassword = async (user: UnifiedUser) => {
    showToast('Gerando nova senha temporária...');
    const res = await resetUserPasswordAction(user.id, user.email, user.full_name, user.user_kind);
    if (res.success) {
      setResetPasswordResult({ email: user.email, tempPassword: res.tempPassword ?? null, emailSent: res.emailSent, emailError: res.emailError, recoveryLink: (res as any).recoveryLink });
    } else {
      showToast(res.error || 'Erro ao redefinir senha.', 'err');
    }
    setActionMenuId(null);
  };

  // Filtered + paginated
  const filtered = users.filter(u => {
    const matchKind = filterKind === 'all' || u.user_kind === filterKind;
    const matchStatus = filterStatus === 'all' || u.status === filterStatus;
    const q = search.toLowerCase();
    const matchSearch = !q || (u.full_name || '').toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.display_id || '').toLowerCase().includes(q) || (u.phone || '').includes(q);
    return matchKind && matchStatus && matchSearch;
  });

  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  const stats = {
    total: users.length,
    consumers: users.filter(u => u.user_kind === 'UC').length,
    sellers: users.filter(u => u.user_kind === 'US').length,
    chefs: users.filter(u => u.user_kind === 'UR').length,
    pending: users.filter(u => u.status === 'pending').length,
    withConsent: users.filter(u => u.marketing_consent).length,
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-20">

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[30px] lg:text-[36px] font-black text-gray-900 leading-tight">Gestão de Usuários</h1>
          <p className="text-gray-500 font-medium mt-1">Diretório unificado de compradores, feirantes e chefs.</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={loadUsers} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 rounded-2xl text-gray-600 font-bold text-sm hover:border-green-400 transition-all">
            <RefreshCw size={15} /> Atualizar
          </button>
          <Link href="/admin/usuarios/implementacao"
            className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-2xl font-bold text-sm hover:bg-green-800 transition-all shadow-lg shadow-green-900/20">
            <Plus size={15} /> Novo Usuário
          </Link>
        </div>
      </div>

      {/* Stats cards */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 animate-pulse">
              <div className="w-9 h-9 bg-gray-100 rounded-xl mb-3" />
              <div className="h-2.5 bg-gray-100 rounded w-16 mb-2" />
              <div className="h-7 bg-gray-100 rounded w-10" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total', value: stats.total,      icon: Users,     bg: 'bg-gray-50',    text: 'text-gray-700' },
            { label: 'Compradores',value: stats.consumers, icon: ShoppingBag, bg: 'bg-orange-50', text: 'text-orange-700' },
            { label: 'Feirantes',  value: stats.sellers,   icon: UserCheck,   bg: 'bg-green-50',  text: 'text-green-700' },
            { label: 'Chefs/Rest.',value: stats.chefs,     icon: ChefHat,     bg: 'bg-red-50',    text: 'text-red-700' },
            { label: 'Pendentes',  value: stats.pending,   icon: Clock,       bg: 'bg-yellow-50', text: 'text-yellow-700' },
            { label: 'Com Consent.',value: stats.withConsent, icon: Shield,   bg: 'bg-blue-50',   text: 'text-blue-700' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <div className={`w-9 h-9 ${s.bg} ${s.text} rounded-xl flex items-center justify-center mb-3`}>
                <s.icon size={18} />
              </div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5">{s.label}</p>
              <p className={`text-2xl font-black ${s.text}`}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1 relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Buscar por nome, e-mail, ID (UC/US/UR)..."
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl outline-none text-sm font-medium focus:border-green-600/30 transition-colors"
            />
          </div>
          {/* Kind filter */}
          <div className="flex gap-2 flex-wrap">
            {(['all', 'UC', 'US', 'UR'] as FilterKind[]).map(k => (
              <button key={k}
                onClick={() => { setFilterKind(k); setPage(1); }}
                className={`px-4 py-2.5 rounded-2xl font-bold text-sm transition-all ${filterKind === k ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                {k === 'all' ? 'Todos' : k === 'UC' ? 'Compradores' : k === 'US' ? 'Feirantes' : 'Chefs'}
              </button>
            ))}
          </div>
          {/* Status filter */}
          <select
            value={filterStatus}
            onChange={e => { setFilterStatus(e.target.value as FilterStatus); setPage(1); }}
            className="px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none text-sm font-bold text-gray-700 cursor-pointer"
          >
            <option value="all">Todos os status</option>
            <option value="active">Ativos</option>
            <option value="pending">Pendentes</option>
            <option value="suspended">Suspensos</option>
          </select>
        </div>
        <p className="text-xs text-gray-400 font-medium mt-3">
          Mostrando {paginated.length} de {filtered.length} usuários{search ? ` para "${search}"` : ''}
        </p>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader2 size={32} className="animate-spin text-green-700" />
          </div>
        ) : paginated.length === 0 ? (
          <div className="flex flex-col items-center py-20 text-gray-400">
            <Users size={40} className="mb-3 opacity-40" />
            <p className="font-bold">Nenhum usuário encontrado.</p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet (a tabela não reflow, só corta colunas
              fora da tela; abaixo de md mostra cada usuário como card). */}
          <div className="md:hidden divide-y divide-gray-50">
            {paginated.map(user => {
              const kindCfg = KIND_LABEL[user.user_kind];
              const KindIcon = kindCfg.icon;
              const initials = (user.full_name || user.email).slice(0, 2).toUpperCase();
              const isActive = user.status === 'active';
              const isPending = user.status === 'pending';
              return (
                <div key={`card-${user.user_kind}-${user.id}`} className="p-4 space-y-3 cursor-pointer hover:bg-gray-50/80 transition-colors" onClick={() => setSelectedUser(user)}>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center bg-gray-100 font-black text-sm text-gray-600">
                      {user.avatar_url ? <img src={user.avatar_url} alt="" className="w-full h-full object-cover" /> : initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-gray-900 leading-tight truncate">
                        {user.full_name || <span className="text-gray-400 italic">Sem nome</span>}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{user.email}</p>
                      <p className="text-[11px] text-gray-400 font-mono mt-0.5">{user.display_id || '—'}</p>
                    </div>
                    <div className="shrink-0" onClick={e => e.stopPropagation()}>
                      <button onClick={(e) => openActionMenu(e, user.id)}
                        className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
                        <MoreVertical size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black ${kindCfg.bg} ${kindCfg.text}`}>
                      <KindIcon size={10} /> {kindCfg.label}
                    </span>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black ${
                      isActive ? 'bg-green-50 text-green-700' : isPending ? 'bg-yellow-50 text-yellow-700' : 'bg-red-50 text-red-700'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : isPending ? 'bg-yellow-500' : 'bg-red-500'}`} />
                      {isActive ? 'Ativo' : isPending ? 'Pendente' : 'Suspenso'}
                    </span>
                    {user.phone && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <Phone size={11} className="text-gray-400" /> {user.phone}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-gray-400">
                    Cadastrado em {new Date(user.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' })}
                    {' · '}Último login: {timeAgo(user.last_login_at)}
                  </p>

                  {user.user_kind !== 'UC' && (
                    <Link
                      href={`/admin/gestao/feirantes/${user.id}`}
                      className="mt-1 flex items-center justify-center gap-2 py-3 bg-gray-900 text-white rounded-2xl font-black text-xs hover:bg-black transition-all"
                    >
                      Gerenciar Perfil <ArrowUpRight size={14} />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  {['Usuário', 'ID / Tipo', 'Contato', 'Status', 'Cadastrado', 'Aceites', 'Ações'].map(h => (
                    <th key={h} className="px-5 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {paginated.map(user => {
                  const kindCfg = KIND_LABEL[user.user_kind];
                  const KindIcon = kindCfg.icon;
                  const initials = (user.full_name || user.email).slice(0, 2).toUpperCase();
                  const isActive = user.status === 'active';
                  const isPending = user.status === 'pending';

                  return (
                    <tr key={`${user.user_kind}-${user.id}`} className="hover:bg-gray-50/50 transition-colors group cursor-pointer" onClick={() => setSelectedUser(user)}>
                      {/* User */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center bg-gray-100 font-black text-sm text-gray-600">
                            {user.avatar_url
                              ? <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                              : initials}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-gray-900 leading-tight">
                              {user.full_name || <span className="text-gray-400 italic">Sem nome</span>}
                            </p>
                            <p className="text-xs text-gray-500 truncate max-w-[180px]">{user.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* ID / Type */}
                      <td className="px-5 py-4">
                        <p className="text-xs font-black text-gray-500 font-mono mb-1">{user.display_id || '—'}</p>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black ${kindCfg.bg} ${kindCfg.text}`}>
                          <KindIcon size={10} /> {kindCfg.label}
                        </span>
                      </td>

                      {/* Contact */}
                      <td className="px-5 py-4">
                        <div className="space-y-0.5">
                          {user.phone && (
                            <p className="text-xs text-gray-600 flex items-center gap-1.5">
                              <Phone size={11} className="text-gray-400" /> {user.phone}
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black ${
                          isActive ? 'bg-green-50 text-green-700'
                          : isPending ? 'bg-yellow-50 text-yellow-700'
                          : 'bg-red-50 text-red-700'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-green-500' : isPending ? 'bg-yellow-500' : 'bg-red-500'}`} />
                          {isActive ? 'Ativo' : isPending ? 'Pendente' : 'Suspenso'}
                        </span>
                      </td>

                      {/* Created */}
                      <td className="px-5 py-4">
                        <p className="text-xs text-gray-600 font-medium">
                          {new Date(user.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: '2-digit' })}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Último login: {timeAgo(user.last_login_at)}
                        </p>
                      </td>

                      {/* Aceites */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span title="Termos aceitos" className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] ${user.terms_accepted ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>
                            {user.terms_accepted ? '✓' : '—'}
                          </span>
                          <span title="Consentimento marketing" className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] ${user.marketing_consent ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-400'}`}>
                            {user.marketing_consent ? '📱' : '—'}
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1">
                          {user.user_kind !== 'UC' && (
                            <Link href={`/admin/gestao/feirantes/${user.id}`}
                              className="p-1.5 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-lg transition-colors" title="Ver perfil">
                              <Eye size={15} />
                            </Link>
                          )}
                          <button onClick={() => handleImpersonate(user)}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Simular login">
                            <ArrowUpRight size={15} />
                          </button>
                          <div>
                            <button onClick={(e) => openActionMenu(e, user.id)}
                              className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
                              <MoreVertical size={15} />
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-50">
            <p className="text-xs text-gray-500 font-medium">
              Página {page} de {totalPages} · {filtered.length} registros
            </p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-600 hover:border-green-400 disabled:opacity-40 transition-all">
                ← Anterior
              </button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-600 hover:border-green-400 disabled:opacity-40 transition-all">
                Próxima →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <UserDetailModal
          user={selectedUser}
          onClose={() => setSelectedUser(null)}
          onStatusChange={handleStatusChange}
          onToggleSponsor={handleToggleSponsor}
          onImpersonate={handleImpersonate}
          onResetPassword={handleResetPassword}
        />
      )}

      {/* Modal de senha temporária após reset */}
      {resetPasswordResult && createPortal(
        <div
          onClick={() => setResetPasswordResult(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ background: '#fff', borderRadius: '20px', boxShadow: '0 20px 60px rgba(0,0,0,0.25)', width: '100%', maxWidth: '420px' }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '24px 24px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ padding: '10px', background: '#f0fdf4', borderRadius: '12px' }}>
                  <KeyRound size={20} style={{ color: '#15803d' }} />
                </div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#111' }}>{resetPasswordResult.tempPassword ? 'Nova Senha Temporária' : 'Link de Recuperação Enviado'}</h3>
              </div>
              <button onClick={() => setResetPasswordResult(null)} style={{ padding: '6px', background: 'none', border: 'none', cursor: 'pointer', borderRadius: '8px', color: '#9ca3af' }}>
                <X size={16} />
              </button>
            </div>
            {/* Body */}
            <div style={{ padding: '0 24px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {resetPasswordResult.emailSent === false ? (
                <div style={{ background: '#fff7ed', borderRadius: '12px', padding: '14px', fontSize: '14px', color: '#9a3412' }}>
                  <p style={{ margin: '0 0 6px', fontWeight: 700 }}>Senha gerada — e-mail não enviado.</p>
                  <p style={{ margin: 0 }}>Repasse a senha abaixo para <strong style={{ wordBreak: 'break-all' }}>{resetPasswordResult.email}</strong> por um canal seguro.</p>
                  {resetPasswordResult.emailError && (
                    <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#c2410c', borderTop: '1px solid #fed7aa', paddingTop: '8px' }}>Motivo: {resetPasswordResult.emailError}</p>
                  )}
                </div>
              ) : (
                <div style={{ background: '#f0fdf4', borderRadius: '12px', padding: '14px', fontSize: '14px', color: '#166534' }}>
                  <p style={{ margin: '0 0 4px' }}>E-mail enviado para <strong style={{ wordBreak: 'break-all' }}>{resetPasswordResult.email}</strong>.</p>
                  <p style={{ margin: 0, fontSize: '12px', color: '#15803d' }}>A senha anterior deixou de funcionar. O usuário deverá trocá-la no próximo login.</p>
                </div>
              )}
              {resetPasswordResult.tempPassword ? (
                <div>
                  <p style={{ margin: '0 0 6px', fontSize: '11px', color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Senha Temporária</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '12px 16px' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: '18px', fontWeight: 900, color: '#111', letterSpacing: '0.15em', flex: 1, userSelect: 'all' }}>{resetPasswordResult.tempPassword}</span>
                    <button
                      onClick={() => { navigator.clipboard.writeText(resetPasswordResult!.tempPassword!); showToast('Senha copiada!'); }}
                      style={{ padding: '6px', background: 'none', border: 'none', cursor: 'pointer', borderRadius: '8px', color: '#6b7280' }}
                      title="Copiar"
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ background: '#f0fdf4', borderRadius: '12px', padding: '16px', fontSize: '14px', color: '#166534' }}>
                  <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: '15px' }}>✓ Link de recuperação enviado</p>
                  <p style={{ margin: 0, lineHeight: 1.5 }}>Um e-mail foi enviado para <strong style={{ wordBreak: 'break-all' }}>{resetPasswordResult.email}</strong> com o link para definir uma nova senha. O link expira em 1 hora.</p>
                </div>
              )}
              <button
                onClick={() => setResetPasswordResult(null)}
                style={{ width: '100%', padding: '12px', background: '#15803d', color: '#fff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Concluir
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl text-sm font-bold text-white animate-in fade-in slide-in-from-bottom-5 duration-300 ${toast.type === 'err' ? 'bg-red-600' : 'bg-green-700'}`}>
          <CheckCircle2 size={18} /> {toast.msg}
        </div>
      )}

      {/* Single action menu portal — rendered once for the active user */}
      {(() => {
        const au = actionMenuId ? users.find(u => u.id === actionMenuId) ?? null : null;
        if (!au || !menuPosition) return null;
        const auActive = au.status === 'active';
        return createPortal(
          <div
            style={{ top: menuPosition.top, bottom: menuPosition.bottom, right: menuPosition.right }}
            className="fixed w-44 bg-white rounded-2xl shadow-xl border border-gray-100 z-[200] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {au.user_kind !== 'UC' && (
              <Link href={`/admin/gestao/feirantes/${au.id}`}
                className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors">
                <Eye size={14} /> Ver perfil
              </Link>
            )}
            <button onClick={() => handleImpersonate(au)}
              className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-blue-600 hover:bg-blue-50 transition-colors">
              <ArrowUpRight size={14} /> Simular login
            </button>
            {auActive ? (
              <button onClick={() => handleStatusChange(au, 'suspended')}
                className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-50 transition-colors">
                <Ban size={14} /> Suspender
              </button>
            ) : (
              <button onClick={() => handleStatusChange(au, 'active')}
                className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-green-700 hover:bg-green-50 transition-colors">
                <CheckCircle2 size={14} /> Ativar
              </button>
            )}
            {au.user_kind !== 'UC' && (
              <button onClick={() => handleToggleSponsor(au)}
                className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-orange-600 hover:bg-orange-50 transition-colors">
                {au.is_sponsored ? <XCircle size={14} /> : <span style={{ fontSize: '14px' }}>⭐</span>}
                {au.is_sponsored ? 'Remover Destaque' : 'Destacar Feirante'}
              </button>
            )}
            <button onClick={() => handleResetPassword(au)}
              className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-purple-600 hover:bg-purple-50 transition-colors">
              <KeyRound size={14} /> Enviar Link de Senha
            </button>
            <button onClick={() => { navigator.clipboard.writeText(au.id); setActionMenuId(null); showToast('ID copiado!'); }}
              className="w-full flex items-center gap-2 px-4 py-3 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors">
              <Shield size={14} /> Copiar ID
            </button>
          </div>,
          document.body
        );
      })()}

      {/* Close action menu on outside click */}
      {actionMenuId && (
        <div className="fixed inset-0 z-[199]" onClick={() => { setActionMenuId(null); setMenuPosition(null); }} />
      )}
    </div>
  );
}
