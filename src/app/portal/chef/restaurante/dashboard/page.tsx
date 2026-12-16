import React from 'react';
import { LayoutDashboard } from 'lucide-react';

export default function RestauranteDashboardPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
          <LayoutDashboard size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Dashboard B2B</h1>
          <p className="text-gray-500 font-medium">Visão geral do seu Restaurante</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Métricas e resumo das suas vendas B2B aparecerão aqui.</p>
      </div>
    </div>
  );
}
