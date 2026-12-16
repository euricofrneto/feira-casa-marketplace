'use client';

import React, { useState, useEffect } from 'react';
import { Loader2, DollarSign, ArrowUpRight, ArrowDownRight, Clock, CheckCircle2, AlertCircle, TrendingUp, Download, Calculator } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts';
import { fetchReportBalanceAction, fetchReportChartAction, fetchReportFutureEarningsAction, requestWithdrawalAction, fetchWithdrawalHistoryAction } from '@/actions/feirante_pages';
import { fetchPosStockClosuresAction } from '@/actions/estoque';

export default function FeiranteRelatorio() {
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState(0);
  const [futureEarnings, setFutureEarnings] = useState(0);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [financialData, setFinancialData] = useState<any[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [stockClosures, setStockClosures] = useState<any[]>([]);

  // Filtros de tempo
  const [timeRange, setTimeRange] = useState<'7' | '15' | '30' | '60' | '90'>('7');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pixKey, setPixKey] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setChartLoading(true);
    fetchReportChartAction(parseInt(timeRange)).then(res => {
      if (res.success) setFinancialData(res.data);
      setChartLoading(false);
    });
  }, [timeRange]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [balanceRes, futureRes, historyRes, closuresRes] = await Promise.all([
        fetchReportBalanceAction(),
        fetchReportFutureEarningsAction(),
        fetchWithdrawalHistoryAction(),
        fetchPosStockClosuresAction(),
      ]);

      if (balanceRes.success) setBalance(balanceRes.balance);
      if (futureRes.success) setFutureEarnings(futureRes.futureEarnings);
      if (historyRes.success) setWithdrawals(historyRes.withdrawals);
      if (closuresRes.success) setStockClosures(closuresRes.data);
    } catch (error) {
      console.error('Erro ao carregar financeiro', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestWithdrawal = async () => {
    setRequesting(true);
    try {
      const amount = parseFloat(withdrawAmount.replace(',', '.'));
      if (isNaN(amount) || amount <= 0) throw new Error('Valor inválido');
      if (amount > balance) throw new Error('Saldo insuficiente');
      if (!pixKey.trim()) throw new Error('Chave PIX obrigatória');

      const res = await requestWithdrawalAction(amount, pixKey);
      if (!res.success) throw new Error(res.error);

      setBalance(prev => prev - amount);
      fetchData(); // Recarrega o histórico
      closeModal();
    } catch (error: any) {
      alert(error.message || 'Erro ao solicitar saque');
    } finally {
      setRequesting(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Data', 'Entradas (Vendas)', 'Saidas (Saques)', 'Saldo Acumulado'];
    const rows = financialData.map((d: any) => [d.date, d.entradas ?? 0, d.saidas ?? 0, d.saldoAcumulado ?? 0]);
    const csv = [header, ...rows].map(r => r.join(';')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-financeiro-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openModal = () => {
    setWithdrawAmount(balance.toString());
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setWithdrawAmount('');
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-80px)]">
        <Loader2 className="animate-spin text-[#125d30]" size={40} />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-10 font-['Be_Vietnam_Pro'] max-w-5xl mx-auto">
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
            Relatório de Ganhos
          </h1>
          <p className="text-[#707a6f] mt-1 font-medium text-sm sm:text-base">
            Acompanhe seu saldo e solicite saques para sua conta.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="flex items-center gap-2 px-4 py-2.5 bg-white border border-[#efeee9] rounded-xl text-sm font-bold text-[#707a6f] hover:text-[#125d30] hover:border-[#125d30]/30 transition-colors shadow-sm w-full md:w-auto justify-center"
        >
          <Download size={18} />
          Exportar CSV
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mb-10">
        {/* Card Saldo Principal */}
        <div className="md:col-span-2 bg-[#125d30] rounded-[24px] sm:rounded-[32px] p-6 sm:p-8 md:p-10 text-white relative overflow-hidden shadow-xl shadow-green-900/20">
          <div className="absolute -right-10 -bottom-10 opacity-10">
            <DollarSign size={200} />
          </div>
          <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <p className="text-white/80 font-bold mb-1">Saldo Disponível para Saque</p>
              <h2 className="text-3xl sm:text-[48px] font-black font-['Plus_Jakarta_Sans'] leading-none">
                R$ {balance.toFixed(2)}
              </h2>
            </div>
            <button 
              onClick={openModal}
              disabled={balance <= 0}
              className="bg-[#fc6c29] hover:bg-[#e0561b] text-white px-8 py-4 rounded-2xl font-black text-sm transition-all shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Solicitar PIX
              <ArrowUpRight size={20} />
            </button>
          </div>
        </div>

        {/* Card A Receber */}
        <div className="bg-white border border-[#efeee9] rounded-[24px] sm:rounded-[32px] p-6 sm:p-8 shadow-sm flex flex-col justify-center">
          <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-500 mb-4">
            <Clock size={24} />
          </div>
          <p className="text-[#707a6f] font-bold mb-1">Lançamentos Futuros</p>
          <h3 className="text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
            R$ {futureEarnings.toFixed(2)}
          </h3>
          <p className="text-xs text-[#707a6f] font-medium mt-2">Vendas em processamento de entrega.</p>
        </div>
      </div>

      {/* Gráficos Financeiros */}
      <div className="bg-white rounded-[24px] sm:rounded-[32px] p-5 sm:p-8 md:p-10 border border-[#efeee9] shadow-sm mb-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10 border-b border-[#efeee9] pb-6">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-3">
              <TrendingUp className="text-[#fc6c29]" size={24} />
              Desempenho Financeiro
            </h2>
            <p className="text-sm text-[#707a6f] font-medium mt-1">
              Acompanhe a evolução do seu saldo e o balanço entre entradas (vendas) e saídas (saques).
            </p>
          </div>

          <select
            value={timeRange}
            onChange={e => setTimeRange(e.target.value as '7' | '15' | '30' | '60' | '90')}
            className="w-full md:w-auto px-4 py-3 bg-[#fbfaf5] border border-[#efeee9] rounded-2xl outline-none font-bold text-sm text-[#1b1c19] focus:border-[#fc6c29]/50 transition-all"
          >
            {(['7', '15', '30', '60', '90'] as const).map(dias => (
              <option key={dias} value={dias}>Últimos {dias} dias</option>
            ))}
          </select>
        </div>

        {chartLoading ? (
          <div className="flex items-center justify-center h-[280px]">
            <Loader2 size={24} className="animate-spin text-[#fc6c29]" />
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">

          {/* Gráfico 1: Evolução do Saldo */}
          <div>
            <h3 className="font-bold text-[#1b1c19] mb-6 flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#125d30]"></span>
              Evolução do Saldo Acumulado
            </h3>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={financialData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#125d30" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="#125d30" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 11, fontWeight: 700 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 11, fontWeight: 700 }} tickFormatter={(val) => `R$${val}`} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}
                    itemStyle={{ fontWeight: 900 }}
                    formatter={(value: any) => [`R$ ${Number(value).toFixed(2)}`, 'Saldo']}
                  />
                  <Area type="monotone" dataKey="saldoAcumulado" stroke="#125d30" strokeWidth={4} fillOpacity={1} fill="url(#colorSaldo)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Gráfico 2: Entradas vs Saídas */}
          <div>
            <h3 className="font-bold text-[#1b1c19] mb-6 flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#3b82f6]"></span>
              Entradas <span className="text-gray-300 mx-1">vs</span> 
              <span className="w-3 h-3 rounded-full bg-[#ef4444]"></span>
              Saídas
            </h3>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 11, fontWeight: 700 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 11, fontWeight: 700 }} tickFormatter={(val) => `R$${val}`} />
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}
                    itemStyle={{ fontWeight: 900 }}
                    formatter={(value: any, name: any) => [`R$ ${Number(value).toFixed(2)}`, (name || '') === 'entradas' ? 'Entradas (Vendas)' : 'Saídas (Saques)']}
                  />
                  <Bar dataKey="entradas" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="saidas" fill="#ef4444" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

        </div>
        )}
      </div>

      {/* Fechamentos de feira e sobras por produto */}
      <section className="bg-white rounded-[24px] sm:rounded-[32px] p-5 sm:p-8 border border-[#efeee9] shadow-sm mb-10">
        <div className="mb-5">
          <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans']">Fechamentos de feira</h2>
          <p className="text-sm text-[#707a6f] mt-1">Registro das sobras informadas ao final de cada feira.</p>
        </div>
        {stockClosures.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum fechamento registrado ainda.</p>
        ) : (
          <div className="space-y-3">
            {stockClosures.map((closure: any) => (
              <div key={closure.id} className="border border-[#efeee9] rounded-2xl p-4">
                <div className="flex flex-wrap justify-between gap-2 mb-3">
                  <p className="font-black text-[#1b1c19]">Fechamento · {new Date(closure.closed_at).toLocaleString('pt-BR')}</p>
                  <span className="text-xs font-black text-green-700 bg-green-50 px-3 py-1 rounded-full">{(closure.items ?? []).length} produtos</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(closure.items ?? []).map((item: any, index: number) => (
                    <div key={`${closure.id}-${index}`} className="flex justify-between gap-3 text-sm bg-[#fbfaf5] rounded-xl px-3 py-2">
                      <span className="text-[#707a6f]">{item.product_title}</span>
                      <strong className="text-[#1b1c19]">{Number(item.quantity).toLocaleString('pt-BR')} {item.unit || ''}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Histórico */}
      <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] mb-6">Histórico de Movimentações</h2>
      
      <div className="bg-white rounded-3xl border border-[#efeee9] shadow-sm overflow-hidden">
        {withdrawals.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300 mx-auto mb-4">
              <DollarSign size={32} />
            </div>
            <p className="font-bold text-[#707a6f]">Nenhum saque solicitado ainda.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#efeee9]">
            {withdrawals.map((w) => (
              <div key={w.id} className="p-4 sm:p-6 flex items-center justify-between gap-3 hover:bg-[#fbfaf5] transition-colors">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <div className={`shrink-0 w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center ${
                    w.status === 'concluido' ? 'bg-green-100 text-green-600' :
                    w.status === 'rejeitado' ? 'bg-red-100 text-red-600' :
                    'bg-orange-100 text-orange-600'
                  }`}>
                    {w.status === 'concluido' ? <CheckCircle2 size={22} /> :
                     w.status === 'rejeitado' ? <AlertCircle size={22} /> :
                     <Clock size={22} />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-[#1b1c19] text-sm sm:text-base">Saque para Conta PIX</h4>
                    <p className="text-xs sm:text-sm text-[#707a6f] font-medium mt-0.5 truncate">
                      Status: <span className="uppercase font-bold text-[10px] tracking-widest">{w.status}</span> •
                      Chave: {w.pix_key}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-black text-[#1b1c19] text-sm sm:text-lg whitespace-nowrap">- R$ {Number(w.amount).toFixed(2)}</p>
                  <p className="text-xs text-[#707a6f] font-medium mt-1 whitespace-nowrap">
                    {new Date(w.requested_at).toLocaleDateString('pt-BR')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal de Saque PIX */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
          <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[92vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] p-5 sm:p-8 shadow-2xl overflow-y-auto animate-in zoom-in-95 duration-200">
            <h3 className="text-xl sm:text-2xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight mb-2">
              Solicitar Saque
            </h3>
            <p className="text-sm text-[#707a6f] font-medium mb-8">
              O valor será transferido em até 2 dias úteis.
            </p>

            <div className="space-y-4 mb-8">
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                  Sua Chave PIX
                </label>
                <input
                  type="text"
                  value={pixKey}
                  onChange={e => setPixKey(e.target.value)}
                  className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] focus:border-[#125d30]/30 outline-none transition-all font-bold text-sm"
                  placeholder="CPF, CNPJ, E-mail, Celular ou Chave Aleatória"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
                  Valor Bruto a Sacar (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  max={balance}
                  value={withdrawAmount}
                  onChange={e => setWithdrawAmount(e.target.value)}
                  className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] focus:border-[#125d30]/30 outline-none transition-all font-black text-xl text-[#125d30]"
                  placeholder="0.00"
                />
                <p className="text-xs text-gray-400 mt-2 ml-1">Máximo disponível: R$ {balance.toFixed(2)}</p>
              </div>

              {/* Detalhamento do Saque */}
              {Number(withdrawAmount) > 0 && (
                <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9] mt-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-[#707a6f] flex items-center gap-1.5 mb-2">
                    <Calculator size={14} /> Detalhamento do Repasse
                  </h4>

                  <p className="text-xs text-[#707a6f] font-medium">
                    A taxa da plataforma já foi descontada no cálculo do seu saldo disponível — o valor abaixo é o que você vai receber via PIX, sem novos descontos.
                  </p>

                  <div className="pt-3 border-t border-[#efeee9] flex justify-between items-center">
                    <span className="text-[#125d30] font-black">Valor Líquido a Receber</span>
                    <span className="font-black text-xl text-[#125d30]">
                      R$ {Number(withdrawAmount).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button 
                onClick={closeModal}
                disabled={requesting}
                className="flex-1 py-4 rounded-2xl font-bold text-sm bg-[#f0f0e8] text-[#707a6f] hover:bg-gray-200 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={handleRequestWithdrawal}
                disabled={requesting || !withdrawAmount || !pixKey}
                className="flex-[2] py-4 rounded-2xl font-black text-sm bg-[#fc6c29] text-white hover:bg-[#e0561b] transition-colors flex items-center justify-center shadow-lg shadow-orange-900/20"
              >
                {requesting ? <Loader2 size={18} className="animate-spin" /> : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
