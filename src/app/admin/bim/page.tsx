'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LineChart, Users, TrendingUp, Zap, FileText, ChevronRight,
  ShoppingBag, DollarSign, Repeat, Target, Loader2,
  BarChart2, MousePointerClick, Settings, ExternalLink,
  Activity, Eye, ShoppingCart, CreditCard, AlertCircle,
} from 'lucide-react';
import { fetchMarketingKpisAction, fetchNorthStarAction } from '@/actions/bim';
import { fetchBimAnalyticsAction, BimAnalyticsData, PixelEventStat } from '@/actions/bim_analytics';
import { withAuthRetry } from '@/lib/clientRetry';

const SECTIONS = [
  { title: 'Inteligência de Mercado', href: '/admin/bim/mercado', icon: ShoppingBag, desc: 'O que mais vende, o que sai do carrinho e quais feirantes têm mais tráfego.' },
  { title: 'Público', href: '/admin/bim/publico', icon: Users, desc: 'Personas, região atendida, perfil de compradores e faixa etária.' },
  { title: 'Indicadores', href: '/admin/bim/indicadores', icon: TrendingUp, desc: 'KPIs de aquisição, retenção, HEART, ICE Score e North Star Metric.' },
  { title: 'Central de Automações', href: '/admin/bim/automacoes', icon: Zap, desc: 'Regras de gatilho para engajamento e retenção de clientes.' },
  { title: 'Relatórios', href: '/admin/bim/relatorios', icon: FileText, desc: 'Relatórios financeiros e de marketing consolidados.' },
];

const EVENT_META: Record<string, { label: string; icon: typeof Eye; color: string }> = {
  PageView:       { label: 'Visualizações de Página', icon: Eye,          color: '#2563eb' },
  ViewContent:    { label: 'Visualizações de Produto', icon: Activity,    color: '#7c3aed' },
  AddToCart:      { label: 'Adições ao Carrinho',      icon: ShoppingCart, color: '#d97706' },
  Purchase:       { label: 'Compras',                  icon: CreditCard,  color: '#16a34a' },
  Lead:           { label: 'Leads',                    icon: Users,       color: '#0891b2' },
  Search:         { label: 'Buscas',                   icon: LineChart,   color: '#6366f1' },
};

function EventBar({ event, maxCount }: { event: PixelEventStat; maxCount: number }) {
  const meta = EVENT_META[event.event_name] ?? { label: event.event_name, icon: Activity, color: '#6b7280' };
  const Icon = meta.icon;
  const pct = maxCount > 0 ? (event.count / maxCount) * 100 : 0;
  return (
    <div className="flex items-center gap-4">
      <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: `${meta.color}15` }}>
        <Icon size={16} style={{ color: meta.color }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-bold text-gray-700 truncate">{meta.label}</span>
          <span className="text-xs font-black text-gray-900 ml-2 shrink-0">{event.count.toLocaleString('pt-BR')}</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: meta.color }} />
        </div>
      </div>
    </div>
  );
}

const PERIOD_OPTIONS = [
  { label: '7 dias', value: 7 },
  { label: '30 dias', value: 30 },
  { label: '90 dias', value: 90 },
];

