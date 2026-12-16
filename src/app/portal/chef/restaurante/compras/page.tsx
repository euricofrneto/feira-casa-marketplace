import React from 'react';
import { ShoppingBag } from 'lucide-react';

export default function RestauranteComprasPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
          <ShoppingBag size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Compras e Estoque</h1>
          <p className="text-gray-500 font-medium">Controle de suprimentos do Restaurante</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Solicite compras de fornecedores e controle seu estoque por aqui.</p>
      </div>
    </div>
  );
}
