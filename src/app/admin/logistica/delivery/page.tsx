'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Truck, CheckCircle2, Phone, Eye, Plus, Trash2, Loader2,
  Star, DollarSign, Navigation, MapPin, Route as RouteIcon, Mail, Wallet, RefreshCw,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import {
  fetchCouriersAction,
  saveCourierAction,
  deleteCourierAction,
  fetchDailyRoutesAction,
  generateDailyRouteAction,
  fetchLogisticsPayoutsAction,
  generateWeeklyPayoutsAction,
  markPayoutPaidAction,
} from '@/actions/admin_operations';
import { withAuthRetry } from '@/lib/clientRetry';

interface Courier {
  id: string;
  nome: string;
  telefone: string | null;
  email?: string | null;
  veiculo: string | null;
  cidade?: string | null;
  estado?: string | null;
  status: 'ativo' | 'inativo' | 'em_entrega';
  avaliacao: number;
  entregas_realizadas: number;
  ganhos_mes: number;
}

const statusConfig = {
  ativo: { label: 'Disponível', bg: 'bg-green-50', color: 'text-green-700', dot: 'bg-green-500' },
  em_entrega: { label: 'Em Entrega', bg: 'bg-blue-50', color: 'text-blue-700', dot: 'bg-blue-500' },
  inativo: { label: 'Inativo', bg: 'bg-gray-50', color: 'text-gray-500', dot: 'bg-gray-400' },
};

const EMPTY_FORM = {
  id: '',
  nome: '',
  telefone: '',
  email: '',
  veiculo: '',
  cidade: 'Brasília',
  estado: 'DF',
  status: 'ativo' as Courier['status'],
  sendInvite: false,
};

