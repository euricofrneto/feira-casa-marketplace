'use client';

import { useState } from 'react';
import { Mail, Bell, Layers, Send, Zap } from 'lucide-react';
import Link from 'next/link';

// Importando os componentes (abas)
import TabEnvioLote from './components/TabEnvioLote';
import TabHistoricoNotificacoes from './components/TabHistoricoNotificacoes';
import TabCampanhas from './components/TabCampanhas';
import TabEmailSmtp from './components/TabEmailSmtp';
import TabBrevo from './components/TabBrevo';

type Tab = 'lote' | 'historico' | 'campanhas' | 'email' | 'brevo';

export default function CentralComunicacaoPage() {
  const [activeTab, setActiveTab] = useState<Tab>('lote');

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'lote', label: 'Envio em Lote (In-App)', icon: <Send size={16} /> },
    { key: 'historico', label: 'Histórico & Avulsos (In-App)', icon: <Bell size={16} /> },
    { key: 'campanhas', label: 'Campanhas & Popups', icon: <Layers size={16} /> },
    { key: 'email', label: 'E-mail & SMTP', icon: <Mail size={16} /> },
    { key: 'brevo', label: 'Brevo Campanhas', icon: <Zap size={16} /> },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 bg-green-700 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-green-900/20">
              <Mail size={24} />
            </div>
            <div>
              <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">
                Central de Comunicação
              </h1>
            </div>
          </div>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Gerencie todas as comunicações da plataforma: notificações in-app, e-mails e campanhas.
            Para WhatsApp (grupos, configuração e insights), acesse{' '}
            <Link href="/admin/marketing/whatsapp/configuracao" className="text-green-700 underline hover:text-green-800">
              WhatsApp
            </Link>{' '}
            no submenu ao lado. Para responder conversas, acesse{' '}
            <Link href="/admin/caixa-de-entrada" className="text-green-700 underline hover:text-green-800">
              Caixa de Entrada
            </Link>.
          </p>
        </div>
      </div>

      {/* Navegação de Abas */}
      <div className="border-b border-gray-200">
        <nav className="flex gap-1 -mb-px overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-2 px-5 py-3.5 text-sm font-bold transition-all border-b-2 whitespace-nowrap ${
                activeTab === t.key
                  ? 'border-green-700 text-green-700'
                  : 'border-transparent text-gray-400 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Conteúdo da Aba */}
      <div className="mt-8">
        {activeTab === 'lote' && <TabEnvioLote />}
        {activeTab === 'historico' && <TabHistoricoNotificacoes />}
        {activeTab === 'campanhas' && <TabCampanhas />}
        {activeTab === 'email' && <TabEmailSmtp />}
        {activeTab === 'brevo' && <TabBrevo />}
      </div>
    </div>
  );
}
