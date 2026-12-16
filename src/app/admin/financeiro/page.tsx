'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Receipt,
  PieChart,
  BookOpen,
  FileText,
  ArrowUpRight,
  Zap,
  ShieldCheck,
  Wallet,
  ArrowRight,
  Activity,
  CreditCard,
  Clock,
  RefreshCw,
  Loader2,
  Users,
  Store,
  AlertCircle,
  CheckCircle2,
  BarChart3,
  Package,
} from 'lucide-react';
import Link from 'next/link';
import { fetchFinanceiroDashboardAction } from '@/actions/financeiro';

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

type FinancialStats = {
  activeSubscriptions: number;
  totalPartners: number;
  approvedPartners: number;
  totalProducts: number;
  activeFairs: number;
  mrr: number;
  gmvThisMonth: number;
  revenueThisMonth: number;
  platformFeesThisMonth: number;
  ordersThisMonthCount: number;
  totalOrdersCount: number;
};

type Transaction = {
  id: string;
  descricao: string;
  valor: number;
  tipo: string;
  status: string;
  data_transacao: string;
};

type OrderEntry = {
  id: string;
  order_number: string | null;
  status: string;
  total_amount: number;
  service_fee: number | null;
  payment_method: string | null;
  created_at: string;
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  entregue: 'Concluído',
  cancelado: 'Cancelado',
  aguardando_pagamento: 'Pendente',
  processando: 'Processando',
  confirmado: 'Confirmado',
  a_caminho: 'Em entrega',
  pago: 'Pago',
};

const ORDER_STATUS_STYLE: Record<string, string> = {
  entregue: 'bg-green-50 text-green-700',
  cancelado: 'bg-red-50 text-red-600',
  aguardando_pagamento: 'bg-orange-50 text-orange-600',
  processando: 'bg-blue-50 text-blue-700',
  confirmado: 'bg-blue-50 text-blue-700',
  a_caminho: 'bg-purple-50 text-purple-700',
  pago: 'bg-green-50 text-green-700',
};

const STATUS_STYLES: Record<string, string> = {
  'Concluído': 'bg-green-50 text-green-700',
  'Processado': 'bg-blue-50 text-blue-700',
  'Pendente': 'bg-orange-50 text-orange-600',
  'Estorno': 'bg-red-50 text-red-600',
};

const TYPE_STYLES: Record<string, string> = {
  'Assinatura': 'bg-purple-50 text-purple-700',
  'Comissão': 'bg-green-50 text-green-700',
  'Repasse': 'bg-orange-50 text-orange-600',
  'Estorno': 'bg-red-50 text-red-600',
  'mercadopago': 'bg-blue-50 text-blue-700',
  'pix': 'bg-green-50 text-green-700',
  'cartao': 'bg-purple-50 text-purple-700',
};

