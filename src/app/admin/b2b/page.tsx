'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Loader2,
  AlertCircle,
  Users,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  CreditCard,
} from 'lucide-react';
import { fetchB2BPartnersAction } from '@/actions/admin_misc';

interface B2BPartner {
  id: string;
  email: string;
  full_name: string;
  business_name: string | null;
  specialty: string | null;
  user_type: string;
  status: string;
  phone: string | null;
  cpf_cnpj: string | null;
  created_at: string;
  credit_limit: number | null;
}

function formatCNPJ(value: string | null): string {
  if (!value) return '—';
  const digits = value.replace(/\D/g, '');
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  return value;
}

function formatCreditLimit(partner: B2BPartner): string {
  const value = Number(partner.credit_limit) || 0;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status?.toLowerCase();
  if (normalized === 'active' || normalized === 'ativo') {
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
        <CheckCircle2 size={10} />
        Ativo
      </span>
    );
  }
  if (normalized === 'pending' || normalized === 'pendente') {
    return (
      <span className="inline-flex items-center gap-1 px-3 py-1 bg-orange-100 text-orange-700 rounded-lg text-[10px] font-black uppercase tracking-wider">
        <Clock size={10} />
        Pendente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-3 py-1 bg-gray-100 text-gray-500 rounded-lg text-[10px] font-black uppercase tracking-wider">
      {status || 'Indefinido'}
    </span>
  );
}

export default function AdminB2BPage() {
  const [partners, setPartners] = useState<B2BPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  async function fetchPartners() {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchB2BPartnersAction();
      if (!result.success) throw new Error(result.error || 'Erro ao carregar parceiros B2B.');
      setPartners(result.data ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar parceiros B2B.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPartners();
  }, []);

  const total = partners.length;
  const active = partners.filter(
    (p) => p.status?.toLowerCase() === 'active' || p.status?.toLowerCase() === 'ativo'
  ).length;
  const pending = partners.filter(
    (p) => p.status?.toLowerCase() === 'pending' || p.status?.toLowerCase() === 'pendente'
  ).length;

  const filtered = partners.filter((p) => {
    const q = search.toLowerCase();
    return (
      !q ||
      p.full_name?.toLowerCase().includes(q) ||
      p.business_name?.toLowerCase().includes(q) ||
      p.email?.toLowerCase().includes(q) ||
      p.cpf_cnpj?.includes(q)
    );
  });

  return (
    <div className="space-y-8">

      {/* Header */}
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-black text-gray-900 leading-tight">B2B & Atacado</h2>
          <p className="text-gray-500 mt-1 font-medium">Parceiros com perfil B2B ou atacadista cadastrados na plataforma.</p>
        </div>
        <button
          onClick={fetchPartners}
          disabled={loading}
          className="flex items-center gap-2 bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white px-4 py-2 rounded-xl font-bold text-sm transition-all"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-green-50 rounded-xl text-green-700">
            <Users size={24} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Total</p>
            {loading ? (
              <div className="h-8 w-12 bg-gray-100 animate-pulse rounded mt-1" />
            ) : (
              <p className="text-3xl font-black text-gray-900 leading-none">{total}</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-green-50 rounded-xl text-green-700">
            <CheckCircle2 size={24} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Ativos</p>
            {loading ? (
              <div className="h-8 w-12 bg-gray-100 animate-pulse rounded mt-1" />
            ) : (
              <p className="text-3xl font-black text-green-700 leading-none">{active}</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-orange-50 rounded-xl text-orange-600">
            <Clock size={24} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Pendentes</p>
            {loading ? (
              <div className="h-8 w-12 bg-gray-100 animate-pulse rounded mt-1" />
            ) : (
              <p className="text-3xl font-black text-orange-600 leading-none">{pending}</p>
            )}
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100">
          <h3 className="text-lg font-black text-gray-900">Parceiros B2B & Atacadistas</h3>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por nome, CNPJ, e-mail..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-green-600/20 focus:border-green-600 transition-all"
            />
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <Loader2 size={32} className="animate-spin text-green-700" />
            <p className="text-sm font-medium">Carregando parceiros...</p>
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-red-500">
            <AlertCircle size={32} />
            <p className="text-sm font-medium">{error}</p>
            <button
              onClick={fetchPartners}
              className="text-xs font-bold text-green-700 underline hover:no-underline"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <Building2 size={40} className="text-gray-300" />
            <p className="text-sm font-medium">
              {search ? 'Nenhum resultado para essa busca.' : 'Nenhum parceiro B2B encontrado.'}
            </p>
          </div>
        )}

        {/* Cards — mobile/tablet */}
        {!loading && !error && filtered.length > 0 && (
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map((partner) => {
              const displayName = partner.business_name || partner.full_name || '—';
              const initials = displayName
                .split(' ')
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() ?? '')
                .join('');
              return (
                <div key={`card-${partner.id}`} className="p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-green-50 text-green-700 flex items-center justify-center text-xs font-black shrink-0">
                      {initials || <Building2 size={14} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-gray-900 text-sm truncate">{displayName}</p>
                      <p className="text-[11px] text-gray-400 truncate">{partner.email}</p>
                    </div>
                    <StatusBadge status={partner.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                      partner.user_type === 'atacadista'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-green-100 text-green-700'
                    }`}>
                      {partner.user_type === 'atacadista' ? 'Atacadista' : 'B2B'}
                    </span>
                    <span className="text-sm font-medium text-gray-700 font-mono">
                      {formatCNPJ(partner.cpf_cnpj)}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-gray-700">
                    <span className="flex items-center gap-1 text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5"><CreditCard size={11} /> Limite de Crédito</span>
                    {formatCreditLimit(partner)}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        {/* Tabela — md e acima */}
        {!loading && !error && filtered.length > 0 && (
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <th className="px-6 py-4">Empresa / Nome</th>
                  <th className="px-4 py-4">CNPJ / CPF</th>
                  <th className="px-4 py-4">Tipo</th>
                  <th className="px-4 py-4">
                    <span className="flex items-center gap-1"><CreditCard size={12} /> Limite de Crédito</span>
                  </th>
                  <th className="px-6 py-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((partner) => {
                  const displayName = partner.business_name || partner.full_name || '—';
                  const initials = displayName
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() ?? '')
                    .join('');

                  return (
                    <tr key={partner.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-green-50 text-green-700 flex items-center justify-center text-xs font-black shrink-0">
                            {initials || <Building2 size={14} />}
                          </div>
                          <div>
                            <p className="font-black text-gray-900 text-sm">{displayName}</p>
                            <p className="text-[11px] text-gray-400">{partner.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-sm font-medium text-gray-700 font-mono">
                          {formatCNPJ(partner.cpf_cnpj)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                          partner.user_type === 'atacadista'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-green-100 text-green-700'
                        }`}>
                          {partner.user_type === 'atacadista' ? 'Atacadista' : 'B2B'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-sm font-bold text-gray-700">{formatCreditLimit(partner)}</span>
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={partner.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-6 py-3 border-t border-gray-50 text-xs text-gray-400 font-medium">
              {filtered.length} {filtered.length === 1 ? 'parceiro encontrado' : 'parceiros encontrados'}
              {search && partners.length !== filtered.length && ` de ${partners.length} no total`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
