'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Loader2,
  CheckCircle2,
  Clock,
  XCircle,
  MapPin,
  Mail,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { fetchFranqueadosAction } from '@/actions/franqueados';

type Franqueado = {
  id: string;
  full_name: string | null;
  business_name: string | null;
  email: string;
  phone: string | null;
  user_type: string | null;
  status: string | null;
  created_at: string;
  // city/state come from a joined fair or from a separate field — we surface what's available
  city?: string | null;
};

type TabFilter = 'todos' | 'ativo' | 'pendente';

const STATUS_LABEL: Record<string, string> = {
  ativo: 'Ativo',
  active: 'Ativo',
  approved: 'Aprovado',
  pendente: 'Pendente',
  pending: 'Pendente',
  inativo: 'Inativo',
  inactive: 'Inativo',
  cancelado: 'Cancelado',
  rejected: 'Recusado',
};

const STATUS_STYLE: Record<string, string> = {
  ativo: 'bg-green-50 text-green-700',
  active: 'bg-green-50 text-green-700',
  approved: 'bg-green-50 text-green-700',
  pendente: 'bg-yellow-50 text-yellow-700',
  pending: 'bg-yellow-50 text-yellow-700',
  inativo: 'bg-gray-100 text-gray-500',
  inactive: 'bg-gray-100 text-gray-500',
  cancelado: 'bg-red-50 text-red-600',
  rejected: 'bg-red-50 text-red-600',
};

const STATUS_ICON: Record<string, React.ReactNode> = {
  ativo: <CheckCircle2 size={14} />,
  active: <CheckCircle2 size={14} />,
  approved: <CheckCircle2 size={14} />,
  pendente: <Clock size={14} />,
  pending: <Clock size={14} />,
  inativo: <XCircle size={14} />,
  inactive: <XCircle size={14} />,
  cancelado: <XCircle size={14} />,
  rejected: <XCircle size={14} />,
};

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR');
}

function normalizeStatus(raw: string | null): string {
  if (!raw) return 'pendente';
  return raw.toLowerCase();
}

function isActiveStatus(raw: string | null) {
  const s = normalizeStatus(raw);
  return s === 'ativo' || s === 'active' || s === 'approved';
}

function isPendingStatus(raw: string | null) {
  const s = normalizeStatus(raw);
  return s === 'pendente' || s === 'pending';
}