export default function BimOverviewPage() {
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [kpis, setKpis] = useState<any>(null);
  const [northStar, setNorthStar] = useState<any>(null);
  const [analytics, setAnalytics] = useState<BimAnalyticsData | null>(null);
  const [period, setPeriod] = useState(7);

  useEffect(() => {
    Promise.all([withAuthRetry(fetchMarketingKpisAction), withAuthRetry(fetchNorthStarAction)]).then(([k, n]) => {
      if (k.success) setKpis(k.data);
      if (n.success) setNorthStar(n.data);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    setAnalyticsLoading(true);
    fetchBimAnalyticsAction(period).then(res => {
      if (res.success && res.data) setAnalytics(res.data);
      setAnalyticsLoading(false);
    });
  }, [period]);

  const cards = [
    { label: 'Pedidos (mês)', value: kpis?.pedidosMes ?? 0, icon: ShoppingBag, color: '#125d30' },
    { label: 'Ticket Médio', value: `R$ ${(kpis?.ticketMedio ?? 0).toFixed(2)}`, icon: DollarSign, color: '#fc6c29' },
    { label: 'Recompra', value: `${(kpis?.recompraRate ?? 0).toFixed(1)}%`, icon: Repeat, color: '#2563eb' },
    { label: 'LTV Médio', value: `R$ ${(kpis?.ltvMedio ?? 0).toFixed(2)}`, icon: Target, color: '#9333ea' },
  ];

  const pixelEvents = analytics?.pixel?.events ?? [];
  const maxCount = pixelEvents[0]?.count ?? 1;

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-3">
            <LineChart size={36} className="text-[#125d30]" />
            BIM — Business Intelligence Manager
          </h1>
          <p className="text-gray-500 font-medium mt-1">
            Público, indicadores de crescimento, automações e relatórios em um só lugar.
          </p>
        </div>
        <Link href="/admin/bim/configuracoes" className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-all shadow-sm shrink-0">
          <Settings size={15} /> Tracking
        </Link>
      </div>

      {/* KPI cards from orders */}
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map(c => (
              <div key={c.label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{c.label}</span>
                  <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${c.color}15` }}>
                    <c.icon size={18} style={{ color: c.color }} />
                  </div>
                </div>
                <p className="text-2xl font-black text-gray-900">{c.value}</p>
              </div>
            ))}
          </div>

          {northStar && (
            <div className="bg-[#125d30] rounded-[32px] p-8 text-white shadow-lg shadow-[#125d30]/20">
              <p className="text-[11px] font-black uppercase tracking-widest text-white/60 mb-2">North Star Metric</p>
              <p className="text-2xl font-black mb-1">{northStar.metric_name}</p>
              <div className="flex items-end gap-4">
                <p className="text-4xl font-black">{northStar.current_value} <span className="text-lg font-bold text-white/60">{northStar.unit}</span></p>
                {northStar.target_value != null && (
                  <p className="text-sm text-white/70 font-bold mb-1">Meta: {northStar.target_value} {northStar.unit}</p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Analytics Dashboard ─────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <BarChart2 size={20} className="text-[#125d30]" /> Analytics
          </h2>
          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            {PERIOD_OPTIONS.map(o => (
              <button key={o.value} onClick={() => setPeriod(o.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${period === o.value ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Meta Pixel */}
          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center">
                  <BarChart2 size={18} />
                </div>
                <div>
                  <p className="font-black text-gray-900 text-sm">Meta Pixel</p>
                  <p className="text-[11px] text-gray-400 font-medium">Eventos dos últimos {period} dias</p>
                </div>
              </div>
              {analytics?.pixel?.pixel_id && (
                <a
                  href={`https://business.facebook.com/events_manager2/list/pixel/${analytics.pixel.pixel_id}/overview`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1">
                  Ver no Meta <ExternalLink size={12} />
                </a>
              )}
            </div>

            {analyticsLoading ? (
              <div className="py-12 flex justify-center"><Loader2 size={24} className="animate-spin text-gray-300" /></div>
            ) : analytics?.pixel_error && !analytics.pixel ? (
              <div className="py-8 flex flex-col items-center gap-3 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
                  <AlertCircle size={22} />
                </div>
                <p className="text-sm text-gray-500 font-medium max-w-xs">{analytics.pixel_error}</p>
                <Link href="/admin/bim/configuracoes" className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1">
                  Configurar Pixel <ExternalLink size={11} />
                </Link>
              </div>
            ) : pixelEvents.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-gray-400 font-medium">Nenhum evento no período.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {pixelEvents.map(ev => (
                  <EventBar key={ev.event_name} event={ev} maxCount={maxCount} />
                ))}
              </div>
            )}
          </div>

          {/* Hotjar + GA4 side column */}
          <div className="space-y-5">
            {/* Hotjar */}
            <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center">
                  <MousePointerClick size={18} />
                </div>
                <div>
                  <p className="font-black text-gray-900 text-sm">Hotjar</p>
                  <p className="text-[11px] text-gray-400 font-medium">Heatmaps & Gravações</p>
                </div>
              </div>

              {analytics?.hotjar_active && analytics.hotjar_site_id ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-gray-50 rounded-2xl px-4 py-3">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Site ID</span>
                    <span className="text-sm font-black text-gray-900">{analytics.hotjar_site_id}</span>
                  </div>
                  <a
                    href={`https://insights.hotjar.com/sites/${analytics.hotjar_site_id}/dashboard`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-bold transition-all">
                    Abrir Dashboard Hotjar <ExternalLink size={14} />
                  </a>
                  <a
                    href={`https://insights.hotjar.com/sites/${analytics.hotjar_site_id}/heatmaps`}
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-white border border-orange-200 text-orange-600 rounded-xl text-sm font-bold transition-all hover:bg-orange-50">
                    Ver Heatmaps <ExternalLink size={14} />
                  </a>
                </div>
              ) : (
                <div className="py-4 flex flex-col items-center gap-3 text-center">
                  <p className="text-sm text-gray-400 font-medium">
                    {analytics?.hotjar_site_id ? 'Hotjar inativo.' : 'Site ID não configurado.'}
                  </p>
                  <Link href="/admin/bim/configuracoes" className="text-xs font-bold text-orange-600 hover:underline flex items-center gap-1">
                    Configurar Hotjar <ExternalLink size={11} />
                  </Link>
                </div>
              )}
            </div>

            {/* GA4 */}
            <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-9 h-9 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center">
                  <LineChart size={18} />
                </div>
                <div>
                  <p className="font-black text-gray-900 text-sm">Google Analytics 4</p>
                  <p className="text-[11px] text-gray-400 font-medium">Sessões & Comportamento</p>
                </div>
              </div>

              {analytics?.ga4_active && analytics.ga4_measurement_id ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-gray-50 rounded-2xl px-4 py-3">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">ID</span>
                    <span className="text-sm font-black text-gray-900">{analytics.ga4_measurement_id}</span>
                  </div>
                  <a
                    href="https://analytics.google.com/"
                    target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-all">
                    Abrir Google Analytics <ExternalLink size={14} />
                  </a>
                </div>
              ) : (
                <div className="py-4 flex flex-col items-center gap-3 text-center">
                  <p className="text-sm text-gray-400 font-medium">
                    {analytics?.ga4_measurement_id ? 'GA4 inativo.' : 'Measurement ID não configurado.'}
                  </p>
                  <Link href="/admin/bim/configuracoes" className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1">
                    Configurar GA4 <ExternalLink size={11} />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {SECTIONS.map(s => (
          <Link key={s.href} href={s.href} className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6 flex items-center gap-5 hover:border-[#125d30]/30 hover:shadow-md transition-all">
            <div className="w-14 h-14 rounded-2xl bg-[#125d30]/10 flex items-center justify-center shrink-0">
              <s.icon size={26} className="text-[#125d30]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-gray-900">{s.title}</p>
              <p className="text-sm text-gray-500 font-medium mt-0.5">{s.desc}</p>
            </div>
            <ChevronRight size={20} className="text-gray-300 shrink-0" />
          </Link>
        ))}
      </div>
    </div>
  );
}
