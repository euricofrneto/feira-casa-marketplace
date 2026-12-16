import React from 'react';
import { MapPin } from 'lucide-react';

export default function ChefDestaquesPage() {
  return (
    <div className="p-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
          <MapPin size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-black text-gray-900">Produtos em Destaque</h1>
          <p className="text-gray-500 font-medium">Configure os pratos e serviços que ficarão em evidência na sua loja</p>
        </div>
      </div>
      <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm text-center">
        <p className="text-gray-400 font-medium">Em breve: Selecione quais itens do seu cardápio/loja ganharão um selo especial de destaque.</p>
      </div>
    </div>
  );
}
