'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Scale,
  Save,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Loader2,
  ChevronRight,
} from 'lucide-react';

export default function JuridicoSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Load settings
  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/site-settings');
      const json = await res.json();
      if (json.success) setSettings(json.data ?? {});
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const set = (key: string, value: string) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  // Save
  const handleSave = async () => {
    setSaving(true);
    setStatus('idle');
    try {
      const payload = {
        legal_terms_of_use: settings.legal_terms_of_use || '',
        legal_privacy_policy: settings.legal_privacy_policy || ''
      };
      const res = await fetch('/api/site-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setStatus(json.success ? 'success' : 'error');
    } catch {
      setStatus('error');
    } finally {
      setSaving(false);
      setTimeout(() => setStatus('idle'), 3500);
    }
  };

  const g = (key: string, fallback = '') => settings[key] ?? fallback;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div>
          <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400 mb-3">
            <span>Admin</span>
            <ChevronRight size={14} />
            <span>Configurações</span>
            <ChevronRight size={14} />
            <span className="text-[#0e6b17] font-bold">Jurídico</span>
          </div>
          <h1 className="text-[40px] font-black text-[#1b1c19] leading-tight tracking-tight">
            Configurações Jurídicas
          </h1>
          <p className="text-[#707a6b] font-medium mt-1">
            Edite os Termos de Uso e Política de Privacidade exibidos para os usuários. (Suporta tags HTML)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadSettings}
            disabled={loading}
            className="p-3.5 bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-gray-900 hover:shadow-md transition-all"
            title="Recarregar"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-2 px-8 py-4 bg-[#0e6b17] text-white rounded-[20px] font-black text-sm shadow-xl shadow-green-900/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-60"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>
      </div>

      {status !== 'idle' && (
        <div
          className={`flex items-center gap-3 px-6 py-4 rounded-2xl text-sm font-bold animate-in fade-in duration-300 ${
            status === 'success'
              ? 'bg-green-50 text-green-700 border border-green-100'
              : 'bg-red-50 text-red-600 border border-red-100'
          }`}
        >
          {status === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          {status === 'success'
            ? 'Configurações salvas com sucesso! As alterações já estão no ar.'
            : 'Erro ao salvar. Verifique a conexão e tente novamente.'}
        </div>
      )}

      {/* Main card */}
      <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden p-10">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <Loader2 size={32} className="animate-spin text-[#0e6b17]" />
            <p className="text-sm font-bold text-[#707a6b]">Carregando configurações...</p>
          </div>
        ) : (
          <div className="space-y-10 animate-in fade-in duration-300">
            <div className="space-y-4">
              <div>
                <label className="text-sm font-black text-[#1b1c19] uppercase tracking-[0.1em]">Termos de Uso (HTML)</label>
                <p className="text-xs text-[#9da89a] mt-1">Este conteúdo será renderizado na página /termos-de-uso</p>
              </div>
              <textarea 
                className="w-full h-[400px] bg-[#f5f4ef] border border-transparent focus:border-[#0e6b17]/30 focus:bg-white rounded-2xl p-5 text-sm font-medium outline-none transition-all font-mono"
                value={g('legal_terms_of_use')}
                onChange={e => set('legal_terms_of_use', e.target.value)}
                placeholder="<p>Seus termos de uso aqui...</p>"
              />
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-black text-[#1b1c19] uppercase tracking-[0.1em]">Política de Privacidade (HTML)</label>
                <p className="text-xs text-[#9da89a] mt-1">Este conteúdo será renderizado na página /politica-de-privacidade</p>
              </div>
              <textarea 
                className="w-full h-[400px] bg-[#f5f4ef] border border-transparent focus:border-[#0e6b17]/30 focus:bg-white rounded-2xl p-5 text-sm font-medium outline-none transition-all font-mono"
                value={g('legal_privacy_policy')}
                onChange={e => set('legal_privacy_policy', e.target.value)}
                placeholder="<p>Sua política de privacidade aqui...</p>"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
