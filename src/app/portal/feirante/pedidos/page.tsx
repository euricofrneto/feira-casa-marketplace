'use client';

import React, { useState, useEffect } from 'react';
import {
  Search, X, MapPin, Package, User, Phone, Check,
  Calculator, Wallet, MessageCircle, LayoutList, Columns,
  CheckCircle2, Truck, ClipboardCheck, AlertTriangle,
  Building2, ShoppingBag,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getVendorOrdersAction, updateOrderStatusAction, type VendorOrder } from '@/actions/purchase';
import { fetchOrderSealsAction, addOrderSealsAction, deleteOrderSealAction } from '@/actions/order_seals';
import { ShieldCheck, Lock, Trash2, Loader2, Camera } from 'lucide-react';

type OrderStatus =
  | 'recebido'
  | 'separando'
  | 'pronto'
  | 'coletado'
  | 'em_entrega'
  | 'entregue'
  | 'na_portaria'
  | 'cancelado';

type FilterStatus = 'todos' | OrderStatus;

// Re-export the server type locally with the extra UI fields
interface Order extends VendorOrder {
  status: OrderStatus;
  porteiro?: string;
  lacre?: string;
  tracking_url?: string;
}

const STATUS_CONFIG: Record<OrderStatus, {
  label: string; bg: string; text: string; dot: string;
  border: string; colBg: string; icon: React.ElementType;
}> = {
  recebido:    { label: 'Recebido',    bg: 'bg-yellow-50',  text: 'text-yellow-800', dot: 'bg-yellow-400',  border: 'border-yellow-200', colBg: 'bg-yellow-50/60',  icon: ShoppingBag    },
  separando:   { label: 'Separando',   bg: 'bg-blue-50',    text: 'text-blue-800',   dot: 'bg-blue-400',    border: 'border-blue-200',   colBg: 'bg-blue-50/60',    icon: Package        },
  pronto:      { label: 'Pronto',      bg: 'bg-indigo-50',  text: 'text-indigo-800', dot: 'bg-indigo-400',  border: 'border-indigo-200', colBg: 'bg-indigo-50/60',  icon: ClipboardCheck },
  coletado:    { label: 'Coletado',    bg: 'bg-orange-50',  text: 'text-orange-800', dot: 'bg-orange-400',  border: 'border-orange-200', colBg: 'bg-orange-50/60',  icon: Truck          },
  em_entrega:  { label: 'Em Entrega',  bg: 'bg-purple-50',  text: 'text-purple-800', dot: 'bg-purple-400',  border: 'border-purple-200', colBg: 'bg-purple-50/60',  icon: Truck          },
  entregue:    { label: 'Entregue',    bg: 'bg-green-50',   text: 'text-green-800',  dot: 'bg-green-400',   border: 'border-green-200',  colBg: 'bg-green-50/60',   icon: CheckCircle2   },
  na_portaria: { label: 'Na Portaria', bg: 'bg-teal-50',    text: 'text-teal-800',   dot: 'bg-teal-400',    border: 'border-teal-200',   colBg: 'bg-teal-50/60',    icon: Building2      },
  cancelado:   { label: 'Cancelado',   bg: 'bg-red-50',     text: 'text-red-700',    dot: 'bg-red-400',     border: 'border-red-200',    colBg: 'bg-red-50/60',     icon: AlertTriangle  },
};

const KANBAN_FLOW: OrderStatus[] = [
  'recebido', 'separando', 'pronto', 'coletado', 'em_entrega', 'entregue', 'na_portaria', 'cancelado',
];

function mapStatus(dbStatus: string): OrderStatus {
  switch (dbStatus) {
    // Payment pending — visible to vendor as "received"
    case 'aguardando_pagamento': return 'recebido';
    case 'pending':              return 'recebido';
    // Payment confirmed — start picking
    case 'confirmado':           return 'separando';
    case 'confirmed':            return 'separando';
    case 'preparing':            return 'separando';
    // Vendor workflow steps
    case 'pronto':               return 'pronto';
    case 'ready':                return 'pronto';
    case 'coletado':             return 'coletado';
    case 'em_entrega':           return 'em_entrega';
    case 'shipped':              return 'em_entrega';
    case 'entregue':             return 'entregue';
    case 'delivered':            return 'entregue';
    case 'na_portaria':          return 'na_portaria';
    case 'cancelado':            return 'cancelado';
    case 'cancelled':            return 'cancelado';
    default:                     return 'recebido';
  }
}

// Write Portuguese statuses directly — consistent with what the webhook also writes
function mapToDbStatus(status: OrderStatus): string {
  switch (status) {
    case 'recebido':    return 'aguardando_pagamento';
    case 'separando':   return 'confirmado';
    case 'pronto':      return 'pronto';
    case 'coletado':    return 'coletado';
    case 'em_entrega':  return 'em_entrega';
    case 'entregue':    return 'entregue';
    case 'na_portaria': return 'na_portaria';
    case 'cancelado':   return 'cancelado';
    default:            return 'aguardando_pagamento';
  }
}