export default function AdminFranqueadosPage() {
  const [franqueados, setFranqueados] = useState<Franqueado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabFilter>('todos');

  const fetchFranqueados = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFranqueadosAction();
      setFranqueados((data as Franqueado[]) ?? []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao buscar franqueados.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFranqueados();
  }, [fetchFranqueados]);

  const filtered = franqueados.filter((f) => {
    const haystack = [f.full_name, f.business_name, f.email, f.city]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const matchSearch = search.trim() === '' || haystack.includes(search.toLowerCase());

    const status = normalizeStatus(f.status);
    const matchTab =
      tab === 'todos' ||
      (tab === 'ativo' && isActiveStatus(f.status)) ||
      (tab === 'pendente' && isPendingStatus(f.status));

    return matchSearch && matchTab;
  });

  const counts = {
    todos: franqueados.length,
    ativo: franqueados.filter((f) => isActiveStatus(f.status)).length,
    pendente: franqueados.filter((f) => isPendingStatus(f.status)).length,
  };

  const tabs: { key: TabFilter; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'ativo', label: 'Ativos' },
    { key: 'pendente', label: 'Pendentes' },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div>
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Franqueados
          </h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Diretório de parceiros com perfil de franqueado cadastrados na plataforma.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-5 py-3 bg-green-50 text-green-700 rounded-2xl font-black text-sm">
            <Users size={18} />
            {loading ? '...' : counts.todos} franqueados
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, e-mail ou cidade..."
          className="w-full pl-14 pr-6 py-4 bg-white border border-gray-100 rounded-2xl outline-none font-medium text-sm shadow-sm focus:border-green-600/30 transition-all"
        />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-100 pb-0">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-5 py-3 rounded-t-xl font-bold text-sm transition-all flex items-center gap-2 border-b-2 ${
              tab === t.key
                ? 'border-green-700 text-green-700 bg-green-50'
                : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50'
            }`}
          >
            {t.label}
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-black ${
                tab === t.key ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
              }`}
            >
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-4 text-gray-400">
          <Loader2 size={36} className="animate-spin text-green-700" />
          <p className="font-bold text-sm">Carregando franqueados...</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-100 rounded-2xl p-8 flex items-start gap-4">
          <AlertTriangle size={22} className="text-red-500 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-black text-red-700 mb-1">Erro ao carregar dados</p>
            <p className="text-sm text-red-500">{error}</p>
            <button
              onClick={fetchFranqueados}
              className="mt-3 px-4 py-2 bg-red-100 text-red-700 rounded-xl font-bold text-sm hover:bg-red-200 transition-all"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-2xl p-12 flex flex-col items-center justify-center gap-4 text-center">
          <div className="p-5 bg-gray-50 rounded-2xl">
            <Users size={32} className="text-gray-300" />
          </div>
          <div>
            <p className="font-black text-gray-700 mb-1">Nenhum franqueado encontrado</p>
            <p className="text-sm text-gray-400">
              {search
                ? 'Tente ajustar os termos da busca.'
                : tab !== 'todos'
                ? 'Não há franqueados com este status.'
                : 'Nenhum parceiro com perfil de franqueado foi encontrado na base.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {/* Cards — mobile/tablet (a tabela não reflow, só corta colunas
              fora da tela; abaixo de md mostra cada franqueado como card). */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map((f) => {
              const statusKey = normalizeStatus(f.status);
              const displayName = f.business_name || f.full_name || '—';
              return (
                <div key={f.id} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-green-100 text-green-700 flex items-center justify-center font-black text-sm flex-shrink-0">
                      {(displayName[0] ?? '?').toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-gray-900 leading-tight truncate">{displayName}</p>
                      {f.business_name && f.full_name && (
                        <p className="text-xs text-gray-400 font-medium truncate">{f.full_name}</p>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs shrink-0 ${
                        STATUS_STYLE[statusKey] ?? 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {STATUS_ICON[statusKey] ?? <Clock size={14} />}
                      {STATUS_LABEL[statusKey] ?? (f.status ?? 'Indefinido')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500 font-medium">
                    <span className="flex items-center gap-1.5">
                      <Mail size={13} className="text-gray-400 flex-shrink-0" />
                      {f.email}
                    </span>
                    {f.city && (
                      <span className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-gray-400 flex-shrink-0" />
                        {f.city}
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-gray-400 flex-shrink-0" />
                      {fmtDate(f.created_at)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-6 py-4 font-black text-gray-400 text-xs uppercase tracking-wider">
                  Nome
                </th>
                <th className="text-left px-6 py-4 font-black text-gray-400 text-xs uppercase tracking-wider hidden md:table-cell">
                  E-mail
                </th>
                <th className="text-left px-6 py-4 font-black text-gray-400 text-xs uppercase tracking-wider hidden lg:table-cell">
                  Cidade
                </th>
                <th className="text-left px-6 py-4 font-black text-gray-400 text-xs uppercase tracking-wider">
                  Status
                </th>
                <th className="text-left px-6 py-4 font-black text-gray-400 text-xs uppercase tracking-wider hidden xl:table-cell">
                  Cadastro
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f, idx) => {
                const statusKey = normalizeStatus(f.status);
                const displayName = f.business_name || f.full_name || '—';
                return (
                  <tr
                    key={f.id}
                    className={`border-b border-gray-50 hover:bg-gray-50 transition-all ${
                      idx === filtered.length - 1 ? 'border-b-0' : ''
                    }`}
                  >
                    {/* Name */}
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-green-100 text-green-700 flex items-center justify-center font-black text-sm flex-shrink-0">
                          {(displayName[0] ?? '?').toUpperCase()}
                        </div>
                        <div>
                          <p className="font-black text-gray-900 leading-tight">{displayName}</p>
                          {f.business_name && f.full_name && (
                            <p className="text-xs text-gray-400 font-medium">{f.full_name}</p>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td className="px-6 py-4 hidden md:table-cell">
                      <span className="flex items-center gap-2 text-gray-600 font-medium">
                        <Mail size={14} className="text-gray-400 flex-shrink-0" />
                        {f.email}
                      </span>
                    </td>

                    {/* City */}
                    <td className="px-6 py-4 hidden lg:table-cell">
                      {f.city ? (
                        <span className="flex items-center gap-2 text-gray-600 font-medium">
                          <MapPin size={14} className="text-gray-400 flex-shrink-0" />
                          {f.city}
                        </span>
                      ) : (
                        <span className="text-gray-300 font-medium">—</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs ${
                          STATUS_STYLE[statusKey] ?? 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {STATUS_ICON[statusKey] ?? <Clock size={14} />}
                        {STATUS_LABEL[statusKey] ?? (f.status ?? 'Indefinido')}
                      </span>
                    </td>

                    {/* Created at */}
                    <td className="px-6 py-4 hidden xl:table-cell">
                      <span className="flex items-center gap-2 text-gray-500 font-medium">
                        <Calendar size={14} className="text-gray-400 flex-shrink-0" />
                        {fmtDate(f.created_at)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </div>
  );
}
