'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin, Package, CheckCircle2, Clock, Navigation, Phone, Eye,
  DollarSign, Star, Truck, RefreshCw, Loader2, Wallet,
} from 'lucide-react';
import Modal from '@/components/admin/Modal';
import {
  fetchCourierPortalDataAction,
  updateCourierDeliveryStatusAction,
} from '@/actions/admin_operations';

function formatAddress(addr: any): string {
  if (!addr) return 'Endereço de entrega';
  if (typeof addr === 'string') return addr;
  if (typeof addr === 'object') {
    return [
      addr.street || addr.logradouro,
      addr.number || addr.numero,
      addr.neighborhood || addr.bairro,
      addr.city || addr.cidade,
    ]
      .filter(Boolean)
      .join(', ') || 'Endereço cadastrado';
  }
  return 'Endereço de entrega';
}

export default function CourierMobilePortalPage() {
  const [tab, setTab] = useState<'hoje' | 'historico' | 'ganhos'>('hoje');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [courier, setCourier] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    const res = await fetchCourierPortalDataAction();
    if (res.success) {
      setCourier(res.courier);
      setOrders(res.orders || []);
      setPayouts(res.payouts || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const activeOrders = orders.filter(o => o.status !== 'entregue' && o.status !== 'cancelado');
  const deliveredOrders = orders.filter(o => o.status === 'entregue');
  const inTransitOrder = activeOrders.find(o => o.status === 'saiu_para_entrega');

  async function handleStatusUpdate(orderId: string, nextStatus: 'saiu_para_entrega' | 'entregue') {
    setUpdatingId(orderId);
    const res = await updateCourierDeliveryStatusAction(orderId, nextStatus, courier?.id);
    setUpdatingId(null);
    if (res.success) {
      setSelectedOrder(null);
      await loadPortal();
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6 pb-20 font-['Be_Vietnam_Pro']">
      {/* Header Mobile-First */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-green-50 text-green-700">
            Painel do Entregador · {courier?.cidade || 'Brasília'}/{courier?.estado || 'DF'}
          </span>
          <h1 className="text-2xl font-black text-gray-900 mt-1.5">
            Olá, {courier?.nome || 'Parceiro Entregador'}!
          </h1>
          <p className="text-xs text-gray-500 font-medium">
            Você tem {activeOrders.length} entrega(s) ativa(s) no momento.
          </p>
        </div>
        <button
          onClick={loadPortal}
          disabled={loading}
          className="p-3 bg-white border border-gray-200 rounded-2xl text-gray-600 hover:bg-gray-50 shadow-sm"
          title="Atualizar"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Pendentes', value: activeOrders.length, icon: Package, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Entregues', value: courier?.entregas_realizadas ?? deliveredOrders.length, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
          { label: 'Ganhos (Mês)', value: `R$ ${Number(courier?.ganhos_mes || deliveredOrders.length * 12).toFixed(0)}`, icon: DollarSign, color: 'text-purple-600', bg: 'bg-purple-50' },
          { label: 'Avaliação', value: `${courier?.avaliacao || '5.0'} ★`, icon: Star, color: 'text-yellow-600', bg: 'bg-yellow-50' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm flex items-center gap-3">
            <div className={`w-9 h-9 ${bg} rounded-xl flex items-center justify-center shrink-0`}>
              <Icon size={16} className={color} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
              <p className="text-base font-black text-gray-900">{loading ? '—' : value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Navegação de Abas */}
      <div className="grid grid-cols-3 gap-2 bg-gray-100 p-1.5 rounded-2xl">
        {[
          { id: 'hoje', label: 'Entregas do Dia', icon: Truck },
          { id: 'historico', label: 'Concluídas', icon: CheckCircle2 },
          { id: 'ganhos', label: 'Meus Ganhos', icon: Wallet },
        ].map(t => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
              }`}
            >
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Destaque Em Rota Agora */}
      {tab === 'hoje' && inTransitOrder && (
        <div className="bg-[#125d30] rounded-[28px] p-6 text-white shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-widest text-green-200 flex items-center gap-1.5">
              <Navigation size={14} /> Em Rota de Entrega
            </span>
            <span className="text-xs font-bold bg-white/15 px-3 py-1 rounded-full">
              {inTransitOrder.order_number || `#${inTransitOrder.id.slice(0, 6)}`}
            </span>
          </div>
          <div>
            <h3 className="text-xl font-black">{inTransitOrder.customer_name || 'Cliente Feira.Casa'}</h3>
            <p className="text-sm text-white/80 flex items-center gap-1.5 mt-1">
              <MapPin size={14} className="shrink-0" />
              {formatAddress(inTransitOrder.delivery_address)}
            </p>
          </div>
          <div className="flex gap-2 pt-1">
            {inTransitOrder.customer_phone && (
              <a
                href={`tel:${inTransitOrder.customer_phone}`}
                className="p-3.5 bg-white/20 rounded-2xl hover:bg-white/30 transition-all"
              >
                <Phone size={18} />
              </a>
            )}
            <button
              onClick={() => handleStatusUpdate(inTransitOrder.id, 'entregue')}
              disabled={updatingId === inTransitOrder.id}
              className="flex-1 py-3.5 bg-white text-green-900 rounded-2xl font-black text-sm hover:bg-green-50 transition-all flex items-center justify-center gap-2"
            >
              {updatingId === inTransitOrder.id ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              Confirmar Entrega
            </button>
          </div>
        </div>
      )}

      {/* ABA: Entregas do Dia */}
      {tab === 'hoje' && (
        <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50">
            <h2 className="font-black text-gray-900 text-base">Pedidos Atribuídos</h2>
          </div>
          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 size={24} className="animate-spin text-green-700" />
            </div>
          ) : activeOrders.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-12">Nenhuma entrega pendente no momento.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {activeOrders.map(order => (
                <div key={order.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black text-gray-400 uppercase">
                        {order.order_number || `#${order.id.slice(0, 8)}`}
                      </span>
                      <p className="font-black text-gray-900 text-sm">
                        {order.customer_name || 'Cliente Feira.Casa'}
                      </p>
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <MapPin size={12} className="text-green-700 shrink-0" />
                        {formatAddress(order.delivery_address)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-700 shrink-0">
                      {order.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => setSelectedOrder(order)}
                      className="px-3.5 py-2.5 bg-gray-50 hover:bg-gray-100 text-gray-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Eye size={14} /> Detalhes
                    </button>
                    {order.status !== 'saiu_para_entrega' ? (
                      <button
                        onClick={() => handleStatusUpdate(order.id, 'saiu_para_entrega')}
                        disabled={updatingId === order.id}
                        className="flex-1 py-2.5 bg-[#125d30] text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 hover:bg-green-800 transition-all"
                      >
                        {updatingId === order.id ? <Loader2 size={14} className="animate-spin" /> : <Truck size={14} />}
                        Saiu para Entrega
                      </button>
                    ) : (
                      <button
                        onClick={() => handleStatusUpdate(order.id, 'entregue')}
                        disabled={updatingId === order.id}
                        className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 hover:bg-emerald-700 transition-all"
                      >
                        {updatingId === order.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                        Confirmar Entrega
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA: Histórico */}
      {tab === 'historico' && (
        <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50">
            <h2 className="font-black text-gray-900 text-base">Entregas Concluídas</h2>
          </div>
          {deliveredOrders.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-12">Nenhuma entrega concluída ainda.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {deliveredOrders.map(order => (
                <div key={order.id} className="p-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-black text-gray-900 text-sm">
                      {order.customer_name || 'Cliente'} ({order.order_number || `#${order.id.slice(0, 6)}`})
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatAddress(order.delivery_address)}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-[11px] font-black bg-green-50 text-green-700">
                    Entregue
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA: Meus Ganhos */}
      {tab === 'ganhos' && (
        <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50">
            <h2 className="font-black text-gray-900 text-base">Histórico de Repasses (Payouts)</h2>
          </div>
          {payouts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-bold text-gray-700">
                Saldo acumulado no mês: R$ {Number(courier?.ganhos_mes || deliveredOrders.length * 12).toFixed(2).replace('.', ',')}
              </p>
              <p className="text-xs text-gray-400">Os fechamentos semanais aparecerão aqui assim que processados.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {payouts.map((p: any) => (
                <div key={p.id} className="p-5 flex items-center justify-between">
                  <div>
                    <p className="font-black text-gray-900 text-sm">
                      {p.period_start} a {p.period_end}
                    </p>
                    <p className="text-xs text-gray-400">{p.deliveries_count} entregas realizadas</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-green-700 text-sm">
                      R$ {Number(p.total_amount || 0).toFixed(2).replace('.', ',')}
                    </p>
                    <span className={`text-[10px] font-black uppercase ${
                      p.status === 'pago' ? 'text-green-600' : 'text-amber-600'
                    }`}>
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Detalhes do Pedido */}
      <Modal
        isOpen={!!selectedOrder}
        onClose={() => setSelectedOrder(null)}
        title={`Pedido ${selectedOrder?.order_number || ''}`}
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="p-4 bg-gray-50 rounded-2xl space-y-1">
              <p className="font-black text-gray-900">{selectedOrder.customer_name || 'Cliente'}</p>
              {selectedOrder.customer_phone && (
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <Phone size={12} /> {selectedOrder.customer_phone}
                </p>
              )}
              <p className="text-xs text-gray-600 flex items-center gap-1">
                <MapPin size={12} /> {formatAddress(selectedOrder.delivery_address)}
              </p>
            </div>
            {Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Itens do Pedido</p>
                {selectedOrder.items.map((it: any, i: number) => (
                  <div key={i} className="p-3 bg-gray-50 rounded-xl flex justify-between text-xs font-bold text-gray-700">
                    <span>{it.product_title}</span>
                    <span>{it.quantity}x</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2 pt-2">
              {selectedOrder.status !== 'saiu_para_entrega' && (
                <button
                  onClick={() => handleStatusUpdate(selectedOrder.id, 'saiu_para_entrega')}
                  className="flex-1 py-3.5 bg-[#125d30] text-white rounded-2xl font-black text-xs"
                >
                  Marcar Saiu para Entrega
                </button>
              )}
              <button
                onClick={() => handleStatusUpdate(selectedOrder.id, 'entregue')}
                className="flex-1 py-3.5 bg-emerald-600 text-white rounded-2xl font-black text-xs"
              >
                Confirmar Entrega
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
