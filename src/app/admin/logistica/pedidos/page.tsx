'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Package,
  ChevronRight,
  Loader2,
  RefreshCw,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  Truck,
  Search,
  Filter,
  ChevronDown,
} from 'lucide-react';
import Link from 'next/link';
import { fetchLogisticsOrdersAction, updateLogisticsOrderStatusAction, updateDeliveryCostAction } from '@/actions/logistica';
import { PAID_ORDER_STATUSES } from '@/lib/orderStatus';

type Order = {
  id: string;
  order_number: string;
  status: string;
  delivery_method: string | null;
  total_amount: number;
  subtotal: number | null;      // itens dos feirantes
  delivery_fee: number | null;  // frete (empresa de logística)
  service_fee: number | null;   // taxa de serviço da plataforma
  discount_amount: number | null;
  seller_payout: number | null; // repasse líquido aos feirantes
  delivery_cost: number | null; // custo real da entrega (corrida + taxa adm. da logística)
  cost_supported: boolean;      // false = coluna delivery_cost ainda não existe no banco
  items_count: number;
  created_at: string;
  updated_at: string;
};

const money = (v: number | null | undefined) =>
  v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Frete só é receita depois que o pedido é pago; pedido cancelado/não pago não gera
// receita de frete, mas o custo da entrega, se informado, continua sendo gasto.
const PAID_EXTRA = ['processando', 'processing', 'enviado', 'shipped', 'concluido', 'completed', 'delivered', 'confirmed'];
const isPaid = (status: string) => PAID_ORDER_STATUSES.includes(status) || PAID_EXTRA.includes(status);

function freightResult(o: Order): number | null {
  if (o.delivery_cost == null) return null; // sem custo informado, não há resultado
  const revenue = isPaid(o.status) ? Number(o.delivery_fee) || 0 : 0;
  return revenue - o.delivery_cost;
}

function CostInput({ order, onSaved }: { order: Order; onSaved: (cost: number | null) => void }) {
  const [value, setValue] = useState(order.delivery_cost != null ? String(order.delivery_cost).replace('.', ',') : '');
  const [state, setState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [msg, setMsg] = useState('');

  const save = async () => {
    const raw = value.trim().replace(',', '.');
    const cost = raw === '' ? null : Number(raw);
    if (cost === order.delivery_cost) return; // nada mudou
    setState('saving');
    const res = await updateDeliveryCostAction(order.id, cost);
    if (res.success) { setState('idle'); setMsg(''); onSaved(cost); }
    else { setState('error'); setMsg(res.error ?? 'Erro ao salvar.'); }
  };

  return (
    <div>
      <div className="relative">
        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">R$</span>
        <input
          inputMode="decimal"
          value={value}
          disabled={!order.cost_supported || state === 'saving'}
          placeholder="0,00"
          onChange={e => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
          aria-label={`Custo da entrega do pedido ${order.order_number}`}
          className={`w-24 pl-7 pr-2 py-1.5 rounded-lg border text-xs font-bold text-right focus:outline-none focus:ring-2 focus:ring-green-700/20 ${state === 'error' ? 'border-red-300' : 'border-gray-200'}`}
        />
      </div>
      {state === 'error' && <p className="text-[10px] font-bold text-red-600 mt-1 max-w-[180px]">{msg}</p>}
    </div>
  );
}

function ResultBadge({ order }: { order: Order }) {
  const r = freightResult(order);
  if (r == null) return <span className="text-xs text-gray-300 font-medium">informe o custo</span>;
  return (
    <span className={`text-sm font-black whitespace-nowrap ${r >= 0 ? 'text-green-700' : 'text-red-600'}`}>
      {r >= 0 ? '+' : '-'} {money(Math.abs(r))}
    </span>
  );
}

const STATUS_LABELS: Record<string, string> = {
  pending: 'Aguardando',
  confirmado: 'Confirmado',
  confirmed: 'Confirmado',
  processando: 'Processando',
  processing: 'Processando',
  enviado: 'Em Entrega',
  shipped: 'Em Entrega',
  entregue: 'Entregue',
  delivered: 'Entregue',
  concluido: 'Concluído',
  completed: 'Concluído',
  cancelado: 'Cancelado',
  cancelled: 'Cancelado',
};

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700',
  confirmado: 'bg-blue-50 text-blue-700',
  confirmed: 'bg-blue-50 text-blue-700',
  processando: 'bg-purple-50 text-purple-700',
  processing: 'bg-purple-50 text-purple-700',
  enviado: 'bg-orange-50 text-orange-700',
  shipped: 'bg-orange-50 text-orange-700',
  entregue: 'bg-green-50 text-green-700',
  delivered: 'bg-green-50 text-green-700',
  concluido: 'bg-green-50 text-green-700',
  completed: 'bg-green-50 text-green-700',
  cancelado: 'bg-red-50 text-red-500',
  cancelled: 'bg-red-50 text-red-500',
};

const DELIVERY_TYPE_LABEL: Record<string, string> = {
  delivery: 'Entrega',
  pickup: 'Retirada',
  retirada: 'Retirada',
};

const NEXT_STATUS: Record<string, string> = {
  pending: 'confirmed',
  confirmed: 'shipped',
  confirmado: 'enviado',
  processing: 'shipped',
  processando: 'enviado',
  shipped: 'delivered',
  enviado: 'entregue',
};

const NEXT_STATUS_LABEL: Record<string, string> = {
  pending: 'Confirmar',
  confirmed: 'Enviar',
  confirmado: 'Enviar',
  processing: 'Enviar',
  processando: 'Enviar',
  shipped: 'Marcar Entregue',
  enviado: 'Marcar Entregue',
};

const FILTER_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'pending', label: 'Aguardando' },
  { value: 'confirmed', label: 'Confirmado' },
  { value: 'shipped', label: 'Em Entrega' },
  { value: 'delivered', label: 'Entregue' },
  { value: 'cancelled', label: 'Cancelado' },
];

