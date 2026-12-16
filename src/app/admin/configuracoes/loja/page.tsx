'use client';

import React, { useState, useEffect } from 'react';
import { Store, Save, Loader2, CheckCircle, AlertCircle, Grid3X3 } from 'lucide-react';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';

interface LojaConfig {
  items_per_page: number;
}

const DEFAULT_CONFIG: LojaConfig = {
  items_per_page: 12,
};

const PAGE_SIZE_OPTIONS = [8, 12, 16, 20, 24];

export default function AdminLojaConfigPage() {
  const [config, setConfig] = useState<LojaConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    async function load() {
      const res = await getAdminSettingAction('loja_config');
      if (res.success && res.value) {
        setConfig({ ...DEFAULT_CONFIG, ...res.value });
      }
      setLoading(false);
    }
    load();
  }, []);

  async function handleSave() {
    setSaving(true);
    setToast(null);
    const res = await saveAdminSettingAction('loja_config', config);
    setSaving(false);
    if (res.success) {
      setToast({ type: 'success', msg: 'Configurações da loja salvas com sucesso!' });
    } else {
      setToast({ type: 'error', msg: res.error || 'Erro ao salvar.' });
    }
    setTimeout(() => setToast(null), 4000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={28} className="animate-spin text-green-700" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Configurações da Loja</h2>
          <p className="text-sm text-gray-500 mt-1">
            Controle a exibição dos produtos nas páginas públicas.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-60"
          style={{ background: saving ? '#6b7280' : '#0e6b17' }}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      {/* Toast */}
      {toast && (
        <div className={`flex items-center gap-3 p-4 rounded-xl border text-sm font-medium ${
          toast.type === 'success'
            ? 'bg-green-50 border-green-200 text-green-800'
            : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {toast.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          {toast.msg}
        </div>
      )}

      {/* Exibição de Produtos */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
          <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
            <Grid3X3 size={18} className="text-green-700" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900">Exibição de Produtos</h3>
            <p className="text-xs text-gray-500 mt-0.5">Paginação e layout nas páginas de loja dos feirantes</p>
          </div>
        </div>

        {/* Items per page */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-3">
            Itens por página
          </label>
          <p className="text-xs text-gray-400 mb-4">
            Quantidade de produtos exibidos por página na loja de cada feirante.
          </p>
          <div className="flex flex-wrap gap-3">
            {PAGE_SIZE_OPTIONS.map(size => (
              <button
                key={size}
                onClick={() => setConfig(c => ({ ...c, items_per_page: size }))}
                className={`flex flex-col items-center justify-center w-20 h-20 rounded-2xl border-2 transition-all font-bold text-lg ${
                  config.items_per_page === size
                    ? 'border-green-600 bg-green-50 text-green-800'
                    : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-green-300 hover:bg-green-50/50'
                }`}
              >
                {size}
                <span className="text-xs font-normal text-gray-400 mt-0.5">itens</span>
              </button>
            ))}
          </div>

          {/* Preview grid visualization */}
          <div className="mt-5 p-4 rounded-xl bg-gray-50 border border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">
              Pré-visualização (grade desktop)
            </p>
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: config.items_per_page }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-xs text-gray-300 font-medium"
                >
                  {i + 1}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
