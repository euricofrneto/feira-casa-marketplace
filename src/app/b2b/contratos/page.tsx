'use client';

import React, { useState } from 'react';
import Header from '@/components/Header';
import {
  FileText, Plus, Search, Eye, Download, CheckCircle2, Clock, XCircle,
  Building2, Calendar, DollarSign, AlertCircle, Pen, Trash2, Save
} from 'lucide-react';
import Modal from '@/components/admin/Modal';

type ContractStatus = 'ativo' | 'pendente' | 'expirado' | 'cancelado';

interface Contract {
  id: string;
  vendor: string;
  category: string;
  startDate: string;
  endDate: string;
  value: number;
  frequency: string;
  status: ContractStatus;
  description: string;
  contact: string;
}

const contracts: Contract[] = [
  { id: 'CTR-001', vendor: 'Fazenda São João', category: 'Hortifruti', startDate: '01/01/2026', endDate: '31/12/2026', value: 8500, frequency: 'Semanal', status: 'ativo', description: 'Fornecimento semanal de hortaliças premium — tomates, pimentões e abóboras.', contact: 'Ricardo Santos' },
  { id: 'CTR-002', vendor: 'Apiário Flores', category: 'Empório', startDate: '01/03/2026', endDate: '28/02/2027', value: 2800, frequency: 'Mensal', status: 'ativo', description: 'Mel silvestre puro — 24 potes 500ml mensais.', contact: 'Ana Paula' },
  { id: 'CTR-003', vendor: 'Laticínios Serrano', category: 'Laticínios', startDate: '01/01/2026', endDate: '30/06/2026', value: 4200, frequency: 'Quinzenal', status: 'pendente', description: 'Queijo minas e ricota artesanais, pendente de assinatura.', contact: 'Marcos Lima' },
  { id: 'CTR-004', vendor: 'Granja Feliz', category: 'Ovos', startDate: '01/06/2025', endDate: '31/05/2026', value: 5400, frequency: 'Semanal', status: 'expirado', description: 'Ovos caipiras — contrato expirado, aguardando renovação.', contact: 'Carlos Braga' },
];

const statusConfig: Record<ContractStatus, { label: string; color: string; bg: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  ativo: { label: 'Ativo', color: 'text-green-700', bg: 'bg-green-50', icon: CheckCircle2 },
  pendente: { label: 'Pendente Assinatura', color: 'text-yellow-700', bg: 'bg-yellow-50', icon: Clock },
  expirado: { label: 'Expirado', color: 'text-gray-600', bg: 'bg-gray-100', icon: AlertCircle },
  cancelado: { label: 'Cancelado', color: 'text-red-600', bg: 'bg-red-50', icon: XCircle },
};

