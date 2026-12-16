'use client';

import React from 'react';
import { Users, Store, Utensils, Building2, Truck, Map, Search, Filter, Plus, ChevronRight } from 'lucide-react';

export default function CadastrosPage() {
  const tabs = [
    { label: 'Todos', count: 1250 },
    { label: 'Feirantes', count: 450, icon: Store },
    { label: 'Clientes', count: 680, icon: Users },
    { label: 'Chefs', count: 85, icon: Utensils },
    { label: 'Empresas B2B', count: 22, icon: Building2 },
    { label: 'Entregadores', count: 12, icon: Truck },
    { label: 'Franqueados', count: 1, icon: Map },
  ];

  return (
    <div className="space-y-10 animate-in fade-in duration-700">
      
      {/* PAGE HEADER */}
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-[32px] font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">Gerenciamento de Cadastros</h2>
          <p className="text-[#707a6f] font-medium">Controle e validação de todos os perfis do ecossistema feira.casa.</p>
        </div>
        <button className="bg-[#0e6b17] text-white px-8 py-4 rounded-2xl text-sm font-black flex items-center gap-2 hover:bg-[#0a4f11] transition-all shadow-lg shadow-[#0e6b17]/20">
          <Plus size={20} />
          <span>Novo Cadastro Manual</span>
        </button>
      </div>

      {/* TABS / FILTERS */}
      <div className="flex flex-wrap gap-4">
        {tabs.map((tab, i) => {
          const Icon = tab.icon;
          return (
            <button key={i} className={`px-6 py-3 rounded-2xl text-sm font-bold border transition-all flex items-center gap-3 ${i === 0 ? 'bg-[#1b1c19] text-white border-[#1b1c19]' : 'bg-white text-[#707a6f] border-[#bfc9bd]/30 hover:border-[#0e6b17] hover:text-[#0e6b17]'}`}>
              {Icon && <Icon size={18} />}
              <span>{tab.label}</span>
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${i === 0 ? 'bg-white/20 text-white' : 'bg-[#f6f6f2] text-[#707a6f]'}`}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* TABLE LIST PREVIEW */}
      <div className="bg-white rounded-[32px] border border-[#bfc9bd]/20 shadow-sm overflow-hidden">
        <div className="p-8 flex justify-between items-center border-b border-[#f6f6f2]">
          <div className="relative w-full max-w-[320px]">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6f]" />
            <input 
              type="text" 
              placeholder="Pesquisar por nome ou CPF/CNPJ..." 
              className="w-full bg-[#fbfaf5] border-none rounded-xl py-2.5 pl-12 pr-4 text-sm outline-none focus:ring-2 focus:ring-[#0e6b17]/10"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-2 text-[#707a6f] font-bold text-sm hover:text-[#0e6b17]">
            <Filter size={18} />
            Filtrar por Status
          </button>
        </div>
        
        <div className="p-20 text-center flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-[#fbfaf5] flex items-center justify-center text-[#bfc9bd]">
            <Users size={40} />
          </div>
          <div>
            <h4 className="text-xl font-black font-['Plus_Jakarta_Sans']">Selecione uma categoria</h4>
            <p className="text-[#707a6f] font-medium max-w-sm mx-auto mt-2">Escolha um dos perfis acima para visualizar e gerenciar a lista completa de usuários.</p>
          </div>
        </div>
      </div>

    </div>
  );
}
