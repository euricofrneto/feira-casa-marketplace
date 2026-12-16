'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Bell, Send, Plus, Search, Filter, CheckCheck,
  Loader2, AlertCircle, Inbox, Eye, EyeOff, X,
  RefreshCw, User, Users, Info,
} from 'lucide-react';
import { fetchFilteredNotificationsAction, createNotificationAction } from '@/actions/admin_misc';
import { MODAL_INPUT, MODAL_TEXTAREA, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

// ─── Types ────────────────────────────────────────────────────────────────────

type NotifType = 'info' | 'warning' | 'success' | 'error' | string;

type Notification = {
  id: string;
  user_id: string | null;
  title: string;
  message: string;
  type: NotifType;
  read: boolean;
  created_at: string;
};

type FilterType = 'all' | 'info' | 'warning' | 'success' | 'error';
type FilterRead = 'all' | 'read' | 'unread';

const TYPE_CONFIG: Record<string, { label: string; bg: string; text: string; border: string }> = {
  info:    { label: 'Info',    bg: 'bg-blue-50',   text: 'text-blue-700',   border: 'border-blue-200'  },
  warning: { label: 'Aviso',   bg: 'bg-yellow-50', text: 'text-yellow-700', border: 'border-yellow-200' },
  success: { label: 'Sucesso', bg: 'bg-green-50',  text: 'text-green-700',  border: 'border-green-200' },
  error:   { label: 'Erro',    bg: 'bg-red-50',    text: 'text-red-700',    border: 'border-red-200'   },
};

function typeConfig(type: string) {
  return TYPE_CONFIG[type] ?? { label: type, bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200' };
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function TabHistoricoNotificacoes() {
  // list state
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // filters
  const [search, setSearch]             = useState('');
  const [filterType, setFilterType]     = useState<FilterType>('all');
  const [filterRead, setFilterRead]     = useState<FilterRead>('all');
  const [filterUserId, setFilterUserId] = useState('');

  // compose modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [form, setForm] = useState({ title: '', message: '', type: 'info' as NotifType, user_id: '' });
  const [sending, setSending]   = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState(false);

  // ── Fetch ──────────────────────────────────────────────────────────────────

  const fetchNotifications = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetchFilteredNotificationsAction({
        type: filterType !== 'all' ? filterType : undefined,
        read: filterRead === 'read' ? true : filterRead === 'unread' ? false : undefined,
        userId: filterUserId.trim() || undefined,
      });
      if (!result.success) throw new Error(result.error || 'Erro ao carregar notificações.');
      setNotifications((result.data ?? []) as Notification[]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar notificações.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filterType, filterRead, filterUserId]);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  // ── Derived ────────────────────────────────────────────────────────────────

  const filtered = notifications.filter(n => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      n.title?.toLowerCase().includes(q) ||
      n.message?.toLowerCase().includes(q) ||
      (n.user_id ?? '').toLowerCase().includes(q)
    );
  });

  const totalCount  = notifications.length;
  const unreadCount = notifications.filter(n => !n.read).length;
  const readCount   = notifications.filter(n => n.read).length;
  const typeBreakdown = ['info', 'warning', 'success', 'error'].map(t => ({
    type: t,
    count: notifications.filter(n => n.type === t).length,
  }));

  // ── Create notification ────────────────────────────────────────────────────

  const handleSend = async () => {
    if (!form.title.trim() || !form.message.trim()) return;
    setSending(true);
    setSendError(null);
    setSendSuccess(false);
    try {
      const payload: Record<string, unknown> = {
        title:   form.title.trim(),
        message: form.message.trim(),
        type:    form.type,
        read:    false,
      };
      if (form.user_id.trim()) payload.user_id = form.user_id.trim();

      const result = await createNotificationAction(payload as { title: string; message: string; type: string; read: boolean; user_id?: string });

      if (!result.success) throw new Error(result.error || 'Erro ao criar notificação.');

      setSendSuccess(true);
      setForm({ title: '', message: '', type: 'info', user_id: '' });
      // refresh list
      await fetchNotifications(true);
      setTimeout(() => { setSendSuccess(false); setComposeOpen(false); }, 1500);
    } catch (e: unknown) {
      setSendError(e instanceof Error ? e.message : 'Erro ao criar notificação.');
    } finally {
      setSending(false);
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header removido pois a página já tem um main header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-6">
        <div>
          <h2 className="text-2xl font-black text-gray-900 leading-tight tracking-tight">Histórico de Notificações In-App</h2>
          <p className="text-gray-500 font-medium mt-1">Gerencie e envie notificações individuais.</p>
        </div>
        <div className="flex gap-3 shrink-0">
          <button
            onClick={() => fetchNotifications(true)}
            disabled={refreshing}
            className="px-4 py-3 bg-white border border-gray-200 rounded-[20px] font-bold text-sm text-gray-700 flex items-center gap-2 hover:border-gray-400 transition-all shadow-sm"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            Atualizar
          </button>
          <button
            onClick={() => { setComposeOpen(true); setSendError(null); setSendSuccess(false); }}
            className="px-5 py-3 bg-green-700 text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all shadow-lg"
          >
            <Plus size={16} /> Nova Notificação
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-green-50">
            <Bell size={20} className="text-green-700" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Total</p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {loading ? '—' : totalCount.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-orange-50">
            <EyeOff size={20} className="text-orange-600" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Não Lidas</p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {loading ? '—' : unreadCount.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-blue-50">
            <CheckCheck size={20} className="text-blue-700" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Lidas</p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {loading ? '—' : readCount.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-purple-50">
            <Users size={20} className="text-purple-700" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Sistema (sem user)</p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {loading ? '—' : notifications.filter(n => !n.user_id).length.toLocaleString('pt-BR')}
          </p>
        </div>
      </div>

      {/* Filters row */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por título, mensagem ou user ID..."
            className="w-full pl-10 pr-4 py-2.5 text-sm font-medium bg-gray-50 rounded-xl border border-transparent focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:bg-white transition-all"
          />
        </div>

        {/* Type filter */}
        <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1">
          <Filter size={13} className="text-gray-400 ml-2 shrink-0" />
          {(['all', 'info', 'warning', 'success', 'error'] as FilterType[]).map(t => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filterType === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {t === 'all' ? 'Todos' : typeConfig(t).label}
            </button>
          ))}
        </div>

        {/* Read filter */}
        <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1">
          {([
            { v: 'all',    l: 'Todos'       },
            { v: 'unread', l: 'Nao lidas'   },
            { v: 'read',   l: 'Lidas'       },
          ] as { v: FilterRead; l: string }[]).map(({ v, l }) => (
            <button
              key={v}
              onClick={() => setFilterRead(v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                filterRead === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {l}
            </button>
          ))}
        </div>

        {/* User ID filter */}
        <div className="relative">
          <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={filterUserId}
            onChange={e => setFilterUserId(e.target.value)}
            placeholder="Filtrar por user ID"
            className="pl-8 pr-3 py-2.5 text-xs font-medium bg-gray-50 rounded-xl border border-transparent focus:outline-none focus:ring-2 focus:ring-green-600/20 focus:bg-white transition-all w-44"
          />
          {filterUserId && (
            <button onClick={() => setFilterUserId('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Type breakdown pills */}
      {!loading && !error && (
        <div className="flex flex-wrap gap-2">
          {typeBreakdown.filter(t => t.count > 0).map(({ type, count }) => {
            const cfg = typeConfig(type);
            return (
              <button
                key={type}
                onClick={() => setFilterType(filterType === type ? 'all' : type as FilterType)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-black border transition-all ${
                  filterType === type ? `${cfg.bg} ${cfg.text} ${cfg.border}` : 'bg-white border-gray-100 text-gray-500 hover:border-gray-300'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${cfg.bg.replace('bg-', 'bg-').replace('50', '400')}`} />
                {cfg.label}: {count}
              </button>
            );
          })}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-7 py-5 border-b border-gray-100 flex items-center justify-between">
          <p className="font-black text-gray-900">
            Notificações
            {!loading && (
              <span className="ml-2 text-sm font-bold text-gray-400">
                {filtered.length} de {totalCount}
              </span>
            )}
          </p>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 size={32} className="animate-spin text-green-600" />
            <p className="text-sm font-bold text-gray-400">Carregando notificações...</p>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center">
              <AlertCircle size={24} className="text-red-500" />
            </div>
            <div className="text-center">
              <p className="font-black text-gray-900">Erro ao carregar dados</p>
              <p className="text-sm text-gray-500 mt-1">{error}</p>
            </div>
            <button
              onClick={() => fetchNotifications()}
              className="px-5 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-all"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gray-50 flex items-center justify-center">
              <Inbox size={24} className="text-gray-400" />
            </div>
            <div className="text-center">
              <p className="font-black text-gray-900">Nenhuma notificacao encontrada</p>
              <p className="text-sm text-gray-500 mt-1">Tente ajustar os filtros ou crie uma nova notificacao.</p>
            </div>
          </div>
        )}

        {/* Table content */}
        {!loading && !error && filtered.length > 0 && (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map(n => {
              const cfg = typeConfig(n.type);
              return (
                <div key={n.id} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-black ${cfg.bg} ${cfg.text}`}>
                      {cfg.label}
                    </span>
                    {n.read ? (
                      <span className="flex items-center gap-1.5 text-[11px] font-black text-gray-400">
                        <Eye size={13} /> Lida
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-[11px] font-black text-orange-600">
                        <EyeOff size={13} />
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                        Nao lida
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{n.title}</p>
                    <p className="text-sm text-gray-500 mt-0.5">{n.message}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    {n.user_id ? (
                      <span className="flex items-center gap-1.5 text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-lg">
                        <User size={11} />
                        <span className="max-w-[140px] truncate">{n.user_id}</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg">
                        <Users size={11} /> Sistema
                      </span>
                    )}
                    <span className="text-xs text-gray-400 font-medium whitespace-nowrap">
                      {fmtDate(n.created_at)}
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="px-7 py-4">
              <p className="text-[11px] text-gray-400 font-medium">
                Exibindo {filtered.length} notificac{filtered.length === 1 ? 'ao' : 'oes'} (limite 200 por consulta).
              </p>
            </div>
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  {['Status', 'Tipo', 'Titulo', 'Mensagem', 'Usuario', 'Data'].map(h => (
                    <th key={h} className="text-left px-6 py-3 text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(n => {
                  const cfg = typeConfig(n.type);
                  return (
                    <tr key={n.id} className="hover:bg-gray-50/40 transition-colors">
                      {/* Read status */}
                      <td className="px-6 py-4">
                        {n.read ? (
                          <span className="flex items-center gap-1.5 text-[11px] font-black text-gray-400">
                            <Eye size={13} /> Lida
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-[11px] font-black text-orange-600">
                            <EyeOff size={13} />
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                            Nao lida
                          </span>
                        )}
                      </td>
                      {/* Type */}
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-black ${cfg.bg} ${cfg.text}`}>
                          {cfg.label}
                        </span>
                      </td>
                      {/* Title */}
                      <td className="px-6 py-4 max-w-[200px]">
                        <p className="font-bold text-gray-900 text-sm truncate">{n.title}</p>
                      </td>
                      {/* Message */}
                      <td className="px-6 py-4 max-w-[280px]">
                        <p className="text-sm text-gray-500 truncate">{n.message}</p>
                      </td>
                      {/* User */}
                      <td className="px-6 py-4">
                        {n.user_id ? (
                          <span className="flex items-center gap-1.5 text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-lg">
                            <User size={11} />
                            <span className="max-w-[100px] truncate">{n.user_id}</span>
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg">
                            <Users size={11} /> Sistema
                          </span>
                        )}
                      </td>
                      {/* Date */}
                      <td className="px-6 py-4 text-sm text-gray-400 font-medium whitespace-nowrap">
                        {fmtDate(n.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-7 py-4 border-t border-gray-50">
              <p className="text-[11px] text-gray-400 font-medium">
                Exibindo {filtered.length} notificac{filtered.length === 1 ? 'ao' : 'oes'} (limite 200 por consulta).
              </p>
            </div>
          </div>
          </>
        )}
      </div>

      {/* Compose Modal */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-[32px] shadow-2xl w-[90vw] h-[90vh] max-w-[1800px] overflow-y-auto p-7 space-y-5">
            <div className="flex items-center justify-between">
              <p className="font-black text-gray-900 text-lg">Nova Notificacao</p>
              <button
                onClick={() => { setComposeOpen(false); setSendError(null); setSendSuccess(false); }}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all"
              >
                <X size={18} />
              </button>
            </div>

            {/* Type selector */}
            <div>
              <label className={MODAL_LABEL}>Tipo</label>
              <div className="flex gap-2 flex-wrap">
                {(['info', 'warning', 'success', 'error'] as NotifType[]).map(t => {
                  const cfg = typeConfig(t);
                  return (
                    <button
                      key={t}
                      onClick={() => setForm(f => ({ ...f, type: t }))}
                      className={`px-4 py-2 rounded-xl text-xs font-black border-2 transition-all ${
                        form.type === t ? `${cfg.bg} ${cfg.text} ${cfg.border}` : 'border-gray-100 bg-gray-50 text-gray-500 hover:border-gray-200'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className={MODAL_LABEL}>Titulo *</label>
              <input
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="Ex: Novo produto disponivel!"
                className={MODAL_INPUT}
              />
            </div>

            {/* Message */}
            <div>
              <label className={MODAL_LABEL}>Mensagem *</label>
              <textarea
                rows={3}
                value={form.message}
                onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                placeholder="Texto completo da notificacao..."
                className={MODAL_TEXTAREA}
              />
            </div>

            {/* User ID (optional) */}
            <div>
              <label className={MODAL_LABEL}>
                Usuario ID <span className="text-gray-300 normal-case font-medium">(opcional — deixe vazio para envio global/sistema)</span>
              </label>
              <div className="relative">
                <User size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={form.user_id}
                  onChange={e => setForm(f => ({ ...f, user_id: e.target.value }))}
                  placeholder="UUID do usuario (ex: abc123...)"
                  className={`${MODAL_INPUT} pl-10`}
                />
              </div>
              <div className="mt-2 flex items-start gap-2 p-3 bg-blue-50 rounded-xl border border-blue-100">
                <Info size={13} className="text-blue-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-blue-700 font-medium">
                  Sem user ID: notificacao criada como sistema (user_id = null). Util para alertas globais.
                </p>
              </div>
            </div>

            {/* Feedback */}
            {sendError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl">
                <AlertCircle size={14} className="text-red-600 shrink-0" />
                <p className="text-xs font-bold text-red-700">{sendError}</p>
              </div>
            )}
            {sendSuccess && (
              <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-100 rounded-xl">
                <CheckCheck size={14} className="text-green-600 shrink-0" />
                <p className="text-xs font-black text-green-700">Notificacao criada com sucesso!</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => { setComposeOpen(false); setSendError(null); setSendSuccess(false); }}
                className={`flex-1 ${MODAL_BTN_SECONDARY}`}
              >
                Cancelar
              </button>
              <button
                onClick={handleSend}
                disabled={sending || !form.title.trim() || !form.message.trim()}
                className={`flex-1 ${MODAL_BTN_PRIMARY}`}
              >
                {sending ? (
                  <><Loader2 size={15} className="animate-spin" /> Enviando...</>
                ) : (
                  <><Send size={15} /> Criar Notificacao</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
