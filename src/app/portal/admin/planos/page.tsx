'use client';

import React, { useState } from 'react';
import { 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  Settings2, 
  Database, 
  UserCheck, 
  Package, 
  Store, 
  RefreshCw, 
  Zap 
} from 'lucide-react';
import NovoPlanoModal from '@/components/admin/NovoPlanoModal';

// Tipagem base para o Mock
export interface SubscriptionPlan {
  id: string;
  name: string;
  targetProfile: 'feirante' | 'chef' | 'comprador_b2b' | 'comprador_b2c';
  price: number;
  recurrence: 'mensal' | 'trimestral' | 'semestral' | 'anual';
  gracePeriodDays: number;
  features: string[];
  isActive: boolean;
}

const MOCK_PLANS: SubscriptionPlan[] = [
  {
    id: '1',
    name: 'Essencial (Grátis)',
    targetProfile: 'feirante',
    price: 0,
    recurrence: 'mensal',
    gracePeriodDays: 0,
    features: ['Até 10 produtos', 'Taxa de 15%', 'Suporte via ticket'],
    isActive: true,
  },
  {
    id: '2',
    name: 'Premium',
    targetProfile: 'feirante',
    price: 89.90,
    recurrence: 'mensal',
    gracePeriodDays: 14,
    features: ['Produtos Ilimitados', 'Taxa de 10%', 'Suporte via WhatsApp'],
    isActive: true,
  },
  {
    id: '3',
    name: 'Chef Prime',
    targetProfile: 'chef',
    price: 149.90,
    recurrence: 'mensal',
    gracePeriodDays: 7,
    features: ['Gestão de cardápio', 'Integração B2B', 'Destaque no app'],
    isActive: true,
  }
];

