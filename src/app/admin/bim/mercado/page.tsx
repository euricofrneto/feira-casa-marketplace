'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronLeft, Loader2, TrendingUp, ShoppingCart, Eye,
  CreditCard, Store, RefreshCw, Package,
} from 'lucide-react';

interface TopProduct {
  product_id: string;
  product_name: string;
  producer_id: string;
  views: number;
  carts: number;
  purchases: number;
  revenue: number;
  conversion: number;
}

interface TopProducer {
  producer_id: string;
  producer_name: string;
  views: number;
  carts: number;
  purchases: number;
  revenue: number;
}

interface KpiData {
  total_views: number;
  total_carts: number;
  total_purchases: number;
  total_revenue: number;
  cart_rate: number;
  purchase_rate: number;
}

interface MarketData {
  kpis: KpiData;
  top_products: TopProduct[];
  top_producers: TopProducer[];
  period_days: number;
}

const PERIODS = [
  { label: '7 dias', value: 7 },
  { label: '30 dias', value: 30 },
  { label: '90 dias', value: 90 },
];

function fmt(n: number) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function brl(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

export default function MercadoPage() {
  const [data, setData] = useState<MarketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);
  const [tab, setTab] = useState<'produtos' | 'feirantes'>('produtos');

  const load = async (days: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/market-intel?days=${days}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(period); }, [period]);

  return (
    <div className="space-y-8 pb-16 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-5xl">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <Link href="/admin/bim" className="hover:text-green-700 transition-colors flex items-center">
            <ChevronLeft className="w-4 h-4 mr-1" /> BIM
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-medium">Inteligência de Mercado</span>
        </div>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-black text-gray-900 tracking-tight flex items-center gap-2">
              <TrendingUp size={28} className="text-green-700" />
              Inteligência de Mercado
            </h1>
            <p className="text-gray-500 font-medium mt-1">O que mais vende, o que mais sai do carrinho e quais feirantes têm mais tráfego.</p>
          </div>
          <div className="flex items-center gap-2">
            {PERIODS.map(p => (
              <button
                key={p.value}
                onClick={() => setPeriod(p.value)}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${period === p.value ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}
              >
                {p.label}
              </button>
            ))}
            <button onClick={() => load(period)} className="p-2 rounded-xl bg-white border border-gray-200 text-gray-500 hover:bg-gray-50">
              <RefreshCw size={16} />
            </button>
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center h-48">
          <Loader2 size={32} className="animate-spin text-green-700" />
        </div>
      )}

      {!loading && !data && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-amber-800 font-medium text-sm">
          Nenhum dado ainda. Os eventos começam a aparecer assim que o GTM estiver configurado e os primeiros visitantes navegarem pelo site.
        </div>
      )}

      {!loading && data && (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Visualizações', value: fmt(data.kpis.total_views), icon: Eye, color: 'blue' },
              { label: 'Adicionaram ao cart.', value: fmt(data.kpis.total_carts), icon: ShoppingCart, color: 'orange' },
              { label: 'Compras', value: fmt(data.kpis.total_purchases), icon: CreditCard, color: 'green' },
              { label: 'Receita', value: brl(data.kpis.total_revenue), icon: TrendingUp, color: 'emerald' },
              { label: 'Taxa cart./view', value: pct(data.kpis.cart_rate), icon: Package, color: 'purple' },
              { label: 'Taxa compra/cart.', value: pct(data.kpis.purchase_rate), icon: TrendingUp, color: 'rose' },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <k.icon size={16} className="text-gray-400 mb-2" />
                <div className="text-xl font-black text-gray-900">{k.value}</div>
                <div className="text-xs font-medium text-gray-400 mt-0.5">{k.label}</div>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="flex gap-2">
            {(['produtos', 'feirantes'] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold capitalize transition-all ${tab === t ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                {t === 'produtos' ? 'Top Produtos' : 'Top Feirantes'}
              </button>
            ))}
          </div>

          {/* Top Produtos */}
          {tab === 'produtos' && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="font-black text-gray-900">Produtos — ranking por visualizações</h2>
                <p className="text-xs text-gray-400 mt-0.5">Clique em um produto para ver detalhes no catálogo</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-xs font-black text-gray-400 uppercase tracking-widest">
                      <th className="text-left px-6 py-3">#</th>
                      <th className="text-left px-4 py-3">Produto</th>
                      <th className="text-right px-4 py-3">Views</th>
                      <th className="text-right px-4 py-3">Carrinhos</th>
                      <th className="text-right px-4 py-3">Compras</th>
                      <th className="text-right px-4 py-3">Receita</th>
                      <th className="text-right px-6 py-3">Conv.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {data.top_products.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-12 text-gray-400 font-medium">Nenhum evento registrado ainda</td></tr>
                    )}
                    {data.top_products.map((p, i) => (
                      <tr key={p.product_id || i} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-3 font-black text-gray-300">{i + 1}</td>
                        <td className="px-4 py-3">
                          <Link href={`/produto/${p.product_id}`} target="_blank" className="font-bold text-gray-900 hover:text-green-700 transition-colors">
                            {p.product_name || '—'}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-blue-600">{fmt(p.views)}</td>
                        <td className="px-4 py-3 text-right font-bold text-orange-500">{fmt(p.carts)}</td>
                        <td className="px-4 py-3 text-right font-bold text-green-700">{fmt(p.purchases)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-gray-700">{brl(p.revenue)}</td>
                        <td className="px-6 py-3 text-right">
                          <span className={`inline-block px-2 py-0.5 rounded-lg text-xs font-black ${p.conversion > 0.1 ? 'bg-green-100 text-green-700' : p.conversion > 0.03 ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-500'}`}>
                            {pct(p.conversion)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Top Feirantes */}
          {tab === 'feirantes' && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="font-black text-gray-900">Feirantes — ranking por receita gerada</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-xs font-black text-gray-400 uppercase tracking-widest">
                      <th className="text-left px-6 py-3">#</th>
                      <th className="text-left px-4 py-3">Feirante</th>
                      <th className="text-right px-4 py-3">Views</th>
                      <th className="text-right px-4 py-3">Carrinhos</th>
                      <th className="text-right px-4 py-3">Compras</th>
                      <th className="text-right px-6 py-3">Receita</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {data.top_producers.length === 0 && (
                      <tr><td colSpan={6} className="text-center py-12 text-gray-400 font-medium">Nenhum evento registrado ainda</td></tr>
                    )}
                    {data.top_producers.map((p, i) => (
                      <tr key={p.producer_id || i} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-3 font-black text-gray-300">{i + 1}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Store size={14} className="text-gray-400 shrink-0" />
                            <span className="font-bold text-gray-900">{p.producer_name || p.producer_id || '—'}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-blue-600">{fmt(p.views)}</td>
                        <td className="px-4 py-3 text-right font-bold text-orange-500">{fmt(p.carts)}</td>
                        <td className="px-4 py-3 text-right font-bold text-green-700">{fmt(p.purchases)}</td>
                        <td className="px-6 py-3 text-right font-mono font-black text-gray-900">{brl(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-400 text-center">
            Dados baseados em eventos coletados pelo site nos últimos {period} dias · Atualiza em tempo real
          </p>
        </>
      )}
    </div>
  );
}
