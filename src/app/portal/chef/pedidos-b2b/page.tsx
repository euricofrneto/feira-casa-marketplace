'use client';

import React, { useState } from 'react';
import {
  Search, Filter, Eye, CheckCircle2, Clock, Truck, XCircle,
  ChevronRight, Building2, Package, DollarSign, AlertCircle, Download
} from 'lucide-react';
import Modal from '@/components/admin/Modal';

type OrderStatus = 'novo' | 'confirmado' | 'preparando' | 'enviado' | 'cancelado';

interface B2BOrder {
  id: string;
  restaurant: string;
  contact: string;
  items: { name: string; qty: number; unit: string; price: number }[];
  total: number;
  date: string;
  delivery: string;
  status: OrderStatus;
  notes?: string;
}

const orders: B2BOrder[] = [
  { id: '#B2B-0042', restaurant: 'Restaurante Vila Verde', contact: 'Carlos Mendes', items: [{ name: 'Cogumelos Paris', qty: 5, unit: 'kg', price: 28.00 }, { name: 'Rúcula Fresca', qty: 3, unit: 'maço', price: 8.50 }, { name: 'Tomate Cereja', qty: 4, unit: 'kg', price: 24.00 }], total: 281.50, date: 'Hoje, 08:30', delivery: 'Amanhã cedo', status: 'novo', notes: 'Entrega pela manhã, portão lateral.' },
  { id: '#B2B-0041', restaurant: 'Bistrô Orgânico', contact: 'Ana Souza', items: [{ name: 'Alho Poró', qty: 6, unit: 'maço', price: 12.00 }, { name: 'Salsa Fresca', qty: 10, unit: 'maço', price: 4.50 }], total: 117.00, date: 'Hoje, 07:15', delivery: 'Amanhã', status: 'confirmado' },
  { id: '#B2B-0040', restaurant: 'Café Gourmet Central', contact: 'Marcos Lima', items: [{ name: 'Morango Especial', qty: 8, unit: 'bandeja', price: 18.00 }, { name: 'Framboesa', qty: 4, unit: 'bandeja', price: 32.00 }], total: 272.00, date: 'Ontem, 16:00', delivery: 'Hoje', status: 'preparando' },
  { id: '#B2B-0039', restaurant: 'Restaurante Serra Verde', contact: 'Paula Castro', items: [{ name: 'Espinafre', qty: 5, unit: 'maço', price: 5.50 }, { name: 'Cenoura Baby', qty: 3, unit: 'pacote', price: 9.90 }], total: 57.20, date: 'Ontem, 09:00', delivery: 'Concluído', status: 'enviado' },
  { id: '#B2B-0038', restaurant: 'Lanchonete Saudável', contact: 'Thiago Nunes', items: [{ name: 'Alface', qty: 20, unit: 'pé', price: 5.50 }], total: 110.00, date: '2 dias atrás', delivery: 'Cancelado', status: 'cancelado' },
];

