'use client';

import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  ChevronRight,
  Plus,
  Image as ImageIcon,
  Bell,
  Activity,
  ArrowUpRight,
  Loader2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  User,
  Info,
} from 'lucide-react';
import Link from 'next/link';
import { supabase, getTableName } from '@/lib/supabase';
import { fetchPendingAdsAction, approveAdAction, rejectAdAction } from '@/actions/banners';

interface AdBanner {
  id: string;
  titulo: string;
  subtitulo: string | null;
  image_url: string | null;
  link_url: string | null;
  ativo: boolean;
  created_at: string;
}

interface Notification {
  id: string;
  user_id: string | null;
  title: string;
  message: string;
  type: string | null;
  read: boolean;
  created_at: string;
}

interface Stats {
  activeBanners: number;
  totalBanners: number;
  totalNotifications: number;
  unreadNotifications: number;
}

const NOTIFICATION_TYPE_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  info:    { bg: 'bg-blue-50',   text: 'text-blue-700',   label: 'Info' },
  success: { bg: 'bg-green-50',  text: 'text-green-700',  label: 'Sucesso' },
  warning: { bg: 'bg-yellow-50', text: 'text-yellow-700', label: 'Aviso' },
  error:   { bg: 'bg-red-50',    text: 'text-red-700',    label: 'Erro' },
  promo:   { bg: 'bg-purple-50', text: 'text-purple-700', label: 'Promo' },
};

function getTypeStyle(type: string | null) {
  if (!type) return NOTIFICATION_TYPE_STYLES.info;
  return NOTIFICATION_TYPE_STYLES[type] ?? NOTIFICATION_TYPE_STYLES.info;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1)  return 'agora mesmo';
  if (minutes < 60) return `${minutes}min atrás`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24)   return `${hours}h atrás`;
  const days = Math.floor(hours / 24);
  return `${days}d atrás`;
}

