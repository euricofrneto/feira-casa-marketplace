'use client';

import React, { useState, useEffect } from 'react';
import {
  DollarSign,
  Save,
  Percent,
  Truck,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  CreditCard,
  Clock,
} from 'lucide-react';
import { fetchFinanceiroConfigAction, saveFinanceiroConfigAction } from '@/actions/financeiro';

interface FinanceiroConfig {
  taxaComissao: number;
  taxaServico: number;
  periodoRepasse: number;
  moedaPadrao: string;
  limiteCreditoB2B: number;
}

const DEFAULT_CONFIG: FinanceiroConfig = {
  taxaComissao: 10,
  taxaServico: 2,
  periodoRepasse: 7,
  moedaPadrao: 'BRL',
  limiteCreditoB2B: 5000,
};

const MOEDAS = [
  { value: 'BRL', label: 'Real Brasileiro (BRL)' },
  { value: 'USD', label: 'Dólar Americano (USD)' },
  { value: 'EUR', label: 'Euro (EUR)' },
];

export default function FinanceiroSettingsPage() {
  const [config, setConfig] = useState<FinanceiroConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchConfig = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchFinanceiroConfigAction();
      if (!result.success) {
        throw new Error(result.error);
      }

      if (result.data) {
        const parsed = typeof result.data === 'string' ? JSON.parse(result.data) : result.data;
        setConfig({ ...DEFAULT_CONFIG, ...parsed });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar configurações.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setConfig(prev => ({ ...prev, [name]: value === '' ? 0 : Number(value) }));
  };

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target;
    setConfig(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    setSuccess(false);
    try {
      const result = await saveFinanceiroConfigAction(config);

      if (!result.success) throw new Error(result.error);

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3500);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao salvar configurações.';
      setSaveError(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[320px]">
        <div className="flex flex-col items-center gap-3 text-gray-400">
          <Loader2 size={36} className="animate-spin text-green-600" />
          <span className="text-sm font-medium">Carregando configurações...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[320px]">
        <div className="bg-white rounded-2xl border border-gray-100 p-10 flex flex-col items-center gap-4 max-w-sm w-full text-center shadow-sm">
          <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center">
            <AlertCircle size={28} className="text-red-500" />
          </div>
          <div>
            <p className="font-black text-gray-900 text-lg">Erro ao carregar</p>
            <p className="text-sm text-gray-500 mt-1">{error}</p>
          </div>
          <button
            onClick={fetchConfig}
            className="flex items-center gap-2 bg-green-700 hover:bg-green-800 text-white px-6 py-3 rounded-xl font-black text-sm transition-colors"
          >
            <RefreshCw size={16} />
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 pb-32 max-w-4xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-black text-gray-900 tracking-tight flex items-center gap-3">
          <DollarSign className="text-green-700" size={32} />
          Configurações Financeiras
        </h1>
        <p className="text-gray-500 mt-1 font-medium">
          Defina as regras globais de taxas, repasse e crédito do Feira.Casa.
        </p>
      </div>

      <div className="space-y-6">

        {/* Card: Taxas */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center text-green-700">
              <Percent size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900">Taxas do Marketplace</h2>
              <p className="text-sm font-medium text-gray-500">Percentuais retidos sobre as transações.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-gray-500 ml-1">
                Taxa de Comissão (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  name="taxaComissao"
                  value={config.taxaComissao}
                  onChange={handleNumberChange}
                  min={0}
                  max={100}
                  step={0.1}
                  className="w-full bg-gray-50 rounded-xl px-5 py-4 border border-transparent focus:bg-white focus:border-green-600/30 outline-none transition-all font-black text-lg text-gray-900 pr-12"
                />
                <Percent size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
              <p className="text-xs text-gray-400 ml-1 font-medium">
                Percentual descontado do valor bruto do produto (sem frete).
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-gray-500 ml-1">
                Taxa de Serviço (%)
              </label>
              <div className="relative">
                <input
                  type="number"
                  name="taxaServico"
                  value={config.taxaServico}
                  onChange={handleNumberChange}
                  min={0}
                  max={100}
                  step={0.1}
                  className="w-full bg-gray-50 rounded-xl px-5 py-4 border border-transparent focus:bg-white focus:border-green-600/30 outline-none transition-all font-black text-lg text-gray-900 pr-12"
                />
                <Percent size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
              <p className="text-xs text-gray-400 ml-1 font-medium">
                Taxa adicional cobrada do comprador sobre o valor total do pedido.
              </p>
            </div>
          </div>
        </div>

        {/* Card: Repasse e Moeda */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
              <Clock size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900">Repasse & Moeda</h2>
              <p className="text-sm font-medium text-gray-500">Prazo de liberação de saldo e moeda padrão do sistema.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-gray-500 ml-1">
                Período de Repasse (dias)
              </label>
              <input
                type="number"
                name="periodoRepasse"
                value={config.periodoRepasse}
                onChange={handleNumberChange}
                min={1}
                step={1}
                className="w-full bg-gray-50 rounded-xl px-5 py-4 border border-transparent focus:bg-white focus:border-green-600/30 outline-none transition-all font-bold text-base text-gray-900"
              />
              <p className="text-xs text-gray-400 ml-1 font-medium">
                Dias corridos até o saldo ficar disponível para saque após a entrega confirmada.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-gray-500 ml-1">
                Moeda Padrão
              </label>
              <select
                name="moedaPadrao"
                value={config.moedaPadrao}
                onChange={handleSelectChange}
                className="w-full bg-gray-50 rounded-xl px-5 py-4 border border-transparent focus:bg-white focus:border-green-600/30 outline-none transition-all font-bold text-base text-gray-900 appearance-none cursor-pointer"
              >
                {MOEDAS.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <p className="text-xs text-gray-400 ml-1 font-medium">
                Moeda utilizada para exibir preços, gerar cobranças e relatórios.
              </p>
            </div>
          </div>
        </div>

        {/* Card: Crédito B2B */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600">
              <CreditCard size={20} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900">Crédito B2B</h2>
              <p className="text-sm font-medium text-gray-500">Limite padrão de crédito para clientes empresariais.</p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-widest text-gray-500 ml-1">
              Limite de Crédito B2B Padrão (R$)
            </label>
            <div className="relative max-w-sm">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-black text-sm">R$</span>
              <input
                type="number"
                name="limiteCreditoB2B"
                value={config.limiteCreditoB2B}
                onChange={handleNumberChange}
                min={0}
                step={100}
                className="w-full bg-gray-50 rounded-xl pl-12 pr-5 py-4 border border-transparent focus:bg-white focus:border-green-600/30 outline-none transition-all font-black text-lg text-gray-900"
              />
            </div>
            <p className="text-xs text-gray-400 ml-1 font-medium">
              Valor máximo de crédito aplicado automaticamente a novos parceiros B2B. Pode ser ajustado individualmente por parceiro.
            </p>
          </div>
        </div>

        {/* Info: Frete */}
        <div className="bg-orange-50 rounded-2xl border border-orange-100 p-6 flex items-center gap-4">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-orange-500 shadow-sm shrink-0">
            <Truck size={20} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-black text-orange-800">Markup & Regras de Frete</p>
            <p className="text-xs font-medium text-orange-600 mt-0.5">
              Esta configuração foi movida para <strong>Logistica → Gestão de Rotas</strong>, onde fica junto com as demais regras logísticas.
            </p>
          </div>
          <a
            href="/admin/logistica/rotas"
            className="shrink-0 px-4 py-2 bg-orange-500 text-white text-xs font-black rounded-xl hover:bg-orange-600 transition-colors"
          >
            Ir para Rotas
          </a>
        </div>

        {/* Save error */}
        {saveError && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-2xl px-5 py-4">
            <AlertCircle size={18} className="text-red-500 shrink-0" />
            <p className="text-sm font-medium text-red-700">{saveError}</p>
          </div>
        )}

        {/* Action Bar */}
        <div className="flex items-center justify-between pt-4">
          {success ? (
            <div className="flex items-center gap-2 text-green-700 font-bold bg-green-50 px-4 py-2 rounded-xl border border-green-100">
              <CheckCircle2 size={18} />
              Configurações salvas com sucesso!
            </div>
          ) : (
            <div />
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-green-700 hover:bg-green-800 text-white px-8 py-4 rounded-2xl font-black text-sm flex items-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-green-900/20"
          >
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saving ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>

      </div>
    </div>
  );
}
