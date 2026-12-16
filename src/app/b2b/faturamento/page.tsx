'use client';

import React, { useState } from 'react';
import Header from '@/components/Header';
import {
  DollarSign, CreditCard, TrendingUp, AlertCircle, CheckCircle2,
  Clock, Download, Eye, FileText, Plus, Search, Filter, ArrowUpRight
} from 'lucide-react';
import Modal from '@/components/admin/Modal';

type InvoiceStatus = 'pago' | 'pendente' | 'vencido' | 'contestado';

interface Invoice {
  id: string;
  vendor: string;
  date: string;
  dueDate: string;
  amount: number;
  status: InvoiceStatus;
  items: string;
  nf?: string;
}

const invoices: Invoice[] = [
  { id: 'FAT-0042', vendor: 'Fazenda São João', date: '01/05/2026', dueDate: '08/05/2026', amount: 2140.50, status: 'pago', items: 'Tomate x5cx, Pimentão x2cx', nf: 'NF-e 001.234' },
  { id: 'FAT-0043', vendor: 'Apiário Flores', date: '03/05/2026', dueDate: '10/05/2026', amount: 936.00, status: 'pendente', items: 'Mel Silvestre x3cx' },
  { id: 'FAT-0044', vendor: 'Laticínios Serrano', date: '28/04/2026', dueDate: '05/05/2026', amount: 1248.00, status: 'vencido', items: 'Queijo Minas x6cx' },
  { id: 'FAT-0041', vendor: 'Granja Feliz', date: '25/04/2026', dueDate: '02/05/2026', amount: 1800.00, status: 'pago', items: 'Ovos Caipira x4cx', nf: 'NF-e 000.987' },
  { id: 'FAT-0040', vendor: 'Horta Verde', date: '20/04/2026', dueDate: '27/04/2026', amount: 432.00, status: 'contestado', items: 'Alface Americana x6cx' },
];

const statusConfig: Record<InvoiceStatus, { label: string; color: string; bg: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  pago: { label: 'Pago', color: 'text-green-700', bg: 'bg-green-50', icon: CheckCircle2 },
  pendente: { label: 'Pendente', color: 'text-yellow-700', bg: 'bg-yellow-50', icon: Clock },
  vencido: { label: 'Vencido', color: 'text-red-600', bg: 'bg-red-50', icon: AlertCircle },
  contestado: { label: 'Contestado', color: 'text-blue-600', bg: 'bg-blue-50', icon: AlertCircle },
};

