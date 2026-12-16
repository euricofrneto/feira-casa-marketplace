import React from 'react';
import { Package } from 'lucide-react';

export default function RestauranteCardapioPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
          <Package size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Cardápio / Pratos</h1>
          <p className="text-gray-500 font-medium">Gerencie os pratos do seu Restaurante</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Aqui você poderá cadastrar os pratos do seu cardápio e gerenciar insumos.</p>
      </div>
    </div>
  );
}
