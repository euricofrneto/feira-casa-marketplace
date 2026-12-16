'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  ChefHat, BookOpen, Truck, Star, TrendingUp, DollarSign,
  Package, ArrowUpRight, Clock, Users, ShoppingBag, Plus,
  Leaf, BarChart3, ArrowUp, ArrowDown, CalendarDays, Utensils,
  Award, Info,
} from 'lucide-react';
import Link from 'next/link';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend,
} from 'recharts';

// ── Types ──────────────────────────────────────────────────────────────────────

interface ChefProfile {
  name: string;
  specialty: string;
  rating: number;
  totalRecipes: number;
  totalServices: number;
}

// ── Demo data ─────────────────────────────────────────────────────────────────

const RECENT_B2B_ORDERS = [
  { id: 'B2B-0091', supplier: 'Sítio Verde Vivo',    items: ['Rúcula', 'Manjericão', 'Alface'],      total: 142.50, status: 'confirmado', date: 'Hoje, 10:30'     },
  { id: 'B2B-0090', supplier: 'Laticínios Serra',     items: ['Queijo Canastra (2kg)', 'Manteiga'],   total: 280.00, status: 'separando',  date: 'Hoje, 09:00'     },
  { id: 'B2B-0089', supplier: 'Frutas da Serra',      items: ['Morango (cx)', 'Framboesa (cx)'],      total: 195.00, status: 'entregue',   date: 'Ontem, 16:00'    },
  { id: 'B2B-0088', supplier: 'Horta Urbana SP',      items: ['Mix de Folhas', 'Agrião', 'Rúcula'],   total: 88.00,  status: 'entregue',   date: 'Ontem, 11:00'    },
  { id: 'B2B-0087', supplier: 'Orgânicos do Vale',    items: ['Tomate Heirloom (3kg)'],               total: 67.50,  status: 'entregue',   date: '21 de Maio'      },
];

const POPULAR_RECIPES = [
  { title: 'Risoto de Cogumelos da Feira', category: 'Prato Principal', views: 1248, rating: 4.9, img: 'https://images.unsplash.com/photo-1476124369491-e7addf5db371?q=80&w=400' },
  { title: 'Pesto Artesanal com Manjericão', category: 'Molho',          views: 1100, rating: 5.0, img: 'https://images.unsplash.com/photo-1605926637512-c8b131444a4b?q=80&w=400' },
  { title: 'Smoothie Verde Detox',          category: 'Bebida',          views:  920, rating: 4.6, img: 'https://images.unsplash.com/photo-1638462849498-9a7a0a38f1f1?q=80&w=400' },
];

const UPCOMING_SERVICES = [
  { title: 'Jantar Privativo — Família Souza',  date: '25 Mai', guests: 8,  value: 1800 },
  { title: 'Brunch Corporativo — TechCo',       date: '28 Mai', guests: 25, value: 3200 },
  { title: 'Aula de Culinária — Grupo Zen',     date: '02 Jun', guests: 12, value:  900 },
];

const B2B_KPI_CARDS = [
  { title: 'Gasto Médio por Pedido', value: 'R$ 185,00', trend: '+ R$ 22', positive: true,  icon: DollarSign, color: 'text-emerald-600', bg: 'bg-emerald-50', info: 'Valor médio de cada pedido de insumos feito à feira.' },
  { title: 'Fornecedores Ativos',    value: '7',          trend: '+ 1',      positive: true,  icon: Truck,      color: 'text-indigo-600', bg: 'bg-indigo-50',  info: 'Feirantes da plataforma que você fornece insumos.' },
  { title: 'Receitas Publicadas',    value: '12',         trend: '+ 2',      positive: true,  icon: BookOpen,   color: 'text-orange-600', bg: 'bg-orange-50',  info: 'Receitas visíveis na plataforma vinculadas aos insumos.' },
  { title: 'Avaliação Média',        value: '4.9 ★',      trend: 'stable',   positive: true,  icon: Star,       color: 'text-yellow-600', bg: 'bg-yellow-50',  info: 'Média das avaliações dos seus serviços e receitas.' },
];