export default function B2BFaturamentoPage() {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | InvoiceStatus>('all');
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [payModal, setPayModal] = useState<Invoice | null>(null);

  const filtered = invoices.filter(i =>
    (filterStatus === 'all' || i.status === filterStatus) &&
    (search === '' || i.vendor.toLowerCase().includes(search.toLowerCase()) || i.id.includes(search))
  );

  const totalPaid = invoices.filter(i => i.status === 'pago').reduce((a, i) => a + i.amount, 0);
  const totalPending = invoices.filter(i => i.status === 'pendente').reduce((a, i) => a + i.amount, 0);
  const totalOverdue = invoices.filter(i => i.status === 'vencido').reduce((a, i) => a + i.amount, 0);

  return (
    <div className="min-h-screen bg-[#faf9f4]">
      <Header />
      <main className="pt-20">

        {/* Hero */}
        <div className="bg-gray-900 text-white py-12 px-6">
          <div className="max-w-screen-xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <span className="text-[11px] font-black text-green-400 uppercase tracking-widest mb-3 block">PORTAL B2B ATACADO</span>
              <h1 className="text-[36px] font-black leading-tight tracking-tight mb-2">Faturamento & Crédito</h1>
              <p className="text-white/60 font-medium max-w-lg">Acompanhe faturas, pagamentos e seu limite de crédito disponível.</p>
            </div>
            <div className="flex gap-3 shrink-0">
              <button className="px-6 py-4 bg-white/10 text-white rounded-[20px] font-bold border border-white/20 flex items-center gap-2 hover:bg-white/20 transition-all">
                <Download size={18} /> Extrato
              </button>
              <button className="px-6 py-4 bg-[#125d30] text-white rounded-[20px] font-bold hover:bg-green-800 transition-all flex items-center gap-2">
                <CreditCard size={18} /> Solicitar Crédito
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-screen-xl mx-auto px-6 py-8 space-y-8">

          {/* Credit Limit Banner */}
          <div className="bg-[#125d30] rounded-[32px] p-8 text-white shadow-xl shadow-green-900/20">
            <div className="flex flex-col md:flex-row items-center gap-8 justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-green-300 mb-2">Limite de Crédito Aprovado</p>
                <p className="text-[48px] font-black leading-none">R$ 50.000</p>
                <p className="text-white/60 font-medium mt-2">Disponível: R$ 32.450 · Utilizado: R$ 17.550</p>
              </div>
              <div className="flex-1 max-w-xs">
                <div className="h-4 bg-white/20 rounded-full overflow-hidden mb-2">
                  <div className="h-full bg-white rounded-full" style={{ width: '35.1%' }} />
                </div>
                <div className="flex justify-between text-xs text-white/60 font-medium">
                  <span>35% utilizado</span>
                  <span>65% disponível</span>
                </div>
              </div>
              <button className="px-6 py-4 bg-white/20 text-white rounded-[20px] font-bold border border-white/20 hover:bg-white/30 transition-all flex items-center gap-2 shrink-0">
                <ArrowUpRight size={18} /> Ampliar Limite
              </button>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { label: 'Pago (mês)', value: `R$ ${totalPaid.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, icon: CheckCircle2, color: 'text-green-700', bg: 'bg-green-50' },
              { label: 'A Pagar', value: `R$ ${totalPending.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50' },
              { label: 'Vencido', value: `R$ ${totalOverdue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50' },
              { label: 'Faturas (mês)', value: invoices.length, icon: FileText, color: 'text-blue-600', bg: 'bg-blue-50' },
            ].map(({ label, value, icon: Icon, color, bg }) => (
              <div key={label} className="bg-white rounded-[28px] border border-gray-100 p-6 shadow-sm flex items-center gap-4">
                <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center shrink-0`}>
                  <Icon size={22} className={color} />
                </div>
                <div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
                  <p className="text-xl font-black text-gray-900">{value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Buscar fatura..."
                className="w-full pl-14 pr-6 py-4 bg-white border border-gray-200 rounded-[20px] outline-none font-bold text-sm focus:border-green-600/30 transition-all shadow-sm" />
            </div>
            <div className="flex gap-2 flex-wrap">
              {(['all', 'pago', 'pendente', 'vencido', 'contestado'] as const).map(f => (
                <button key={f} onClick={() => setFilterStatus(f)}
                  className={`px-4 py-3 rounded-2xl font-bold text-sm transition-all ${filterStatus === f ? 'bg-gray-900 text-white shadow-md' : 'bg-white border border-gray-200 text-gray-500 hover:text-gray-900 shadow-sm'}`}>
                  {f === 'all' ? 'Todas' : statusConfig[f].label}
                </button>
              ))}
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-50 bg-gray-50/50">
                    <th className="text-left px-8 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Fatura</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Fornecedor</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Vencimento</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Valor</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Status</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.map(invoice => {
                    const cfg = statusConfig[invoice.status];
                    const StatusIcon = cfg.icon;
                    return (
                      <tr key={invoice.id} className="hover:bg-gray-50/30 transition-colors">
                        <td className="px-8 py-5">
                          <p className="font-black text-gray-900 text-sm">{invoice.id}</p>
                          {invoice.nf && <p className="text-[11px] text-gray-400">{invoice.nf}</p>}
                        </td>
                        <td className="px-6 py-5">
                          <p className="font-bold text-gray-900 text-sm">{invoice.vendor}</p>
                          <p className="text-xs text-gray-400">{invoice.items}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="font-bold text-gray-700 text-sm">{invoice.dueDate}</p>
                          <p className="text-xs text-gray-400">emitida {invoice.date}</p>
                        </td>
                        <td className="px-6 py-5">
                          <p className="font-black text-gray-900 text-lg">R$ {invoice.amount.toFixed(2).replace('.', ',')}</p>
                        </td>
                        <td className="px-6 py-5">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black ${cfg.bg} ${cfg.color}`}>
                            <StatusIcon size={12} />{cfg.label}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          <div className="flex gap-2">
                            <button onClick={() => setViewInvoice(invoice)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                              <Eye size={16} />
                            </button>
                            <button className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all">
                              <Download size={16} />
                            </button>
                            {(invoice.status === 'pendente' || invoice.status === 'vencido') && (
                              <button onClick={() => setPayModal(invoice)} className="p-2.5 bg-green-50 rounded-xl text-green-700 hover:bg-green-700 hover:text-white transition-all">
                                <DollarSign size={16} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* MODAL: Ver Fatura */}
          <Modal isOpen={!!viewInvoice} onClose={() => setViewInvoice(null)} title={`Fatura ${viewInvoice?.id}`}>
            {viewInvoice && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Fornecedor', value: viewInvoice.vendor },
                    { label: 'Data Emissão', value: viewInvoice.date },
                    { label: 'Vencimento', value: viewInvoice.dueDate },
                    { label: 'Status', value: statusConfig[viewInvoice.status].label },
                  ].map(({ label, value }) => (
                    <div key={label} className="p-4 bg-gray-50 rounded-[20px]">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                      <p className="font-black text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="p-4 bg-gray-50 rounded-[20px]">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Itens</p>
                  <p className="font-medium text-gray-700 text-sm">{viewInvoice.items}</p>
                </div>
                <div className="p-5 bg-green-50 border border-green-100 rounded-[24px] flex justify-between">
                  <p className="font-black text-green-800">Total</p>
                  <p className="text-2xl font-black text-green-800">R$ {viewInvoice.amount.toFixed(2).replace('.', ',')}</p>
                </div>
                <button className="w-full py-4 bg-gray-900 text-white rounded-[20px] font-black hover:bg-gray-800 transition-all flex items-center justify-center gap-2">
                  <Download size={18} /> Baixar NF-e / Fatura PDF
                </button>
              </div>
            )}
          </Modal>

          {/* MODAL: Pagar */}
          <Modal isOpen={!!payModal} onClose={() => setPayModal(null)} title="Efetuar Pagamento">
            {payModal && (
              <div className="space-y-6">
                <div className="p-5 bg-gray-50 rounded-[24px]">
                  <p className="font-black text-gray-900">{payModal.vendor}</p>
                  <p className="text-sm text-gray-400">{payModal.id} · vencimento {payModal.dueDate}</p>
                </div>
                <div className="p-5 bg-green-50 border border-green-100 rounded-[24px] flex justify-between">
                  <p className="font-black text-green-800">Valor a Pagar</p>
                  <p className="text-2xl font-black text-green-800">R$ {payModal.amount.toFixed(2).replace('.', ',')}</p>
                </div>
                <div className="space-y-2">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Forma de Pagamento</label>
                  <select className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none">
                    <option>PIX (desconto 3%)</option>
                    <option>Transferência Bancária</option>
                    <option>Boleto</option>
                    <option>Crédito disponível</option>
                  </select>
                </div>
                <div className="flex gap-4 pt-2">
                  <button onClick={() => setPayModal(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                  <button className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                    <CheckCircle2 size={18} /> Confirmar Pagamento
                  </button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      </main>
    </div>
  );
}