function normalizeStatus(status: string): string {
  const map: Record<string, string> = {
    confirmado: 'confirmed',
    processando: 'processing',
    enviado: 'shipped',
    entregue: 'delivered',
    concluido: 'delivered',
    completed: 'delivered',
    cancelado: 'cancelled',
  };
  return map[status] ?? status;
}

export default function AdminPedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLogisticsOrdersAction();
      const mapped = (data ?? []).map((o: any) => ({
        ...o,
        items_count: (o.order_items ?? []).reduce((s: number, i: any) => s + (i.quantity || 0), 0),
      }));
      setOrders(mapped);
    } catch (e: any) {
      setError(e?.message ?? 'Erro ao carregar pedidos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleAdvanceStatus = async (order: Order) => {
    const next = NEXT_STATUS[order.status];
    if (!next) return;
    setUpdatingId(order.id);
    try {
      await updateLogisticsOrderStatusAction(order.id, next);
      setOrders(prev =>
        prev.map(o => (o.id === order.id ? { ...o, status: next } : o))
      );
    } catch (err: any) {
      alert('Erro ao avançar status do pedido: ' + (err?.message || 'Tente novamente.'));
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = orders.filter(o => {
    const norm = normalizeStatus(o.status);
    if (filter !== 'all' && norm !== filter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!o.order_number?.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // Resultado do frete: só pedidos filtrados com custo informado entram na conta.
  const withCost = filtered.filter(o => o.delivery_cost != null);
  const freightRevenue = withCost.reduce((s, o) => s + (isPaid(o.status) ? Number(o.delivery_fee) || 0 : 0), 0);
  const freightCost = withCost.reduce((s, o) => s + (o.delivery_cost ?? 0), 0);
  const freightProfit = freightRevenue - freightCost;
  const costUnsupported = orders.length > 0 && !orders[0].cost_supported;

  // Stats
  const total = orders.length;
  const pending = orders.filter(o => ['pending'].includes(normalizeStatus(o.status))).length;
  const inTransit = orders.filter(o => ['shipped', 'confirmed', 'processing'].includes(normalizeStatus(o.status))).length;
  const delivered = orders.filter(o => ['delivered'].includes(normalizeStatus(o.status))).length;
  const cancelled = orders.filter(o => normalizeStatus(o.status) === 'cancelled').length;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/overview" className="hover:text-green-700 transition-colors">Admin</Link>
        <ChevronRight size={14} />
        <Link href="/admin/logistica" className="hover:text-green-700 transition-colors">Logística</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Acompanhamento de Pedidos</span>
      </div>

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-2xl">
          <h1 className="text-[42px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Acompanhamento de Pedidos
          </h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Gerencie e acompanhe o status de entrega dos pedidos realizados no marketplace.
          </p>
        </div>
        <button
          onClick={fetchOrders}
          disabled={loading}
          className="flex items-center gap-2 px-6 py-3 bg-white border border-gray-200 rounded-xl font-bold text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        {[
          { label: 'Total de Pedidos', value: loading ? '—' : total, icon: Package, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Aguardando', value: loading ? '—' : pending, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50' },
          { label: 'Em Entrega', value: loading ? '—' : inTransit, icon: Truck, color: 'text-orange-600', bg: 'bg-orange-50' },
          { label: 'Entregues', value: loading ? '—' : delivered, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
        ].map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
            <div className={`p-3 ${stat.bg} ${stat.color} rounded-2xl w-fit`}>
              <stat.icon size={20} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{stat.label}</p>
              <h3 className="text-2xl font-black text-gray-900 leading-none mt-1">{String(stat.value)}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* Resultado do frete (pedidos filtrados que já têm o custo da entrega informado) */}
      <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Resultado do frete</p>
            <p className="text-xs text-gray-500 font-medium mt-1">
              {withCost.length} de {filtered.length} pedidos com custo informado. O frete só conta depois de pago.
            </p>
          </div>
          <div className="flex flex-wrap gap-8">
            <div><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Frete cobrado</p><p className="text-xl font-black text-gray-900">{money(freightRevenue)}</p></div>
            <div><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Custo da logística</p><p className="text-xl font-black text-gray-900">{money(freightCost)}</p></div>
            <div><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Resultado</p><p className={`text-xl font-black ${freightProfit >= 0 ? 'text-green-700' : 'text-red-600'}`}>{freightProfit >= 0 ? '+' : '-'} {money(Math.abs(freightProfit))}</p></div>
          </div>
        </div>
        {costUnsupported && (
          <p role="alert" className="mt-4 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
            O registro de custo individual desta entrega ainda não está disponível para este pedido.
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-xl">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar por nº do pedido…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-700/20"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {FILTER_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              className={`px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${
                filter === opt.value
                  ? 'bg-green-700 text-white'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-black text-gray-900 flex items-center gap-2">
            <Package size={18} className="text-green-700" />
            Pedidos
          </h2>
          {!loading && (
            <span className="text-xs font-bold text-gray-400">
              {filtered.length} pedido{filtered.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Loader2 size={32} className="animate-spin text-green-700" />
            <p className="text-sm font-medium text-gray-400">Carregando pedidos…</p>
          </div>
        )}

        {!loading && error && (
          <div className="flex flex-col items-center justify-center py-16 gap-4 px-6">
            <div className="p-4 bg-red-50 rounded-2xl">
              <AlertCircle size={28} className="text-red-500" />
            </div>
            <div className="text-center">
              <p className="font-black text-gray-900 text-sm">Erro ao carregar pedidos</p>
              <p className="text-xs text-gray-400 mt-1">{error}</p>
            </div>
            <button
              onClick={fetchOrders}
              className="px-4 py-2 bg-green-700 text-white rounded-xl text-sm font-bold"
            >
              Tentar Novamente
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="p-4 bg-gray-50 rounded-2xl">
              <Package size={32} className="text-gray-300" />
            </div>
            <p className="font-black text-gray-900 text-sm">Nenhum pedido encontrado</p>
            <p className="text-xs text-gray-400">
              {search || filter !== 'all' ? 'Tente mudar os filtros.' : 'Os pedidos do marketplace aparecerão aqui.'}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <>
          {/* Cards — mobile/tablet */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map(order => {
              const statusLabel = STATUS_LABELS[order.status] ?? order.status;
              const statusColor = STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-600';
              const nextLabel = NEXT_STATUS_LABEL[order.status];
              const isUpdating = updatingId === order.id;

              return (
                <div key={order.id} className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-black text-gray-900 text-sm">
                      #{order.order_number ?? order.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${statusColor}`}>
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 font-medium">
                    <span>
                      {new Date(order.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                      {' '}
                      {new Date(order.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>{DELIVERY_TYPE_LABEL[order.delivery_method ?? ''] ?? order.delivery_method ?? '—'}</span>
                    <span>{order.items_count ?? '—'} item(ns)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-medium text-gray-500">
                    <span>Produtos: <b className="text-gray-800">{money(order.subtotal)}</b></span>
                    <span>Frete: <b className="text-orange-600">{money(order.delivery_fee)}</b></span>
                    <span className="flex items-center gap-1">Custo: <CostInput order={order} onSaved={c => setOrders(prev => prev.map(o => o.id === order.id ? { ...o, delivery_cost: c } : o))} /></span>
                    <span>Resultado: <ResultBadge order={order} /></span>
                    <span>Taxa serviço: <b className="text-gray-800">{money(order.service_fee)}</b></span>
                    <span>Repasse: <b className="text-gray-800">{money(order.seller_payout)}</b></span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-black text-gray-900">
                      {order.total_amount != null
                        ? order.total_amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                        : '—'}
                    </span>
                    {nextLabel ? (
                      <button
                        onClick={() => handleAdvanceStatus(order)}
                        disabled={isUpdating}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-green-700 text-white rounded-lg text-xs font-bold hover:bg-green-800 transition-colors disabled:opacity-50"
                      >
                        {isUpdating
                          ? <Loader2 size={12} className="animate-spin" />
                          : <ChevronRight size={12} />}
                        {nextLabel}
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400 font-medium">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabela — md e acima */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {['Nº Pedido', 'Data', 'Status', 'Tipo de Entrega', 'Itens', 'Produtos (feirantes)', 'Frete cobrado', 'Custo entrega', 'Resultado frete', 'Taxa serviço', 'Repasse feirantes', 'Total', 'Ação'].map(h => (
                    <th key={h} className="px-6 py-3 text-left text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(order => {
                  const statusLabel = STATUS_LABELS[order.status] ?? order.status;
                  const statusColor = STATUS_COLORS[order.status] ?? 'bg-gray-100 text-gray-600';
                  const nextLabel = NEXT_STATUS_LABEL[order.status];
                  const isUpdating = updatingId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <span className="font-black text-gray-900 text-sm">
                          #{order.order_number ?? order.id.slice(0, 8).toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-gray-500 font-medium whitespace-nowrap">
                          {new Date(order.created_at).toLocaleDateString('pt-BR', {
                            day: '2-digit', month: '2-digit', year: '2-digit',
                          })}
                          <span className="text-gray-400 ml-1 text-[11px]">
                            {new Date(order.created_at).toLocaleTimeString('pt-BR', {
                              hour: '2-digit', minute: '2-digit',
                            })}
                          </span>
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${statusColor}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-gray-600 font-medium">
                          {DELIVERY_TYPE_LABEL[order.delivery_method ?? ''] ?? order.delivery_method ?? '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-gray-600 font-medium">
                          {order.items_count ?? '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700 font-medium whitespace-nowrap">{money(order.subtotal)}</td>
                      <td className="px-6 py-4 text-sm text-orange-600 font-bold whitespace-nowrap">{money(order.delivery_fee)}</td>
                      <td className="px-6 py-4"><CostInput order={order} onSaved={c => setOrders(prev => prev.map(o => o.id === order.id ? { ...o, delivery_cost: c } : o))} /></td>
                      <td className="px-6 py-4"><ResultBadge order={order} /></td>
                      <td className="px-6 py-4 text-sm text-gray-700 font-medium whitespace-nowrap">{money(order.service_fee)}</td>
                      <td className="px-6 py-4 text-sm text-gray-700 font-medium whitespace-nowrap">{money(order.seller_payout)}</td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-black text-gray-900">
                          {order.total_amount != null
                            ? order.total_amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                            : '—'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {nextLabel ? (
                          <button
                            onClick={() => handleAdvanceStatus(order)}
                            disabled={isUpdating}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-green-700 text-white rounded-lg text-xs font-bold hover:bg-green-800 transition-colors disabled:opacity-50"
                          >
                            {isUpdating
                              ? <Loader2 size={12} className="animate-spin" />
                              : <ChevronRight size={12} />}
                            {nextLabel}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400 font-medium">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

    </div>
  );
}
