'use client';

import React, { useState, useEffect } from 'react';
import { ChefHat, TrendingUp, Users, Package, DollarSign, Loader2 } from 'lucide-react';
import { fetchChefGourmetDashboardAction } from '@/actions/chef_gourmet';
import { withAuthRetry } from '@/lib/clientRetry';

const STATUS_LABEL: Record<string, string> = {
  pendente: 'Pendente', preparando: 'Preparando', pronto: 'Pronto p/ Entrega',
  entregue: 'Entregue', cancelado: 'Cancelado',
};

export default function ChefGourmetDashboard() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    withAuthRetry(fetchChefGourmetDashboardAction).then(res => {
      if (res.success) setData(res.data);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 size={32} className="animate-spin text-orange-600" /></div>;
  }

  const kpis = [
    { label: 'Pedidos Hoje', value: String(data?.pedidosHoje ?? 0), icon: Package, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Faturamento Mensal', value: `R$ ${(data?.faturamentoMensal ?? 0).toFixed(2)}`, icon: DollarSign, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Chefs Ativos', value: String(data?.chefsAtivos ?? 0), icon: Users, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Pratos Ativos', value: String(data?.pratosAtivos ?? 0), icon: ChefHat, color: 'text-orange-600', bg: 'bg-orange-50' },
  ];

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-[36px] font-black text-gray-900 leading-none">Painel do Chef Gourmet</h1>
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-widest bg-orange-50 text-orange-700 border border-orange-200">
              <ChefHat size={12} /> Visão Geral
            </span>
          </div>
          <p className="text-gray-500 font-medium">Acompanhe as métricas e atividades da área Chef Gourmet.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {kpis.map((kpi, i) => {
            const Icon = kpi.icon;
            return (
              <div key={i} className="bg-white rounded-[24px] p-6 border border-gray-100 shadow-sm flex items-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${kpi.bg}`}>
                  <Icon size={24} className={kpi.color} />
                </div>
                <div>
                  <p className="text-xs font-black text-gray-400 uppercase tracking-widest">{kpi.label}</p>
                  <p className="text-2xl font-black text-gray-900 mt-1">{kpi.value}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-8">
            <h2 className="text-lg font-black text-gray-900 mb-6 flex items-center gap-2">
              <TrendingUp size={18} className="text-orange-500" />
              Pedidos Recentes
            </h2>
            {(!data?.pedidosRecentes || data.pedidosRecentes.length === 0) ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum pedido ainda.</p>
            ) : (
              <div className="space-y-4">
                {data.pedidosRecentes.map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between p-4 rounded-[16px] bg-gray-50 hover:bg-orange-50/50 transition-colors">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-white border border-gray-100 shadow-sm flex items-center justify-center font-black text-gray-600 shrink-0 text-xs">
                        #{p.id.slice(0, 4)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-gray-900 truncate">{p.prato}</p>
                        <p className="text-xs text-gray-500 font-medium mt-0.5 truncate">{p.cliente}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-gray-900">R$ {p.valor.toFixed(2)}</p>
                      <span className="text-[10px] font-black uppercase text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full mt-1 inline-block">
                        {STATUS_LABEL[p.status] || p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-8">
            <h2 className="text-lg font-black text-gray-900 mb-6 flex items-center gap-2">
              <ChefHat size={18} className="text-orange-500" />
              Chefs em Destaque (pedidos hoje)
            </h2>
            {(!data?.chefsDestaque || data.chefsDestaque.length === 0) ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum chef com pedidos ainda.</p>
            ) : (
              <div className="space-y-4">
                {data.chefsDestaque.map((chef: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-4 rounded-[16px] bg-gray-50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                        <Users size={16} className="text-orange-600" />
                      </div>
                      <div>
                        <p className="font-black text-gray-900">{chef.nome}</p>
                        <p className="text-xs text-gray-500 font-medium">{chef.pedidosHoje} pedidos hoje</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
