import React from 'react';
import { BarChart3 } from 'lucide-react';

export default function ChefPromocoesPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
          <BarChart3 size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Promoção da Semana</h1>
          <p className="text-gray-500 font-medium">Crie campanhas e ofertas por tempo limitado</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Aqui você poderá aplicar descontos especiais nos seus pratos para a Promoção da Semana.</p>
      </div>
    </div>
  );
}