export default function AdminPlanosPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>(MOCK_PLANS);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const implementationTemplates = [
    { id: 't1', name: 'Hortifruti Padrão', itemsCount: 45, category: 'Verduras e Frutas', autoConfig: true },
    { id: 't2', name: 'Empório & Grãos', itemsCount: 120, category: 'Mercearia', autoConfig: true },
    { id: 't3', name: 'Laticínios e Queijos', itemsCount: 30, category: 'Frios', autoConfig: false },
  ];

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  const getProfileLabel = (profile: string) => {
    switch (profile) {
      case 'feirante': return 'Feirante';
      case 'chef': return 'Chef/Restaurante';
      case 'comprador_b2b': return 'Comprador B2B';
      case 'comprador_b2c': return 'Usuário Padrão';
      default: return profile;
    }
  };

  const handleSavePlan = (plan: SubscriptionPlan) => {
    if (editingPlan) {
      setPlans(plans.map(p => p.id === plan.id ? plan : p));
    } else {
      setPlans([...plans, { ...plan, id: Math.random().toString() }]);
    }
    setIsModalOpen(false);
    setEditingPlan(null);
  };

  const handleEdit = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm('Tem certeza que deseja desativar este plano?')) {
      setPlans(plans.map(p => p.id === id ? { ...p, isActive: false } : p));
    }
  };

  const filteredPlans = plans.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="p-8 pb-32 space-y-12">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-[#0e6b17] tracking-tight">Planos & Assinaturas</h1>
          <p className="text-[#707a6f] mt-1 font-medium">Gerencie os pacotes de assinatura oferecidos aos usuários da plataforma.</p>
        </div>
        <button 
          onClick={() => { setEditingPlan(null); setIsModalOpen(true); }}
          className="bg-[#0e6b17] text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-[#0b5512] transition-colors shadow-lg shadow-[#0e6b17]/20"
        >
          <Plus size={20} />
          Novo Plano
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-[#efeee9] shadow-sm overflow-hidden">
        {/* Toolbar */}
        <div className="p-6 border-b border-[#efeee9] flex justify-between items-center bg-[#fcfdfc]">
          <div className="relative w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#bdbeba]" size={18} />
            <input 
              type="text" 
              placeholder="Buscar planos..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#e5e5e5] bg-white outline-none text-sm font-medium focus:border-[#0e6b17] transition-colors"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8f9f8] text-[#707a6f] text-xs uppercase tracking-wider font-bold">
                <th className="p-4 pl-6 font-semibold">Nome do Plano</th>
                <th className="p-4 font-semibold">Perfil</th>
                <th className="p-4 font-semibold">Valor</th>
                <th className="p-4 font-semibold">Recorrência</th>
                <th className="p-4 font-semibold">Carência</th>
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 pr-6 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="text-sm font-medium text-[#231a11]">
              {filteredPlans.map(plan => (
                <tr key={plan.id} className="border-b border-[#efeee9] hover:bg-[#fbfaf5] transition-colors">
                  <td className="p-4 pl-6 font-bold text-[#0e6b17]">{plan.name}</td>
                  <td className="p-4">
                    <span className="inline-block px-3 py-1 bg-[#e8f0e9] text-[#0e6b17] rounded-lg text-xs font-bold">
                      {getProfileLabel(plan.targetProfile)}
                    </span>
                  </td>
                  <td className="p-4">{formatCurrency(plan.price)}</td>
                  <td className="p-4 capitalize">{plan.recurrence}</td>
                  <td className="p-4">{plan.gracePeriodDays > 0 ? `${plan.gracePeriodDays} dias` : 'Sem carência'}</td>
                  <td className="p-4">
                    {plan.isActive ? (
                      <span className="flex items-center gap-1.5 text-green-600 text-xs font-bold">
                        <CheckCircle2 size={14} /> Ativo
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-red-500 text-xs font-bold">
                        <XCircle size={14} /> Inativo
                      </span>
                    )}
                  </td>
                  <td className="p-4 pr-6 flex justify-end gap-2">
                    <button 
                      onClick={() => handleEdit(plan)}
                      className="p-2 text-[#707a6f] hover:text-[#0e6b17] hover:bg-[#e8f0e9] rounded-lg transition-colors"
                      title="Editar"
                    >
                      <Edit2 size={16} />
                    </button>
                    {plan.isActive && (
                      <button 
                        onClick={() => handleDelete(plan.id)}
                        className="p-2 text-[#707a6f] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Desativar"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPlans.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-[#707a6f] font-medium">
                    Nenhum plano encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* IMPLEMENTATION MODELS SECTION */}
      <div className="space-y-8 bg-[#fbfaf5] p-12 rounded-[50px] border border-[#efeee9]">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 text-[#125d30] mb-2">
              <Settings2 size={24} />
              <h2 className="text-2xl font-black font-['Plus_Jakarta_Sans'] uppercase tracking-tight">Modelos de Implantação e Carga Automática</h2>
            </div>
            <p className="text-gray-600 font-medium leading-relaxed">
              Configure como as novas bancas são criadas. O feirante recebe a loja pronta com itens pré-cadastrados, perfis mapeados e configurações de PDV, focando apenas na manutenção do estoque.
            </p>
          </div>
          <button className="px-6 py-3 bg-white border border-[#efeee9] text-gray-900 rounded-2xl font-bold hover:shadow-md transition-all flex items-center gap-2 whitespace-nowrap">
            <Plus size={18} />
            Novo Template
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {implementationTemplates.map((template) => (
            <div key={template.id} className="bg-white p-8 rounded-[32px] border border-[#efeee9] shadow-sm hover:shadow-xl hover:border-green-200 transition-all group">
              <div className="flex justify-between items-start mb-6">
                <div className="p-4 bg-orange-50 text-orange-600 rounded-2xl">
                  <Database size={24} />
                </div>
                {template.autoConfig && (
                  <span className="flex items-center gap-1 text-[10px] font-black text-green-700 bg-green-50 px-2 py-1 rounded-md uppercase tracking-wider">
                    <UserCheck size={12} /> Auto-Setup Ativo
                  </span>
                )}
              </div>
              
              <h4 className="text-xl font-black text-gray-900 mb-2">{template.name}</h4>
              <p className="text-sm text-gray-400 font-medium mb-6">Categoria: <span className="text-gray-700">{template.category}</span></p>

              <div className="space-y-4 mb-8">
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <Package size={18} className="text-gray-400" />
                    <span className="text-xs font-bold text-gray-600">Carga de Itens</span>
                  </div>
                  <span className="text-sm font-black text-gray-900">{template.itemsCount} itens</span>
                </div>
                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl">
                  <div className="flex items-center gap-3">
                    <Store size={18} className="text-gray-400" />
                    <span className="text-xs font-bold text-gray-600">Configuração de PDV</span>
                  </div>
                  <span className="text-xs font-black text-green-600 uppercase tracking-widest">Pronto</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button className="flex-1 py-3 bg-gray-50 text-gray-600 text-xs font-black uppercase tracking-widest rounded-xl hover:bg-gray-100 transition-colors">
                  Editar Itens
                </button>
                <button className="p-3 bg-[#125d30] text-white rounded-xl hover:bg-green-800 transition-colors shadow-lg shadow-green-900/20">
                  <RefreshCw size={18} />
                </button>
              </div>
            </div>
          ))}

          {/* New Model Card */}
          <div className="border-2 border-dashed border-gray-200 rounded-[32px] p-8 flex flex-col items-center justify-center text-center group hover:border-[#125d30]/30 transition-all cursor-pointer bg-white/50">
            <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <Plus className="text-gray-300 group-hover:text-[#125d30]" size={32} />
            </div>
            <h5 className="font-black text-gray-400 group-hover:text-[#125d30]">Criar Novo Modelo</h5>
            <p className="text-xs text-gray-400 mt-2 font-medium">Defina um novo conjunto de itens e configurações padrão.</p>
          </div>
        </div>

        {/* Informational Banner */}
        <div className="bg-blue-600 rounded-[32px] p-8 text-white flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          <div className="relative z-10">
            <h4 className="text-xl font-black mb-2">Por que usar Modelos de Implantação?</h4>
            <p className="text-white/80 text-sm font-medium max-w-xl">
              Nossa pesquisa mostra que feirantes preferem começar com uma loja já populada. Ao assinar um plano, o sistema carrega automaticamente os itens do catálogo mestre baseado no perfil dele, permitindo que ele foque na gestão física da mercadoria.
            </p>
          </div>
          <div className="flex gap-4 relative z-10">
             <div className="text-center px-6 py-4 bg-white/10 rounded-2xl border border-white/20 backdrop-blur-sm">
                <p className="text-2xl font-black">94%</p>
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Retenção Inicial</p>
             </div>
             <div className="text-center px-6 py-4 bg-white/10 rounded-2xl border border-white/20 backdrop-blur-sm">
                <p className="text-2xl font-black">-15h</p>
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Tempo de Setup</p>
             </div>
          </div>
          <Zap size={200} className="absolute -bottom-20 -left-20 text-white/5" />
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <NovoPlanoModal 
          onClose={() => { setIsModalOpen(false); setEditingPlan(null); }}
          onSave={handleSavePlan}
          initialData={editingPlan}
        />
      )}
    </div>
  );
}
