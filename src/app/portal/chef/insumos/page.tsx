'use client';

import React, { useState } from 'react';
import {
  Plus, Search, Edit2, Trash2, AlertCircle, ShoppingCart, Save, Package,
  TrendingDown, ChevronRight, Camera, CheckCircle2, Leaf, RefreshCw
} from 'lucide-react';
import Modal from '@/components/admin/Modal';

type StockStatus = 'ok' | 'baixo' | 'critico';

interface Insumo {
  id: number;
  name: string;
  category: string;
  image: string;
  currentStock: number;
  minStock: number;
  unit: string;
  vendor: string;
  pricePerUnit: number;
  lastOrder: string;
  status: StockStatus;
  organic: boolean;
}

const initialInsumos: Insumo[] = [
  { id: 1, name: 'Cogumelos Paris', category: 'Fungos & Cogumelos', image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?q=80&w=400', currentStock: 8.5, minStock: 5, unit: 'kg', vendor: 'Horta do Vale', pricePerUnit: 28.00, lastOrder: 'há 3 dias', status: 'ok', organic: true },
  { id: 2, name: 'Rúcula Fresca', category: 'Folhosas', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?q=80&w=400', currentStock: 2, minStock: 5, unit: 'maço', vendor: 'Sítio Verde', pricePerUnit: 8.50, lastOrder: 'há 5 dias', status: 'critico', organic: true },
  { id: 3, name: 'Tomate Italiano', category: 'Hortifruti', image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=400', currentStock: 4, minStock: 8, unit: 'kg', vendor: 'Fazenda São João', pricePerUnit: 14.00, lastOrder: 'há 2 dias', status: 'baixo', organic: false },
  { id: 4, name: 'Manjericão', category: 'Ervas Aromáticas', image: 'https://images.unsplash.com/photo-1618375569909-3c8616cf7733?q=80&w=400', currentStock: 12, minStock: 5, unit: 'maço', vendor: 'Horta Urbana', pricePerUnit: 6.00, lastOrder: 'há 1 dia', status: 'ok', organic: true },
  { id: 5, name: 'Alho Poró', category: 'Hortifruti', image: 'https://images.unsplash.com/photo-1589733955941-5eeaf752f6dd?q=80&w=400', currentStock: 6, minStock: 4, unit: 'maço', vendor: 'Fazenda São João', pricePerUnit: 12.00, lastOrder: 'há 4 dias', status: 'ok', organic: false },
  { id: 6, name: 'Creme de Leite Fresco', category: 'Laticínios', image: 'https://images.unsplash.com/photo-1518110925495-5fe2fda0442c?q=80&w=400', currentStock: 1, minStock: 4, unit: 'litro', vendor: 'Laticínios Serrano', pricePerUnit: 18.50, lastOrder: 'há 6 dias', status: 'critico', organic: false },
];

const statusConfig: Record<StockStatus, { label: string; color: string; bg: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  ok: { label: 'Estoque OK', color: 'text-green-700', bg: 'bg-green-50', icon: CheckCircle2 },
  baixo: { label: 'Estoque Baixo', color: 'text-yellow-700', bg: 'bg-yellow-50', icon: AlertCircle },
  critico: { label: 'Crítico', color: 'text-red-600', bg: 'bg-red-50', icon: TrendingDown },
};

export default function ChefInsumosPage() {
  const [insumos, setInsumos] = useState<Insumo[]>(initialInsumos);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | StockStatus>('all');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editInsumo, setEditInsumo] = useState<Insumo | null>(null);
  const [deleteInsumo, setDeleteInsumo] = useState<Insumo | null>(null);
  const [orderInsumo, setOrderInsumo] = useState<Insumo | null>(null);
  const [orderQty, setOrderQty] = useState('');

  const [form, setForm] = useState({ name: '', category: 'Hortifruti', unit: 'kg', minStock: '', vendor: '', pricePerUnit: '', organic: false });

  const filtered = insumos.filter(i =>
    (filterStatus === 'all' || i.status === filterStatus) &&
    (search === '' || i.name.toLowerCase().includes(search.toLowerCase()))
  );

  const handleDelete = () => {
    if (deleteInsumo) {
      setInsumos(i => i.filter(x => x.id !== deleteInsumo.id));
      setDeleteInsumo(null);
    }
  };

  const criticalCount = insumos.filter(i => i.status === 'critico').length;
  const lowCount = insumos.filter(i => i.status === 'baixo').length;

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight mb-2">Gestão de Insumos</h1>
            <p className="text-gray-500 font-medium">Controle seus ingredientes e faça pedidos direto dos feirantes.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setOrderInsumo(insumos.find(i => i.status === 'critico') || insumos[0])} className="px-6 py-4 bg-white border border-gray-100 rounded-[24px] font-bold text-gray-600 flex items-center gap-2 shadow-sm hover:text-green-700 transition-all">
              <ShoppingCart size={18} />
              Fazer Pedido
            </button>
            <button onClick={() => setIsAddOpen(true)} className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center gap-2">
              <Plus size={18} />
              Novo Insumo
            </button>
          </div>
        </div>

        {/* Alert Banner */}
        {(criticalCount > 0 || lowCount > 0) && (
          <div className="bg-red-50 border border-red-100 rounded-[32px] p-6 flex items-center gap-4">
            <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center shrink-0">
              <AlertCircle size={24} className="text-red-600" />
            </div>
            <div className="flex-1">
              <p className="font-black text-red-800 mb-0.5">Atenção: Estoque Crítico</p>
              <p className="text-sm text-red-600 font-medium">
                {criticalCount > 0 && `${criticalCount} insumo(s) em nível crítico`}
                {criticalCount > 0 && lowCount > 0 && ' e '}
                {lowCount > 0 && `${lowCount} insumo(s) com estoque baixo`}.
                Faça o pedido agora para garantir seus próximos serviços.
              </p>
            </div>
            <button onClick={() => setOrderInsumo(insumos.find(i => i.status === 'critico') || insumos[0])} className="px-5 py-3 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition-all flex items-center gap-2 shrink-0">
              <ShoppingCart size={16} /> Pedir Agora
            </button>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Total Insumos', value: insumos.length, icon: Package, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Estoque OK', value: insumos.filter(i => i.status === 'ok').length, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
            { label: 'Estoque Baixo', value: lowCount, icon: AlertCircle, color: 'text-yellow-600', bg: 'bg-yellow-50' },
            { label: 'Crítico', value: criticalCount, icon: TrendingDown, color: 'text-red-600', bg: 'bg-red-50' },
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
            <input value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Buscar insumo..."
              className="w-full pl-14 pr-6 py-5 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all" />
          </div>
          <div className="flex gap-2">
            {(['all', 'ok', 'baixo', 'critico'] as const).map(f => (
              <button key={f} onClick={() => setFilterStatus(f)}
                className={`px-4 py-3 rounded-2xl font-bold text-sm transition-all ${filterStatus === f ? 'bg-[#125d30] text-white shadow-md' : 'bg-white border border-gray-100 text-gray-500 hover:text-gray-900 shadow-sm'}`}>
                {f === 'all' ? 'Todos' : statusConfig[f].label}
              </button>
            ))}
          </div>
        </div>

        {/* Insumos Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map(insumo => {
            const cfg = statusConfig[insumo.status];
            const StatusIcon = cfg.icon;
            const stockPct = Math.min((insumo.currentStock / (insumo.minStock * 2)) * 100, 100);
            return (
              <div key={insumo.id} className={`bg-white rounded-[32px] border overflow-hidden shadow-sm hover:shadow-lg transition-all group ${insumo.status === 'critico' ? 'border-red-200' : 'border-gray-100'}`}>
                <div className="h-40 relative overflow-hidden">
                  <img src={insumo.image} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" alt={insumo.name} />
                  {insumo.organic && (
                    <div className="absolute top-3 left-3 bg-green-700 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-xl flex items-center gap-1">
                      <Leaf size={9} /> Orgânico
                    </div>
                  )}
                  <div className={`absolute top-3 right-3 px-2.5 py-1 rounded-xl text-[9px] font-black border flex items-center gap-1 ${cfg.bg} ${cfg.color}`}>
                    <StatusIcon size={10} /> {cfg.label}
                  </div>
                </div>
                <div className="p-6 space-y-4">
                  <div>
                    <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-1">{insumo.category}</p>
                    <h3 className="font-black text-gray-900">{insumo.name}</h3>
                    <p className="text-xs text-gray-400 font-medium mt-0.5">{insumo.vendor}</p>
                  </div>

                  {/* Stock bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-gray-400">Estoque atual</span>
                      <span className={insumo.status === 'critico' ? 'text-red-600' : insumo.status === 'baixo' ? 'text-yellow-700' : 'text-green-700'}>
                        {insumo.currentStock} {insumo.unit}
                      </span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${insumo.status === 'critico' ? 'bg-red-500' : insumo.status === 'baixo' ? 'bg-yellow-500' : 'bg-green-600'}`}
                        style={{ width: `${stockPct}%` }} />
                    </div>
                    <p className="text-[10px] text-gray-400">Mínimo: {insumo.minStock} {insumo.unit}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-gray-50">
                    <div>
                      <p className="text-[10px] text-gray-400 font-black">R$/{insumo.unit}</p>
                      <p className="font-black text-gray-900">R$ {insumo.pricePerUnit.toFixed(2).replace('.', ',')}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setOrderInsumo(insumo)} className="p-2.5 bg-green-50 rounded-xl text-green-700 hover:bg-green-700 hover:text-white transition-all">
                        <ShoppingCart size={16} />
                      </button>
                      <button onClick={() => setEditInsumo(insumo)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-green-700 hover:bg-green-50 transition-all">
                        <Edit2 size={16} />
                      </button>
                      <button onClick={() => setDeleteInsumo(insumo)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          <div onClick={() => setIsAddOpen(true)} className="bg-gray-50 rounded-[32px] border-2 border-dashed border-gray-200 flex flex-col items-center justify-center p-10 text-center group hover:border-green-600 cursor-pointer transition-all">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-gray-300 group-hover:text-green-700 shadow-sm mb-4 transition-all group-hover:scale-110">
              <Plus size={32} />
            </div>
            <p className="font-black text-gray-900 mb-1">Novo Insumo</p>
            <p className="text-xs text-gray-400">Adicionar ao controle</p>
          </div>
        </div>

        {/* MODAL: Adicionar */}
        <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Novo Insumo">
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Nome do Insumo</label>
                <input type="text" placeholder="Ex: Cogumelos Paris" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Categoria</label>
                <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                  {['Hortifruti', 'Folhosas', 'Frutas', 'Laticínios', 'Ervas Aromáticas', 'Fungos & Cogumelos'].map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Unidade</label>
                <select value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                  {['kg', 'g', 'litro', 'maço', 'unidade', 'bandeja'].map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Estoque Mínimo</label>
                <input type="number" placeholder="5" value={form.minStock} onChange={e => setForm(f => ({ ...f, minStock: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Preço/Unidade (R$)</label>
                <input type="number" step="0.01" placeholder="0,00" value={form.pricePerUnit} onChange={e => setForm(f => ({ ...f, pricePerUnit: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="col-span-2 space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Fornecedor (Feirante)</label>
                <input type="text" placeholder="Nome do feirante" value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
            </div>
            <div className="flex items-center gap-3 p-4 bg-green-50 rounded-[20px]">
              <input type="checkbox" id="organic" checked={form.organic} onChange={e => setForm(f => ({ ...f, organic: e.target.checked }))} className="w-5 h-5 accent-green-700" />
              <label htmlFor="organic" className="font-black text-green-800 text-sm cursor-pointer flex items-center gap-2">
                <Leaf size={16} /> Produto Orgânico Certificado
              </label>
            </div>
            <div className="flex gap-4 pt-2">
              <button onClick={() => setIsAddOpen(false)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
              <button className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                <Save size={18} /> Cadastrar
              </button>
            </div>
          </div>
        </Modal>

        {/* MODAL: Fazer Pedido */}
        <Modal isOpen={!!orderInsumo} onClose={() => setOrderInsumo(null)} title="Fazer Pedido">
          {orderInsumo && (
            <div className="space-y-6">
              <div className="flex items-center gap-4 p-5 bg-gray-50 rounded-[24px]">
                <img src={orderInsumo.image} className="w-14 h-14 rounded-2xl object-cover" alt={orderInsumo.name} />
                <div>
                  <p className="font-black text-gray-900">{orderInsumo.name}</p>
                  <p className="text-sm text-gray-400">{orderInsumo.vendor} · R$ {orderInsumo.pricePerUnit.toFixed(2)}/{orderInsumo.unit}</p>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Quantidade ({orderInsumo.unit})</label>
                <input type="number" placeholder={`Mínimo: ${orderInsumo.minStock}`} value={orderQty} onChange={e => setOrderQty(e.target.value)}
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-lg transition-all" />
              </div>
              {orderQty && (
                <div className="p-5 bg-green-50 border border-green-100 rounded-[24px] flex justify-between items-center">
                  <p className="font-black text-green-800">Total estimado</p>
                  <p className="text-2xl font-black text-green-800">R$ {(Number(orderQty) * orderInsumo.pricePerUnit).toFixed(2).replace('.', ',')}</p>
                </div>
              )}
              <div className="flex gap-4 pt-2">
                <button onClick={() => setOrderInsumo(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                  <ShoppingCart size={18} /> Enviar Pedido
                </button>
              </div>
            </div>
          )}
        </Modal>

        {/* MODAL: Excluir */}
        <Modal isOpen={!!deleteInsumo} onClose={() => setDeleteInsumo(null)} title="Remover Insumo">
          {deleteInsumo && (
            <div className="space-y-6 text-center">
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={36} className="text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900 mb-2">Remover insumo?</h3>
                <p className="text-gray-500 font-medium"><strong className="text-gray-900">{deleteInsumo.name}</strong> será removido do controle.</p>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setDeleteInsumo(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button onClick={handleDelete} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Remover</button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
