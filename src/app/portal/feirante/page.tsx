'use client';

import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Package,
  ShoppingBag,
  DollarSign,
  ArrowUpRight,
  Clock,
  Store,
  Target,
  BarChart3,
  Users,
  Activity,
  Info
} from 'lucide-react';
import Link from 'next/link';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, ComposedChart, Legend } from 'recharts';
import { fetchFeiranteDashboardAction } from '@/actions/feirante';
import { fetchSalesChartAction, fetchRecentOrdersAction } from '@/actions/feirante_pages';
import { fetchWasteMetricsAction } from '@/actions/estoque';

interface PartnerProfile {
  full_name: string | null;
  business_name: string | null;
  stall_name: string | null;
  specialty: string | null;
  status: string;
  email: string;
}

export default function FeiranteDashboard() {
  const [userName, setUserName] = useState('');
  const [partner, setPartner] = useState<PartnerProfile | null>(null);
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [engajamentoChartType, setEngajamentoChartType] = useState<'misto' | 'bar' | 'line'>('misto');
  const [vendasTimeRange, setVendasTimeRange] = useState('7');
  const [engajamentoTimeRange, setEngajamentoTimeRange] = useState('7');
  const [salesData, setSalesData] = useState<any[]>([]);
  const [engajamentoData, setEngajamentoData] = useState<any[]>([]);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [chartsLoaded, setChartsLoaded] = useState(false);
  const [wasteMetrics, setWasteMetrics] = useState<{
    desperdicioPct: number;
    aproveitamentoPct: number;
    qtdPerdidaMes: number;
    byReason: Record<string, number>;
    months: { label: string; pct: number; perdida: number; vendida: number }[];
    hasData: boolean;
  } | null>(null);
  const [stats, setStats] = useState({
    vendasHoje: 0,
    pedidosPendentes: 0,
    produtosAtivos: 0,
    ganhosMes: 0,
    gastoMedioPorCliente: 0,
    fregueguesFieis: 0,
    totalFregueguesMes: 0,
  });

  useEffect(() => {
    const name = localStorage.getItem('user_name') || 'Feirante';
    setUserName(name);

    const loadData = async () => {
      const [dashRes, ordersRes, wasteRes] = await Promise.all([
        fetchFeiranteDashboardAction(),
        fetchRecentOrdersAction(3),
        fetchWasteMetricsAction(),
      ]);
      if (dashRes.success && dashRes.partner) {
        setPartner(dashRes.partner as PartnerProfile);
        setStats(dashRes.stats as any);
      }
      if (ordersRes.success) setRecentOrders(ordersRes.orders);
      if (wasteRes.success) setWasteMetrics(wasteRes as any);
    };

    import('@/lib/supabase').then(({ supabase }) => {
      supabase.auth.getSession().then(({ data }) => {
        const isImpersonating = localStorage.getItem('is_impersonating') === 'true';
        let uid = localStorage.getItem('user_id');

        if (!isImpersonating && data.session?.user) {
          uid = data.session.user.id;
          const meta = data.session.user.user_metadata;
          const n = meta?.full_name || meta?.name;
          if (n) { setUserName(n); localStorage.setItem('user_name', n); }
          localStorage.setItem('user_id', uid);
        }

        if (uid) {
          loadData();
        }
      });
    });
  }, []);

  useEffect(() => {
    fetchSalesChartAction(Number(vendasTimeRange)).then(res => {
      if (res.success) setSalesData(res.data);
      setChartsLoaded(true);
    });
  }, [vendasTimeRange]);

  useEffect(() => {
    fetchSalesChartAction(Number(engajamentoTimeRange)).then(res => {
      if (res.success) setEngajamentoData(res.data);
    });
  }, [engajamentoTimeRange]);

  const statCards = [
    { title: 'Vendas Hoje', value: `R$ ${stats.vendasHoje.toFixed(2)}`, icon: TrendingUp, color: 'text-green-600', bg: 'bg-green-100' },
    { title: 'Pedidos Pendentes', value: stats.pedidosPendentes, icon: Clock, color: 'text-orange-600', bg: 'bg-orange-100' },
    { title: 'Produtos Ativos', value: stats.produtosAtivos, icon: Package, color: 'text-blue-600', bg: 'bg-blue-100' },
    { title: 'Ganhos do Mês', value: `R$ ${stats.ganhosMes.toFixed(2)}`, icon: DollarSign, color: 'text-purple-600', bg: 'bg-purple-100' },
  ];

  const kpiCards = [
    { title: 'Gasto Médio por Cliente', value: `R$ ${stats.gastoMedioPorCliente.toFixed(2)}`, icon: DollarSign, color: 'text-emerald-600', bg: 'bg-emerald-50', info: 'Média de valor que cada freguês gasta quando faz um pedido na sua banca.' },
    { title: 'Fregueses Fiéis (Voltaram)', value: `${stats.fregueguesFieis} pessoas`, icon: Activity, color: 'text-rose-600', bg: 'bg-rose-50', info: 'Pessoas que já conheciam seu produto e voltaram a comprar com você este mês.' },
    { title: 'Total de Fregueses no Mês', value: `${stats.totalFregueguesMes}`, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50', info: 'Soma total de clientes que compraram na sua banca nos últimos 30 dias.' },
  ];



  return (
    <div className="p-4 md:p-10 font-['Be_Vietnam_Pro'] animate-in fade-in duration-500 w-full overflow-x-hidden">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
            Olá, {userName.split(' ')[0]}!
          </h1>
          {(partner?.stall_name || partner?.business_name) ? (
            <div className="flex items-center gap-2 mt-1">
              <Store size={14} className="text-[#125d30]" />
              <p className="text-[#125d30] font-black text-sm">{partner.stall_name || partner.business_name}</p>
              {partner.specialty && <span className="text-[#707a6f] text-xs font-medium">· {partner.specialty}</span>}
            </div>
          ) : (
            <p className="text-[#707a6f] mt-1 font-medium">Acompanhe as vendas e as metas da sua banca digital.</p>
          )}
        </div>
        <Link
          href="/portal/feirante/perfil"
          className="flex items-center justify-center gap-2 bg-[#125d30] hover:bg-[#0e4a26] text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors w-full md:w-auto"
        >
          Meu Perfil
          <ArrowUpRight size={18} />
        </Link>
      </div>

      {/* Visão Geral da Operação (Resumo) */}
      <div className="mb-10">
        <h2 className="text-lg font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] mb-4">Resumo das Vendas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {statCards.map((stat, index) => (
            <div key={index} className="bg-white p-4 md:p-6 rounded-3xl shadow-sm border border-[#efeee9] flex items-center gap-4 md:gap-5 hover:shadow-md transition-shadow">
              <div className={`shrink-0 w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center ${stat.bg} ${stat.color}`}>
                <stat.icon className="w-5 h-5 md:w-6 md:h-6" strokeWidth={2.5} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#707a6f] truncate">{stat.title}</p>
                <p className="text-xl md:text-2xl font-black text-[#1b1c19] tracking-tight truncate">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Gráfico de Evolução de Vendas */}
      <div className="bg-white rounded-3xl shadow-sm border border-[#efeee9] p-4 sm:p-6 md:p-8 mb-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
            <TrendingUp className="text-[#125d30]" /> Evolução das Vendas
          </h2>
          <div className="grid grid-cols-2 md:flex md:flex-nowrap items-center bg-[#fbfaf5] border border-[#efeee9] rounded-xl p-1 w-full md:w-auto gap-1">
            <div className="col-span-2 md:col-span-1 border-b md:border-b-0 md:border-r border-[#efeee9] md:mr-1">
              <select
                value={vendasTimeRange}
                onChange={(e) => setVendasTimeRange(e.target.value)}
                className="bg-transparent text-[#707a6f] font-bold text-sm px-3 py-2 outline-none cursor-pointer w-full md:w-auto appearance-none"
              >
                <option value="7">Últimos 7 dias</option>
                <option value="15">Últimos 15 dias</option>
                <option value="21">Últimos 21 dias</option>
                <option value="30">Últimos 30 dias</option>
                <option value="45">Últimos 45 dias</option>
                <option value="60">Últimos 60 dias</option>
                <option value="75">Últimos 75 dias</option>
                <option value="90">Últimos 90 dias</option>
              </select>
            </div>
            
            <button
              onClick={() => setChartType('bar')}
              className={`px-3 md:px-6 py-2 rounded-lg text-sm font-bold transition-all w-full md:w-auto ${chartType === 'bar' ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19] border border-transparent'}`}
            >
              Barras
            </button>
            <button
              onClick={() => setChartType('line')}
              className={`px-3 md:px-6 py-2 rounded-lg text-sm font-bold transition-all w-full md:w-auto ${chartType === 'line' ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19] border border-transparent'}`}
            >
              Linha
            </button>
          </div>
        </div>

        <div className="h-[320px] w-full overflow-hidden">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'bar' ? (
              <BarChart data={salesData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} tickFormatter={(value) => `R$ ${value}`} />
                <RechartsTooltip 
                  cursor={{ fill: '#fbfaf5' }}
                  contentStyle={{ borderRadius: '16px', border: '1px solid #efeee9', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05)', fontWeight: 'bold' }}
                  formatter={(value: any) => [`R$ ${Number(value).toFixed(2)}`, 'Vendas']}
                />
                <Bar dataKey="vendas" fill="#125d30" radius={[8, 8, 0, 0]} barSize={48} />
              </BarChart>
            ) : (
              <LineChart data={salesData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} tickFormatter={(value) => `R$ ${value}`} />
                <RechartsTooltip 
                  contentStyle={{ borderRadius: '16px', border: '1px solid #efeee9', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05)', fontWeight: 'bold' }}
                  formatter={(value: any) => [`R$ ${Number(value).toFixed(2)}`, 'Vendas']}
                />
                <Line type="monotone" dataKey="vendas" stroke="#125d30" strokeWidth={5} dot={{ r: 6, fill: '#fc6c29', strokeWidth: 0 }} activeDot={{ r: 8, fill: '#fc6c29' }} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Seção de KPIs de Growth e GTM renomeada */}
      <div className="mb-10">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
            <BarChart3 className="text-[#fc6c29]" /> Termômetro da Banca (Últimos 30 dias)
          </h2>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {kpiCards.map((kpi, idx) => (
            <div key={idx} className="bg-white p-4 md:p-6 rounded-3xl shadow-sm border border-[#efeee9] hover:border-[#e5e5e5] transition-colors relative group">
              <div className="flex justify-between items-start mb-3 md:mb-4">
                <div className={`shrink-0 w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center ${kpi.bg} ${kpi.color}`}>
                  <kpi.icon className="w-5 h-5 md:w-6 md:h-6" strokeWidth={2.5} />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-1">
                  <p className="text-sm font-bold text-[#707a6f] truncate">{kpi.title}</p>
                  <div className="shrink-0 relative flex items-center justify-center text-gray-400 hover:text-[#fc6c29] cursor-help" title={kpi.info}>
                    <Info size={14} />
                  </div>
                </div>
                <p className="text-xl md:text-2xl font-black text-[#1b1c19] tracking-tight truncate">{kpi.value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Desperdício Alimentar */}
      <div className="mb-10 bg-white rounded-3xl shadow-sm border border-[#efeee9] p-4 sm:p-6 md:p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
            <span className="text-2xl">🌱</span> Desperdício Alimentar
          </h2>
          <span className="text-xs font-bold text-[#707a6f] bg-[#fbfaf5] border border-[#efeee9] px-3 py-1 rounded-full">Este mês</span>
        </div>

        {!wasteMetrics || !wasteMetrics.hasData ? (
          <div className="text-center py-8 border-2 border-dashed border-[#efeee9] rounded-2xl">
            <p className="text-3xl mb-3">🥦</p>
            <p className="font-black text-[#1b1c19] text-base mb-1">Registre perdas para ver seu índice de desperdício</p>
            <p className="text-sm text-[#707a6f] font-medium mb-4">
              Quando você registrar uma perda, quebra ou produto estragado, o cálculo aparece aqui.
            </p>
            <Link
              href="/portal/feirante/products"
              className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
            >
              Registrar perda de estoque
            </Link>
          </div>
        ) : (
          <>
            {/* Two main KPI cards */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 text-center">
                <p className="text-xs font-black uppercase tracking-widest text-amber-600 mb-1">Desperdício</p>
                <p className="text-3xl font-black text-amber-600">{wasteMetrics.desperdicioPct}%</p>
                <p className="text-xs text-[#707a6f] font-medium mt-1">{wasteMetrics.qtdPerdidaMes} unid. perdidas</p>
              </div>
              <div className="bg-green-50 border border-green-100 rounded-2xl p-4 text-center">
                <p className="text-xs font-black uppercase tracking-widest text-green-700 mb-1">Aproveitamento</p>
                <p className="text-3xl font-black text-green-700">{wasteMetrics.aproveitamentoPct}%</p>
                <p className="text-xs text-[#707a6f] font-medium mt-1">do total produzido</p>
              </div>
            </div>

            {/* Progress bar */}
            <div className="mb-6">
              <div className="flex justify-between text-xs font-bold text-[#707a6f] mb-1.5">
                <span>Aproveitado</span>
                <span>Perdido</span>
              </div>
              <div className="h-3 bg-amber-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-700"
                  style={{ width: `${wasteMetrics.aproveitamentoPct}%` }}
                />
              </div>
            </div>

            {/* 6-month trend bars */}
            {wasteMetrics.months.some(m => m.pct > 0) && (
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-3">Tendência — 6 meses</p>
                <div className="flex items-end gap-2 h-16">
                  {wasteMetrics.months.map((m, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                      <div className="w-full flex items-end justify-center" style={{ height: '48px' }}>
                        <div
                          className="w-full rounded-t-md bg-amber-400 transition-all duration-500"
                          style={{ height: `${Math.max(m.pct > 0 ? 4 : 0, (m.pct / 100) * 48)}px` }}
                          title={`${m.pct.toFixed(1)}%`}
                        />
                      </div>
                      <span className="text-[9px] text-[#707a6f] font-bold leading-none">{m.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* By reason breakdown */}
            {Object.keys(wasteMetrics.byReason).length > 0 && (
              <div className="mt-5 pt-5 border-t border-[#efeee9]">
                <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-3">Por motivo</p>
                <div className="space-y-1.5">
                  {Object.entries(wasteMetrics.byReason).map(([reason, qty]) => {
                    const labels: Record<string, string> = {
                      perda: 'Perda / Não vendido', quebra: 'Quebra / Dano',
                      estragado: 'Produto estragado', doacao: 'Doação',
                      consumo_proprio: 'Consumo próprio', sobra_feira: 'Sobra da feira', outros: 'Outros',
                    };
                    return (
                      <div key={reason} className="flex justify-between text-sm">
                        <span className="text-[#707a6f] font-medium">{labels[reason] || reason}</span>
                        <span className="font-black text-[#1b1c19]">{qty} unid.</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Gráfico de Engajamento: Visitantes vs Vendas */}
      <div className="bg-white rounded-3xl shadow-sm border border-[#efeee9] p-4 sm:p-6 md:p-8 mb-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <Users className="text-[#125d30]" /> Pedidos Fechados ao Longo do Tempo
            </h2>
            <p className="text-sm font-medium text-[#707a6f] mt-1">
              Acompanhe a evolução dos seus pedidos. Contagem de visitantes ainda não é rastreada — em breve.
            </p>
          </div>
          <div className="grid grid-cols-3 md:flex md:flex-nowrap items-center bg-[#fbfaf5] border border-[#efeee9] rounded-xl p-1 w-full md:w-auto gap-1">
            <div className="col-span-3 md:col-span-1 border-b md:border-b-0 md:border-r border-[#efeee9] md:mr-1">
              <select
                value={engajamentoTimeRange}
                onChange={(e) => setEngajamentoTimeRange(e.target.value)}
                className="bg-transparent text-[#707a6f] font-bold text-sm px-3 py-2 outline-none cursor-pointer w-full md:w-auto appearance-none"
              >
                <option value="7">7 dias</option>
                <option value="15">15 dias</option>
                <option value="21">21 dias</option>
                <option value="30">30 dias</option>
                <option value="45">45 dias</option>
                <option value="60">60 dias</option>
                <option value="75">75 dias</option>
                <option value="90">90 dias</option>
              </select>
            </div>

            <button
              onClick={() => setEngajamentoChartType('misto')}
              className={`px-2 md:px-4 py-2 rounded-lg text-sm font-bold transition-all w-full md:w-auto ${engajamentoChartType === 'misto' ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19] border border-transparent'}`}
            >
              Misto
            </button>
            <button
              onClick={() => setEngajamentoChartType('bar')}
              className={`px-2 md:px-4 py-2 rounded-lg text-sm font-bold transition-all w-full md:w-auto ${engajamentoChartType === 'bar' ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19] border border-transparent'}`}
            >
              Colunas
            </button>
            <button
              onClick={() => setEngajamentoChartType('line')}
              className={`px-2 md:px-4 py-2 rounded-lg text-sm font-bold transition-all w-full md:w-auto ${engajamentoChartType === 'line' ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19] border border-transparent'}`}
            >
              Linhas
            </button>
          </div>
        </div>

        <div className="h-[320px] w-full overflow-hidden">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={engajamentoData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} dy={10} />
              <YAxis yAxisId="left" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} />
              <YAxis yAxisId="right" orientation="right" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 13, fontWeight: 700 }} />
              <RechartsTooltip 
                cursor={{ fill: '#fbfaf5' }}
                contentStyle={{ borderRadius: '16px', border: '1px solid #efeee9', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.05)', fontWeight: 'bold' }}
              />
              <Legend wrapperStyle={{ paddingTop: '20px', fontWeight: 'bold', fontSize: '14px', color: '#1b1c19' }} />
              
              {engajamentoChartType === 'misto' && (
                <>
                  <Bar yAxisId="left" dataKey="visitantes" name="Visitantes (em breve)" fill="#e2e8f0" radius={[6, 6, 0, 0]} barSize={40} />
                  <Line yAxisId="right" type="monotone" dataKey="pedidos" name="Pedidos Fechados" stroke="#fc6c29" strokeWidth={4} dot={{ r: 6, fill: '#125d30', strokeWidth: 0 }} activeDot={{ r: 8, fill: '#125d30' }} />
                </>
              )}

              {engajamentoChartType === 'bar' && (
                <>
                  <Bar yAxisId="left" dataKey="visitantes" name="Visitantes (em breve)" fill="#e2e8f0" radius={[6, 6, 0, 0]} barSize={30} />
                  <Bar yAxisId="right" dataKey="pedidos" name="Pedidos Fechados" fill="#fc6c29" radius={[6, 6, 0, 0]} barSize={30} />
                </>
              )}

              {engajamentoChartType === 'line' && (
                <>
                  <Line yAxisId="left" type="monotone" dataKey="visitantes" name="Visitantes (em breve)" stroke="#94a3b8" strokeWidth={4} dot={{ r: 5, fill: '#94a3b8', strokeWidth: 0 }} />
                  <Line yAxisId="right" type="monotone" dataKey="pedidos" name="Pedidos Fechados" stroke="#fc6c29" strokeWidth={4} dot={{ r: 6, fill: '#125d30', strokeWidth: 0 }} activeDot={{ r: 8, fill: '#125d30' }} />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Seção de OKRs renomeada */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-[#efeee9] p-4 sm:p-6 md:p-8">
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <Target className="text-[#125d30]" /> Objetivos e Metas para Crescer
            </h2>
            <Link href="/portal/feirante/relatorio" className="text-sm font-bold text-[#125d30] hover:underline">Ver tudo</Link>
          </div>

          <div className="text-center py-10">
            <Target size={36} className="text-gray-300 mx-auto" />
            <p className="font-bold text-[#1b1c19] mt-3">Em breve: defina suas próprias metas</p>
            <p className="text-sm text-[#707a6f] w-full mt-1">
              Ainda não temos acompanhamento de metas personalizadas. Use o Relatório de Ganhos para ver seu desempenho real de vendas.
            </p>
          </div>
        </div>

        {/* Últimos Pedidos Mini */}
        <div className="order-first lg:order-last bg-white rounded-3xl shadow-sm border border-[#efeee9] p-4 sm:p-6 md:p-8">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-black text-[#1b1c19] font-['Plus_Jakarta_Sans']">Atividade Recente</h2>
          </div>

          {recentOrders.length === 0 ? (
            <div className="text-center py-8 text-[#707a6f]">
              <ShoppingBag size={32} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">Nenhum pedido ainda.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recentOrders.map((order, idx) => {
                const date = order.created_at ? new Date(order.created_at) : null;
                const timeAgo = date
                  ? (() => {
                      const diffMin = Math.round((Date.now() - date.getTime()) / 60000);
                      if (diffMin < 60) return `Há ${diffMin} min`;
                      const diffH = Math.floor(diffMin / 60);
                      if (diffH < 24) return `Há ${diffH}h`;
                      return date.toLocaleDateString('pt-BR');
                    })()
                  : '—';
                const label = order.order_number
                  ? `Pedido #${order.order_number}`
                  : `Pedido ${String(order.id || idx + 1).slice(-6).toUpperCase()}`;
                return (
                  <div key={idx} className="flex items-center gap-4 p-3 rounded-2xl hover:bg-[#fbfaf5] transition-colors cursor-pointer border border-transparent hover:border-[#efeee9]">
                    <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center text-orange-600 shrink-0">
                      <ShoppingBag size={18} />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-[#1b1c19] text-sm">{label}</p>
                      <p className="text-xs text-[#707a6f] font-medium">{timeAgo}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-black text-[#1b1c19] text-sm">R$ {Number(order.total || 0).toFixed(2)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Link
            href="/portal/feirante/pedidos"
            className="mt-6 block text-center w-full bg-[#fbfaf5] text-[#707a6f] py-3 rounded-xl font-bold text-sm hover:bg-[#f0f0e8] transition-colors border border-[#efeee9]"
          >
            Ver todos os pedidos
          </Link>
        </div>
      </div>
    </div>
  );
}