export default function B2BContratosPage() {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | ContractStatus>('all');
  const [viewContract, setViewContract] = useState<Contract | null>(null);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [deleteContract, setDeleteContract] = useState<Contract | null>(null);

  const filtered = contracts.filter(c =>
    (filterStatus === 'all' || c.status === filterStatus) &&
    (search === '' || c.vendor.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="min-h-screen bg-[#faf9f4]">
      <Header />
      <main className="pt-20">

        {/* Hero */}
        <div className="bg-gray-900 text-white py-12 px-6">
          <div className="max-w-screen-xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <span className="text-[11px] font-black text-green-400 uppercase tracking-widest mb-3 block">PORTAL B2B ATACADO</span>
              <h1 className="text-[36px] font-black leading-tight tracking-tight mb-2">Contratos de Fornecimento</h1>
              <p className="text-white/60 font-medium max-w-lg">Gerencie seus acordos de fornecimento recorrente com produtores da feira.</p>
            </div>
            <button onClick={() => setIsNewOpen(true)} className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-black hover:bg-green-800 transition-all flex items-center gap-2 shrink-0">
              <Plus size={20} /> Novo Contrato
            </button>
          </div>
        </div>

        <div className="max-w-screen-xl mx-auto px-6 py-8 space-y-8">

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { label: 'Contratos Ativos', value: contracts.filter(c => c.status === 'ativo').length, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
              { label: 'Pendentes', value: contracts.filter(c => c.status === 'pendente').length, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50' },
              { label: 'Valor Mensal', value: `R$ ${contracts.filter(c => c.status === 'ativo').reduce((a, c) => a + (c.frequency === 'Mensal' ? c.value : c.frequency === 'Semanal' ? c.value * 4 : c.value * 2), 0).toLocaleString('pt-BR')}`, icon: DollarSign, color: 'text-blue-600', bg: 'bg-blue-50' },
              { label: 'Expirando em 30d', value: contracts.filter(c => c.status === 'expirado').length, icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50' },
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
              <input value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Buscar fornecedor..."
                className="w-full pl-14 pr-6 py-4 bg-white border border-gray-200 rounded-[20px] outline-none font-bold text-sm focus:border-green-600/30 transition-all shadow-sm" />
            </div>
            <div className="flex gap-2 flex-wrap">
              {(['all', 'ativo', 'pendente', 'expirado', 'cancelado'] as const).map(f => (
                <button key={f} onClick={() => setFilterStatus(f)}
                  className={`px-4 py-3 rounded-2xl font-bold text-sm transition-all ${filterStatus === f ? 'bg-gray-900 text-white shadow-md' : 'bg-white border border-gray-200 text-gray-500 hover:text-gray-900 shadow-sm'}`}>
                  {f === 'all' ? 'Todos' : statusConfig[f].label}
                </button>
              ))}
            </div>
          </div>

          {/* Contracts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {filtered.map(contract => {
              const cfg = statusConfig[contract.status];
              const StatusIcon = cfg.icon;
              return (
                <div key={contract.id} className="bg-white rounded-[32px] border border-gray-100 shadow-sm hover:shadow-lg transition-all p-7 space-y-5">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center">
                        <Building2 size={22} className="text-gray-400" />
                      </div>
                      <div>
                        <p className="font-black text-gray-900">{contract.vendor}</p>
                        <p className="text-xs text-gray-400 font-medium">{contract.category} · {contract.id}</p>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black ${cfg.bg} ${cfg.color}`}>
                      <StatusIcon size={12} />{cfg.label}
                    </span>
                  </div>

                  <p className="text-sm text-gray-500 font-medium">{contract.description}</p>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 bg-gray-50 rounded-[16px]">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Frequência</p>
                      <p className="font-black text-gray-900 text-sm">{contract.frequency}</p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-[16px]">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Valor</p>
                      <p className="font-black text-gray-900 text-sm">R$ {contract.value.toLocaleString('pt-BR')}</p>
                    </div>
                    <div className="p-3 bg-gray-50 rounded-[16px]">
                      <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Validade</p>
                      <p className="font-black text-gray-900 text-sm">{contract.endDate}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                    <div className="flex items-center gap-1 text-xs text-gray-400 font-medium">
                      <Calendar size={12} />{contract.startDate} — {contract.endDate}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setViewContract(contract)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                        <Eye size={16} />
                      </button>
                      <button className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all">
                        <Download size={16} />
                      </button>
                      <button onClick={() => setDeleteContract(contract)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add card */}
            <div onClick={() => setIsNewOpen(true)} className="bg-gray-50 rounded-[32px] border-2 border-dashed border-gray-200 flex flex-col items-center justify-center p-12 text-center group hover:border-green-600 cursor-pointer transition-all">
              <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-gray-300 group-hover:text-green-700 shadow-sm mb-4 transition-all group-hover:scale-110">
                <Plus size={32} />
              </div>
              <p className="font-black text-gray-900 mb-1">Novo Contrato</p>
              <p className="text-xs text-gray-400">Acordo de fornecimento recorrente</p>
            </div>
          </div>

          {/* MODAL: Ver Contrato */}
          <Modal isOpen={!!viewContract} onClose={() => setViewContract(null)} title={`Contrato ${viewContract?.id}`}>
            {viewContract && (
              <div className="space-y-5">
                <div className="flex items-center gap-4 p-5 bg-gray-50 rounded-[24px]">
                  <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm">
                    <Building2 size={22} className="text-gray-400" />
                  </div>
                  <div>
                    <p className="font-black text-gray-900">{viewContract.vendor}</p>
                    <p className="text-sm text-gray-400">{viewContract.contact}</p>
                  </div>
                </div>
                <p className="text-gray-600 font-medium">{viewContract.description}</p>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Início', value: viewContract.startDate },
                    { label: 'Vencimento', value: viewContract.endDate },
                    { label: 'Valor por período', value: `R$ ${viewContract.value.toLocaleString('pt-BR')}` },
                    { label: 'Frequência', value: viewContract.frequency },
                  ].map(({ label, value }) => (
                    <div key={label} className="p-4 bg-gray-50 rounded-[20px]">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                      <p className="font-black text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
                <button className="w-full py-4 bg-[#125d30] text-white rounded-[20px] font-black shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                  <Download size={18} /> Baixar Contrato PDF
                </button>
              </div>
            )}
          </Modal>

          {/* MODAL: Novo Contrato */}
          <Modal isOpen={isNewOpen} onClose={() => setIsNewOpen(false)} title="Novo Contrato de Fornecimento">
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Fornecedor</label>
                <input type="text" placeholder="Nome do feirante / produtor"
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Data Início</label>
                  <input type="date" className="w-full px-6 py-4 bg-gray-50 border border-transparent rounded-[20px] outline-none font-bold text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Data Fim</label>
                  <input type="date" className="w-full px-6 py-4 bg-gray-50 border border-transparent rounded-[20px] outline-none font-bold text-sm" />
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Frequência</label>
                  <select className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                    {['Semanal', 'Quinzenal', 'Mensal'].map(f => <option key={f}>{f}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Valor (R$)</label>
                  <input type="number" placeholder="0,00" className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Descrição</label>
                <textarea placeholder="Descreva os itens e condições do contrato..."
                  className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[24px] outline-none font-medium text-sm min-h-[100px] resize-none transition-all" />
              </div>
              <div className="flex gap-4 pt-2">
                <button onClick={() => setIsNewOpen(false)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                  <Pen size={18} /> Criar Contrato
                </button>
              </div>
            </div>
          </Modal>

          {/* MODAL: Excluir */}
          <Modal isOpen={!!deleteContract} onClose={() => setDeleteContract(null)} title="Cancelar Contrato">
            {deleteContract && (
              <div className="space-y-6 text-center">
                <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                  <Trash2 size={36} className="text-red-500" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-gray-900 mb-2">Cancelar contrato?</h3>
                  <p className="text-gray-500 font-medium">Contrato com <strong>{deleteContract.vendor}</strong> será cancelado.</p>
                </div>
                <div className="flex gap-4">
                  <button onClick={() => setDeleteContract(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Voltar</button>
                  <button className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Cancelar Contrato</button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      </main>
    </div>
  );
}