function generateWeekData(days: number) {
  if (days === 7) {
    return ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map((d, i) => ({
      name: d,
      pedidos: [2, 3, 1, 4, 5, 6, 3][i],
      gasto:   [142, 280, 95, 320, 540, 680, 190][i],
    }));
  }
  const today = new Date();
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (days - 1 - i));
    return {
      name:    date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      pedidos: Math.floor(Math.random() * 6) + 1,
      gasto:   Math.floor(Math.random() * 600) + 100,
    };
  });
}

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  confirmado: { bg: 'bg-blue-50',   text: 'text-blue-700',   label: 'Confirmado'  },
  separando:  { bg: 'bg-yellow-50', text: 'text-yellow-700', label: 'Separando'   },
  entregue:   { bg: 'bg-green-50',  text: 'text-green-700',  label: 'Entregue'    },
  cancelado:  { bg: 'bg-red-50',    text: 'text-red-600',    label: 'Cancelado'   },
};

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ChefDashboard() {
  const [userName, setUserName] = useState('');
  const [chartRange, setChartRange] = useState('7');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');

  useEffect(() => {
    const name = localStorage.getItem('user_name') || 'Chef';
    setUserName(name);
  }, []);

  const chartData = useMemo(() => generateWeekData(Number(chartRange)), [chartRange]);
  const firstName = userName.split(' ')[0] || 'Chef';

  // totals
  const totalPedidosMes = 34;
  const totalGastoMes   = 4_820;
  const totalServicosMes = 8;

  return (
    <div className="p-6 md:p-10 font-['Be_Vietnam_Pro'] animate-in fade-in duration-500 pb-20">

      {/* ── Welcome ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 bg-[#fc6c29]/10 rounded-2xl flex items-center justify-center">
              <ChefHat size={24} className="text-[#fc6c29]" />
            </div>
            <div>
              <h1 className="text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight leading-none">
                Olá, {firstName}!
              </h1>
              <p className="text-[#fc6c29] font-black text-xs uppercase tracking-widest mt-0.5">
                Chef Gourmet · Feira.Casa
              </p>
            </div>
          </div>
          <p className="text-[#707a6f] font-medium text-sm mt-1">
            Gerencie insumos, receitas e serviços da sua cozinha profissional.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/portal/chef/receitas"
            className="flex items-center gap-2 bg-[#125d30] hover:bg-[#0e4a26] text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
          >
            <Plus size={16} /> Nova Receita
          </Link>
          <Link
            href="/portal/chef/pedidos-b2b"
            className="flex items-center gap-2 bg-white border border-[#efeee9] text-[#1b1c19] hover:bg-[#fbfaf5] px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
          >
            <ShoppingBag size={16} /> Pedir Insumos
          </Link>
        </div>
      </div>

      {/* ── KPI strip ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
        {[
          { label: 'Pedidos B2B no Mês',  value: totalPedidosMes,                                icon: Truck,       color: 'text-blue-600',   bg: 'bg-blue-50'   },
          { label: 'Gasto com Insumos',    value: `R$ ${totalGastoMes.toLocaleString('pt-BR')}`, icon: DollarSign,  color: 'text-green-700',  bg: 'bg-green-50'  },
          { label: 'Serviços Agendados',   value: totalServicosMes,                              icon: CalendarDays,color: 'text-orange-600', bg: 'bg-orange-50' },
          { label: 'Receitas Publicadas',  value: 12,                                            icon: BookOpen,    color: 'text-violet-600', bg: 'bg-violet-50' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-white p-6 rounded-3xl shadow-sm border border-[#efeee9] flex items-center gap-4 hover:shadow-md transition-shadow">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${bg} ${color} shrink-0`}>
              <Icon size={26} strokeWidth={2.5} />
            </div>
            <div>
              <p className="text-sm font-bold text-[#707a6f] leading-tight">{label}</p>
              <p className="text-2xl font-black text-[#1b1c19] tracking-tight">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Charts + Upcoming ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">

        {/* B2B Purchase Chart */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-[#efeee9] p-8">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
            <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <BarChart3 className="text-[#fc6c29]" /> Compras de Insumos B2B
            </h2>
            <div className="flex items-center bg-[#fbfaf5] border border-[#efeee9] rounded-xl p-1 gap-0.5">
              <select
                value={chartRange}
                onChange={(e) => setChartRange(e.target.value)}
                className="bg-transparent text-[#707a6f] font-bold text-sm px-3 py-2 outline-none cursor-pointer border-r border-[#efeee9] appearance-none"
              >
                {['7','14','30','60','90'].map(d => (
                  <option key={d} value={d}>{d} dias</option>
                ))}
              </select>
              {(['bar', 'line'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setChartType(t)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${chartType === t ? 'bg-white shadow-sm text-[#125d30] border border-[#efeee9]' : 'text-[#707a6f] hover:text-[#1b1c19]'}`}
                >
                  {t === 'bar' ? 'Barras' : 'Linhas'}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'bar' ? (
                <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 12, fontWeight: 700 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 12, fontWeight: 700 }} tickFormatter={(v) => `R$${v}`} />
                  <RechartsTooltip
                    cursor={{ fill: '#fbfaf5' }}
                    contentStyle={{ borderRadius: '16px', border: '1px solid #efeee9', fontWeight: 'bold' }}
                    formatter={(v: any) => [typeof v === 'number' ? `R$ ${v.toFixed(2)}` : 'R$ 0,00', 'Gasto']}
                  />
                  <Bar dataKey="gasto" fill="#fc6c29" radius={[8, 8, 0, 0]} barSize={36} />
                </BarChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#efeee9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 12, fontWeight: 700 }} dy={8} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#707a6f', fontSize: 12, fontWeight: 700 }} tickFormatter={(v) => `R$${v}`} />
                  <RechartsTooltip
                    contentStyle={{ borderRadius: '16px', border: '1px solid #efeee9', fontWeight: 'bold' }}
                    formatter={(v: any) => [typeof v === 'number' ? `R$ ${v.toFixed(2)}` : 'R$ 0,00', 'Gasto']}
                  />
                  <Line type="monotone" dataKey="gasto" stroke="#fc6c29" strokeWidth={4} dot={{ r: 5, fill: '#125d30', strokeWidth: 0 }} activeDot={{ r: 7 }} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Upcoming Services */}
        <div className="bg-white rounded-3xl shadow-sm border border-[#efeee9] p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <CalendarDays className="text-[#125d30]" size={20} /> Serviços Agendados
            </h2>
            <Link href="/portal/chef/servicos" className="text-xs font-bold text-[#125d30] hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="space-y-4">
            {UPCOMING_SERVICES.map((s, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-2xl hover:bg-[#fbfaf5] transition-colors cursor-pointer border border-transparent hover:border-[#efeee9]">
                <div className="w-12 h-12 bg-[#fc6c29]/10 rounded-xl flex items-center justify-center shrink-0">
                  <Utensils size={18} className="text-[#fc6c29]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-[#1b1c19] text-sm leading-snug truncate">{s.title}</p>
                  <p className="text-xs text-[#707a6f] font-medium mt-0.5 flex items-center gap-1">
                    <CalendarDays size={11} /> {s.date}
                    <span className="w-1 h-1 rounded-full bg-[#bfc9bd] mx-1" />
                    <Users size={11} /> {s.guests} pessoas
                  </p>
                </div>
                <p className="font-black text-[#125d30] text-sm whitespace-nowrap">
                  R$ {s.value.toLocaleString('pt-BR')}
                </p>
              </div>
            ))}
          </div>
          <Link
            href="/portal/chef/servicos"
            className="mt-5 block text-center w-full bg-[#fbfaf5] text-[#707a6f] py-3 rounded-xl font-bold text-sm hover:bg-[#f0f0e8] transition-colors border border-[#efeee9]"
          >
            + Novo Serviço
          </Link>
        </div>
      </div>

      {/* ── KPI Termômetro ── */}
      <div className="mb-10">
        <h2 className="text-xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2 mb-6">
          <Award className="text-[#fc6c29]" /> Termômetro da Cozinha
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {B2B_KPI_CARDS.map((kpi, i) => (
            <div key={i} className="bg-white p-6 rounded-3xl shadow-sm border border-[#efeee9] relative">
              <div className="flex justify-between items-start mb-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.bg} ${kpi.color}`}>
                  <kpi.icon size={22} strokeWidth={2.5} />
                </div>
                {kpi.trend !== 'stable' && (
                  <span className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg ${kpi.positive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    {kpi.positive ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                    {kpi.trend}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mb-1">
                <p className="text-sm font-bold text-[#707a6f]">{kpi.title}</p>
                <span title={kpi.info} className="text-gray-400 hover:text-[#fc6c29] cursor-help">
                  <Info size={13} />
                </span>
              </div>
              <p className="text-2xl font-black text-[#1b1c19]">{kpi.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Bottom: B2B Orders + Popular Recipes ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* Recent B2B Orders */}
        <div className="lg:col-span-3 bg-white rounded-3xl shadow-sm border border-[#efeee9] overflow-hidden">
          <div className="flex items-center justify-between px-8 py-6 border-b border-[#efeee9]">
            <h2 className="text-lg font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <Leaf className="text-[#125d30]" size={20} /> Últimos Pedidos de Insumos
            </h2>
            <Link href="/portal/chef/pedidos-b2b" className="flex items-center gap-1 text-xs font-bold text-[#125d30] hover:underline">
              Ver todos <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="divide-y divide-[#f0f0e8]">
            {RECENT_B2B_ORDERS.map((order) => {
              const s = STATUS_STYLE[order.status] ?? STATUS_STYLE.confirmado;
              return (
                <div key={order.id} className="flex items-center gap-4 px-8 py-4 hover:bg-[#fbfaf5] transition-colors">
                  <div className="w-10 h-10 bg-[#125d30]/10 rounded-xl flex items-center justify-center shrink-0">
                    <Package size={16} className="text-[#125d30]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-[#1b1c19] text-sm">{order.supplier}</p>
                    <p className="text-xs text-[#707a6f] font-medium truncate">
                      {order.items.join(' · ')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black text-[#1b1c19] text-sm">R$ {order.total.toFixed(2).replace('.', ',')}</p>
                    <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${s.bg} ${s.text}`}>
                      {s.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Popular Recipes */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-sm border border-[#efeee9] overflow-hidden">
          <div className="flex items-center justify-between px-8 py-6 border-b border-[#efeee9]">
            <h2 className="text-lg font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] flex items-center gap-2">
              <TrendingUp className="text-[#fc6c29]" size={20} /> Receitas em Alta
            </h2>
            <Link href="/portal/chef/receitas" className="flex items-center gap-1 text-xs font-bold text-[#125d30] hover:underline">
              Gerenciar <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="p-5 space-y-4">
            {POPULAR_RECIPES.map((r, i) => (
              <div key={i} className="flex items-center gap-3 group cursor-pointer">
                <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0">
                  <img src={r.img} alt={r.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-[#1b1c19] text-sm leading-snug truncate">{r.title}</p>
                  <p className="text-[10px] font-black text-[#707a6f] uppercase tracking-widest mt-0.5">{r.category}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] font-bold text-[#707a6f] flex items-center gap-1">
                      <Users size={10} /> {r.views.toLocaleString()}
                    </span>
                    <span className="text-[10px] font-bold text-yellow-600 flex items-center gap-1">
                      <Star size={10} fill="currentColor" /> {r.rating}
                    </span>
                  </div>
                </div>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                  i === 0 ? 'bg-yellow-100 text-yellow-700' : i === 1 ? 'bg-gray-100 text-gray-500' : 'bg-orange-50 text-orange-500'
                }`}>
                  {i + 1}
                </span>
              </div>
            ))}
            <Link
              href="/portal/chef/receitas"
              className="block text-center w-full bg-[#fbfaf5] text-[#707a6f] py-3 rounded-xl font-bold text-sm hover:bg-[#f0f0e8] transition-colors border border-[#efeee9]"
            >
              Ver todas as receitas
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
