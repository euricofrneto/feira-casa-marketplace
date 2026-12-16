import React from 'react';
import { Megaphone } from 'lucide-react';

export default function ChefDivulgarPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
          <Megaphone size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Divulgação & Marketing</h1>
          <p className="text-gray-500 font-medium">Visão geral das campanhas da sua loja / restaurante</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Resumo das suas divulgações ativas e métricas de alcance.</p>
      </div>
    </div>
  );
}