export default function AdminMarketingPage() {
  const [stats, setStats]               = useState<Stats | null>(null);
  const [recentBanners, setRecentBanners] = useState<AdBanner[]>([]);
  const [recentNotifs, setRecentNotifs]   = useState<Notification[]>([]);
  const [loading, setLoading]             = useState(true);
  const [error, setError]                 = useState<string | null>(null);
  const [refreshing, setRefreshing]       = useState(false);
  const [pendingAds, setPendingAds]       = useState<any[]>([]);
  const [pendingAdsLoading, setPendingAdsLoading] = useState(true);
  const [actioningId, setActioningId]     = useState<string | null>(null);

  const loadPendingAds = async () => {
    setPendingAdsLoading(true);
    const res = await fetchPendingAdsAction();
    if (res.success) setPendingAds(res.ads);
    setPendingAdsLoading(false);
  };

  const handleApproveAd = async (adId: string) => {
    setActioningId(adId);
    const res = await approveAdAction(adId);
    if (res.success) {
      setPendingAds(prev => prev.filter(a => a.id !== adId));
      fetchData();
    }
    setActioningId(null);
  };

  const handleRejectAd = async (adId: string) => {
    setActioningId(adId);
    const res = await rejectAdAction(adId);
    if (res.success) setPendingAds(prev => prev.filter(a => a.id !== adId));
    setActioningId(null);
  };

  const fetchData = async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const bannersTable = getTableName('ad_banners');
      const notifsTable  = getTableName('notifications');

      const [bannersRes, notifsRes, unreadRes, recentBannersRes, recentNotifsRes] = await Promise.all([
        supabase.from(bannersTable).select('id, ativo', { count: 'exact', head: false }),
        supabase.from(notifsTable).select('id', { count: 'exact', head: false }),
        supabase.from(notifsTable).select('id', { count: 'exact', head: false }).eq('read', false),
        supabase
          .from(bannersTable)
          .select('id, titulo, subtitulo, image_url, link_url, ativo, created_at')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from(notifsTable)
          .select('id, user_id, title, message, type, read, created_at')
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

      if (bannersRes.error)      throw new Error(bannersRes.error.message);
      if (notifsRes.error)       throw new Error(notifsRes.error.message);
      if (unreadRes.error)       throw new Error(unreadRes.error.message);
      if (recentBannersRes.error) throw new Error(recentBannersRes.error.message);
      if (recentNotifsRes.error)  throw new Error(recentNotifsRes.error.message);

      const allBanners   = (bannersRes.data ?? []) as { id: string; ativo: boolean }[];
      const activeBanners = allBanners.filter(b => b.ativo).length;

      setStats({
        activeBanners,
        totalBanners:         allBanners.length,
        totalNotifications:   notifsRes.count  ?? 0,
        unreadNotifications:  unreadRes.count  ?? 0,
      });

      setRecentBanners((recentBannersRes.data ?? []) as AdBanner[]);
      setRecentNotifs((recentNotifsRes.data ?? []) as Notification[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchData(); loadPendingAds(); }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4 text-gray-400">
          <Loader2 size={40} className="animate-spin text-green-700" />
          <p className="text-sm font-bold">Carregando dados de marketing…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="bg-white rounded-2xl border border-red-100 p-10 max-w-md text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mx-auto">
            <AlertCircle size={28} className="text-red-600" />
          </div>
          <div>
            <p className="font-black text-gray-900 text-lg">Erro ao carregar</p>
            <p className="text-sm text-gray-500 mt-1">{error}</p>
          </div>
          <button
            onClick={() => fetchData()}
            className="mx-auto flex items-center gap-2 px-6 py-3 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all"
          >
            <RefreshCw size={15} /> Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Banners Ativos',
      value: stats?.activeBanners ?? 0,
      sub: `de ${stats?.totalBanners ?? 0} cadastrados`,
      icon: ImageIcon,
      bg: 'bg-blue-50',
      color: 'text-blue-600',
    },
    {
      label: 'Total de Banners',
      value: stats?.totalBanners ?? 0,
      sub: 'no sistema',
      icon: Megaphone,
      bg: 'bg-green-50',
      color: 'text-green-700',
    },
    {
      label: 'Notificações Enviadas',
      value: stats?.totalNotifications ?? 0,
      sub: 'no total',
      icon: Bell,
      bg: 'bg-purple-50',
      color: 'text-purple-600',
    },
    {
      label: 'Não Lidas',
      value: stats?.unreadNotifications ?? 0,
      sub: 'aguardando leitura',
      icon: Activity,
      bg: 'bg-orange-50',
      color: 'text-orange-600',
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/overview" className="hover:text-green-700 transition-colors">Admin</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Marketing & Growth</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Marketing & Mídia
          </h1>
          <p className="text-[15px] text-gray-500 font-medium leading-relaxed">
            Gerencie banners, notificações e monitore o engajamento do consumidor em tempo real.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="px-5 py-3 bg-white border border-gray-200 rounded-2xl font-bold text-sm text-gray-700 flex items-center gap-2 hover:border-gray-300 transition-all shadow-sm"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Atualizando…' : 'Atualizar'}
          </button>
          <Link
            href="/admin/marketing/banners"
            className="px-6 py-3 bg-green-700 text-white rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-sm"
          >
            <Plus size={16} />
            Novo Banner
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {statCards.map(({ label, value, sub, icon: Icon, bg, color }) => (
          <div key={label} className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex items-center gap-4">
            <div className={`w-12 h-12 ${bg} rounded-xl flex items-center justify-center shrink-0`}>
              <Icon size={22} className={color} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
              <p className="text-2xl font-black text-gray-900 leading-none mt-0.5">{value.toLocaleString('pt-BR')}</p>
              <p className="text-[11px] text-gray-400 font-medium mt-0.5">{sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Anúncios de Feirantes Pendentes */}
      {!pendingAdsLoading && pendingAds.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-50 flex items-center justify-between">
            <h3 className="font-black text-gray-900 flex items-center gap-2">
              <Megaphone size={18} className="text-orange-600" />
              Anúncios de Feirantes Pendentes
            </h3>
            <span className="text-[11px] font-black text-orange-700 bg-orange-50 px-3 py-1.5 rounded-full">
              {pendingAds.length} aguardando revisão
            </span>
          </div>
          <div className="divide-y divide-gray-50">
            {pendingAds.map(ad => (
              <div key={ad.id} className="px-6 py-4 flex items-center gap-4">
                <div className="w-20 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                  {ad.image_url ? (
                    <img src={ad.image_url} alt={ad.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon size={16} className="text-gray-300" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-gray-900 text-sm truncate">{ad.title}</p>
                  <p className="text-[11px] text-gray-400 font-medium mt-0.5 flex items-center gap-1">
                    <User size={11} /> {ad.producer?.stall_name || 'Feirante'} · {ad.platform}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleRejectAd(ad.id)}
                    disabled={actioningId === ad.id}
                    className="px-4 py-2 bg-gray-50 text-gray-600 rounded-xl font-bold text-xs hover:bg-red-50 hover:text-red-600 transition-all disabled:opacity-40"
                  >
                    Rejeitar
                  </button>
                  <button
                    onClick={() => handleApproveAd(ad.id)}
                    disabled={actioningId === ad.id}
                    className="px-4 py-2 bg-green-700 text-white rounded-xl font-bold text-xs hover:bg-green-800 transition-all disabled:opacity-40 flex items-center gap-1.5"
                  >
                    {actioningId === ad.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                    Aprovar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Left: Recent Banners + Quick Actions */}
        <div className="lg:col-span-7 space-y-8">

          {/* Recent Banners */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-50 flex items-center justify-between">
              <h3 className="font-black text-gray-900 flex items-center gap-2">
                <ImageIcon size={18} className="text-green-700" />
                Banners Recentes
              </h3>
              <Link
                href="/admin/marketing/banners"
                className="text-[12px] font-black text-green-700 hover:underline flex items-center gap-1"
              >
                Ver todos <ChevronRight size={13} />
              </Link>
            </div>

            {recentBanners.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-gray-400">
                <ImageIcon size={36} className="opacity-30 mb-3" />
                <p className="text-sm font-bold">Nenhum banner cadastrado ainda</p>
                <Link
                  href="/admin/marketing/banners"
                  className="mt-4 px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-xs hover:bg-green-800 transition-all"
                >
                  Criar primeiro banner
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {recentBanners.map(banner => (
                  <div key={banner.id} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50/50 transition-colors group">
                    {/* Thumbnail */}
                    <div className="w-20 h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                      {banner.image_url ? (
                        <img
                          src={banner.image_url}
                          alt={banner.titulo}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <ImageIcon size={16} className="text-gray-300" />
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-gray-900 text-sm truncate">{banner.titulo}</p>
                      {banner.subtitulo && (
                        <p className="text-[11px] text-gray-400 font-medium truncate mt-0.5">{banner.subtitulo}</p>
                      )}
                      <p className="text-[10px] text-gray-400 mt-0.5 flex items-center gap-1">
                        <Clock size={10} /> {timeAgo(banner.created_at)}
                      </p>
                    </div>

                    {/* Status badge */}
                    <div className="shrink-0">
                      {banner.ativo ? (
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black bg-green-50 text-green-700">
                          <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                          Ativo
                        </span>
                      ) : (
                        <span className="px-3 py-1.5 rounded-full text-[10px] font-black bg-gray-100 text-gray-400">
                          Inativo
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Action Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link href="/admin/marketing/banners" className="block">
              <div className="bg-[#1b1c19] p-8 rounded-2xl text-white space-y-5 group cursor-pointer hover:scale-[1.02] transition-all">
                <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center text-blue-400">
                  <ImageIcon size={28} />
                </div>
                <div>
                  <h4 className="text-lg font-black">Banners & Ads</h4>
                  <p className="text-sm opacity-50 font-medium leading-relaxed mt-1">
                    Configure os banners rotativos da Home, categorias e cupons visuais.
                  </p>
                </div>
                <div className="flex justify-between items-center pt-4 border-t border-white/10">
                  <span className="text-xs font-black uppercase tracking-widest">
                    {stats?.activeBanners ?? 0} ativo{stats?.activeBanners !== 1 ? 's' : ''}
                  </span>
                  <ArrowUpRight size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                </div>
              </div>
            </Link>

            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-5 group cursor-pointer hover:scale-[1.02] transition-all">
              <div className="w-14 h-14 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-600">
                <Bell size={28} />
              </div>
              <div>
                <h4 className="text-lg font-black text-gray-900">Notificações Push</h4>
                <p className="text-sm text-gray-400 font-medium leading-relaxed mt-1">
                  Envie alertas em massa para usuários sobre feiras acontecendo agora.
                </p>
              </div>
              <div className="flex justify-between items-center pt-4 border-t border-gray-50">
                <span className="text-xs font-black text-gray-900 uppercase tracking-widest">
                  {stats?.unreadNotifications ?? 0} não lida{stats?.unreadNotifications !== 1 ? 's' : ''}
                </span>
                <ArrowUpRight size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform text-orange-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Recent Notifications */}
        <div className="lg:col-span-5 space-y-8">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-50 flex items-center justify-between">
              <h3 className="font-black text-gray-900 flex items-center gap-2">
                <Bell size={18} className="text-orange-500" />
                Notificações Recentes
              </h3>
              {(stats?.unreadNotifications ?? 0) > 0 && (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-orange-100 text-orange-700">
                  {stats?.unreadNotifications} não lida{stats?.unreadNotifications !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            {recentNotifs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-gray-400">
                <Bell size={36} className="opacity-30 mb-3" />
                <p className="text-sm font-bold">Nenhuma notificação ainda</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-50 max-h-[520px] overflow-y-auto">
                {recentNotifs.map(notif => {
                  const style = getTypeStyle(notif.type);
                  return (
                    <div
                      key={notif.id}
                      className={`px-6 py-4 transition-colors hover:bg-gray-50/50 ${!notif.read ? 'bg-orange-50/30' : ''}`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Type indicator */}
                        <div className={`w-8 h-8 ${style.bg} rounded-xl flex items-center justify-center shrink-0 mt-0.5`}>
                          <Info size={14} className={style.text} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className={`text-sm font-black text-gray-900 truncate ${!notif.read ? 'text-gray-900' : 'text-gray-600'}`}>
                              {notif.title}
                            </p>
                            <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${style.bg} ${style.text}`}>
                              {style.label}
                            </span>
                            {!notif.read && (
                              <span className="w-2 h-2 bg-orange-500 rounded-full shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-gray-500 font-medium mt-0.5 line-clamp-1">{notif.message}</p>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-[10px] text-gray-400 flex items-center gap-1">
                              <Clock size={9} /> {timeAgo(notif.created_at)}
                            </span>
                            {notif.user_id && (
                              <span className="text-[10px] text-gray-400 flex items-center gap-1">
                                <User size={9} /> Usuário específico
                              </span>
                            )}
                            {!notif.user_id && (
                              <span className="text-[10px] text-gray-400 flex items-center gap-1">
                                <Megaphone size={9} /> Broadcast
                              </span>
                            )}
                            {notif.read && (
                              <span className="text-[10px] text-green-600 flex items-center gap-1">
                                <CheckCircle2 size={9} /> Lida
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Growth insight card */}
          <div className="bg-green-700 p-8 rounded-2xl text-white space-y-5 relative overflow-hidden">
            <div className="relative z-10">
              <h4 className="text-lg font-black leading-tight">Insight de Crescimento</h4>
              <p className="text-sm opacity-80 font-medium leading-relaxed mt-3">
                Usuários que recebem notificações sobre feiras proximas (raio 5km) possuem taxa de conversao
                3.5x maior que a media. Configure geo-notificacoes para maximizar alcance local.
              </p>
              <div className="mt-6 flex gap-2 items-center p-3 bg-white/10 rounded-xl border border-white/20">
                <Activity size={16} className="shrink-0 text-green-200" />
                <span className="text-xs font-bold opacity-90">
                  {stats?.totalNotifications ?? 0} notificacoes enviadas no total
                </span>
              </div>
            </div>
            <Activity size={140} className="absolute -bottom-8 -right-8 opacity-5 -rotate-12" />
          </div>
        </div>
      </div>
    </div>
  );
}
