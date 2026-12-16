'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Search, X, RefreshCw, ChevronDown, Package, Clock, CheckCircle2,
  XCircle, Truck, ShoppingBag, User, MapPin, CreditCard, Calendar,
  Phone, Mail, Filter, Eye, TrendingUp, AlertCircle,
} from 'lucide-react';
import { fetchAdminAllOrdersAction, updateLogisticsOrderStatusAction } from '@/actions/logistica';

// ─── Types ────────────────────────────────────────────────────────────────────
type OrderItem = {
  product_title: string;
  product_image: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  producer_id: string | null;
  producer_name: string | null;
};

type Order = {
  id: string;
  order_number: string;
  status: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  delivery_method: string | null;
  payment_method: string | null;
  total_amount: number;
  subtotal: number | null;
  delivery_fee: number | null;
  service_fee: number | null;
  discount_amount: number | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  delivery_address: Record<string, any> | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  tracking_url: string | null;
  items: OrderItem[];
};

// ─── Constants ────────────────────────────────────────────────────────────────
const ALL_STATUSES = [
  { key: 'pendente',            label: 'Pendente',         color: 'bg-yellow-100 text-yellow-700',  dot: 'bg-yellow-400' },
  { key: 'aguardando_pagamento',label: 'Aguard. Pgto',     color: 'bg-orange-100 text-orange-700',  dot: 'bg-orange-400' },
  { key: 'pago',                label: 'Pago',             color: 'bg-blue-100 text-blue-700',      dot: 'bg-blue-400' },
  { key: 'confirmado',          label: 'Confirmado',       color: 'bg-indigo-100 text-indigo-700',  dot: 'bg-indigo-400' },
  { key: 'preparando',          label: 'Preparando',       color: 'bg-purple-100 text-purple-700',  dot: 'bg-purple-400' },
  { key: 'saiu_para_entrega',   label: 'Em Entrega',       color: 'bg-cyan-100 text-cyan-700',      dot: 'bg-cyan-400' },
  { key: 'entregue',            label: 'Entregue',         color: 'bg-green-100 text-green-700',    dot: 'bg-green-500' },
  { key: 'cancelado',           label: 'Cancelado',        color: 'bg-red-100 text-red-600',        dot: 'bg-red-400' },
  { key: 'reembolsado',         label: 'Reembolsado',      color: 'bg-gray-100 text-gray-600',      dot: 'bg-gray-400' },
];

const FUNNEL_ORDER = ['pendente', 'aguardando_pagamento', 'pago', 'confirmado', 'preparando', 'saiu_para_entrega', 'entregue'];

