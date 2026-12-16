'use client';

import React, { useState, useEffect } from 'react';
import {
  FileText, Save, Loader2, Check, Info, ShieldCheck, ShieldOff,
} from 'lucide-react';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';

const SETTING_KEY = 'contract_gate_config';

interface PortalDef {
  key: string;
  label: string;
  desc: string;
  color: string;
}

const PORTALS: PortalDef[] = [
  {
    key: 'feirante',
    label: 'Portal Feirante',
    desc: 'Bloqueia feirantes sem contrato de adesão assinado. Enquanto o gate está ativo e nenhum contrato estiver publicado, o feirante vê o card "Contrato em preparação".',
    color: 'bg-green-100 text-green-800',
  },
  {
    key: 'chef',
    label: 'Portal Chef',
    desc: 'Bloqueia chefs sem contrato assinado antes de acessar o painel.',
    color: 'bg-purple-100 text-purple-800',
  },
  {
    key: 'franchisee',
    label: 'Portal Franqueado',
    desc: 'Bloqueia franqueados sem contrato assinado antes de acessar o painel.',
    color: 'bg-blue-100 text-blue-800',
  },
  {
    key: 'atacadista',
    label: 'Portal Atacadista',
    desc: 'Bloqueia atacadistas sem contrato assinado antes de acessar o painel.',
    color: 'bg-orange-100 text-orange-800',
  },
];

type GateConfig = Record<string, boolean>;

const DEFAULT_CONFIG: GateConfig = {
  feirante: false,
  chef: false,
  franchisee: false,
  atacadista: false,
};

export default function AdminContratosGatePage() {
  const [config, setConfig] = useState<GateConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    getAdminSettingAction(SETTING_KEY).then(res => {
      if (res.success && res.value) {
        setConfig({ ...DEFAULT_CONFIG, ...(res.value as GateConfig) });
      }
      setLoading(false);
    });
  }, []);

  function toggle(key: string) {
    setConfig(prev => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSave() {
    setSaving(true);
    const res = await saveAdminSettingAction(SETTING_KEY, config);
    if (res.success) {
      setToast('Configurações salvas!');
      setTimeout(() => setToast(''), 3000);
    } else {
      setToast(`Erro ao salvar: ${res.error}`);
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <Loader2 className="animate-spin text-green-700" size={40} />
      </div>
    );
  }

  const activeCount = Object.values(config).filter(Boolean).length;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">

      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Gate de Contratos</h1>
          <p className="text-gray-500 font-medium mt-1">
            Ative ou desative o bloqueio de acesso por assinatura de contrato em cada portal.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-sm hover:bg-green-800 transition-all flex items-center gap-2 disabled:opacity-60 active:scale-95"
        >
          {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          Salvar Configurações
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-7 rounded-[40px] border border-gray-100 shadow-sm">
          <div className="w-11 h-11 bg-green-50 rounded-2xl flex items-center justify-center mb-4">
            <ShieldCheck size={20} className="text-green-700" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Gates Ativos</p>
          <p className="text-3xl font-black text-gray-900">{activeCount}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">de {PORTALS.length} portais</p>
        </div>
        <div className="bg-white p-7 rounded-[40px] border border-gray-100 shadow-sm">
          <div className="w-11 h-11 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
            <ShieldOff size={20} className="text-gray-500" />
          </div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Gates Desativados</p>
          <p className="text-3xl font-black text-gray-900">{PORTALS.length - activeCount}</p>
          <p className="text-xs text-gray-400 font-medium mt-1">portais sem bloqueio</p>
        </div>
      </div>

      {/* Info */}
      <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex items-start gap-3">
        <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
        <p className="text-sm text-blue-700 font-medium">
          <strong>Gate ativo sem contrato publicado</strong> — o usuário vê o card "Contrato em preparação" e fica bloqueado até que o admin publique um contrato e ele assine.{' '}
          <strong>Gate desativado</strong> — o usuário acessa normalmente mesmo sem assinar.
        </p>
      </div>

      {/* Toggles */}
      <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-8 py-6 border-b border-gray-50 bg-gray-50/50">
          <h2 className="text-xl font-black text-gray-900">Portais</h2>
          <p className="text-sm text-gray-400 font-medium mt-0.5">
            Clique no toggle para ativar ou desativar o gate de contrato de cada portal.
          </p>
        </div>

        <div className="divide-y divide-gray-50">
          {PORTALS.map(portal => {
            const enabled = config[portal.key] ?? false;
            return (
              <div
                key={portal.key}
                className={`flex items-center justify-between px-8 py-6 transition-colors ${enabled ? 'hover:bg-green-50/30' : 'hover:bg-gray-50/50'}`}
              >
                <div className="flex items-center gap-4 flex-1 min-w-0 mr-6">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${enabled ? 'bg-green-100' : 'bg-gray-100'}`}>
                    <FileText size={18} className={enabled ? 'text-green-700' : 'text-gray-500'} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-black text-gray-900">{portal.label}</p>
                      <span className={`px-2 py-0.5 text-[9px] font-black uppercase tracking-widest rounded-full ${portal.color}`}>
                        {portal.key}
                      </span>
                      {enabled && (
                        <span className="flex items-center gap-1 text-[9px] font-black text-green-700 uppercase tracking-widest">
                          <ShieldCheck size={10} /> Gate ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 font-medium mt-0.5 leading-relaxed">{portal.desc}</p>
                  </div>
                </div>

                <button
                  onClick={() => toggle(portal.key)}
                  className={`relative w-12 h-6 rounded-full transition-all shrink-0 ${enabled ? 'bg-green-600' : 'bg-red-200'}`}
                  title={enabled ? 'Gate ativo — clique para desativar' : 'Gate inativo — clique para ativar'}
                >
                  <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${enabled ? 'left-6' : 'left-0.5'}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-6 py-4 bg-green-700 text-white rounded-2xl shadow-2xl text-sm font-bold animate-in fade-in slide-in-from-bottom-5 duration-300">
          <Check size={18} /> {toast}
        </div>
      )}
    </div>
  );
}