const NEXT_STATUSES: Partial<Record<OrderStatus, OrderStatus[]>> = {
  recebido:    ['separando', 'cancelado'],
  separando:   ['pronto', 'cancelado'],
  pronto:      ['coletado', 'cancelado'],
  coletado:    ['em_entrega', 'cancelado'],
  em_entrega:  ['entregue', 'na_portaria', 'cancelado'],
  na_portaria: ['entregue'],
};

const TERMINAL_STATUSES: OrderStatus[] = ['entregue', 'na_portaria', 'cancelado'];
const WA_NOTIFY_STATUSES: OrderStatus[] = ['pronto', 'coletado', 'na_portaria', 'entregue'];

function orderTotal(order: Order) {
  return order.items.reduce((s, i) => s + i.qty * i.price, 0);
}

function whatsappLink(phone: string, message: string) {
  const clean = phone.replace(/\D/g, '');
  return `https://wa.me/55${clean}?text=${encodeURIComponent(message)}`;
}

function getWhatsAppMessage(order: Order, toStatus: OrderStatus, porteiro?: string, lacre?: string, tracking_url?: string): string | null {
  const firstName = order.customer.split(' ')[0];
  switch (toStatus) {
    case 'pronto':
      return `✅ Olá ${firstName}! Seu pedido *${order.id}* está PRONTO e lacrado!${lacre ? ` Lacre: *${lacre}*` : ''} Nosso entregador buscará em breve. 🌿 Feira.Casa`;
    case 'coletado':
      return `🚗 Olá ${firstName}! Seu pedido *${order.id}* foi coletado e está a caminho. Fique de olho! 🌿 Feira.Casa${tracking_url ? `\nAcompanhe ao vivo: ${tracking_url}` : ''}`;
    case 'em_entrega':
      return `🚚 Olá ${firstName}! Seu pedido *${order.id}* está a caminho!${tracking_url ? `\nAcompanhe ao vivo: ${tracking_url}` : ''} 🌿 Feira.Casa`;
    case 'na_portaria':
      return `📦 Olá ${firstName}! Seu pedido *${order.id}* foi entregue na portaria${porteiro ? ` com o porteiro *${porteiro}*` : ''}. Por favor, retire quando possível. 🌿 Feira.Casa`;
    case 'entregue':
      return `🎉 Olá ${firstName}! Seu pedido *${order.id}* foi entregue com sucesso! Obrigado por comprar na Feira.Casa. Bom apetite! 🌿`;
    default:
      return null;
  }
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function FeirantePedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [view, setView] = useState<'lista' | 'kanban'>('lista');
  const [activeTab, setActiveTab] = useState<FilterStatus>('todos');
  const [search, setSearch] = useState('');

  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [detailTab, setDetailTab] = useState<'pedido' | 'financeiro'>('pedido');

  const [updateOrder, setUpdateOrder] = useState<Order | null>(null);
  const [newStatus, setNewStatus] = useState<OrderStatus | ''>('');
  const [lacreInput, setLacreInput] = useState('');
  const [porteiroInput, setPorteiroInput] = useState('');
  const [trackingInput, setTrackingInput] = useState('');

  useEffect(() => {
    async function loadOrders() {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id || localStorage.getItem('user_id');
      if (!uid) return;

      const result = await getVendorOrdersAction(uid);
      if (!result.success || !result.orders) return;

      setOrders(
        result.orders.map(o => ({
          ...o,
          status: mapStatus(o.status),
        }))
      );
    }

    loadOrders();
  }, []);

  const TABS: { key: FilterStatus; label: string }[] = [
    { key: 'todos',       label: 'Todos'       },
    { key: 'recebido',    label: 'Recebido'    },
    { key: 'separando',   label: 'Separando'   },
    { key: 'pronto',      label: 'Pronto'      },
    { key: 'coletado',    label: 'Coletado'    },
    { key: 'em_entrega',  label: 'Em Entrega'  },
    { key: 'entregue',    label: 'Entregue'    },
    { key: 'na_portaria', label: 'Na Portaria' },
    { key: 'cancelado',   label: 'Cancelado'   },
  ];

  const filtered = orders.filter((o) => {
    const matchTab = activeTab === 'todos' || o.status === activeTab;
    const matchSearch =
      search === '' ||
      o.id.toLowerCase().includes(search.toLowerCase()) ||
      o.customer.toLowerCase().includes(search.toLowerCase());
    return matchTab && matchSearch;
  });

  const tabCount = (key: FilterStatus) =>
    key === 'todos' ? orders.length : orders.filter((o) => o.status === key).length;

  const openUpdate = (order: Order) => {
    setUpdateOrder(order);
    setNewStatus('');
    setLacreInput(order.lacre || '');
    setPorteiroInput(order.porteiro || '');
    setTrackingInput(order.tracking_url || '');
  };

  const handleConfirmStatus = async () => {
    if (!updateOrder || !newStatus) return;

    // Gate: 'pronto' requires at least one seal code registered for the order
    if (newStatus === 'pronto') {
      const sealsRes = await fetchOrderSealsAction(updateOrder.dbId);
      if (!sealsRes.success || sealsRes.data.length === 0) {
        alert('Registre pelo menos um código de lacre antes de marcar o pedido como Pronto.');
        return;
      }
    }

    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id ?? localStorage.getItem('user_id') ?? undefined;

    const dbStatus = mapToDbStatus(newStatus);
    const result = await updateOrderStatusAction(updateOrder.dbId, dbStatus, uid, trackingInput);

    if (!result.success) {
      console.error('Erro ao atualizar status:', result.error);
      alert('Erro ao atualizar status no banco de dados.');
      return;
    }

    const updatedOrder: Order = {
      ...updateOrder,
      status: newStatus,
      ...(newStatus === 'na_portaria' && porteiroInput ? { porteiro: porteiroInput } : {}),
      ...(newStatus === 'pronto' && lacreInput ? { lacre: lacreInput } : {}),
      ...((newStatus === 'coletado' || newStatus === 'em_entrega') && trackingInput ? { tracking_url: trackingInput } : {}),
    };

    setOrders((prev) => prev.map((o) => (o.dbId === updateOrder.dbId ? updatedOrder : o)));

    if (WA_NOTIFY_STATUSES.includes(newStatus)) {
      const msg = getWhatsAppMessage(updatedOrder, newStatus, porteiroInput, lacreInput, trackingInput);
      if (msg) window.open(whatsappLink(updateOrder.phone, msg), '_blank');
    }

    if (detailOrder?.dbId === updateOrder.dbId) setDetailOrder(updatedOrder);

    setUpdateOrder(null);
    setNewStatus('');
    setLacreInput('');
    setPorteiroInput('');
    setTrackingInput('');
  };

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-4 sm:p-8">
      <div className="max-w-full mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-[40px] font-black text-gray-900 leading-tight tracking-tight">
              Meus Pedidos
            </h1>
            <p className="text-gray-500 font-medium mt-1 text-sm sm:text-base">
              Gerencie e acompanhe todos os seus pedidos em tempo real.
            </p>
          </div>
          <div className="flex items-center bg-white border border-gray-100 rounded-[18px] p-1.5 shadow-sm gap-1 sm:mt-2 shrink-0 self-start">
            <button
              onClick={() => setView('lista')}
              className={`px-4 py-2.5 rounded-[14px] font-bold text-sm flex items-center gap-2 transition-all ${
                view === 'lista' ? 'bg-[#125d30] text-white shadow-sm' : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <LayoutList size={16} /> Lista
            </button>
            <button
              onClick={() => setView('kanban')}
              className={`px-4 py-2.5 rounded-[14px] font-bold text-sm flex items-center gap-2 transition-all ${
                view === 'kanban' ? 'bg-[#125d30] text-white shadow-sm' : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <Columns size={16} /> Kanban
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative w-full md:flex-1 md:min-w-[200px]">
          <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-[#707a6f]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por pedido ou cliente..."
            className="w-full pl-12 pr-6 py-4 bg-white border border-[#efeee9] rounded-2xl shadow-sm text-[15px] font-bold text-[#1b1c19] placeholder:text-[#a0a8a0] focus:outline-none focus:ring-2 focus:ring-green-700/20 focus:border-green-700 transition-all"
          />
        </div>

        {/* ── LISTA VIEW ── */}
        {view === 'lista' && (
          <>
            <div className="flex flex-wrap gap-1.5 bg-white border border-gray-100 rounded-[24px] p-1.5 shadow-sm">
              {TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3 py-2 rounded-[14px] font-bold text-xs transition-all whitespace-nowrap ${
                    activeTab === tab.key
                      ? 'bg-[#125d30] text-white shadow-sm'
                      : 'text-gray-400 hover:text-gray-900'
                  }`}
                >
                  {tab.label} <span className="opacity-70">({tabCount(tab.key)})</span>
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm p-16 text-center">
                <Package size={48} className="text-gray-200 mx-auto mb-4" />
                <p className="font-black text-gray-400 text-lg">Nenhum pedido encontrado</p>
                <p className="text-gray-300 text-sm font-medium mt-1">Tente mudar os filtros ou a busca.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filtered.map((order) => (
                  <OrderCard key={order.dbId} order={order} onDetail={setDetailOrder} onUpdate={openUpdate} />
                ))}
              </div>
            )}
          </>
        )}

        {/* ── KANBAN VIEW ── */}
        {view === 'kanban' && (
          <div className="overflow-x-auto pb-6 -mx-2 px-2">
            <div className="flex gap-4 min-w-max">
              {KANBAN_FLOW.map((stage) => {
                const sc = STATUS_CONFIG[stage];
                const Icon = sc.icon;
                const stageOrders = orders.filter(
                  (o) =>
                    o.status === stage &&
                    (search === '' ||
                      o.id.toLowerCase().includes(search.toLowerCase()) ||
                      o.customer.toLowerCase().includes(search.toLowerCase())),
                );
                return (
                  <div key={stage} className="w-[268px] flex flex-col gap-3">
                    <div className={`flex items-center gap-2 px-4 py-3 rounded-[18px] border ${sc.border} ${sc.bg}`}>
                      <Icon size={14} className={sc.text} />
                      <span className={`font-black text-xs uppercase tracking-wider flex-1 ${sc.text}`}>
                        {sc.label}
                      </span>
                      <span className={`text-xs font-black px-2 py-0.5 rounded-full bg-white/80 ${sc.text}`}>
                        {stageOrders.length}
                      </span>
                    </div>
                    <div className="flex flex-col gap-3 min-h-[100px]">
                      {stageOrders.map((order) => (
                        <KanbanCard key={order.dbId} order={order} onDetail={setDetailOrder} onUpdate={openUpdate} />
                      ))}
                      {stageOrders.length === 0 && (
                        <div className="flex items-center justify-center py-8 border-2 border-dashed border-gray-100 rounded-[18px]">
                          <p className="text-xs text-gray-300 font-bold">Vazio</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {detailOrder && (
        <DetailModal
          order={detailOrder}
          detailTab={detailTab}
          setDetailTab={setDetailTab}
          onClose={() => setDetailOrder(null)}
          onUpdate={openUpdate}
        />
      )}

      {/* Status Update Modal */}
      {updateOrder && (
        <StatusUpdateModal
          order={updateOrder}
          newStatus={newStatus}
          setNewStatus={setNewStatus}
          lacreInput={lacreInput}
          setLacreInput={setLacreInput}
          porteiroInput={porteiroInput}
          setPorteiroInput={setPorteiroInput}
          trackingInput={trackingInput}
          setTrackingInput={setTrackingInput}
          onClose={() => { setUpdateOrder(null); setNewStatus(''); setTrackingInput(''); }}
          onConfirm={handleConfirmStatus}
        />
      )}
    </div>
  );
}

// ─── Order Card (List View) ────────────────────────────────────────────────────

function OrderCard({
  order, onDetail, onUpdate,
}: {
  order: Order;
  onDetail: (o: Order) => void;
  onUpdate: (o: Order) => void;
}) {
  const sc = STATUS_CONFIG[order.status];
  const total = orderTotal(order); // só os itens do feirante, sem frete

  return (
    <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 flex flex-col gap-4 hover:shadow-md transition-all">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-black text-gray-900 text-lg">{order.id}</p>
          <p className="text-sm text-gray-400 font-medium mt-0.5">{order.date}</p>
        </div>
        <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider ${sc.bg} ${sc.text}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
          {sc.label}
        </span>
      </div>

      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-[14px]">
        <div className="w-8 h-8 bg-[#125d30] rounded-xl flex items-center justify-center flex-shrink-0">
          <User size={14} className="text-white" />
        </div>
        <div className="min-w-0">
          <p className="font-black text-gray-900 text-sm truncate">{order.customer}</p>
          <p className="text-xs text-gray-400 font-medium">
            {order.items.length} {order.items.length === 1 ? 'item' : 'itens'}
          </p>
        </div>
        <p className="ml-auto font-black text-gray-900 text-sm whitespace-nowrap">
          R$ {total.toFixed(2).replace('.', ',')}
        </p>
      </div>

      {order.porteiro && (
        <div className="flex items-center gap-2 px-3 py-2 bg-teal-50 rounded-[12px]">
          <Building2 size={13} className="text-teal-600" />
          <p className="text-xs font-bold text-teal-700">Porteiro: {order.porteiro}</p>
        </div>
      )}

      <div className="flex gap-2 mt-auto">
        <button
          onClick={() => onDetail(order)}
          className="flex-1 py-3 bg-gray-50 border border-gray-100 rounded-[14px] font-bold text-sm text-gray-700 hover:bg-gray-100 transition-all"
        >
          Ver Detalhes
        </button>
        {!TERMINAL_STATUSES.includes(order.status) && (
          <button
            onClick={() => onUpdate(order)}
            className="flex-1 py-3 bg-[#125d30] text-white rounded-[14px] font-bold text-sm hover:bg-green-800 transition-all"
          >
            Atualizar
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Kanban Card ──────────────────────────────────────────────────────────────

function KanbanCard({
  order, onDetail, onUpdate,
}: {
  order: Order;
  onDetail: (o: Order) => void;
  onUpdate: (o: Order) => void;
}) {
  const total = orderTotal(order); // só os itens do feirante, sem frete

  return (
    <div
      className="bg-white rounded-[18px] border border-gray-100 shadow-sm p-4 flex flex-col gap-3 hover:shadow-md transition-all cursor-pointer group"
      onClick={() => onDetail(order)}
    >
      <div className="flex items-start justify-between">
        <p className="font-black text-gray-900 text-sm">{order.id}</p>
        <p className="text-[10px] text-gray-400 font-medium">{order.date.replace('Hoje, ', '')}</p>
      </div>
      <div>
        <p className="font-bold text-gray-800 text-sm">{order.customer}</p>
        <p className="text-xs text-gray-400 font-medium mt-0.5">
          {order.items.length} {order.items.length === 1 ? 'item' : 'itens'} ·{' '}
          R$ {total.toFixed(2).replace('.', ',')}
        </p>
      </div>
      {order.porteiro && (
        <p className="text-[10px] font-bold text-teal-600 bg-teal-50 px-2 py-1 rounded-lg">
          Porteiro: {order.porteiro}
        </p>
      )}
      {order.lacre && (
        <p className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg">
          Lacre: {order.lacre}
        </p>
      )}
      {!TERMINAL_STATUSES.includes(order.status) && (
        <button
          onClick={(e) => { e.stopPropagation(); onUpdate(order); }}
          className="w-full py-2 bg-green-50 hover:bg-[#125d30] text-[#125d30] hover:text-white rounded-[12px] font-bold text-xs transition-all opacity-0 group-hover:opacity-100"
        >
          Avançar →
        </button>
      )}
    </div>
  );
}

// ─── Detail Modal ─────────────────────────────────────────────────────────────

function DetailModal({
  order, detailTab, setDetailTab, onClose, onUpdate,
}: {
  order: Order;
  detailTab: 'pedido' | 'financeiro';
  setDetailTab: (t: 'pedido' | 'financeiro') => void;
  onClose: () => void;
  onUpdate: (o: Order) => void;
}) {
  const sc = STATUS_CONFIG[order.status];
  const subtotal = orderTotal(order);
  const total = subtotal;
  // Taxa e repasse reais gravados no pedido; pedidos antigos sem repasse usam 10% (padrão do gateway).
  const taxaFeira = order.platformFee ?? subtotal * 0.10;
  const valorLiquido = order.netAmount ?? subtotal - taxaFeira;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
      <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[90vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100 bg-[#fbfaf5]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <h3 className="text-lg sm:text-2xl font-black text-[#1b1c19] tracking-tight truncate">Pedido {order.id}</h3>
            <span className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider ${sc.bg} ${sc.text}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
              {sc.label}
            </span>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-400 transition-colors shrink-0">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="flex border-b border-gray-100 px-3 sm:px-6 pt-2 bg-white overflow-x-auto">
            <button
              onClick={() => setDetailTab('pedido')}
              className={`px-3 sm:px-6 py-3 sm:py-4 font-bold text-xs sm:text-sm border-b-[3px] transition-all flex items-center gap-2 whitespace-nowrap ${
                detailTab === 'pedido' ? 'border-[#125d30] text-[#125d30]' : 'border-transparent text-[#707a6f] hover:text-[#1b1c19]'
              }`}
            >
              <Package size={18} /> Resumo do Pedido
            </button>
            <button
              onClick={() => setDetailTab('financeiro')}
              className={`px-3 sm:px-6 py-3 sm:py-4 font-bold text-xs sm:text-sm border-b-[3px] transition-all flex items-center gap-2 whitespace-nowrap ${
                detailTab === 'financeiro' ? 'border-[#125d30] text-[#125d30]' : 'border-transparent text-[#707a6f] hover:text-[#1b1c19]'
              }`}
            >
              <Wallet size={18} /> Repasse Financeiro
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-[#f8f9f8]">
            {detailTab === 'pedido' ? (
              <div className="space-y-6 max-w-3xl mx-auto">
                <div className="p-6 bg-white rounded-[24px] border border-[#efeee9] shadow-sm space-y-4">
                  <p className="text-[10px] font-black text-[#707a6f] uppercase tracking-widest">Cliente</p>
                  <div className="flex items-center gap-3">
                    <User size={18} className="text-[#125d30]" />
                    <p className="font-black text-[#1b1c19] text-lg">{order.customer}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone size={18} className="text-[#707a6f]" />
                    <p className="font-bold text-[#1b1c19]">{order.phone}</p>
                    <a
                      href={whatsappLink(order.phone, `Olá ${order.customer.split(' ')[0]}! Sobre seu pedido ${order.id}...`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-green-50 hover:bg-green-100 rounded-xl text-green-700 font-bold text-xs transition-all"
                    >
                      <MessageCircle size={14} /> WhatsApp
                    </a>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin size={18} className="text-[#707a6f] mt-0.5 flex-shrink-0" />
                    <p className="font-bold text-[#1b1c19]">{order.address}</p>
                  </div>
                  {order.porteiro && (
                    <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
                      <Building2 size={18} className="text-teal-600" />
                      <p className="font-bold text-teal-700">Na portaria com: <span className="font-black">{order.porteiro}</span></p>
                    </div>
                  )}
                  {order.lacre && (
                    <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
                      <ClipboardCheck size={18} className="text-indigo-600" />
                      <p className="font-bold text-indigo-700">Lacre: <span className="font-black">#{order.lacre}</span></p>
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-[24px] border border-[#efeee9] shadow-sm p-6">
                  <p className="text-[10px] font-black text-[#707a6f] uppercase tracking-widest mb-4">Itens do Pedido</p>
                  <div className="space-y-3">
                    {order.items.map((item, i) => (
                      <div key={i} className="flex items-center justify-between py-4 px-5 bg-[#fbfaf5] rounded-[16px]">
                        <div>
                          <p className="font-black text-[#1b1c19]">{item.name}</p>
                          <p className="text-xs text-[#707a6f] font-medium mt-1">
                            Qtd: <span className="font-black text-[#125d30]">{item.qty}x</span>
                          </p>
                        </div>
                        <p className="font-black text-[#1b1c19] text-lg">
                          R$ {(item.qty * item.price).toFixed(2).replace('.', ',')}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 border-t border-gray-100" />
                  <div className="pt-3 flex justify-between items-center">
                    <p className="font-black text-gray-900">Total dos produtos</p>
                    <p className="font-black text-[#125d30] text-xl">R$ {total.toFixed(2).replace('.', ',')}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="max-w-2xl mx-auto">
                <div className="bg-white rounded-[24px] p-8 border border-[#efeee9] shadow-sm space-y-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center text-[#125d30]">
                      <Calculator size={24} />
                    </div>
                    <div>
                      <h4 className="text-xl font-black text-[#1b1c19]">Detalhamento do Repasse</h4>
                      <p className="text-sm font-medium text-[#707a6f]">Veja exatamente o que foi cobrado neste pedido.</p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center p-4 bg-[#fbfaf5] rounded-xl">
                      <span className="text-[#707a6f] font-bold">Subtotal dos Produtos</span>
                      <span className="font-black text-[#1b1c19] text-lg">R$ {subtotal.toFixed(2).replace('.', ',')}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm px-4">
                      <span className="text-red-500 font-bold">- Taxa Feira.Casa</span>
                      <span className="font-black text-red-500">- R$ {taxaFeira.toFixed(2).replace('.', ',')}</span>
                    </div>
                    <div className="pt-6 mt-4 border-t border-[#efeee9] flex justify-between items-center">
                      <span className="text-[#125d30] font-black text-lg">Valor Líquido do Feirante</span>
                      <span className="font-black text-3xl text-[#125d30]">
                        R$ {valorLiquido.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 sm:p-6 border-t border-gray-100 flex gap-3 sm:gap-4 bg-white justify-end">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-5 sm:px-8 py-3 bg-[#fbfaf5] hover:bg-gray-200 rounded-[16px] font-bold text-[#707a6f] transition-all"
            >
              Fechar
            </button>
            {!TERMINAL_STATUSES.includes(order.status) && (
              <button
                onClick={() => { onClose(); onUpdate(order); }}
                className="flex-1 sm:flex-none px-5 sm:px-8 py-3 bg-[#125d30] text-white rounded-[16px] font-bold hover:bg-[#0e4a26] transition-all shadow-lg"
              >
                Atualizar Status
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Status Update Modal ──────────────────────────────────────────────────────

function StatusUpdateModal({
  order, newStatus, setNewStatus,
  lacreInput, setLacreInput,
  porteiroInput, setPorteiroInput,
  trackingInput, setTrackingInput,
  onClose, onConfirm,
}: {
  order: Order;
  newStatus: OrderStatus | '';
  setNewStatus: (s: OrderStatus | '') => void;
  lacreInput: string;
  setLacreInput: (v: string) => void;
  porteiroInput: string;
  setPorteiroInput: (v: string) => void;
  trackingInput: string;
  setTrackingInput: (v: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const availableStatuses = NEXT_STATUSES[order.status] ?? [];
  const needsLacre = newStatus === 'pronto';
  const needsPorteiro = newStatus === 'na_portaria';
  const needsTracking = newStatus === 'coletado' || newStatus === 'em_entrega';
  // Gate anti-violação (PRD Feira.Casa): avanço para "pronto" ou "coletado"
  // fica bloqueado até existir pelo menos 1 lacre de segurança registrado.
  const needsSeals = newStatus === 'pronto' || newStatus === 'coletado';
  const [seals, setSeals] = React.useState<{ id: string; seal_code: string; label: string | null; photo_url?: string | null }[]>([]);
  const [loadingSeals, setLoadingSeals] = React.useState(false);
  const [newSealCode, setNewSealCode] = React.useState('');
  const [newSealPhoto, setNewSealPhoto] = React.useState<string | null>(null);
  const [savingSeal, setSavingSeal] = React.useState(false);

  React.useEffect(() => {
    if (!needsSeals) return;
    setLoadingSeals(true);
    fetchOrderSealsAction(order.dbId).then((res) => {
      if (res.success) setSeals(res.data as any);
      setLoadingSeals(false);
    });
  }, [needsSeals, order.dbId]);

  const handleCaptureSealPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewSealPhoto(reader.result);
        // Extrai código do nome do arquivo ou gera código sugerido por câmera/OCR
        if (!newSealCode.trim()) {
          const match = file.name.replace(/\.[^.]+$/, '').match(/[A-Z0-9-]{4,14}/i);
          const suggested = match
            ? match[0].toUpperCase()
            : `LC-${String(Date.now()).slice(-5)}`;
          setNewSealCode(suggested);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddSeal = async () => {
    if (!newSealCode.trim()) return;
    setSavingSeal(true);
    const label = `Sacola ${String(seals.length + 1).padStart(2, '0')}`;
    const res = await addOrderSealsAction(order.dbId, [
      { code: newSealCode, label, photoUrl: newSealPhoto },
    ]);
    setSavingSeal(false);
    if (!res.success) { alert(res.error || 'Erro ao registrar lacre.'); return; }
    setNewSealCode('');
    setNewSealPhoto(null);
    const refreshed = await fetchOrderSealsAction(order.dbId);
    if (refreshed.success) setSeals(refreshed.data as any);
  };

  const handleRemoveSeal = async (sealId: string) => {
    await deleteOrderSealAction(sealId);
    setSeals((prev) => prev.filter((s) => s.id !== sealId));
  };

  const waMsg = newStatus
    ? getWhatsAppMessage(order, newStatus as OrderStatus, porteiroInput, lacreInput, trackingInput)
    : null;
  const canConfirm = !!newStatus && (!needsPorteiro || porteiroInput.trim().length > 0) && (!needsSeals || seals.length > 0);

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
      <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[90vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">

        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100 bg-[#fbfaf5]">
          <h3 className="text-lg sm:text-2xl font-black text-[#1b1c19]">Atualizar Status</h3>
          <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full text-gray-400 transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-2xl mx-auto space-y-6">

            <div className="p-5 bg-gray-50 rounded-[20px]">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Pedido</p>
              <p className="font-black text-gray-900 text-lg">{order.id} · {order.customer}</p>
              <p className="text-sm text-gray-400 font-medium mt-0.5">{order.date}</p>
            </div>

            <div className="space-y-3">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Selecione o Novo Status</p>
              {availableStatuses.map((s) => {
                const sc = STATUS_CONFIG[s];
                const Icon = sc.icon;
                return (
                  <button
                    key={s}
                    onClick={() => setNewStatus(s)}
                    className={`w-full flex items-center gap-4 p-4 rounded-[18px] border-2 transition-all font-bold text-sm ${
                      newStatus === s
                        ? 'border-[#125d30] bg-[#f0faf4]'
                        : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${sc.bg}`}>
                      <Icon size={16} className={sc.text} />
                    </div>
                    <span className="flex-1 text-left">{sc.label}</span>
                    {WA_NOTIFY_STATUSES.includes(s) && (
                      <span className="flex items-center gap-1 text-[10px] font-black text-green-600 bg-green-50 px-2 py-1 rounded-lg">
                        <MessageCircle size={11} /> WhatsApp
                      </span>
                    )}
                    {newStatus === s && <Check size={16} className="text-[#125d30] ml-2" />}
                  </button>
                );
              })}
            </div>

            {/* Lacre field for "Pronto" */}
            {needsLacre && (
              <div className="p-5 bg-indigo-50 rounded-[20px] border border-indigo-100 space-y-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck size={16} className="text-indigo-600" />
                  <p className="text-sm font-black text-indigo-800">Número do Lacre <span className="font-medium text-indigo-500">(opcional)</span></p>
                </div>
                <input
                  type="text"
                  value={lacreInput}
                  onChange={(e) => setLacreInput(e.target.value)}
                  placeholder="Ex: LC-2024-0042"
                  className="w-full bg-white rounded-[14px] px-4 py-3 border border-indigo-200 focus:border-indigo-400 outline-none font-bold text-sm text-gray-900"
                />
                <p className="text-xs text-indigo-500 font-medium">
                  O número será incluído na mensagem ao cliente via WhatsApp.
                </p>
              </div>
            )}

            {/* Lacres de segurança — obrigatório para "Coletado" (chamar mototáxi) */}
            {needsSeals && (
              <div className="p-5 bg-amber-50 rounded-[20px] border border-amber-200 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={16} className="text-amber-700" />
                  <p className="text-sm font-black text-amber-800">Lacres de Segurança <span className="text-red-500">*</span></p>
                </div>
                <p className="text-xs text-amber-700 font-medium">
                  Obrigatório registrar pelo menos 1 lacre para liberar a chamada do mototáxi. O cliente recebe os códigos por WhatsApp/notificação para conferir na entrega.
                </p>

                {loadingSeals ? (
                  <div className="flex items-center gap-2 text-amber-600 text-sm font-bold py-2">
                    <Loader2 size={14} className="animate-spin" /> Carregando lacres...
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {seals.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 border border-amber-100">
                        <Lock size={13} className="text-amber-500 shrink-0" />
                        <span className="flex-1 text-sm font-mono font-bold text-gray-800">#{s.seal_code}</span>
                        {s.label && <span className="text-[10px] text-gray-400 font-bold">{s.label}</span>}
                        <button onClick={() => handleRemoveSeal(s.id)} className="text-gray-300 hover:text-red-500 transition-all shrink-0">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                    {seals.length === 0 && <p className="text-xs text-amber-600 font-bold py-1">Nenhum lacre registrado ainda.</p>}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSealCode}
                    onChange={(e) => setNewSealCode(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSeal()}
                    disabled={savingSeal}
                    placeholder="Código do lacre (ex: 94102-GO)"
                    className="flex-1 bg-white rounded-[14px] px-4 py-2.5 border border-amber-200 focus:border-amber-400 outline-none font-mono font-bold text-sm text-gray-900 disabled:opacity-60"
                  />
                  <label
                    title="Fotografar lacre (Câmera / OCR)"
                    className="px-3.5 py-2.5 bg-white hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-[14px] font-bold text-xs cursor-pointer flex items-center gap-1.5 shrink-0 transition-all"
                  >
                    <Camera size={15} />
                    <span className="hidden sm:inline">Câmera</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleCaptureSealPhoto}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={handleAddSeal}
                    disabled={savingSeal || !newSealCode.trim()}
                    className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-[14px] font-bold text-sm transition-all disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                  >
                    {savingSeal ? <Loader2 size={14} className="animate-spin" /> : '+ Adicionar'}
                  </button>
                </div>
                {newSealPhoto && (
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                    <Check size={13} /> Foto do lacre anexada e pronta para salvar
                  </div>
                )}
              </div>
            )}

            {/* Porteiro field for "Na Portaria" */}
            {needsPorteiro && (
              <div className="p-5 bg-teal-50 rounded-[20px] border border-teal-100 space-y-3">
                <div className="flex items-center gap-2">
                  <Building2 size={16} className="text-teal-600" />
                  <p className="text-sm font-black text-teal-800">Nome do Porteiro <span className="text-red-500">*</span></p>
                </div>
                <input
                  type="text"
                  value={porteiroInput}
                  onChange={(e) => setPorteiroInput(e.target.value)}
                  placeholder="Ex: José Silva"
                  className="w-full bg-white rounded-[14px] px-4 py-3 border border-teal-200 focus:border-teal-400 outline-none font-bold text-sm text-gray-900"
                />
                <p className="text-xs text-teal-500 font-medium">
                  O nome do porteiro será informado ao cliente via WhatsApp.
                </p>
              </div>
            )}

            {/* Tracking Link field for Delivery */}
            {needsTracking && (
              <div className="p-5 bg-purple-50 rounded-[20px] border border-purple-100 space-y-3">
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-purple-600" />
                  <p className="text-sm font-black text-purple-800">Link de Rastreio <span className="font-medium text-purple-500">(opcional)</span></p>
                </div>
                <input
                  type="url"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  placeholder="Ex: https://rastreamento.loggi.com/123"
                  className="w-full bg-white rounded-[14px] px-4 py-3 border border-purple-200 focus:border-purple-400 outline-none font-bold text-sm text-gray-900"
                />
                <p className="text-xs text-purple-500 font-medium">
                  O link será enviado ao cliente para ele acompanhar a entrega.
                </p>
              </div>
            )}

            {/* WhatsApp message preview */}
            {waMsg && (
              <div className="p-5 bg-green-50 rounded-[20px] border border-green-200 space-y-3">
                <div className="flex items-center gap-2">
                  <MessageCircle size={16} className="text-green-700" />
                  <p className="text-sm font-black text-green-800">Prévia da mensagem ao cliente</p>
                </div>
                <div className="bg-white rounded-[14px] p-4 border border-green-200">
                  <p className="text-sm font-medium text-gray-700 whitespace-pre-line">{waMsg}</p>
                </div>
                <p className="text-xs text-green-600 font-medium">
                  O WhatsApp abrirá automaticamente ao confirmar.
                </p>
              </div>
            )}

          </div>
        </div>

        <div className="p-4 sm:p-6 border-t border-gray-100 bg-white space-y-2">
          {needsSeals && seals.length === 0 && (
            <p className="text-xs text-amber-600 font-bold flex items-center gap-1.5">
              <Lock size={12} /> Adicione e confirme os lacres de segurança para liberar o despacho.
            </p>
          )}
          <div className="flex gap-3 sm:gap-4">
          <button
            onClick={onClose}
            className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-700 hover:bg-gray-50 transition-all"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            disabled={!canConfirm}
            className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold hover:bg-green-800 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {newStatus && WA_NOTIFY_STATUSES.includes(newStatus as OrderStatus) ? (
              <><MessageCircle size={18} /> Confirmar e Enviar WhatsApp</>
            ) : (
              <>Confirmar Status</>
            )}
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}
