'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Send,
  Bell,
  Users,
  History,
  Loader2,
  AlertCircle,
  CheckCircle2,
  InboxIcon,
  Search,
  ShieldCheck,
  UserSquare2,
} from 'lucide-react';
import {
  fetchNotificationsHistoryAction,
  fetchAccessRolesAction,
  fetchUserIdsByRoleAction,
  fetchBulkNotificationContactsAction,
  sendBulkNotificationAction,
} from '@/actions/admin_misc';

type TargetMode = 'role' | 'specific';
type NotificationType = 'info' | 'warning' | 'success' | 'promo';

interface AccessRole {
  id: string;
  name: string;
  color: string | null;
}

interface Contact {
  id: string;
  name: string;
  email: string;
  tag: string;
}

interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  created_at: string;
  // joined from partners
  partner_name?: string;
  partner_email?: string;
  partner_user_type?: string;
}

interface HistoryGroup {
  batch_key: string;
  title: string;
  message: string;
  type: string;
  target_role: string;
  count: number;
  created_at: string;
}

const TYPE_LABELS: Record<NotificationType, string> = {
  info: 'Informativo',
  warning: 'Aviso',
  success: 'Sucesso',
  promo: 'Promoção',
};

const TYPE_BADGE: Record<string, string> = {
  info: 'bg-blue-100 text-blue-700',
  warning: 'bg-yellow-100 text-yellow-700',
  success: 'bg-green-100 text-green-700',
  promo: 'bg-purple-100 text-purple-700',
};

