'use client';

import React, { useState } from 'react';
import { BookOpen, Database, LayoutDashboard, ChevronRight, FileText } from 'lucide-react';

export default function DocumentacaoPage() {
  const [activeTab, setActiveTab] = useState<'modulos' | 'banco'>('modulos');

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      
      {/* Header */}
      <div>
        <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Documentação</h1>
        <p className="text-gray-500 font-medium mt-1">
          Guia de referência para módulos do sistema e estrutura do banco de dados.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('modulos')}
          className={`pb-4 px-2 text-sm font-bold flex items-center gap-2 transition-colors border-b-2 ${
            activeTab === 'modulos' ? 'border-green-600 text-green-700' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <LayoutDashboard size={18} />
          Módulos e Menus
        </button>
        <button
          onClick={() => setActiveTab('banco')}
          className={`pb-4 px-2 text-sm font-bold flex items-center gap-2 transition-colors border-b-2 ${
            activeTab === 'banco' ? 'border-blue-600 text-blue-700' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          <Database size={18} />
          Banco de Dados
        </button>
      </div>

      {/* Content */}
      <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm p-8">
        
        {activeTab === 'modulos' && (
          <div className="space-y-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
                <BookOpen size={24} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900">Catálogo de Módulos</h2>
                <p className="text-gray-500 font-medium">Entenda a finalidade de cada menu do ecossistema Feira.Casa.</p>
              </div>
            </div>

            <div className="space-y-6">
              <PortalSection
                title="Portal Feirante"
                color="green"
                items={[
                  { name: 'Dashboard', desc: 'Visão geral das métricas e vendas diárias.' },
                  { name: 'Pontos de Venda', desc: 'Ponto de Venda (PDV) para registrar vendas presenciais.' },
                  { name: 'Meus Pedidos', desc: 'Acompanhe e gerencie os pedidos recebidos via plataforma.' },
                  { name: 'Relatório de Ganhos', desc: 'Acompanhe faturamento e repasses financeiros.' },
                  { name: 'Divulgar Loja', desc: 'Ferramentas de marketing, campanhas e impulsionamento.' },
                ]}
              />

              <PortalSection
                title="Portal Chef / Restaurante"
                color="purple"
                items={[
                  { name: 'Dashboard', desc: 'Resumo das métricas operacionais e financeiras da cozinha.' },
                  { name: 'Receitas', desc: 'Cadastro de pratos, fichas técnicas e receitas disponíveis.' },
                  { name: 'Minha Loja', desc: 'Configuração da vitrine de serviços gastronômicos e aulas.' },
                  { name: 'Pedidos B2B', desc: 'Controle de vendas por atacado para outros estabelecimentos.' },
                  { name: 'Insumos', desc: 'Gestão de ingredientes, custos e controle de suprimentos.' },
                  { name: 'Divulgação', desc: 'Configuração de destaques da semana e promoções especiais.' },
                ]}
              />

              <PortalSection
                title="Portal Comprador (Usuário)"
                color="orange"
                items={[
                  { name: 'Início', desc: 'Feed principal de feiras, pratos e produtos próximos.' },
                  { name: 'Meus Pedidos', desc: 'Acompanhamento de status de entregas e histórico de compras.' },
                  { name: 'Lista de Desejos', desc: 'Lojas, produtos e receitas favoritos salvos pelo usuário.' },
                ]}
              />
              
              <PortalSection
                title="Portal Logística"
                color="blue"
                items={[
                  { name: 'Rotas de Entrega', desc: 'Otimização e roteirização das entregas do dia.' },
                  { name: 'Pedidos Pendentes', desc: 'Fila de pedidos aguardando coleta nos pontos de venda.' },
                  { name: 'Entregadores', desc: 'Gestão da frota, documentos e pagamentos de motoboys.' },
                ]}
              />
            </div>
          </div>
        )}

        {activeTab === 'banco' && (
          <div className="space-y-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Database size={24} />
              </div>
              <div>
                <h2 className="text-2xl font-black text-gray-900">Documentação do Banco de Dados</h2>
                <p className="text-gray-500 font-medium">Arquitetura, tabelas e convenções do Supabase (PostgreSQL).</p>
              </div>
            </div>

            <div className="prose prose-sm max-w-none text-gray-600">
              <h3 className="text-lg font-bold text-gray-900 mb-2">Estrutura Geral</h3>
              <p className="mb-4">
                O sistema utiliza <strong>Supabase</strong> (PostgreSQL) com separação por schemas. A maior parte das tabelas de negócio reside no schema <code>public</code>. O gerenciamento de autenticação é feito via <code>auth.users</code>, que é sincronizado com a tabela de perfis <code>public.users</code> através de triggers no banco.
              </p>

              <h3 className="text-lg font-bold text-gray-900 mb-2 mt-6">Tabelas Principais</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText size={16} className="text-gray-400" />
                    <h4 className="font-bold text-gray-900">users</h4>
                  </div>
                  <p className="text-xs">
                    Tabela central que estende <code>auth.users</code>. Armazena o <code>role</code> principal do usuário (admin, feirante, chef, usuario), dados de contato e preferências.
                  </p>
                </div>

                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText size={16} className="text-gray-400" />
                    <h4 className="font-bold text-gray-900">vendors / chefs</h4>
                  </div>
                  <p className="text-xs">
                    Tabelas de perfil comercial. Contêm informações da loja, CNPJ, horário de funcionamento, logo, banner e status de aprovação. Vinculadas à tabela <code>users</code> via FK.
                  </p>
                </div>

                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText size={16} className="text-gray-400" />
                    <h4 className="font-bold text-gray-900">products / recipes</h4>
                  </div>
                  <p className="text-xs">
                    Catálogo de itens à venda. Podem ser produtos físicos de feira ou pratos de restaurante. Inclui preço, estoque, variações, categoria e relação com o vendedor dono.
                  </p>
                </div>

                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                  <div className="flex items-center gap-2 mb-2">
                    <FileText size={16} className="text-gray-400" />
                    <h4 className="font-bold text-gray-900">orders & order_items</h4>
                  </div>
                  <p className="text-xs">
                    Registros transacionais. <code>orders</code> contém totais, status de pagamento, endereço e ID do cliente. <code>order_items</code> detalha os produtos específicos adquiridos.
                  </p>
                </div>
              </div>

              <h3 className="text-lg font-bold text-gray-900 mb-2 mt-8">Convenções de Nomenclatura e RLS</h3>
              <ul className="list-disc pl-5 space-y-2 text-sm mt-4">
                <li><strong>Row Level Security (RLS)</strong>: Todas as tabelas sensíveis possuem RLS ativado. As políticas (policies) garantem que <em>Feirantes</em> só leiam/atualizem seus próprios produtos e que <em>Compradores</em> só leiam o catálogo ativo e gerenciem seus próprios pedidos.</li>
                <li><strong>Soft Delete</strong>: Evitamos deletar registros críticos. Em vez disso, utilizamos colunas como <code>is_active (boolean)</code> ou <code>status (string)</code> para desativá-los.</li>
                <li><strong>UUIDs</strong>: Chaves primárias (PKs) são sempre geradas usando <code>uuid_generate_v4()</code>.</li>
                <li><strong>Timestamps</strong>: As colunas <code>created_at</code> e <code>updated_at</code> (gerenciadas por trigger de auto-update) estão presentes em todas as tabelas.</li>
              </ul>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function PortalSection({ title, color, items }: { title: string, color: string, items: { name: string, desc: string }[] }) {
  const colorMap: Record<string, string> = {
    green: 'bg-green-50 text-green-700',
    purple: 'bg-purple-50 text-purple-700',
    orange: 'bg-orange-50 text-orange-700',
    blue: 'bg-blue-50 text-blue-700',
  };

  return (
    <div className="border border-gray-100 rounded-2xl overflow-hidden">
      <div className={`px-4 py-2 font-bold text-sm ${colorMap[color] || 'bg-gray-50 text-gray-700'}`}>
        {title}
      </div>
      <div className="divide-y divide-gray-50">
        {items.map((item, idx) => (
          <div key={idx} className="p-4 flex flex-col md:flex-row md:items-center gap-2 hover:bg-gray-50/50 transition-colors">
            <div className="font-bold text-gray-900 md:w-1/4 flex items-center gap-2">
              <ChevronRight size={14} className="text-gray-300" />
              {item.name}
            </div>
            <div className="text-sm text-gray-500 md:w-3/4">
              {item.desc}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
