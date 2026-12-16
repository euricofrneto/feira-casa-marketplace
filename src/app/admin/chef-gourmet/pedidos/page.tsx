'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Package, Search, Eye, ChefHat, Loader2, X } from 'lucide-react';
import { fetchChefOrdersAction, updateChefOrderStatusAction } from '@/actions/chef_gourmet';
import { withAuthRetry } from '@/lib/clientRetry';

const STATUS_OPTIONS = ['pendente', 'preparando', 'pronto', 'entregue', 'cancelado'];

const STATUS_STYLE: Record<string, string> = {
  pendente: 'bg-gray-100 text-gray-600',
  preparando: 'bg-yellow-100 text-yellow-700',
  pronto: 'bg-blue-100 text-blue-700',
  entregue: 'bg-green-100 text-green-700',
  cancelado: 'bg-red-100 text-red-700',
};

const STATUS_LABEL: Record<string, string> = {
  pendente: 'Pendente',
  preparando: 'Preparando',
  pronto: 'Pronto p/ Entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export default function ChefGourmetPedidos() {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [updating, setUpdating] = useState(false);

  async function loadData() {
    setLoading(true);
    const res = await withAuthRetry(fetchChefOrdersAction);
    if (res.success) setOrders(res.data);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return orders;
    const q = search.toLowerCase();
    return orders.filter(
      (o) => o.id?.toLowerCase().includes(q) || o.cliente?.full_name?.toLowerCase().includes(q)
    );
  }, [orders, search]);

  async function handleStatusChange(id: string, status: string) {
    setUpdating(true);
    const res = await withAuthRetry(() => updateChefOrderStatusAction(id, status));
    setUpdating(false);
    if (res.success) {
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
      setSelected((prev: any) => (prev && prev.id === id ? { ...prev, status } : prev));
    }
  }

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-[36px] font-black text-gray-900 leading-none">Pedidos Gourmet</h1>
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-widest bg-orange-50 text-orange-700 border border-orange-200">
                <Package size={12} /> Acompanhamento
              </span>
            </div>
            <p className="text-gray-500 font-medium">Visualize e acompanhe o status dos pedidos da área Chef Gourmet.</p>
          </div>
        </div>

        <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-gray-50 flex flex-wrap gap-4">
            <div className="relative flex-1 min-w-[240px] max-w-xl">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por número do pedido ou cliente..."
                className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-transparent focus:border-orange-600/30 focus:bg-white rounded-[16px] outline-none font-bold text-sm transition-all"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-orange-600" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum pedido encontrado.</p>
          ) : (
            <>
            {/* Cards — mobile/tablet */}
            <div className="md:hidden divide-y divide-gray-50">
              {filtered.map((pedido) => (
                <div key={`card-${pedido.id}`} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-black text-gray-900">#{pedido.id.slice(0, 8)}</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5 truncate">{pedido.cliente?.full_name || 'Cliente'}</p>
                    </div>
                    <button
                      onClick={() => setSelected(pedido)}
                      className="p-2 text-gray-400 hover:text-orange-600 bg-white hover:bg-orange-50 rounded-lg transition-colors border border-gray-100 shadow-sm shrink-0"
                    >
                      <Eye size={16} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-widest ${STATUS_STYLE[pedido.status] || STATUS_STYLE.pendente}`}>
                      {STATUS_LABEL[pedido.status] || pedido.status}
                    </span>
                    <span className="text-sm font-bold text-gray-900">R$ {Number(pedido.valor_total).toFixed(2)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <ChefHat size={14} className="text-orange-500" />
                    <span className="text-sm font-medium text-gray-600">{pedido.prato?.chef?.full_name || '—'}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Tabela — md e acima */}
            <table className="hidden md:table w-full text-left">
              <thead>
                <tr className="border-b border-gray-50">
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Pedido</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Cliente</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Chef</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Valor</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest">Status</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-400 uppercase tracking-widest text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((pedido) => (
                  <tr key={pedido.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-black text-gray-900">#{pedido.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">{pedido.cliente?.full_name || 'Cliente'}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <ChefHat size={14} className="text-orange-500" />
                        <span className="text-sm font-medium text-gray-600">{pedido.prato?.chef?.full_name || '—'}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">R$ {Number(pedido.valor_total).toFixed(2)}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-widest ${STATUS_STYLE[pedido.status] || STATUS_STYLE.pendente}`}>
                        {STATUS_LABEL[pedido.status] || pedido.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelected(pedido)}
                        className="p-2 text-gray-400 hover:text-orange-600 bg-white hover:bg-orange-50 rounded-lg transition-colors border border-gray-100 shadow-sm"
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </>
          )}
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelected(null)} />
          <div className="bg-white w-full max-w-lg rounded-[28px] shadow-2xl relative z-10 p-8">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="text-xl font-black text-gray-900">Pedido #{selected.id.slice(0, 8)}</h3>
                <p className="text-xs text-gray-400 font-black uppercase tracking-widest mt-1">
                  {new Date(selected.data_pedido).toLocaleString('pt-BR')}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="p-2 hover:bg-gray-100 rounded-xl text-gray-400">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="flex justify-between text-sm">
                <span className="font-bold text-gray-500">Cliente</span>
                <span className="font-black text-gray-900">{selected.cliente?.full_name || 'Cliente'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-bold text-gray-500">Prato</span>
                <span className="font-black text-gray-900">{selected.prato?.nome_prato || '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-bold text-gray-500">Chef</span>
                <span className="font-black text-gray-900">{selected.prato?.chef?.full_name || '—'}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-bold text-gray-500">Quantidade</span>
                <span className="font-black text-gray-900">{selected.quantidade}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-bold text-gray-500">Valor Total</span>
                <span className="font-black text-gray-900">R$ {Number(selected.valor_total).toFixed(2)}</span>
              </div>
              {selected.observacoes && (
                <div className="text-sm">
                  <span className="font-bold text-gray-500 block mb-1">Observações</span>
                  <p className="text-gray-700 bg-gray-50 rounded-2xl p-3">{selected.observacoes}</p>
                </div>
              )}

              <div>
                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-2">Status do Pedido</label>
                <select
                  value={selected.status}
                  disabled={updating}
                  onChange={(e) => handleStatusChange(selected.id, e.target.value)}
                  className="w-full px-5 py-3.5 bg-gray-50 border border-transparent focus:border-orange-600/30 focus:bg-white rounded-2xl outline-none font-bold text-sm transition-all text-gray-900"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
