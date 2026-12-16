'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell, Search, HelpCircle, Home, LogOut, Menu, X,
  Mail, MailOpen, Archive, Trash2, CheckCheck,
  Info, CheckCircle, AlertTriangle, AlertCircle,
  RefreshCw, Loader2, Inbox,
} from 'lucide-react';
import Link from 'next/link';
import { supabase, getTableName } from '@/lib/supabase';
import { loginUrlForPath } from '@/lib/loginRoute';

interface PortalTopbarProps {
  setSidebarOpen: (open: boolean) => void;
  centerContent?: React.ReactNode;
  rightActions?: React.ReactNode;
  hideSearch?: boolean;
}

interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  archived?: boolean;
  created_at: string;
}

type Tab = 'all' | 'unread' | 'archived';

const TYPE_CONFIG = {
  info:    { icon: Info,          bg: 'bg-blue-50',   text: 'text-blue-600',   dot: 'bg-blue-500'   },
  success: { icon: CheckCircle,   bg: 'bg-green-50',  text: 'text-green-600',  dot: 'bg-green-500'  },
  warning: { icon: AlertTriangle, bg: 'bg-amber-50',  text: 'text-amber-600',  dot: 'bg-amber-500'  },
  error:   { icon: AlertCircle,   bg: 'bg-red-50',    text: 'text-red-600',    dot: 'bg-red-500'    },
};