export default function LogisticaDeliveryPage() {
  const [activeTab, setActiveTab] = useState<'entregadores' | 'rotas' | 'pagamentos'>('entregadores');
  const [loading, setLoading] = useState(true);
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('Todas');
  const [viewCourier, setViewCourier] = useState<Courier | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Épico 3: Rotas do dia & Payouts
  const [routes, setRoutes] = useState<any[]>([]);
  const [generatingRoute, setGeneratingRoute] = useState(false);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [generatingPayouts, setGeneratingPayouts] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [cRes, rRes, pRes] = await Promise.all([
      withAuthRetry(() => fetchCouriersAction()),
      withAuthRetry(() => fetchDailyRoutesAction()),
      withAuthRetry(() => fetchLogisticsPayoutsAction()),
    ]);
    if (cRes.success) setCouriers(cRes.data);
    if (rRes.success) setRoutes(rRes.data);
    if (pRes.success) setPayouts(pRes.data);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const cities = Array.from(
    new Set([
      'Brasília',
      'Quirinopolis',
      'Goiania',
      'Rio verde',
      ...couriers.map(c => c.cidade).filter(Boolean) as string[],
    ])
  );

  const filteredCouriers = selectedCity === 'Todas'
    ? couriers
    : couriers.filter(c => (c.cidade || 'Brasília').toLowerCase() === selectedCity.toLowerCase());

  const active = filteredCouriers.filter(c => c.status !== 'inativo');
  const totalDeliveries = filteredCouriers.reduce((a, c) => a + (c.entregas_realizadas || 0), 0);
  const totalEarnings = filteredCouriers.reduce((a, c) => a + (Number(c.ganhos_mes) || 0), 0);
  const ratedCouriers = filteredCouriers.filter(c => c.avaliacao > 0);
  const avgRating = ratedCouriers.length
    ? (ratedCouriers.reduce((a, c) => a + Number(c.avaliacao), 0) / ratedCouriers.length).toFixed(1)
    : '—';

  function openNew() {
    setForm({ ...EMPTY_FORM, cidade: selectedCity !== 'Todas' ? selectedCity : 'Brasília' });
    setModalOpen(true);
  }

  function openEdit(c: Courier) {
    setForm({
      id: c.id,
      nome: c.nome,
      telefone: c.telefone || '',
      email: c.email || '',
      veiculo: c.veiculo || '',
      cidade: c.cidade || 'Brasília',
      estado: c.estado || 'DF',
      status: c.status,
      sendInvite: false,
    });
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.nome.trim()) return;
    setSaving(true);
    const payload = {
      ...(form.id ? { id: form.id } : {}),
      nome: form.nome.trim(),
      telefone: form.telefone.trim() || null,
      email: form.email?.trim() || null,
      veiculo: form.veiculo.trim() || null,
      cidade: form.cidade?.trim() || 'Brasília',
      estado: (form.estado?.trim() || 'DF').toUpperCase(),
      status: form.status,
      sendInvite: !!form.sendInvite,
    };
    const res = await withAuthRetry(() => saveCourierAction(payload));
    setSaving(false);
    if (res.success) {
      setModalOpen(false);
      loadData();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Remover este entregador?')) return;
    const res = await withAuthRetry(() => deleteCourierAction(id));
    if (res.success) loadData();
  }

  async function handleGenerateRoute() {
    setGeneratingRoute(true);
    const targetCity = selectedCity !== 'Todas' ? selectedCity : 'Brasília';
    const targetState = targetCity.toLowerCase() === 'brasília' ? 'DF' : 'GO';
    const firstActiveCourier = active[0]?.id;
    const res = await withAuthRetry(() => generateDailyRouteAction(targetCity, targetState, firstActiveCourier));
    setGeneratingRoute(false);
    if (res.success) loadData();
  }

  async function handleGeneratePayouts() {
    setGeneratingPayouts(true);
    const res = await withAuthRetry(() => generateWeeklyPayoutsAction(12));
    setGeneratingPayouts(false);
    if (res.success) loadData();
  }

  async function handleMarkPaid(id: string) {
    const res = await withAuthRetry(() => markPayoutPaidAction(id));
    if (res.success) loadData();
  }

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Painel Delivery</h1>
          <p className="text-gray-500 font-medium mt-1">
            Acompanhe entregadores por cidade, rotas diárias e repasses da frota.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* Filtro por Cidade */}
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-[18px] px-4 py-2.5 shadow-sm">
            <MapPin size={16} className="text-green-700" />
            <select
              value={selectedCity}
              onChange={e => setSelectedCity(e.target.value)}
              className="text-sm font-bold text-gray-800 bg-transparent outline-none cursor-pointer"
            >
              <option value="Todas">Todas as Cidades</option>
              {cities.map(city => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
          </div>

          <button onClick={openNew} className="px-6 py-3.5 bg-[#125d30] text-white rounded-[20px] font-bold flex items-center gap-2 hover:bg-green-800 transition-all shadow-sm">
            <Plus size={18} /> Novo Entregador
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: selectedCity === 'Todas' ? 'Entregadores Ativos' : `Ativos em ${selectedCity}`,
            value: active.length,
            icon: Truck,
            bg: 'bg-green-50',
            color: 'text-green-700',
          },
          { label: 'Entregas Realizadas', value: totalDeliveries, icon: CheckCircle2, bg: 'bg-blue-50', color: 'text-blue-600' },
          { label: 'Ganhos da Frota (Mês)', value: `R$ ${totalEarnings.toFixed(0)}`, icon: DollarSign, bg: 'bg-purple-50', color: 'text-purple-600' },
          { label: 'Rating Médio', value: avgRating === '—' ? '—' : `${avgRating} ★`, icon: Star, bg: 'bg-yellow-50', color: 'text-yellow-600' },
        ].map(({ label, value, icon: Icon, bg, color }) => (
          <div key={label} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm flex items-center gap-3">
            <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center shrink-0`}>
              <Icon size={18} className={color} />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
              <p className="text-xl font-black text-gray-900">{loading ? '—' : value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Abas */}
      <div className="flex gap-2 bg-gray-100/80 p-1.5 rounded-2xl w-fit">
        {[
          { id: 'entregadores', label: 'Equipe de Entregadores', icon: Truck },
          { id: 'rotas', label: 'Rotas do Dia', icon: RouteIcon },
          { id: 'pagamentos', label: 'Pagamentos (Payouts)', icon: Wallet },
        ].map(tab => {
          const Icon = tab.icon;
          const isCurrent = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                isCurrent ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ABA 1: Couriers Table */}
      {activeTab === 'entregadores' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex justify-between items-center">
            <h2 className="font-black text-gray-900">
              Equipe de Entregadores {selectedCity !== 'Todas' ? `— ${selectedCity}` : ''}
            </h2>
            <span className="text-xs font-bold text-gray-400">{filteredCouriers.length} registro(s)</span>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 size={28} className="animate-spin text-green-700" />
            </div>
          ) : filteredCouriers.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum entregador encontrado para o filtro selecionado.</p>
          ) : (
            <>
              {/* Cards — mobile/tablet */}
              <div className="md:hidden divide-y divide-gray-50">
                {filteredCouriers.map(c => {
                  const cfg = statusConfig[c.status] || statusConfig.inativo;
                  return (
                    <div key={`card-${c.id}`} className="p-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center font-black text-gray-600 text-sm shrink-0">
                          {c.nome[0]}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-gray-900 text-sm truncate">{c.nome}</p>
                          <p className="text-xs text-gray-500">{c.veiculo || '—'} · {c.cidade || 'Brasília'}/{c.estado || 'DF'}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black w-fit ${cfg.bg} ${cfg.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${c.status === 'em_entrega' ? 'animate-pulse' : ''}`} />
                          {cfg.label}
                        </span>
                        <span className="text-[11px] text-gray-500 font-medium">Entregas: <span className="font-black text-gray-900">{c.entregas_realizadas || 0}</span></span>
                        <span className="text-[11px] text-gray-500 font-medium">Rating: <span className="font-bold text-yellow-600">{c.avaliacao > 0 ? `${c.avaliacao} ★` : '—'}</span></span>
                      </div>

                      <p className="text-[11px] text-gray-400">
                        Ganhos (Mês): <span className="font-black text-green-700">R$ {(Number(c.ganhos_mes) || 0).toFixed(2).replace('.', ',')}</span>
                      </p>

                      <div className="flex gap-2">
                        {c.telefone && (
                          <a href={`tel:${c.telefone}`} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-green-700 hover:bg-green-50 transition-all">
                            <Phone size={14} />
                          </a>
                        )}
                        <button onClick={() => setViewCourier(c)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                          <Eye size={14} />
                        </button>
                        <button onClick={() => openEdit(c)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all">
                          <Navigation size={14} />
                        </button>
                        <button onClick={() => handleDelete(c.id)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tabela — md e acima */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-50 bg-gray-50/50">
                      {['Entregador', 'Cidade/UF', 'Veículo', 'Entregas', 'Ganhos (Mês)', 'Rating', 'Status', ''].map(h => (
                        <th key={h} className="text-left px-7 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredCouriers.map(c => {
                      const cfg = statusConfig[c.status] || statusConfig.inativo;
                      return (
                        <tr key={c.id} className="hover:bg-gray-50/30 transition-colors">
                          <td className="px-7 py-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center font-black text-gray-600 text-sm shrink-0">
                                {c.nome[0]}
                              </div>
                              <div>
                                <p className="font-black text-gray-900 text-sm">{c.nome}</p>
                                {c.email && <p className="text-xs text-gray-400">{c.email}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="px-7 py-5">
                            <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-lg">
                              {c.cidade || 'Brasília'}/{c.estado || 'DF'}
                            </span>
                          </td>
                          <td className="px-7 py-5">
                            <p className="text-sm font-bold text-gray-600">{c.veiculo || '—'}</p>
                          </td>
                          <td className="px-7 py-5">
                            <p className="font-black text-gray-900 text-sm">{c.entregas_realizadas || 0}</p>
                          </td>
                          <td className="px-7 py-5">
                            <p className="font-black text-green-700">R$ {(Number(c.ganhos_mes) || 0).toFixed(2).replace('.', ',')}</p>
                          </td>
                          <td className="px-7 py-5">
                            <p className="font-bold text-yellow-600 text-sm">{c.avaliacao > 0 ? `${c.avaliacao} ★` : '—'}</p>
                          </td>
                          <td className="px-7 py-5">
                            <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black w-fit ${cfg.bg} ${cfg.color}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${c.status === 'em_entrega' ? 'animate-pulse' : ''}`} />
                              {cfg.label}
                            </span>
                          </td>
                          <td className="px-7 py-5">
                            <div className="flex gap-2">
                              {c.telefone && (
                                <a href={`tel:${c.telefone}`} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-green-700 hover:bg-green-50 transition-all">
                                  <Phone size={14} />
                                </a>
                              )}
                              <button onClick={() => setViewCourier(c)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                                <Eye size={14} />
                              </button>
                              <button onClick={() => openEdit(c)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-all">
                                <Navigation size={14} />
                              </button>
                              <button onClick={() => handleDelete(c.id)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ABA 2: Rotas do Dia (Épico 3) */}
      {activeTab === 'rotas' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h2 className="font-black text-gray-900">Rotas Diárias Otimizadas</h2>
              <p className="text-xs text-gray-400 mt-0.5">Geração automática de paradas (`logistics_routes` e `logistics_route_stops`) a partir dos pedidos ativos.</p>
            </div>
            <button
              onClick={handleGenerateRoute}
              disabled={generatingRoute}
              className="px-5 py-2.5 bg-[#125d30] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:bg-green-800 transition-all disabled:opacity-50"
            >
              {generatingRoute ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Gerar Rota do Dia ({selectedCity === 'Todas' ? 'Brasília' : selectedCity})
            </button>
          </div>
          {routes.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">
              Nenhuma rota gerada ainda. Clique em &ldquo;Gerar Rota do Dia&rdquo; para agrupar os pedidos ativos.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {routes.map((r: any) => (
                <div key={r.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-green-50 text-green-700 rounded-xl flex items-center justify-center font-black">
                        <RouteIcon size={18} />
                      </div>
                      <div>
                        <p className="font-black text-gray-900 text-sm">
                          Rota {r.city}/{r.state} — {r.route_date}
                        </p>
                        <p className="text-xs text-gray-400">
                          {r.total_stops} parada(s) · Distância est.: {r.total_distance_km || 0} km
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-50 text-emerald-700 uppercase">
                      {r.status}
                    </span>
                  </div>

                  {Array.isArray(r.stops) && r.stops.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pl-2">
                      {r.stops.map((s: any) => (
                        <div key={s.id} className="p-3 bg-gray-50 rounded-2xl flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 h-6 bg-[#125d30] text-white rounded-full text-xs font-black flex items-center justify-center shrink-0">
                              {s.stop_order}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-black text-gray-900 truncate">{s.customer_name}</p>
                              <p className="text-[11px] text-gray-500 truncate">{s.address}</p>
                            </div>
                          </div>
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${
                            s.status === 'concluida' ? 'bg-green-100 text-green-800' : 'bg-yellow-50 text-yellow-700'
                          }`}>
                            {s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: Pagamentos / Payouts (Épico 3) */}
      {activeTab === 'pagamentos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-7 py-5 border-b border-gray-50 flex flex-wrap justify-between items-center gap-4">
            <div>
              <h2 className="font-black text-gray-900">Repasses dos Entregadores (Payouts)</h2>
              <p className="text-xs text-gray-400 mt-0.5">Cálculo de ganhos por entregas concluídas (`mktplace_feira_logistics_payouts`).</p>
            </div>
            <button
              onClick={handleGeneratePayouts}
              disabled={generatingPayouts}
              className="px-5 py-2.5 bg-[#125d30] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:bg-green-800 transition-all disabled:opacity-50"
            >
              {generatingPayouts ? <Loader2 size={14} className="animate-spin" /> : <DollarSign size={14} />}
              Calcular Fechamento Semanal
            </button>
          </div>
          {payouts.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">
              Nenhum fechamento registrado ainda. Clique em &ldquo;Calcular Fechamento Semanal&rdquo; para gerar os repasses.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-50 bg-gray-50/50">
                    {['Entregador', 'Período', 'Entregas', 'Taxa/Entrega', 'Total', 'Status', 'Ação'].map(h => (
                      <th key={h} className="text-left px-7 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {payouts.map((p: any) => (
                    <tr key={p.id} className="hover:bg-gray-50/30">
                      <td className="px-7 py-4 font-black text-sm text-gray-900">
                        {p.courier?.nome || 'Entregador'}
                        <span className="block text-[11px] font-medium text-gray-400">
                          {p.courier?.cidade || 'Brasília'}/{p.courier?.estado || 'DF'}
                        </span>
                      </td>
                      <td className="px-7 py-4 text-xs font-bold text-gray-600">
                        {p.period_start} a {p.period_end}
                      </td>
                      <td className="px-7 py-4 text-sm font-black text-gray-900">{p.deliveries_count}</td>
                      <td className="px-7 py-4 text-xs font-bold text-gray-600">
                        R$ {Number(p.rate_per_delivery || 12).toFixed(2).replace('.', ',')}
                      </td>
                      <td className="px-7 py-4 text-sm font-black text-green-700">
                        R$ {Number(p.total_amount || 0).toFixed(2).replace('.', ',')}
                      </td>
                      <td className="px-7 py-4">
                        <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase ${
                          p.status === 'pago' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {p.status}
                        </span>
                      </td>
                      <td className="px-7 py-4">
                        {p.status !== 'pago' && (
                          <button
                            onClick={() => handleMarkPaid(p.id)}
                            className="px-3 py-1.5 bg-green-700 text-white rounded-xl text-xs font-bold hover:bg-green-800 transition-all"
                          >
                            Marcar como Pago
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Ver Entregador */}
      <Modal isOpen={!!viewCourier} onClose={() => setViewCourier(null)} title={viewCourier?.nome ?? ''}>
        {viewCourier && (
          <div className="space-y-5">
            <div className="flex items-center gap-4 p-5 bg-gray-50 rounded-[24px]">
              <div className="w-14 h-14 bg-[#125d30] rounded-2xl flex items-center justify-center text-white font-black text-xl">
                {viewCourier.nome[0]}
              </div>
              <div>
                <p className="font-black text-gray-900 text-lg">{viewCourier.nome}</p>
                <p className="text-sm text-gray-500">
                  {viewCourier.telefone || '—'} · {viewCourier.veiculo || '—'} · {viewCourier.cidade || 'Brasília'}/{viewCourier.estado || 'DF'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Entregas Realizadas', value: String(viewCourier.entregas_realizadas || 0) },
                { label: 'Ganhos do Mês', value: `R$ ${(Number(viewCourier.ganhos_mes) || 0).toFixed(2).replace('.', ',')}` },
                { label: 'Rating Geral', value: viewCourier.avaliacao > 0 ? `${viewCourier.avaliacao} ★` : '—' },
                { label: 'Status Atual', value: (statusConfig[viewCourier.status] || statusConfig.inativo).label },
              ].map(({ label, value }) => (
                <div key={label} className="p-4 bg-gray-50 rounded-[20px]">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                  <p className="font-black text-gray-900">{value}</p>
                </div>
              ))}
            </div>
            {viewCourier.telefone && (
              <a href={`tel:${viewCourier.telefone}`} className="w-full py-4 bg-green-50 text-green-700 rounded-[20px] font-bold flex items-center justify-center gap-2 hover:bg-green-700 hover:text-white transition-all">
                <Phone size={16} /> Ligar
              </a>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: Criar/Editar Entregador */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? 'Editar Entregador' : 'Novo Entregador'}
        size="md"
        footer={
          <>
            <button onClick={() => setModalOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleSave} disabled={saving} className={MODAL_BTN_PRIMARY}>
              {saving && <Loader2 size={16} className="animate-spin" />}
              Salvar
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className={MODAL_LABEL}>Nome</label>
            <input type="text" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className={MODAL_INPUT} placeholder="Nome do entregador" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={MODAL_LABEL}>Telefone</label>
              <input type="text" value={form.telefone} onChange={e => setForm({ ...form, telefone: e.target.value })} className={MODAL_INPUT} placeholder="(00) 00000-0000" />
            </div>
            <div>
              <label className={MODAL_LABEL}>E-mail (Login /entregador)</label>
              <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className={MODAL_INPUT} placeholder="motoboy@email.com" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className={MODAL_LABEL}>Cidade</label>
              <input type="text" value={form.cidade} onChange={e => setForm({ ...form, cidade: e.target.value })} className={MODAL_INPUT} placeholder="Ex: Quirinopolis" />
            </div>
            <div>
              <label className={MODAL_LABEL}>UF</label>
              <input type="text" maxLength={2} value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value.toUpperCase() })} className={MODAL_INPUT} placeholder="GO" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={MODAL_LABEL}>Veículo</label>
              <input type="text" value={form.veiculo} onChange={e => setForm({ ...form, veiculo: e.target.value })} className={MODAL_INPUT} placeholder="Ex: Moto Honda CG 160" />
            </div>
            <div>
              <label className={MODAL_LABEL}>Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className={MODAL_SELECT}>
                <option value="ativo">Disponível</option>
                <option value="em_entrega">Em Entrega</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
          </div>
          {form.email && (
            <label className="flex items-center gap-3 p-3.5 bg-green-50/70 border border-green-100 rounded-2xl cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.sendInvite}
                onChange={e => setForm({ ...form, sendInvite: e.target.checked })}
                className="w-4 h-4 accent-[#125d30]"
              />
              <div className="text-xs">
                <p className="font-bold text-green-900 flex items-center gap-1.5">
                  <Mail size={13} /> Enviar convite de acesso ao Painel do Entregador
                </p>
                <p className="text-green-700/80">Cria conta com perfil courier e envia link de definição de senha por e-mail.</p>
              </div>
            </label>
          )}
        </div>
      </Modal>
    </div>
  );
}