function timeAgo(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffHours = Math.floor(diffMs / 3600000);
  if (diffHours < 1) return 'Agora há pouco';
  if (diffHours < 24) return `Há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  return `Há ${diffDays} dias`;
}

export default function AdminFinanceiroDashboardPage() {
  const [stats, setStats] = useState<FinancialStats | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [orders, setOrders] = useState<OrderEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [txFilter, setTxFilter] = useState<string>('todos');

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFinanceiroDashboardAction();
      if (!result.success) throw new Error(result.error);

      const { partners, totalPartners, totalProducts, activeFairs, subscriptions, transactions: txData, orders: ordersData, ordersThisMonth } = result.data as any;

      const approvedPartners = (partners as any[]).filter((p: any) => p.status === 'approved').length;

      let activeSubscriptions = 0;
      let mrr = 0;

      if (subscriptions) {
        const subs = subscriptions as any[];
        activeSubscriptions = subs.filter((s: any) => s.status === 'ativo').length;
        mrr = subs
          .filter((s: any) => s.status === 'ativo')
          .reduce((sum: number, s: any) => sum + (s.billing_value || 0), 0);
      }

      const thisMonthList = (ordersThisMonth as any[]) ?? [];
      const allOrdersList = (ordersData as any[]) ?? [];
      const PAID_STATUSES = ['entregue', 'pago', 'confirmado', 'processando', 'a_caminho'];
      const gmvThisMonth = thisMonthList.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0);
      const revenueThisMonth = thisMonthList
        .filter((o: any) => PAID_STATUSES.includes(o.status))
        .reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0);
      const platformFeesThisMonth = thisMonthList
        .filter((o: any) => PAID_STATUSES.includes(o.status))
        .reduce((s: number, o: any) => s + Number(o.service_fee || 0), 0);

      setStats({
        activeSubscriptions,
        totalPartners,
        approvedPartners,
        totalProducts,
        activeFairs,
        mrr,
        gmvThisMonth,
        revenueThisMonth,
        platformFeesThisMonth,
        ordersThisMonthCount: thisMonthList.length,
        totalOrdersCount: allOrdersList.length,
      });
      setTransactions((txData as Transaction[]) ?? []);
      setOrders(allOrdersList as OrderEntry[]);
    } catch (e: any) {
      setError(e.message ?? 'Erro ao carregar dados financeiros.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  // Use orders as the primary transaction source when legacy transactions table is empty
  const useOrdersAsExtrato = transactions.length === 0 && orders.length > 0;

  const filteredOrders = txFilter === 'todos'
    ? orders
    : orders.filter(o => {
        const label = ORDER_STATUS_LABEL[o.status] ?? o.status;
        return label === txFilter || o.status === txFilter || (o.payment_method ?? '') === txFilter;
      });

  const filteredTx = txFilter === 'todos'
    ? transactions
    : transactions.filter(t => t.tipo === txFilter);

  const isPositive = (t: Transaction) => t.tipo !== 'Repasse' && t.tipo !== 'Estorno' && t.tipo !== 'despesa';
  const PAID_STATUSES_SET = new Set(['entregue', 'pago', 'confirmado', 'processando', 'a_caminho']);

  // Revenue metrics from orders (or legacy transactions)
  const totalReceitas = useOrdersAsExtrato
    ? orders.filter(o => PAID_STATUSES_SET.has(o.status)).reduce((s, o) => s + Number(o.total_amount || 0), 0)
    : transactions.filter(isPositive).reduce((s, t) => s + Number(t.valor), 0);
  const totalDespesas = useOrdersAsExtrato
    ? orders.filter(o => o.status === 'cancelado').reduce((s, o) => s + Number(o.total_amount || 0), 0)
    : transactions.filter(t => !isPositive(t)).reduce((s, t) => s + Number(t.valor), 0);

  // Margem baseada em taxa de plataforma sobre GMV total entregue
  const totalPlatformFees = useOrdersAsExtrato
    ? orders.filter(o => PAID_STATUSES_SET.has(o.status)).reduce((s, o) => s + Number(o.service_fee || 0), 0)
    : 0;
  const margemPercentual = totalReceitas > 0
    ? (useOrdersAsExtrato ? (totalPlatformFees / totalReceitas) * 100 : ((totalReceitas - totalDespesas) / totalReceitas) * 100)
    : 0;
  const displayItems = useOrdersAsExtrato
    ? filteredOrders.map(o => ({
        id: o.id,
        descricao: `Pedido #${o.order_number || o.id.slice(0, 8)}`,
        valor: Number(o.total_amount || 0),
        tipo: o.payment_method || 'Pedido',
        status: ORDER_STATUS_LABEL[o.status] || o.status,
        data_transacao: o.created_at,
        statusStyle: ORDER_STATUS_STYLE[o.status] || 'bg-gray-50 text-gray-500',
        positive: PAID_STATUSES_SET.has(o.status),
      }))
    : filteredTx.map(t => ({
        id: t.id,
        descricao: t.descricao,
        valor: Number(t.valor),
        tipo: t.tipo,
        status: t.status,
        data_transacao: t.data_transacao,
        statusStyle: STATUS_STYLES[t.status] || 'bg-gray-50 text-gray-500',
        positive: isPositive(t),
      }));

  return (
    <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/overview" className="hover:text-green-700 transition-colors">Admin</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Financeiro & ERP</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">
            Financeiro Central
          </h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Consolidado de receitas, Total de Pedidos e saúde financeira do ecossistema Feira.Casa.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={fetchStats}
            className="p-4 bg-white border border-gray-200 rounded-[20px] text-gray-400 hover:text-green-700 hover:border-green-700 transition-all shadow-sm"
            title="Atualizar dados"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
          <button className="px-8 py-4 bg-white border border-gray-200 rounded-[24px] font-bold text-gray-900 shadow-sm hover:bg-gray-50 transition-all flex items-center gap-2">
            <BookOpen size={20} />
            Exportar DRE
          </button>
          <button className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg shadow-green-900/10 hover:bg-green-800 transition-all active:scale-95 flex items-center gap-2">
            <Receipt size={20} />
            Novo Lançamento
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="flex items-center gap-3 p-5 bg-red-50 border border-red-100 rounded-2xl text-red-700">
          <AlertCircle size={20} />
          <p className="text-sm font-bold">{error}</p>
          <button onClick={fetchStats} className="ml-auto text-xs font-black underline">Tentar novamente</button>
        </div>
      )}

      {/* KPI Cards — Real data from Supabase */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* GMV do Mês */}
        <div className="bg-[#1b1c19] p-8 rounded-[32px] text-white shadow-xl relative overflow-hidden group col-span-1 md:col-span-2">
          <div className="flex justify-between items-start relative z-10">
            <div className="p-3 bg-white/10 rounded-2xl">
              <Wallet size={24} className="text-green-400" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-green-400 bg-green-400/10 px-3 py-1 rounded-full">
              Volume Bruto
            </span>
          </div>
          <div className="mt-6 relative z-10">
            <p className="text-sm opacity-50 font-medium">MRR Estimado (Mês Atual)</p>
            {loading ? (
              <div className="flex items-center gap-3 mt-2">
                <Loader2 size={24} className="animate-spin text-green-400" />
                <span className="text-white/50 text-lg font-bold">Carregando...</span>
              </div>
            ) : (
              <h3 className="text-[44px] font-black leading-none mt-1">
                {fmt(stats?.mrr ?? 0).replace('R$ ', 'R$ ')}
              </h3>
            )}
          </div>
          <div className="mt-6 flex gap-3 relative z-10">
            <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-xl border border-white/10">
              <TrendingUp size={14} className="text-green-400" />
              <span className="text-xs font-black">{loading ? '—' : `${stats?.ordersThisMonthCount ?? 0} pedidos no mês`}</span>
            </div>
            <Link href="/admin/pedidos"
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white hover:text-black rounded-xl transition-all">
              <Zap size={14} />
              <span className="text-xs font-black">Ver Pedidos</span>
            </Link>
          </div>
          <Activity size={180} className="absolute -bottom-10 -right-10 opacity-5 group-hover:scale-110 transition-transform duration-700" />
        </div>

        {/* Active Subscriptions */}
        <div className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm space-y-4">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-blue-50 text-blue-700 rounded-2xl">
              <CreditCard size={22} />
            </div>
            <CheckCircle2 size={16} className="text-blue-400 mt-1" />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Total de Pedidos</p>
            {loading ? (
              <Loader2 size={20} className="animate-spin text-gray-300 mt-2" />
            ) : (
              <h3 className="text-4xl font-black text-gray-900 mt-1">{stats?.totalOrdersCount ?? 0}</h3>
            )}
          </div>
          <Link href="/admin/pedidos"
            className="flex items-center gap-1 text-xs font-black text-blue-700 hover:underline">
            <ArrowUpRight size={14} />
            Gerenciar pedidos
          </Link>
        </div>

        {/* Approved Partners */}
        <div className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm space-y-4">
          <div className="flex justify-between items-start">
            <div className="p-3 bg-green-50 text-green-700 rounded-2xl">
              <Users size={22} />
            </div>
            <Store size={16} className="text-green-400 mt-1" />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Parceiros Aprovados</p>
            {loading ? (
              <Loader2 size={20} className="animate-spin text-gray-300 mt-2" />
            ) : (
              <h3 className="text-4xl font-black text-gray-900 mt-1">{stats?.approvedPartners ?? 0}</h3>
            )}
          </div>
          <p className="text-xs text-gray-400 font-medium">
            {loading ? '...' : `de ${stats?.totalPartners ?? 0} cadastrados`}
          </p>
        </div>
      </div>

      {/* Secondary stats row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Active Fairs */}
        <div className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm space-y-4">
          <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl w-fit">
            <Store size={22} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Feiras Ativas</p>
            {loading ? (
              <Loader2 size={20} className="animate-spin text-gray-300 mt-2" />
            ) : (
              <h3 className="text-4xl font-black text-gray-900 mt-1">{stats?.activeFairs ?? 0}</h3>
            )}
          </div>
          <Link href="/admin/gestao/feiras"
            className="flex items-center gap-1 text-xs font-black text-orange-600 hover:underline">
            <ArrowUpRight size={14} />
            Ver feiras
          </Link>
        </div>

        {/* Active Products */}
        <div className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm space-y-4">
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl w-fit">
            <Package size={22} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Produtos Ativos</p>
            {loading ? (
              <Loader2 size={20} className="animate-spin text-gray-300 mt-2" />
            ) : (
              <h3 className="text-4xl font-black text-gray-900 mt-1">{stats?.totalProducts ?? 0}</h3>
            )}
          </div>
          <Link href="/admin/gestao/produtos"
            className="flex items-center gap-1 text-xs font-black text-purple-700 hover:underline">
            <ArrowUpRight size={14} />
            Ver catálogo
          </Link>
        </div>

        {/* Repasse + Tributos */}
        <div className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm space-y-4">
          <div className="p-3 bg-blue-50 text-blue-700 rounded-2xl w-fit">
            <PieChart size={22} />
          </div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Taxa Plataforma (do mês)</p>
            <h3 className="text-4xl font-black text-gray-900 mt-1">
              {loading ? <Loader2 size={20} className="animate-spin text-gray-300 mt-2" /> : fmt(stats?.platformFeesThisMonth ?? 0)}
            </h3>
          </div>
          <p className="text-xs text-gray-400 font-medium">Repasse feirantes: <span className="font-black text-gray-700">{loading ? '...' : fmt((stats?.revenueThisMonth ?? 0) - (stats?.platformFeesThisMonth ?? 0))}</span></p>
        </div>
      </div>

      {/* Main Content: Transactions + ERP Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* Transactions */}
        <div className="lg:col-span-8 bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-gray-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h3 className="text-2xl font-black text-gray-900">Extrato de Movimentações</h3>
              <p className="text-xs text-gray-400 font-medium mt-1">Últimos pedidos e movimentações financeiras.</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {['todos', 'Concluído', 'Pendente', 'Cancelado'].map(f => (
                <button key={f}
                  onClick={() => setTxFilter(f)}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                    txFilter === f
                      ? 'bg-[#125d30] text-white'
                      : 'bg-gray-50 text-gray-500 hover:bg-gray-100'
                  }`}>
                  {f === 'todos' ? 'Todos' : f}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-gray-50">
            {displayItems.length === 0 ? (
              <div className="py-16 text-center text-gray-400">
                <FileText size={40} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm font-bold">Nenhuma transação nesta categoria.</p>
                <button onClick={() => setTxFilter('todos')} className="mt-2 text-xs text-[#125d30] font-black hover:underline">
                  Ver todas
                </button>
              </div>
            ) : (
              displayItems.map(t => {
                const positive = isPositive(t);
                return (
                  <div key={t.id} className="px-8 py-5 flex items-center justify-between group hover:bg-gray-50/50 transition-all cursor-pointer">
                    <div className="flex items-center gap-5">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border border-gray-100 flex-shrink-0 ${
                        positive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-500'
                      }`}>
                        {positive ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                      </div>
                      <div>
                        <p className="text-sm font-black text-gray-900 leading-tight">{t.descricao}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-widest ${t.statusStyle ?? 'bg-gray-50 text-gray-500'}`}>
                            {t.tipo}
                          </span>
                          <span className="flex items-center gap-1 text-[11px] font-medium text-gray-400">
                            <Clock size={11} />
                            {timeAgo(new Date(t.data_transacao))}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 flex-shrink-0">
                      <div className="text-right">
                        <p className={`text-base font-black ${positive ? 'text-green-700' : 'text-gray-900'}`}>
                          {positive ? '+' : '-'} {fmt(Number(t.valor))}
                        </p>
                        <p className={`text-[10px] font-black uppercase tracking-widest ${t.statusStyle ? 'text-inherit' : 'text-gray-400'}`}>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded ${t.statusStyle ?? ''}`}>
                            {t.status}
                          </span>
                        </p>
                      </div>
                      <ChevronRight size={16} className="text-gray-300 group-hover:text-green-700 transition-colors" />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Summary footer */}
          <div className="px-8 py-5 border-t border-gray-50 bg-gray-50/30 grid grid-cols-3 gap-4">
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Entradas</p>
              <p className="text-sm font-black text-green-700 mt-0.5">+ {fmt(totalReceitas)}</p>
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Saídas</p>
              <p className="text-sm font-black text-gray-900 mt-0.5">- {fmt(totalDespesas)}</p>
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Saldo Período</p>
              <p className={`text-sm font-black mt-0.5 ${(totalReceitas - totalDespesas) >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                {fmt(totalReceitas - totalDespesas)}
              </p>
            </div>
          </div>
        </div>

        {/* ERP Modules + Info */}
        <div className="lg:col-span-4 space-y-5">
          <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest px-1">MODULOS ERP</p>

          {[
            { label: 'Assinaturas & Planos', icon: CreditCard, desc: 'Controle de recorrências e faturamento.', href: '/admin/gestao/feirantes/assinaturas' },
            { label: 'Contas a Pagar/Receber', icon: Receipt, desc: 'Gestão de fluxos e fornecedores.', href: '/admin/financeiro/contas' },
            { label: 'Centro de Custos', icon: BarChart3, desc: 'Análise de gastos por unidade/feira.', href: '/admin/financeiro/gastos' },
            { label: 'Contabilidade & Fiscal', icon: BookOpen, desc: 'Integração com contadores externos.', href: '/admin/financeiro/contabil' },
            { label: 'Notas Fiscais (NFe)', icon: FileText, desc: 'Geração e monitoramento de notas.', href: '/admin/notas-fiscais' },
          ].map((mod, i) => (
            <Link key={i} href={mod.href} className="block group">
              <div className="p-5 bg-white rounded-[24px] border border-gray-100 shadow-sm hover:shadow-xl hover:scale-[1.02] transition-all flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-gray-50 text-gray-400 rounded-2xl group-hover:bg-green-700 group-hover:text-white transition-all flex-shrink-0">
                    <mod.icon size={18} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-gray-900 leading-tight">{mod.label}</p>
                    <p className="text-[10px] font-medium text-gray-400 mt-0.5">{mod.desc}</p>
                  </div>
                </div>
                <ArrowUpRight size={16} className="text-gray-300 group-hover:text-green-700 transition-colors flex-shrink-0 ml-2" />
              </div>
            </Link>
          ))}

          {/* Tax Notice */}
          <div className="p-7 bg-blue-50 border border-blue-100 rounded-[28px] space-y-3">
            <div className="flex items-center gap-3 text-blue-700">
              <ShieldCheck size={20} />
              <p className="text-sm font-black">Conformidade Fiscal</p>
            </div>
            <p className="text-xs font-medium text-blue-600/80 leading-relaxed">
              O ecossistema Feira.Casa realiza a retenção automática de taxas administrativas antes do repasse aos feirantes,
              garantindo conformidade com o regime tributário de cada unidade.
            </p>
          </div>

          {/* Data freshness note */}
          <div className="p-5 bg-gray-50 border border-gray-100 rounded-[20px]">
            <div className="flex items-center gap-2 text-gray-500">
              <DollarSign size={15} />
              <p className="text-[11px] font-bold uppercase tracking-widest">Dados em Tempo Real</p>
            </div>
            <p className="text-[11px] font-medium text-gray-400 mt-2 leading-relaxed">
              Assinaturas, parceiros e transações são buscados diretamente do Supabase.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}