export default function TabEnvioLote() {
  // Form state
  const [targetMode, setTargetMode] = useState<TargetMode>('role');
  const [roles, setRoles] = useState<AccessRole[]>([]);
  const [targetRoleId, setTargetRoleId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [notifType, setNotifType] = useState<NotificationType>('info');

  // Specific-users state
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [targetCount, setTargetCount] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState(false);

  // History state
  const [history, setHistory] = useState<NotificationRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Stats
  const [totalSent, setTotalSent] = useState(0);
  const [totalUnread, setTotalUnread] = useState(0);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const result = await fetchNotificationsHistoryAction();
      if (!result.success) throw new Error(result.error || 'Erro ao carregar histórico');
      const data = result.data;
      setHistory(data ?? []);

      const total = data?.length ?? 0;
      const unread = data?.filter((n) => !n.read).length ?? 0;
      setTotalSent(total);
      setTotalUnread(unread);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar histórico';
      setHistoryError(msg);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Carrega os Perfis de Acesso reais (mktplace_feira_roles) — os mesmos
  // exibidos em Usuários > Permissões — em vez dos 3 papéis fixos antigos
  // (feirante/cliente/admin), que nem batiam com os valores reais de
  // user_type gravados em partners ('partner'/'vendor'), nunca 'admin'.
  useEffect(() => {
    const loadRoles = async () => {
      const { success, data } = await fetchAccessRolesAction();
      if (success && data) {
        setRoles(data);
        if (data.length > 0) setTargetRoleId((prev) => prev || data[0].id);
      }
    };
    loadRoles();
  }, []);

  // Usuários com o papel selecionado podem estar em qualquer uma das 3
  // tabelas que carregam role_id (admins, partners, profiles) — junta e
  // deduplica por id.
  const fetchUserIdsByRole = async (roleId: string): Promise<string[]> => {
    return fetchUserIdsByRoleAction(roleId);
  };

  // Count target users when role changes
  useEffect(() => {
    if (targetMode !== 'role' || !targetRoleId) return;
    const countTargets = async () => {
      setCountLoading(true);
      setTargetCount(null);
      try {
        const ids = await fetchUserIdsByRole(targetRoleId);
        setTargetCount(ids.length);
      } catch {
        setTargetCount(null);
      } finally {
        setCountLoading(false);
      }
    };
    countTargets();
  }, [targetMode, targetRoleId]);

  // Carrega a lista combinada de contatos (admins + parceiros + perfis) uma
  // vez, ao entrar no modo "Usuários Específicos".
  useEffect(() => {
    if (targetMode !== 'specific' || contacts.length > 0) return;
    const loadContacts = async () => {
      setContactsLoading(true);
      try {
        const result = await fetchBulkNotificationContactsAction();
        const { admins = [], partners = [], profiles = [] } = result.data ?? {};
        const map = new Map<string, Contact>();
        (profiles ?? []).forEach((p: any) => {
          map.set(p.id, { id: p.id, name: p.full_name || p.email || 'Sem nome', email: p.email || '', tag: p.user_type || 'Usuário' });
        });
        (partners ?? []).forEach((p: any) => {
          map.set(p.id, { id: p.id, name: p.business_name || p.full_name || p.email || 'Sem nome', email: p.email || '', tag: p.user_type || 'Parceiro' });
        });
        (admins ?? []).forEach((a: any) => {
          map.set(a.id, { id: a.id, name: a.full_name || a.email || 'Sem nome', email: a.email || '', tag: 'Admin' });
        });
        setContacts([...map.values()].sort((a, b) => a.name.localeCompare(b.name)));
      } finally {
        setContactsLoading(false);
      }
    };
    loadContacts();
  }, [targetMode, contacts.length]);

  const filteredContacts = contacts.filter((c) => {
    if (!contactSearch.trim()) return true;
    const q = contactSearch.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q);
  });

  const toggleContact = (id: string) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectedRole = roles.find((r) => r.id === targetRoleId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setSubmitError('Preencha o título e a mensagem.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      let userIds: string[];
      let audienceLabel: string;

      if (targetMode === 'role') {
        if (!targetRoleId) {
          setSubmitError('Selecione um perfil de acesso.');
          return;
        }
        userIds = await fetchUserIdsByRole(targetRoleId);
        audienceLabel = selectedRole?.name.toLowerCase() ?? 'usuários';
      } else {
        userIds = [...selectedUserIds];
        audienceLabel = 'usuário(s) selecionado(s)';
      }

      if (userIds.length === 0) {
        setSubmitError(
          targetMode === 'role'
            ? 'Nenhum usuário encontrado com o perfil de acesso selecionado.'
            : 'Selecione ao menos um usuário específico.'
        );
        return;
      }

      // Build bulk insert payload
      const rows = userIds.map((id) => ({
        user_id: id,
        title: title.trim(),
        message: message.trim(),
        type: notifType,
        read: false,
      }));

      const insertResult = await sendBulkNotificationAction(rows);

      if (!insertResult.success) throw new Error(insertResult.error || 'Erro ao enviar notificações');

      setSubmitSuccess(`Notificação enviada para ${userIds.length} ${audienceLabel} com sucesso.`);
      setTitle('');
      setMessage('');
      if (targetMode === 'specific') setSelectedUserIds(new Set());
      await fetchHistory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar notificações';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Group history by batch (same title + message + minute)
  const groupedHistory: HistoryGroup[] = (() => {
    const groups: Record<string, HistoryGroup> = {};
    for (const n of history) {
      const minute = n.created_at?.slice(0, 16) ?? '';
      const key = `${n.title}|${minute}`;
      if (groups[key]) {
        groups[key].count += 1;
      } else {
        groups[key] = {
          batch_key: key,
          title: n.title,
          message: n.message,
          type: n.type,
          target_role: '',
          count: 1,
          created_at: n.created_at,
        };
      }
    }
    return Object.values(groups).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  })();

  const formatDate = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header removido pois ficará na aba mãe, ou mantido simplificado */}
      <div className="mb-6">
        <h2 className="text-2xl font-black text-gray-900 leading-tight tracking-tight">
          Envio em Lote
        </h2>
        <p className="text-gray-500 font-medium mt-1">
          Envie notificações para grupos de usuários por papel.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-5">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-green-50 text-green-700">
            <Send size={20} />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
            Total Enviadas
          </p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {historyLoading ? '—' : totalSent.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-orange-50 text-orange-600">
            <Bell size={20} />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
            Nao Lidas
          </p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {historyLoading ? '—' : totalUnread.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-5 col-span-2 lg:col-span-1">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center mb-3 bg-blue-50 text-blue-600">
            <Users size={20} />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
            Alvos Selecionados
          </p>
          <p className="text-3xl font-black text-gray-900 tracking-tight">
            {targetMode === 'specific' ? (
              selectedUserIds.size.toLocaleString('pt-BR')
            ) : countLoading ? (
              <Loader2 size={24} className="animate-spin inline text-gray-400" />
            ) : targetCount !== null ? (
              targetCount.toLocaleString('pt-BR')
            ) : (
              '—'
            )}
          </p>
          <p className="text-xs text-gray-400 mt-1">
            {targetMode === 'specific' ? 'Usuários específicos' : selectedRole?.name ?? '—'}
          </p>
        </div>
      </div>

      {/* Compose Form */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6">
        <div className="flex items-center gap-2 mb-6">
          <Send size={18} className="text-green-700" />
          <h2 className="font-black text-gray-900 text-lg">Enviar Notificacao</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Target mode toggle */}
          <div>
            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
              Destinatarios
            </label>
            <div className="flex gap-2 bg-gray-50 p-1.5 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setTargetMode('role')}
                disabled={submitting}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  targetMode === 'role' ? 'bg-white text-green-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <ShieldCheck size={14} /> Por Perfil de Acesso
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('specific')}
                disabled={submitting}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  targetMode === 'specific' ? 'bg-white text-green-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <UserSquare2 size={14} /> Usuários Específicos
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Target role */}
            {targetMode === 'role' && (
              <div>
                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
                  Perfil de Acesso
                </label>
                <select
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-700/30"
                  value={targetRoleId}
                  onChange={(e) => setTargetRoleId(e.target.value)}
                  disabled={submitting || roles.length === 0}
                >
                  {roles.length === 0 && <option value="">Carregando perfis...</option>}
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
                {!countLoading && targetCount !== null && (
                  <p className="text-xs text-gray-400 mt-1">
                    {targetCount} usuario{targetCount !== 1 ? 's' : ''} serao notificados
                  </p>
                )}
              </div>
            )}

            {/* Notification type */}
            <div>
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
                Tipo
              </label>
              <select
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-700/30"
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as NotificationType)}
                disabled={submitting}
              >
                {(Object.keys(TYPE_LABELS) as NotificationType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Specific users picker */}
          {targetMode === 'specific' && (
            <div>
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
                Selecionar Usuários ({selectedUserIds.size} selecionado{selectedUserIds.size !== 1 ? 's' : ''})
              </label>
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="flex items-center gap-2 p-3 border-b border-gray-100 bg-gray-50/50">
                  <Search size={14} className="text-gray-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Buscar por nome ou e-mail..."
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    className="flex-1 bg-transparent outline-none text-sm font-medium"
                  />
                  {filteredContacts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedUserIds((prev) => {
                          const allSelected = filteredContacts.every((c) => prev.has(c.id));
                          const next = new Set(prev);
                          filteredContacts.forEach((c) => (allSelected ? next.delete(c.id) : next.add(c.id)));
                          return next;
                        })
                      }
                      className="text-xs font-bold text-green-700 hover:underline whitespace-nowrap"
                    >
                      {filteredContacts.every((c) => selectedUserIds.has(c.id)) ? 'Limpar' : 'Selecionar todos'}
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
                  {contactsLoading ? (
                    <div className="flex items-center justify-center py-10">
                      <Loader2 size={20} className="animate-spin text-gray-400" />
                    </div>
                  ) : filteredContacts.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-10">Nenhum usuário encontrado.</p>
                  ) : (
                    filteredContacts.map((c) => (
                      <label
                        key={c.id}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50/60 cursor-pointer transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={selectedUserIds.has(c.id)}
                          onChange={() => toggleContact(c.id)}
                          className="w-4 h-4 accent-green-700 rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">{c.name}</p>
                          <p className="text-xs text-gray-400 truncate">{c.email}</p>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 bg-gray-100 px-2 py-1 rounded-full shrink-0">
                          {c.tag}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
              Titulo
            </label>
            <input
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-700/30"
              placeholder="Ex: Novidades da semana"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              maxLength={120}
            />
          </div>

          {/* Message */}
          <div>
            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-2">
              Mensagem
            </label>
            <textarea
              rows={4}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-700/30 resize-none"
              placeholder="Escreva o conteudo da notificacao..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={submitting}
              maxLength={500}
            />
            <p className="text-xs text-gray-400 text-right mt-1">{message.length}/500</p>
          </div>

          {/* Feedback messages */}
          {submitError && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-red-700 font-medium">{submitError}</p>
            </div>
          )}
          {submitSuccess && (
            <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3">
              <CheckCircle2 size={16} className="text-green-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-green-700 font-medium">{submitSuccess}</p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !title.trim() || !message.trim()}
              className="bg-green-700 text-white rounded-xl px-6 py-2.5 font-bold text-sm flex items-center gap-2 hover:bg-green-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send size={16} />
                  Enviar Notificacao
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* History */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-2">
          <History size={18} className="text-green-700" />
          <h2 className="font-black text-gray-900 text-lg">Historico de Notificacoes</h2>
        </div>

        {historyLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-green-700" />
          </div>
        ) : historyError ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <AlertCircle size={32} className="text-red-400" />
            <p className="text-sm text-red-600 font-medium">{historyError}</p>
            <button
              onClick={fetchHistory}
              className="text-xs text-green-700 font-bold underline"
            >
              Tentar novamente
            </button>
          </div>
        ) : groupedHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <InboxIcon size={32} className="text-gray-300" />
            <p className="text-sm text-gray-400 font-medium">
              Nenhuma notificacao enviada ainda.
            </p>
          </div>
        ) : (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {groupedHistory.map((item) => (
              <div key={item.batch_key} className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-black capitalize ${TYPE_BADGE[item.type] ?? 'bg-gray-100 text-gray-600'}`}
                  >
                    {TYPE_LABELS[item.type as NotificationType] ?? item.type}
                  </span>
                  <span className="text-xs text-gray-500 whitespace-nowrap">{formatDate(item.created_at)}</span>
                </div>
                <p className="font-bold text-gray-900 text-sm">{item.title}</p>
                <p className="text-sm text-gray-500">{item.message}</p>
                <p className="text-xs text-gray-700 font-medium">
                  {item.count.toLocaleString('pt-BR')} usuario{item.count !== 1 ? 's' : ''}
                </p>
              </div>
            ))}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Tipo', 'Titulo', 'Mensagem', 'Destinatarios', 'Data'].map((h) => (
                    <th
                      key={h}
                      className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupedHistory.map((item) => (
                  <tr
                    key={item.batch_key}
                    className="border-b border-gray-50 hover:bg-gray-50/60 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black capitalize ${TYPE_BADGE[item.type] ?? 'bg-gray-100 text-gray-600'}`}
                      >
                        {TYPE_LABELS[item.type as NotificationType] ?? item.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-bold text-gray-900 text-sm max-w-[200px] truncate whitespace-nowrap">
                      {item.title}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-[260px] truncate whitespace-nowrap">
                      {item.message}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 font-medium whitespace-nowrap">
                      {item.count.toLocaleString('pt-BR')} usuario{item.count !== 1 ? 's' : ''}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 whitespace-nowrap">
                      {formatDate(item.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