function statusInfo(s: string) {
  return ALL_STATUSES.find((x) => x.key === s) ?? { key: s, label: s, color: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' };
}

const money = (v: number | null | undefined) =>
  v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtDateShort(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function deliveryLabel(m: string | null) {
  if (!m) return '—';
  const map: Record<string, string> = { entrega: 'Entrega', retirada: 'Retirada', pickup: 'Retirada', delivery: 'Entrega', motoboy: 'Motoboy' };
  return map[m.toLowerCase()] ?? m;
}

function paymentLabel(m: string | null) {
  if (!m) return '—';
  const map: Record<string, string> = { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto', dinheiro: 'Dinheiro', online: 'Online' };
  return map[m.toLowerCase()] ?? m;
}

// ─── Order Detail Modal ───────────────────────────────────────────────────────
function OrderModal({ order, onClose, onStatusUpdate }: { order: Order; onClose: () => void; onStatusUpdate: (id: string, status: string) => void }) {
  const [selectedStatus, setSelectedStatus] = useState(order.status);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const info = statusInfo(order.status);

  const handleSaveStatus = async () => {
    if (selectedStatus === order.status) return;
    setSaving(true);
    try {
      await updateLogisticsOrderStatusAction(order.id, selectedStatus);
      onStatusUpdate(order.id, selectedStatus);
      setSaveMsg('Status atualizado!');
      setTimeout(() => setSaveMsg(''), 2500);
    } catch {
      setSaveMsg('Erro ao salvar');
    }
    setSaving(false);
  };

  const addr = order.delivery_address;
  const producerNames = [...new Set(order.items.map((i) => i.producer_name).filter(Boolean))];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        style={{ width: '90vw', height: '90vh' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#efeee9] bg-[#fbfaf5] shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <div>
              <p className="text-xs font-bold text-[#707a6f] uppercase tracking-widest">Pedido</p>
              <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
                #{order.order_number || order.id.slice(0, 8).toUpperCase()}
              </h2>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${info.color}`}>
              <span className={`w-2 h-2 rounded-full ${info.dot}`} />
              {info.label}
            </span>
          </div>
          <button
            onClick={onClose}
            className="ml-4 shrink-0 w-10 h-10 rounded-xl bg-white border border-[#efeee9] flex items-center justify-center text-[#707a6f] hover:text-red-500 hover:border-red-200 transition-colors shadow-sm"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

            {/* Left: Customer + Delivery + Status */}
            <div className="xl:col-span-1 flex flex-col gap-5">

              {/* Customer */}
              <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9]">
                <h3 className="text-sm font-black text-[#707a6f] uppercase tracking-widest mb-4 flex items-center gap-2">
                  <User size={14} /> Cliente
                </h3>
                <p className="font-black text-[#1b1c19] text-base">{order.customer_name ?? '—'}</p>
                {order.customer_email && (
                  <a href={`mailto:${order.customer_email}`} className="flex items-center gap-1.5 text-sm text-[#125d30] font-medium mt-1 hover:underline">
                    <Mail size={13} /> {order.customer_email}
                  </a>
                )}
              </div>

              {/* Delivery */}
              <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9]">
                <h3 className="text-sm font-black text-[#707a6f] uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Truck size={14} /> Entrega
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#707a6f] font-medium">Método</span>
                    <span className="font-bold text-[#1b1c19]">{deliveryLabel(order.delivery_method)}</span>
                  </div>
                  {order.scheduled_date && (
                    <div className="flex justify-between">
                      <span className="text-[#707a6f] font-medium">Agendado</span>
                      <span className="font-bold text-[#1b1c19]">
                        {new Date(order.scheduled_date).toLocaleDateString('pt-BR')} {order.scheduled_time ?? ''}
                      </span>
                    </div>
                  )}
                  {addr && (
                    <div className="mt-3 pt-3 border-t border-[#efeee9]">
                      <p className="text-[#707a6f] font-medium mb-1 flex items-center gap-1"><MapPin size={12} /> Endereço</p>
                      <p className="font-bold text-[#1b1c19] leading-relaxed">
                        {[addr.rua || addr.street, addr.numero || addr.number, addr.complemento || addr.complement].filter(Boolean).join(', ')}
                      </p>
                      <p className="text-[#707a6f] text-xs mt-0.5">
                        {[addr.bairro || addr.neighborhood, addr.cidade || addr.city, addr.estado || addr.state].filter(Boolean).join(' · ')}
                        {(addr.cep || addr.zip) && ` · CEP ${addr.cep || addr.zip}`}
                      </p>
                    </div>
                  )}
                  {order.tracking_url && (
                    <a href={order.tracking_url} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-1.5 text-[#125d30] font-bold text-xs hover:underline">
                      <MapPin size={12} /> Rastrear entrega
                    </a>
                  )}
                </div>
              </div>

              {/* Payment */}
              <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9]">
                <h3 className="text-sm font-black text-[#707a6f] uppercase tracking-widest mb-4 flex items-center gap-2">
                  <CreditCard size={14} /> Pagamento
                </h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#707a6f] font-medium">Método</span>
                    <span className="font-bold text-[#1b1c19]">{paymentLabel(order.payment_method)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#707a6f] font-medium">Pago em</span>
                    <span className="font-bold text-[#1b1c19]">{fmtDate(order.paid_at)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#707a6f] font-medium">Criado em</span>
                    <span className="font-bold text-[#1b1c19]">{fmtDate(order.created_at)}</span>
                  </div>
                </div>
              </div>

              {/* Status Update */}
              <div className="bg-white rounded-2xl p-5 border-2 border-[#125d30]/20">
                <h3 className="text-sm font-black text-[#1b1c19] uppercase tracking-widest mb-4 flex items-center gap-2">
                  <RefreshCw size={14} /> Atualizar Status
                </h3>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full border border-[#efeee9] rounded-xl px-3 py-2.5 text-sm font-bold text-[#1b1c19] bg-[#fbfaf5] outline-none focus:border-[#125d30] mb-3"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
                <button
                  onClick={handleSaveStatus}
                  disabled={saving || selectedStatus === order.status}
                  className="w-full bg-[#125d30] text-white py-2.5 rounded-xl font-bold text-sm hover:bg-[#0e4a26] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {saving ? 'Salvando…' : 'Salvar Status'}
                </button>
                {saveMsg && <p className="text-center text-xs font-bold text-green-600 mt-2">{saveMsg}</p>}
              </div>
            </div>

            {/* Right: Items + Financials */}
            <div className="xl:col-span-2 flex flex-col gap-5">

              {/* Feirantes */}
              {producerNames.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {producerNames.map((n, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 bg-green-50 text-green-700 border border-green-200 text-xs font-black px-3 py-1.5 rounded-full">
                      <ShoppingBag size={11} /> {n}
                    </span>
                  ))}
                </div>
              )}

              {/* Items table */}
              <div className="bg-[#fbfaf5] rounded-2xl border border-[#efeee9] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#efeee9]">
                  <h3 className="text-sm font-black text-[#707a6f] uppercase tracking-widest flex items-center gap-2">
                    <Package size={14} /> Itens do Pedido ({order.items.length})
                  </h3>
                </div>
                {order.items.length === 0 ? (
                  <p className="text-center text-sm text-[#707a6f] py-8 font-medium">Nenhum item registrado.</p>
                ) : (
                  <div className="divide-y divide-[#efeee9]">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-4 px-5 py-4">
                        {item.product_image ? (
                          <img src={item.product_image} alt={item.product_title} className="w-12 h-12 rounded-xl object-cover border border-[#efeee9] shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#efeee9] flex items-center justify-center shrink-0 text-xl">🥬</div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-[#1b1c19] text-sm truncate">{item.product_title}</p>
                          {item.producer_name && (
                            <p className="text-xs text-[#707a6f] font-medium">por {item.producer_name}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs text-[#707a6f] font-medium">{item.quantity}× {money(item.unit_price)}</p>
                          <p className="font-black text-[#1b1c19] text-sm">{money(item.total_price)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Financial summary */}
              <div className="bg-white rounded-2xl border border-[#efeee9] p-5">
                <h3 className="text-sm font-black text-[#707a6f] uppercase tracking-widest mb-4 flex items-center gap-2">
                  <TrendingUp size={14} /> Resumo Financeiro
                </h3>
                <div className="space-y-2 text-sm">
                  {[
                    ['Subtotal dos itens', money(order.subtotal)],
                    ['Taxa de entrega', money(order.delivery_fee)],
                    ['Taxa de serviço', money(order.service_fee)],
                    ['Desconto', order.discount_amount ? `- ${money(order.discount_amount)}` : '—'],
                  ].map(([label, val]) => (
                    <div key={label} className="flex justify-between">
                      <span className="text-[#707a6f] font-medium">{label}</span>
                      <span className="font-bold text-[#1b1c19]">{val}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-3 border-t border-[#efeee9] mt-2">
                    <span className="font-black text-[#1b1c19]">Total</span>
                    <span className="font-black text-[#125d30] text-lg">{money(order.total_amount)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AdminPedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [selected, setSelected] = useState<Order | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminAllOrdersAction();
      setOrders(data as Order[]);
    } catch (e: any) {
      setError(e.message ?? 'Erro ao carregar pedidos');
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleStatusUpdate = (id: string, status: string) => {
    setOrders((prev) => prev.map((o) => o.id === id ? { ...o, status } : o));
    setSelected((prev) => prev?.id === id ? { ...prev, status } : prev);
  };

  // Funnel counts
  const funnelCounts = FUNNEL_ORDER.map((k) => {
    const si = statusInfo(k);
    return { ...si, count: orders.filter((o) => o.status === k).length };
  });
  const cancelledCount = orders.filter((o) => o.status === 'cancelado' || o.status === 'reembolsado').length;

  const filtered = orders.filter((o) => {
    const matchStatus = statusFilter === 'todos' || o.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q
      || (o.order_number ?? '').toLowerCase().includes(q)
      || (o.customer_name ?? '').toLowerCase().includes(q)
      || (o.customer_email ?? '').toLowerCase().includes(q)
      || o.id.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <div className="p-6 md:p-10 font-['Be_Vietnam_Pro'] w-full min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
            Painel de Pedidos
          </h1>
          <p className="text-[#707a6f] font-medium mt-1">
            Acompanhe e gerencie todos os pedidos da plataforma
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 bg-white border border-[#efeee9] text-[#707a6f] px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-[#fbfaf5] transition-colors shadow-sm disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Funnel KPIs */}
      <div className="mb-8">
        <h2 className="text-sm font-black text-[#707a6f] uppercase tracking-widest mb-4">Funil de Pedidos</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {funnelCounts.map((f, i) => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(statusFilter === f.key ? 'todos' : f.key)}
              className={`p-3 rounded-2xl border text-left transition-all ${
                statusFilter === f.key
                  ? 'border-[#125d30] bg-[#125d30] text-white shadow-md'
                  : 'border-[#efeee9] bg-white hover:border-[#125d30]/30 hover:shadow-sm'
              }`}
            >
              <p className={`text-2xl font-black ${statusFilter === f.key ? 'text-white' : 'text-[#1b1c19]'}`}>{f.count}</p>
              <p className={`text-xs font-bold mt-0.5 truncate ${statusFilter === f.key ? 'text-white/80' : 'text-[#707a6f]'}`}>{f.label}</p>
              {i < funnelCounts.length - 1 && (
                <div className="hidden lg:flex absolute right-0 top-1/2 -translate-y-1/2 text-[#efeee9]" />
              )}
            </button>
          ))}
          {/* Cancelled */}
          <button
            onClick={() => setStatusFilter(statusFilter === 'cancelado' ? 'todos' : 'cancelado')}
            className={`p-3 rounded-2xl border text-left transition-all ${
              statusFilter === 'cancelado'
                ? 'border-red-500 bg-red-500 text-white shadow-md'
                : 'border-[#efeee9] bg-white hover:border-red-200 hover:shadow-sm'
            }`}
          >
            <p className={`text-2xl font-black ${statusFilter === 'cancelado' ? 'text-white' : 'text-red-500'}`}>{cancelledCount}</p>
            <p className={`text-xs font-bold mt-0.5 ${statusFilter === 'cancelado' ? 'text-white/80' : 'text-[#707a6f]'}`}>Cancelados</p>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#707a6f]" />
          <input
            type="text"
            placeholder="Buscar por nº pedido, cliente ou e-mail…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-[#efeee9] rounded-xl text-sm font-medium text-[#1b1c19] bg-white outline-none focus:border-[#125d30] placeholder:text-[#aaa]"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#aaa] hover:text-[#1b1c19]">
              <X size={14} />
            </button>
          )}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-[#efeee9] rounded-xl px-3 py-2.5 text-sm font-bold text-[#707a6f] bg-white outline-none focus:border-[#125d30] appearance-none sm:w-52"
        >
          <option value="todos">Todos os status</option>
          {ALL_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4 mb-6">
          <AlertCircle size={18} /> <span className="font-bold text-sm">{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-[#efeee9] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-24 gap-3 text-[#707a6f]">
            <RefreshCw size={20} className="animate-spin" />
            <span className="font-bold">Carregando pedidos…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24">
            <ShoppingBag size={40} className="mx-auto mb-4 text-[#efeee9]" />
            <p className="font-black text-[#1b1c19]">Nenhum pedido encontrado</p>
            <p className="text-sm text-[#707a6f] mt-1 font-medium">
              {search || statusFilter !== 'todos' ? 'Tente ajustar os filtros.' : 'Ainda não há pedidos na plataforma.'}
            </p>
          </div>
        ) : (
          <>
            {/* Table header */}
            <div className="hidden md:grid grid-cols-[1fr_1.5fr_1fr_1fr_1fr_80px] gap-4 px-6 py-3 bg-[#fbfaf5] border-b border-[#efeee9] text-xs font-black text-[#707a6f] uppercase tracking-widest">
              <span>Pedido</span>
              <span>Cliente</span>
              <span>Feirante(s)</span>
              <span>Total</span>
              <span>Status</span>
              <span />
            </div>
            <div className="divide-y divide-[#efeee9]">
              {filtered.map((o) => {
                const si = statusInfo(o.status);
                const producers = [...new Set(o.items.map((i) => i.producer_name).filter(Boolean))];
                return (
                  <div
                    key={o.id}
                    onClick={() => setSelected(o)}
                    className="grid grid-cols-1 md:grid-cols-[1fr_1.5fr_1fr_1fr_1fr_80px] gap-2 md:gap-4 px-6 py-4 hover:bg-[#fbfaf5] cursor-pointer transition-colors items-center group"
                  >
                    {/* Order # + date */}
                    <div>
                      <p className="font-black text-[#1b1c19] text-sm">
                        #{o.order_number || o.id.slice(0, 8).toUpperCase()}
                      </p>
                      <p className="text-xs text-[#707a6f] font-medium">{fmtDateShort(o.created_at)}</p>
                    </div>
                    {/* Customer */}
                    <div className="min-w-0">
                      <p className="font-bold text-[#1b1c19] text-sm truncate">{o.customer_name ?? '—'}</p>
                      <p className="text-xs text-[#707a6f] font-medium truncate">{o.customer_email ?? ''}</p>
                    </div>
                    {/* Producers */}
                    <div className="flex flex-wrap gap-1 min-w-0">
                      {producers.length === 0 ? (
                        <span className="text-xs text-[#aaa]">—</span>
                      ) : producers.slice(0, 2).map((p, i) => (
                        <span key={i} className="text-xs font-bold bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full truncate max-w-[100px]">{p}</span>
                      ))}
                      {producers.length > 2 && (
                        <span className="text-xs text-[#707a6f] font-bold">+{producers.length - 2}</span>
                      )}
                    </div>
                    {/* Total */}
                    <div>
                      <p className="font-black text-[#1b1c19] text-sm">{money(o.total_amount)}</p>
                      <p className="text-xs text-[#707a6f] font-medium">{o.items.length} {o.items.length === 1 ? 'item' : 'itens'}</p>
                    </div>
                    {/* Status */}
                    <div>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${si.color}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${si.dot}`} />
                        {si.label}
                      </span>
                    </div>
                    {/* Open */}
                    <div className="flex justify-end">
                      <button
                        className="w-8 h-8 rounded-xl border border-[#efeee9] bg-white flex items-center justify-center text-[#707a6f] group-hover:border-[#125d30] group-hover:text-[#125d30] transition-colors shadow-sm"
                        onClick={(e) => { e.stopPropagation(); setSelected(o); }}
                        aria-label="Ver detalhes"
                      >
                        <Eye size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-6 py-3 border-t border-[#efeee9] bg-[#fbfaf5] text-xs font-bold text-[#707a6f]">
              {filtered.length} pedido{filtered.length !== 1 ? 's' : ''} exibido{filtered.length !== 1 ? 's' : ''}
              {statusFilter !== 'todos' || search ? ` (de ${orders.length} total)` : ''}
            </div>
          </>
        )}
      </div>

      {/* Modal */}
      {selected && (
        <OrderModal
          order={selected}
          onClose={() => setSelected(null)}
          onStatusUpdate={handleStatusUpdate}
        />
      )}
    </div>
  );
}
