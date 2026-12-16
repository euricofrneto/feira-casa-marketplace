'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChevronRight,
  DollarSign,
  ShieldCheck,
  Layout,
  Bell,
  Save,
  Info,
  FileCheck,
  Percent,
  Clock,
  Globe,
  Smartphone,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import Modal, { MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';
import { logAuditAction } from '@/actions/admin_roles';
import { withAuthRetry } from '@/lib/clientRetry';

const SETTINGS_KEY = 'feirante_config';

const DEFAULT_DOCS = [
  { key: 'inscricaoEstadual', title: 'Inscrição Estadual / Produtor Rural', required: true },
  { key: 'certificadoSanitario', title: 'Certificado Sanitário Atualizado', required: true },
  { key: 'contratoAdesao', title: 'Contrato de Adesão ao Ecossistema', required: true },
  { key: 'comprovanteOrigem', title: 'Comprovante de Origem dos Produtos', required: false },
  { key: 'certificacaoOrganica', title: 'Certificação Orgânica (Opcional)', required: false },
];

const DEFAULT_SETTINGS = {
  comissaoVarejo: 10,
  comissaoAtacado: 8,
  docsEnabled: { inscricaoEstadual: true, certificadoSanitario: true, contratoAdesao: true, comprovanteOrigem: false, certificacaoOrganica: false },
  vitrineLayout: 'minimalista' as 'minimalista' | 'mobile_first',
  autoApproval: false,
  whatsappNotify: true,
  emailDaily: true,
  b2bContract: true,
};

type Settings = typeof DEFAULT_SETTINGS;

export default function AdminFeiranteConfiguracoesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    const res = await withAuthRetry(() => getAdminSettingAction(SETTINGS_KEY));
    if (res.success && res.value) {
      setSettings({ ...DEFAULT_SETTINGS, ...res.value, docsEnabled: { ...DEFAULT_SETTINGS.docsEnabled, ...(res.value.docsEnabled || {}) } });
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  const toggleSwitch = (key: keyof Pick<Settings, 'autoApproval' | 'whatsappNotify' | 'emailDaily' | 'b2bContract'>) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleDoc = (key: string) => {
    setSettings(prev => ({ ...prev, docsEnabled: { ...prev.docsEnabled, [key]: !(prev.docsEnabled as any)[key] } }));
  };

  const handleSave = async () => {
    setSaving(true);
    const res = await withAuthRetry(() => saveAdminSettingAction(SETTINGS_KEY, settings));
    if (res.success) {
      await logAuditAction({ action: 'update_feirante_config', module: 'gestao_feirantes', details: settings });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
  };

  const handleReset = async () => {
    setSettings(DEFAULT_SETTINGS);
    setSaving(true);
    const res = await withAuthRetry(() => saveAdminSettingAction(SETTINGS_KEY, DEFAULT_SETTINGS));
    if (res.success) {
      await logAuditAction({ action: 'reset_feirante_config', module: 'gestao_feirantes', details: DEFAULT_SETTINGS });
    }
    setSaving(false);
    setIsModalOpen(false);
  };

  const automationItems = [
    { key: 'autoApproval' as const, label: 'Aprovação Automática de Novos Produtos', desc: 'Produtos novos entram no ar sem revisão prévia.', icon: Globe },
    { key: 'whatsappNotify' as const, label: 'Notificação via WhatsApp', desc: 'Envio automático de novos pedidos.', icon: Smartphone },
    { key: 'emailDaily' as const, label: 'Relatórios de Fechamento Diário', desc: 'Resumo financeiro automático via e-mail.', icon: Clock },
    { key: 'b2bContract' as const, label: 'Contrato Digital Automático', desc: 'Geração de PDF no aceite do cadastro.', icon: FileCheck },
  ];

  if (loading) {
    return <div className="flex items-center justify-center py-32"><Loader2 size={32} className="animate-spin text-green-700" /></div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/gestao/feirantes" className="hover:text-green-700 transition-colors">Gestão de Feirantes</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Configurações Globais</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Configurações</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Regras de negócio, comissões e padrões operacionais aplicados a todos os feirantes do ecossistema.
          </p>
        </div>
        <div className="flex gap-4">
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-8 py-4 bg-white border border-gray-200 rounded-[24px] font-bold text-gray-900 shadow-sm hover:bg-gray-50 transition-all active:scale-95"
          >
            Resetar Padrões
          </button>
          <button onClick={handleSave} disabled={saving} className={`px-8 py-4 rounded-[24px] font-bold shadow-lg transition-all active:scale-95 flex items-center gap-2 disabled:opacity-60 ${saved ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-[#125d30] text-white shadow-green-900/10 hover:bg-green-800'}`}>
            {saving ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
            {saved ? 'Salvo!' : 'Salvar Configurações'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Left Column: Financial & Rules */}
        <div className="lg:col-span-8 space-y-8">

          {/* Comissionamento */}
          <div className="bg-white dark:bg-gray-900 p-10 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm space-y-10">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-green-50 text-green-700 rounded-2xl">
                <DollarSign size={24} />
              </div>
              <h3 className="text-2xl font-black text-gray-900 dark:text-white">Regras de Comissionamento</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="p-8 bg-gray-50 dark:bg-gray-800/50 rounded-[32px] border border-transparent hover:border-green-100 transition-all space-y-6">
                <div className="flex justify-between items-start">
                  <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">FEIRANTE VAREJO (B2C)</p>
                  <Percent size={18} className="text-green-700" />
                </div>
                <div className="flex items-baseline gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.comissaoVarejo}
                    onChange={e => setSettings(prev => ({ ...prev, comissaoVarejo: Number(e.target.value) }))}
                    className="w-20 bg-transparent text-4xl font-black text-gray-900 dark:text-white outline-none border-b-2 border-green-700/20 focus:border-green-700 transition-all"
                  />
                  <span className="text-xl font-black text-gray-400">%</span>
                </div>
                <p className="text-xs text-gray-400 font-medium leading-relaxed">Taxa padrão aplicada sobre cada venda direta ao consumidor final.</p>
              </div>

              <div className="p-8 bg-gray-50 dark:bg-gray-800/50 rounded-[32px] border border-transparent hover:border-green-100 transition-all space-y-6">
                <div className="flex justify-between items-start">
                  <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">FEIRANTE ATACADISTA (B2B)</p>
                  <Percent size={18} className="text-[#904d00]" />
                </div>
                <div className="flex items-baseline gap-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.comissaoAtacado}
                    onChange={e => setSettings(prev => ({ ...prev, comissaoAtacado: Number(e.target.value) }))}
                    className="w-20 bg-transparent text-4xl font-black text-gray-900 dark:text-white outline-none border-b-2 border-orange-700/20 focus:border-orange-700 transition-all"
                  />
                  <span className="text-xl font-black text-gray-400">%</span>
                </div>
                <p className="text-xs text-gray-400 font-medium leading-relaxed">Taxa reduzida para operações de grande volume e faturamento faturado.</p>
              </div>
            </div>
          </div>

          {/* Documentação e Compliance */}
          <div className="bg-white dark:bg-gray-900 p-10 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm space-y-8">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl">
                <ShieldCheck size={24} />
              </div>
              <h3 className="text-2xl font-black text-gray-900 dark:text-white">Documentação Obrigatória</h3>
            </div>

            <div className="space-y-4">
              {DEFAULT_DOCS.map((doc) => {
                const enabled = (settings.docsEnabled as any)[doc.key];
                return (
                  <div key={doc.key} className="flex items-center justify-between p-6 bg-gray-50 dark:bg-gray-800 rounded-2xl border border-transparent hover:border-purple-100 transition-all group">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-white dark:bg-gray-700 rounded-xl flex items-center justify-center shadow-sm">
                        <FileCheck size={20} className={doc.required ? 'text-purple-700' : 'text-gray-300'} />
                      </div>
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300">{doc.title}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      {doc.required && <span className="text-[10px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-1 rounded">Obrigatório</span>}
                      <button onClick={() => toggleDoc(doc.key)} className={`w-10 h-6 rounded-full p-1 cursor-pointer transition-all ${enabled ? 'bg-purple-700' : 'bg-gray-200'}`}>
                        <div className={`w-4 h-4 bg-white rounded-full transition-all ${enabled ? 'translate-x-4' : ''}`}></div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Experience & Automation */}
        <div className="lg:col-span-4 space-y-8">

          {/* Padrões de Vitrine */}
          <div className="bg-white dark:bg-gray-900 p-8 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm space-y-6">
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">PADRÕES DE VITRINE</p>
            <div className="grid grid-cols-1 gap-4">
              <button
                onClick={() => setSettings(prev => ({ ...prev, vitrineLayout: 'minimalista' }))}
                className={`w-full p-6 border-2 rounded-[24px] flex items-center gap-4 text-left group transition-all ${settings.vitrineLayout === 'minimalista' ? 'border-green-700 bg-green-50/50' : 'border-transparent bg-gray-50 hover:border-gray-200'}`}
              >
                <Layout size={24} className={settings.vitrineLayout === 'minimalista' ? 'text-green-700' : 'text-gray-400'} />
                <div>
                  <p className={`text-sm font-black ${settings.vitrineLayout === 'minimalista' ? 'text-gray-900' : 'text-gray-500'}`}>Layout Minimalista</p>
                  <p className={`text-[10px] font-bold uppercase tracking-widest ${settings.vitrineLayout === 'minimalista' ? 'text-green-700' : 'text-gray-300'}`}>
                    {settings.vitrineLayout === 'minimalista' ? 'Padrão do Sistema' : 'Opcional'}
                  </p>
                </div>
              </button>
              <button
                onClick={() => setSettings(prev => ({ ...prev, vitrineLayout: 'mobile_first' }))}
                className={`w-full p-6 border-2 rounded-[24px] flex items-center gap-4 text-left transition-all ${settings.vitrineLayout === 'mobile_first' ? 'border-green-700 bg-green-50/50' : 'border-transparent bg-gray-50 hover:border-gray-200'}`}
              >
                <Smartphone size={24} className={settings.vitrineLayout === 'mobile_first' ? 'text-green-700' : 'text-gray-400'} />
                <div>
                  <p className={`text-sm font-black ${settings.vitrineLayout === 'mobile_first' ? 'text-gray-900' : 'text-gray-500'}`}>Layout Mobile First</p>
                  <p className={`text-[10px] font-bold uppercase tracking-widest ${settings.vitrineLayout === 'mobile_first' ? 'text-green-700' : 'text-gray-300'}`}>
                    {settings.vitrineLayout === 'mobile_first' ? 'Padrão do Sistema' : 'Opcional'}
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Automação e Notificações */}
          <div className="bg-white dark:bg-gray-900 p-8 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm space-y-8">
            <div className="flex items-center gap-3">
              <Bell size={20} className="text-blue-600" />
              <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">AUTOMAÇÃO E ALERTAS</p>
            </div>

            <div className="space-y-6">
              {automationItems.map((item) => (
                <div key={item.key} className="flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <item.icon size={18} className="text-gray-400" />
                      <span className="text-sm font-bold text-gray-700">{item.label}</span>
                    </div>
                    <button
                      onClick={() => toggleSwitch(item.key)}
                      className={`w-12 h-6 rounded-full transition-all relative p-1 ${settings[item.key] ? 'bg-green-700' : 'bg-gray-200'}`}
                    >
                      <div className={`w-4 h-4 bg-white rounded-full transition-all ${settings[item.key] ? 'translate-x-6' : 'translate-x-0'}`}></div>
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-400 font-medium pl-8">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Info Box */}
          <div className="p-8 bg-[#125d30] rounded-[40px] text-white shadow-xl shadow-green-900/20 relative overflow-hidden group">
            <Info size={24} className="mb-4 opacity-60" />
            <h4 className="text-lg font-black mb-2">Dica de Gestão</h4>
            <p className="text-sm opacity-80 leading-relaxed font-medium">
              Manter a taxa de comissão B2B abaixo de 10% incentiva feirantes a operarem no modelo de atacado, aumentando o faturamento global do ecossistema.
            </p>
            <div className="absolute -bottom-8 -right-8 w-24 h-24 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-all duration-700"></div>
          </div>

        </div>
      </div>

      {/* MODAL: RESETAR PADRÕES */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Confirmar Reset de Padrões"
      >
        <div className="space-y-8">
           <div className="flex items-center gap-6 p-8 bg-red-50 rounded-[32px] border border-red-100">
              <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-red-600 shrink-0 shadow-sm">
                 <AlertTriangle size={32} />
              </div>
              <div>
                 <h4 className="text-lg font-black text-red-900">Esta ação é irreversível</h4>
                 <p className="text-sm text-red-800 font-medium leading-relaxed mt-1">
                    Todas as taxas de comissão, regras de documentação e automações voltarão para os valores originais de fábrica.
                 </p>
              </div>
           </div>

           <p className="text-sm text-gray-500 font-medium text-center px-10">
              Deseja realmente prosseguir com o reset global das configurações de feirante?
           </p>

           <div className="flex gap-4 pt-4">
             <button
                onClick={() => setIsModalOpen(false)}
                disabled={saving}
                className={`flex-1 ${MODAL_BTN_SECONDARY} disabled:opacity-50`}
             >
                Cancelar
             </button>
             <button onClick={handleReset} disabled={saving} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold shadow-lg shadow-red-900/20 hover:bg-red-700 transition-all active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
                {saving && <Loader2 size={16} className="animate-spin" />}
                Sim, Resetar Tudo
             </button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