function timeAgo(date: string): string {
  const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (diff < 60) return 'Agora';
  if (diff < 3600) return `Há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `Há ${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `Há ${Math.floor(diff / 86400)} dias`;
  return new Date(date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export default function PortalTopbar({ setSidebarOpen, centerContent, rightActions, hideSearch }: PortalTopbarProps) {
  const [userName, setUserName] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showFAQ, setShowFAQ] = useState(false);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const faqRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);

  // Load notifications from DB
  const loadNotifications = useCallback(async (uid: string) => {
    if (!uid) return;
    setNotifLoading(true);
    try {
      const { data, error } = await supabase
        .from(getTableName('notifications'))
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(100);

      // Sem fallback pra dado fake aqui: se a leitura falhar (RLS, coluna
      // faltando etc.) é melhor mostrar a caixa vazia de verdade do que
      // esconder o erro atrás de notificações inventadas pra sempre.
      if (error) throw error;
      setNotifications((data ?? []) as Notification[]);
    } catch {
      setNotifications([]);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    const uid = localStorage.getItem('user_id') || '';
    setUserName(localStorage.getItem('user_name') || '');
    
    if (uid) {
      loadNotifications(uid);

      const channel = supabase.channel('portal_notifications')
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: getTableName('notifications'), filter: `user_id=eq.${uid}` },
          (payload) => {
            const newNotif = payload.new as Notification;
            setNotifications(prev => [newNotif, ...prev]);
            
            // Native browser notification if permitted
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(newNotif.title, { body: newNotif.message });
            }
          }
        )
        .subscribe();
        
      return () => {
        supabase.removeChannel(channel);
      }
    }
  }, [loadNotifications]);

  const initials = userName
    ? userName.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
    : '?';

  const handleLogout = async () => {
    // Destino pela área atual (URL), antes de limpar o localStorage.
    const redirectUrl = loginUrlForPath(window.location.pathname);
    await supabase.auth.signOut();
    localStorage.clear();
    document.cookie = 'feira_role=; path=/; max-age=0';
    sessionStorage.setItem('has_logged_out', 'true');
    window.location.href = redirectUrl;
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (faqRef.current && !faqRef.current.contains(event.target as Node)) setShowFAQ(false);
      const insideDesktopSearch = searchRef.current?.contains(event.target as Node);
      const insideMobileSearch = mobileSearchRef.current?.contains(event.target as Node);
      if (!insideDesktopSearch && !insideMobileSearch) setIsSearchExpanded(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const openModal = () => {
    // Already loaded on mount/realtime, but fetch again just in case
    loadNotifications(localStorage.getItem('user_id') || '');
    setShowNotifications(true);
    setShowFAQ(false);
    setSelectedIds(new Set());
  };

  // Actions
  const markRead = async (id: string, read: boolean) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read } : n));
    await supabase.from(getTableName('notifications')).update({ read }).eq('id', id);
  };

  const archiveOne = async (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, archived: true, read: true } : n));
    await supabase.from(getTableName('notifications')).update({ archived: true, read: true }).eq('id', id);
  };

  const deleteOne = async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    await supabase.from(getTableName('notifications')).delete().eq('id', id);
  };

  const markAllRead = async () => {
    const unread = displayed.filter(n => !n.read).map(n => n.id);
    if (!unread.length) return;
    setNotifications(prev => prev.map(n => unread.includes(n.id) ? { ...n, read: true } : n));
    await supabase.from(getTableName('notifications')).update({ read: true }).in('id', unread);
  };

  const deleteSelected = async () => {
    const ids = [...selectedIds];
    setNotifications(prev => prev.filter(n => !ids.includes(n.id)));
    setSelectedIds(new Set());
    if (ids.length) await supabase.from(getTableName('notifications')).delete().in('id', ids);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === displayed.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayed.map(n => n.id)));
    }
  };

  // Filtered list
  const displayed = notifications.filter(n => {
    if (activeTab === 'unread') return !n.read && !n.archived;
    if (activeTab === 'archived') return !!n.archived;
    return !n.archived;
  });

  const unreadCount = notifications.filter(n => !n.read && !n.archived).length;
  const tabCounts = {
    all: notifications.filter(n => !n.archived).length,
    unread: notifications.filter(n => !n.read && !n.archived).length,
    archived: notifications.filter(n => !!n.archived).length,
  };

  return (
    <>
      <header className="h-16 md:h-20 bg-white border-b border-[#efeee9] flex items-center justify-between px-4 md:px-10 sticky top-0 z-10 transition-all">
        {/* Hamburger — mobile only */}
        <button
          onClick={() => setSidebarOpen(true)}
          className="md:hidden p-2 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors mr-3 shrink-0"
          aria-label="Abrir menu"
        >
          <Menu size={20} />
        </button>

        {/* Search — largura fixa some em telas pequenas (cabe só a partir de sm:) para não estourar o header no mobile */}
        {!hideSearch && (
          <div className="hidden sm:flex items-center ml-4 md:ml-8 min-w-0" ref={searchRef}>
            <div className="relative w-[160px] sm:w-[200px] md:w-[250px] transition-all duration-300">
              <Search size={18} className={`absolute left-4 top-1/2 -translate-y-1/2 transition-colors ${isSearchExpanded ? 'text-[#fc6c29]' : 'text-[#707a6f]'}`} />
              <input
                type="text"
                placeholder="Buscar no portal..."
                className="w-full py-2.5 pl-11 pr-4 bg-[#fbfaf5] border border-[#efeee9] rounded-[20px] outline-none font-bold text-[13px] shadow-sm focus:border-[#fc6c29] focus:bg-white focus:ring-2 focus:ring-[#fc6c29]/10 transition-all text-[#1b1c19] placeholder:text-[#a0a8a0]"
                onFocus={() => setIsSearchExpanded(true)}
                onBlur={() => setIsSearchExpanded(false)}
              />
            </div>
          </div>
        )}

        {/* Search — ícone que abre uma busca inline no mobile, sem estourar o header */}
        {!hideSearch && (
          <button
            onClick={() => setIsSearchExpanded(v => !v)}
            className="sm:hidden p-2 rounded-xl text-[#707a6f] hover:bg-orange-50/50 hover:text-[#fc6c29] transition-colors shrink-0"
            aria-label="Buscar"
          >
            <Search size={20} />
          </button>
        )}

        {centerContent}

        {/* Right side */}
        <div className="flex items-center gap-5 ml-auto">
          <Link href="/" title="Voltar para a Home" className="text-[#707a6f] hover:text-[#fc6c29] transition-colors hidden sm:block">
            <Home size={20} />
          </Link>

          {/* Notifications bell */}
          <button
            onClick={openModal}
            className={`transition-colors relative p-2 rounded-full ${showNotifications ? 'bg-orange-50 text-[#fc6c29]' : 'text-[#707a6f] hover:text-[#fc6c29] hover:bg-orange-50/50'}`}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 bg-[#fc6c29] rounded-full border border-white flex items-center justify-center text-[9px] font-black text-white px-0.5">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* FAQ */}
          <div className="relative" ref={faqRef}>
            <button
              onClick={() => { setShowFAQ(!showFAQ); setShowNotifications(false); }}
              className={`transition-colors p-2 rounded-full ${showFAQ ? 'bg-blue-50 text-blue-600' : 'text-[#707a6f] hover:text-blue-600 hover:bg-blue-50/50'}`}
            >
              <HelpCircle size={20} />
            </button>
            {showFAQ && (
              <div className="absolute top-full right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in slide-in-from-top-2 duration-200">
                <div className="p-4 border-b border-gray-100 bg-blue-50 flex justify-between items-center">
                  <h4 className="font-bold text-blue-900">Ajuda Rápida</h4>
                  <button onClick={() => setShowFAQ(false)} className="text-blue-400 hover:text-blue-600"><X size={16} /></button>
                </div>
                <div className="p-2">
                  <a href="/portal/feirante/ajuda" className="block p-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 rounded-xl transition-colors">Como gerenciar produtos?</a>
                  <a href="/portal/feirante/ajuda" className="block p-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 rounded-xl transition-colors">Como confirmar um pedido?</a>
                  <a href="/portal/feirante/ajuda" className="block p-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-blue-600 rounded-xl transition-colors">Dúvidas sobre pagamentos</a>
                </div>
                <div className="p-3 text-center border-t border-gray-100">
                  <a href="/portal/feirante/ajuda" className="text-xs font-bold text-blue-600 hover:underline">Acessar Central de Ajuda</a>
                </div>
              </div>
            )}
          </div>

          <div className="w-px h-6 bg-[#efeee9] hidden sm:block" />
          {rightActions}

          {/* User info */}
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-[13px] font-black text-[#1b1c19] leading-none">{userName || 'Usuário'}</p>
              <p className="text-[10px] font-black text-[#0e6b17] uppercase tracking-wide mt-0.5">Logado Agora</p>
            </div>
            <div className="w-10 h-10 rounded-xl border border-[#0e6b17] bg-[#125d30] flex items-center justify-center text-white font-black text-sm shrink-0">
              {initials}
            </div>
          </div>

          <button onClick={handleLogout} title="Sair" className="text-[#ba1a1a] hover:text-red-700 hover:bg-red-50 p-2 rounded-xl transition-colors ml-1 shrink-0">
            <LogOut size={20} />
          </button>
        </div>
      </header>

      {/* Busca expandida — mobile only, evita estourar a largura do header */}
      {!hideSearch && isSearchExpanded && (
        <div ref={mobileSearchRef} className="sm:hidden px-4 py-3 bg-white border-b border-[#efeee9] animate-in slide-in-from-top-2 duration-200">
          <div className="relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#fc6c29]" />
            <input
              type="text"
              autoFocus
              placeholder="Buscar no portal..."
              className="w-full py-2.5 pl-11 pr-4 bg-[#fbfaf5] border border-[#efeee9] rounded-[20px] outline-none font-bold text-[13px] shadow-sm focus:border-[#fc6c29] focus:bg-white focus:ring-2 focus:ring-[#fc6c29]/10 transition-all text-[#1b1c19] placeholder:text-[#a0a8a0]"
            />
          </div>
        </div>
      )}

      {/* Notification Modal — portal renders outside header stacking context */}
      {showNotifications && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setShowNotifications(false); }}
        >
          <div className="bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300"
            style={{ width: '80vw', height: '80vh', maxWidth: 1100 }}
          >
            {/* Modal header */}
            <div className="flex items-center justify-between px-7 py-5 border-b border-gray-100 bg-[#fbfaf5] flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#fc6c29]/10 flex items-center justify-center">
                  <Bell size={18} className="text-[#fc6c29]" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-[#1b1c19]">Notificações</h2>
                  <p className="text-xs text-gray-500">
                    {unreadCount > 0 ? `${unreadCount} não lida${unreadCount > 1 ? 's' : ''}` : 'Tudo em dia'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => loadNotifications(localStorage.getItem('user_id') || '')}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                  title="Atualizar"
                >
                  <RefreshCw size={16} className={notifLoading ? 'animate-spin' : ''} />
                </button>
                <button onClick={() => setShowNotifications(false)} className="p-2 rounded-xl text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 px-7 pt-4 pb-3 border-b border-gray-100 flex-shrink-0">
              {([['all', 'Todas'], ['unread', 'Não lidas'], ['archived', 'Arquivadas']] as [Tab, string][]).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setActiveTab(key); setSelectedIds(new Set()); }}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                    activeTab === key
                      ? 'bg-[#fc6c29] text-white shadow-sm'
                      : 'text-gray-500 hover:bg-gray-100'
                  }`}
                >
                  {label}
                  {tabCounts[key] > 0 && (
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${activeTab === key ? 'bg-white/20' : 'bg-gray-200 text-gray-600'}`}>
                      {tabCounts[key]}
                    </span>
                  )}
                </button>
              ))}

              {/* Bulk actions */}
              <div className="ml-auto flex items-center gap-2">
                {selectedIds.size > 0 ? (
                  <>
                    <span className="text-xs text-gray-500 font-medium">{selectedIds.size} selecionada{selectedIds.size > 1 ? 's' : ''}</span>
                    <button onClick={deleteSelected} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 rounded-xl text-xs font-bold hover:bg-red-100 transition-colors">
                      <Trash2 size={13} /> Deletar
                    </button>
                  </>
                ) : (
                  activeTab !== 'archived' && tabCounts.unread > 0 && (
                    <button onClick={markAllRead} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-600 rounded-xl text-xs font-bold hover:bg-gray-200 transition-colors">
                      <CheckCheck size={13} /> Marcar todas como lidas
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Select all row */}
            {displayed.length > 0 && (
              <div className="flex items-center gap-3 px-7 py-2.5 bg-gray-50/50 border-b border-gray-100 flex-shrink-0">
                <input
                  type="checkbox"
                  checked={selectedIds.size === displayed.length && displayed.length > 0}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 accent-[#fc6c29] cursor-pointer"
                />
                <span className="text-xs text-gray-500 font-medium">Selecionar todas</span>
              </div>
            )}

            {/* List */}
            <div className="flex-1 overflow-y-auto">
              {notifLoading ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-400">
                  <Loader2 size={28} className="animate-spin" />
                  <p className="text-sm">Carregando notificações...</p>
                </div>
              ) : displayed.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-400">
                  <Inbox size={48} style={{ opacity: 0.3 }} />
                  <p className="text-base font-semibold">
                    {activeTab === 'unread' ? 'Nenhuma notificação não lida' :
                     activeTab === 'archived' ? 'Nenhuma notificação arquivada' :
                     'Nenhuma notificação'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-50">
                  {displayed.map(n => {
                    const cfg = TYPE_CONFIG[n.type] ?? TYPE_CONFIG.info;
                    const Icon = cfg.icon;
                    const isSelected = selectedIds.has(n.id);

                    return (
                      <div
                        key={n.id}
                        className={`group flex items-start gap-4 px-7 py-4 transition-colors cursor-pointer ${
                          isSelected ? 'bg-orange-50/40' : n.read ? 'bg-white hover:bg-gray-50/50' : 'bg-[#fffaf7] hover:bg-orange-50/20'
                        }`}
                        onClick={() => !n.read && markRead(n.id, true)}
                      >
                        {/* Checkbox */}
                        <div className="pt-0.5 flex-shrink-0" onClick={e => { e.stopPropagation(); toggleSelect(n.id); }}>
                          <input type="checkbox" checked={isSelected} onChange={() => {}} className="w-4 h-4 accent-[#fc6c29] cursor-pointer" />
                        </div>

                        {/* Unread dot */}
                        <div className="flex-shrink-0 mt-1.5">
                          <div className={`w-2 h-2 rounded-full ${n.read ? 'bg-transparent' : cfg.dot}`} />
                        </div>

                        {/* Icon */}
                        <div className={`flex-shrink-0 w-9 h-9 rounded-xl ${cfg.bg} ${cfg.text} flex items-center justify-center`}>
                          <Icon size={17} />
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-4">
                            <p className={`text-sm leading-snug ${n.read ? 'font-medium text-gray-700' : 'font-bold text-[#1b1c19]'}`}>
                              {n.title}
                            </p>
                            <span className="text-[11px] text-gray-400 whitespace-nowrap flex-shrink-0 mt-0.5">
                              {timeAgo(n.created_at)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">{n.message}</p>
                        </div>

                        {/* Hover actions */}
                        <div className="flex-shrink-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => markRead(n.id, !n.read)}
                            title={n.read ? 'Marcar como não lida' : 'Marcar como lida'}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          >
                            {n.read ? <Mail size={14} /> : <MailOpen size={14} />}
                          </button>
                          {activeTab !== 'archived' && (
                            <button
                              onClick={() => archiveOne(n.id)}
                              title="Arquivar"
                              className="p-1.5 rounded-lg text-gray-400 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                            >
                              <Archive size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => deleteOne(n.id)}
                            title="Deletar"
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-7 py-3 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between flex-shrink-0">
              <p className="text-xs text-gray-400">
                {displayed.length} notificaç{displayed.length !== 1 ? 'ões' : 'ão'}
              </p>
              <button onClick={() => setShowNotifications(false)} className="text-xs font-bold text-gray-500 hover:text-gray-700 transition-colors">
                Fechar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