const statusConfig: Record<OrderStatus, { label: string; color: string; bg: string; border: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  novo: { label: 'Novo', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', icon: AlertCircle },
  confirmado: { label: 'Confirmado', color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200', icon: CheckCircle2 },
  preparando: { label: 'Preparando', color: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-200', icon: Clock },
  enviado: { label: 'Enviado', color: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200', icon: Truck },
  cancelado: { label: 'Cancelado', color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', icon: XCircle },
};

export default function ChefPedidosB2BPage() {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | OrderStatus>('all');
  const [viewOrder, setViewOrder] = useState<B2BOrder | null>(null);

  const filtered = orders.filter(o =>
    (filterStatus === 'all' || o.status === filterStatus) &&
    (search === '' || o.restaurant.toLowerCase().includes(search.toLowerCase()) || o.id.includes(search))
  );

  const totalPending = orders.filter(o => o.status === 'novo').reduce((a, o) => a + o.total, 0);

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight mb-2">Pedidos B2B</h1>
            <p className="text-gray-500 font-medium">Pedidos de insumos de restaurantes e estabelecimentos parceiros.</p>
          </div>
          <button className="px-6 py-4 bg-white border border-gray-100 rounded-[24px] font-bold text-gray-500 flex items-center gap-2 shadow-sm hover:text-gray-900 transition-all">
            <Download size={18} />
            Exportar Pedidos
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Novos Pedidos', value: orders.filter(o => o.status === 'novo').length, icon: AlertCircle, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Em Preparo', value: orders.filter(o => o.status === 'preparando').length, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50' },
            { label: 'A Receber', value: `R$ ${totalPending.toFixed(0)}`, icon: DollarSign, color: 'text-green-700', bg: 'bg-green-50' },
            { label: 'Enviados (mês)', value: orders.filter(o => o.status === 'enviado').length, icon: Truck, color: 'text-purple-600', bg: 'bg-purple-50' },
          ].map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="bg-white rounded-[28px] border border-gray-100 p-6 shadow-sm flex items-center gap-4">
              <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center shrink-0`}>
                <Icon size={22} className={color} />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
                <p className="text-2xl font-black text-gray-900">{value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Buscar por restaurante ou número..."
              className="w-full pl-14 pr-6 py-5 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all" />
          </div>
          <div className="flex gap-2 flex-wrap">
            {(['all', 'novo', 'confirmado', 'preparando', 'enviado', 'cancelado'] as const).map(f => (
              <button key={f} onClick={() => setFilterStatus(f)}
                className={`px-4 py-3 rounded-2xl font-bold text-sm transition-all ${filterStatus === f ? 'bg-[#125d30] text-white shadow-md' : 'bg-white border border-gray-100 text-gray-500 hover:text-gray-900 shadow-sm'}`}>
                {f === 'all' ? 'Todos' : statusConfig[f].label}
              </button>
            ))}
          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-4">
          {filtered.map(order => {
            const cfg = statusConfig[order.status];
            const StatusIcon = cfg.icon;
            return (
              <div key={order.id} className="bg-white rounded-[32px] border border-gray-100 shadow-sm hover:shadow-md transition-all p-6">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                  <div className="flex items-center gap-4 flex-1">
                    <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center shrink-0">
                      <Building2 size={22} className="text-green-700" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="font-black text-gray-900">{order.restaurant}</p>
                        <span className="text-[10px] font-black text-gray-400">{order.id}</span>
                      </div>
                      <p className="text-xs text-gray-400 font-medium">{order.contact} · {order.date}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Total</p>
                      <p className="font-black text-gray-900">R$ {order.total.toFixed(2).replace('.', ',')}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black border ${cfg.bg} ${cfg.color} ${cfg.border}`}>
                      <StatusIcon size={12} />
                      {cfg.label}
                    </span>
                    <button onClick={() => setViewOrder(order)} className="p-3 bg-gray-50 rounded-2xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                      <Eye size={18} />
                    </button>
                  </div>
                </div>
                {/* Items preview */}
                <div className="mt-4 pt-4 border-t border-gray-50 flex gap-2 flex-wrap">
                  {order.items.map((item, i) => (
                    <span key={i} className="px-3 py-1.5 bg-gray-50 text-gray-600 text-xs font-bold rounded-xl border border-gray-100">
                      {item.qty}{item.unit} {item.name}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* MODAL: Ver Pedido */}
        <Modal isOpen={!!viewOrder} onClose={() => setViewOrder(null)} title={`Pedido ${viewOrder?.id}`}>
          {viewOrder && (
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-5 bg-gray-50 rounded-[24px]">
                <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center">
                  <Building2 size={22} className="text-green-700" />
                </div>
                <div className="flex-1">
                  <p className="font-black text-gray-900">{viewOrder.restaurant}</p>
                  <p className="text-sm text-gray-400">{viewOrder.contact}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black border ${statusConfig[viewOrder.status].bg} ${statusConfig[viewOrder.status].color}`}>
                  {statusConfig[viewOrder.status].label}
                </span>
              </div>

              <div>
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-3 ml-2">Itens do Pedido</p>
                <div className="space-y-2">
                  {viewOrder.items.map((item, i) => (
                    <div key={i} className="flex items-center justify-between p-4 bg-gray-50 rounded-[20px]">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                          <Package size={14} className="text-gray-400" />
                        </div>
                        <div>
                          <p className="font-bold text-gray-900 text-sm">{item.name}</p>
                          <p className="text-[11px] text-gray-400">{item.qty} {item.unit}</p>
                        </div>
                      </div>
                      <p className="font-black text-gray-900">R$ {(item.qty * item.price).toFixed(2).replace('.', ',')}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5 bg-green-50 border border-green-100 rounded-[24px] flex justify-between items-center">
                <p className="font-black text-green-800">Total do Pedido</p>
                <p className="text-2xl font-black text-green-800">R$ {viewOrder.total.toFixed(2).replace('.', ',')}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 bg-gray-50 rounded-[20px]">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Data</p>
                  <p className="font-bold text-gray-900 text-sm">{viewOrder.date}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-[20px]">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Entrega</p>
                  <p className="font-bold text-gray-900 text-sm">{viewOrder.delivery}</p>
                </div>
              </div>

              {viewOrder.notes && (
                <div className="p-4 bg-yellow-50 border border-yellow-100 rounded-[20px]">
                  <p className="text-[10px] font-black text-yellow-700 uppercase tracking-widest mb-1">Observações</p>
                  <p className="text-sm font-medium text-yellow-800">{viewOrder.notes}</p>
                </div>
              )}

              {(viewOrder.status === 'novo' || viewOrder.status === 'confirmado') && (
                <div className="flex gap-4 pt-2">
                  <button className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Recusar</button>
                  <button className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                    <CheckCircle2 size={18} />
                    {viewOrder.status === 'novo' ? 'Confirmar Pedido' : 'Marcar como Preparando'}
                  </button>
                </div>
              )}
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
