'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Loader2, RefreshCw, AlertCircle, Settings, CheckCircle2, X, Activity } from 'lucide-react';
import { fetchGatewaysAction, toggleGatewayAction, updateGatewayCredentialsAction, testGatewayCredentialsAction, testMercadoPagoTransactionAction } from '@/actions/admin_gateways';
import { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

// Database Schema Map
export interface DBGateway {
  id: string;
  name: string;
  display_name: string;
  is_active: boolean;
  public_key?: string;
  secret_key?: string;
  webhook_secret?: string;
  last_tested_at?: string;
  updated_at?: string;
  purpose?: string;
}

const GATEWAY_COLORS: Record<string, string> = {
  stripe: 'bg-indigo-600',
  mercadopago: 'bg-sky-500',
  pagseguro: 'bg-orange-500',
  asaas: 'bg-blue-800',
  abacate_pay: 'bg-green-500',
  dom_pagamentos: 'bg-purple-600',
};

const GATEWAY_DESCRIPTIONS: Record<string, string> = {
  stripe: 'Pagamentos globais, cartões de crédito e débito.',
  mercadopago: 'Solução para o mercado latinoamericano, PIX e cartões.',
  pagseguro: 'Gateway brasileiro com ampla cobertura nacional.',
  asaas: 'Conta digital PJ e emissão de cobranças e boletos automatizados.',
  abacate_pay: 'Solução simplificada de pagamentos digitais.',
  dom_pagamentos: 'Provedor focado em altas conversões no Brasil.',
};

const GATEWAY_INITIALS: Record<string, string> = {
  stripe: 'ST',
  mercadopago: 'MP',
  pagseguro: 'PS',
  asaas: 'AS',
  abacate_pay: 'AP',
  dom_pagamentos: 'DP',
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Nunca configurado/sincronizado';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return 'Data inválida';
  }
}

export default function AdminFinanceiroGatewaysPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gateways, setGateways] = useState<DBGateway[]>([]);
  const [toggling, setToggling] = useState<string | null>(null);
  
  // Modal State
  const [configModal, setConfigModal] = useState<DBGateway | null>(null);
  const [public_key, setPublicKey] = useState('');
  const [secret_key, setSecretKey] = useState('');
  const [purpose, setPurpose] = useState('both');
  const [savingConfig, setSavingConfig] = useState(false);
  
  // Test State
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Test Transaction State (Mercado Pago only)
  const [testPayerEmail, setTestPayerEmail] = useState('');
  const [testingTransaction, setTestingTransaction] = useState(false);
  const [transactionResult, setTransactionResult] = useState<{ success: boolean; message: string; qrCode?: string | null } | null>(null);

  const loadGateways = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { success, data, error } = await fetchGatewaysAction();
      if (!success) throw new Error(error);
      
      // Filter out pix_direct just in case the SQL hasn't run yet
      setGateways((data as DBGateway[]).filter(g => g.name !== 'pix_direct'));
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar gateways.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGateways();
  }, [loadGateways]);

  const handleToggle = async (gateway: DBGateway) => {
    if (toggling) return;
    setToggling(gateway.id);
    const newActive = !gateway.is_active;

    try {
      const { success, error } = await toggleGatewayAction(gateway.id, newActive);
      if (!success) throw new Error(error);

      setGateways((prev) =>
        prev.map((g) => (g.id === gateway.id ? { ...g, is_active: newActive } : g))
      );
    } catch (err: any) {
      console.error(err);
      alert('Falha ao atualizar o status: ' + err.message);
    } finally {
      setToggling(null);
    }
  };

  const openConfig = (gateway: DBGateway) => {
    setConfigModal(gateway);
    setPublicKey(gateway.public_key || '');
    setSecretKey(gateway.secret_key || '');
    setPurpose(gateway.purpose || 'both');
    setTestResult(null);
    setTransactionResult(null);
    setTestPayerEmail('');
  };

  const testConnection = async () => {
    if (!configModal || !secret_key) return;
    setTestingConnection(true);
    setTestResult(null);
    try {
      // Import the test action logic
      const { success, message, error } = await testGatewayCredentialsAction(
        configModal.name, 
        secret_key,
        // Assume sandbox for test if we don't have it explicitly in the type, but usually it's configModal.is_sandbox
        // Though is_sandbox is not in DBGateway interface, we can default to true
        true 
      );
      
      setTestResult({
        success,
        message: success ? (message as string) : (error as string)
      });
    } catch (err: any) {
      setTestResult({
        success: false,
        message: 'Erro ao testar conexão. Verifique sua rede.'
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const testTransaction = async () => {
    if (!secret_key || !testPayerEmail) return;
    setTestingTransaction(true);
    setTransactionResult(null);
    try {
      const result = await testMercadoPagoTransactionAction(secret_key, testPayerEmail);
      if (result.success) {
        setTransactionResult({
          success: true,
          message: `Transação criada! ID ${result.paymentId} · status: ${result.status} (${result.statusDetail}). Confira no painel do Mercado Pago.`,
          qrCode: result.qrCode,
        });
      } else {
        setTransactionResult({ success: false, message: result.error || 'Falha ao criar transação de teste.' });
      }
    } catch (err: any) {
      setTransactionResult({ success: false, message: 'Erro ao criar transação de teste. Verifique sua rede.' });
    } finally {
      setTestingTransaction(false);
    }
  };

  const saveConfig = async () => {
    if (!configModal) return;
    setSavingConfig(true);
    try {
      const { success, error } = await updateGatewayCredentialsAction(configModal.id, {
        public_key,
        secret_key,
        purpose
      });

      if (!success) throw new Error(error);

      // Refresh list to pull updated data
      await loadGateways();
      setConfigModal(null);
    } catch (err: any) {
      alert('Falha ao salvar credenciais: ' + err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <Loader2 className="animate-spin text-green-700" size={32} />
        <p className="text-gray-500 font-medium">Carregando gateways...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 text-red-700 rounded-2xl flex items-center gap-3">
        <AlertCircle size={24} />
        <p className="font-medium">{error}</p>
        <button onClick={loadGateways} className="ml-auto underline font-bold">Tentar Novamente</button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 font-plus-jakarta">Gateways de Pagamento</h1>
          <p className="text-gray-500 mt-1">Ative, desative e configure as chaves de acesso dos provedores de pagamento integrados ao marketplace.</p>
        </div>
        <button
          onClick={loadGateways}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-colors shadow-sm"
        >
          <RefreshCw size={18} />
          Atualizar
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {gateways.map((g) => {
          const colorClass = GATEWAY_COLORS[g.name] || 'bg-gray-600';
          const description = GATEWAY_DESCRIPTIONS[g.name] || 'Provedor de pagamentos adicionado recentemente.';
          const initials = GATEWAY_INITIALS[g.name] || g.name.substring(0, 2).toUpperCase();

          return (
            <div
              key={g.id}
              className={`bg-white rounded-2xl p-6 border transition-all ${
                g.is_active ? 'border-green-200 shadow-md ring-1 ring-green-50' : 'border-gray-200 shadow-sm opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white font-black text-lg ${colorClass} shadow-inner`}>
                    {initials}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                      {g.display_name}
                      <span className="bg-gray-100 text-gray-600 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                        {g.purpose === 'sales' ? '🛍️ Vendas' : g.purpose === 'subscriptions' ? '💳 Assinaturas' : '🔄 Ambos'}
                      </span>
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="flex h-2 w-2 relative">
                        {g.is_active && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>}
                        <span className={`relative inline-flex rounded-full h-2 w-2 ${g.is_active ? 'bg-green-500' : 'bg-gray-300'}`}></span>
                      </span>
                      <span className={`text-xs font-bold ${g.is_active ? 'text-green-700' : 'text-gray-400'}`}>
                        {g.is_active ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {/* Configure Button */}
                  <button
                    onClick={() => openConfig(g)}
                    className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                    title="Configurar Credenciais"
                  >
                    <Settings size={20} />
                  </button>

                  {/* Toggle Switch */}
                  <button
                    onClick={() => handleToggle(g)}
                    disabled={toggling === g.id}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      g.is_active ? 'bg-green-600' : 'bg-gray-200'
                    } ${toggling === g.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        g.is_active ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <p className="text-gray-500 text-sm mb-4 line-clamp-2 h-10">{description}</p>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
                <span>Última atualização / configuração</span>
                <span className="font-medium text-gray-500">{formatDate(g.last_tested_at || g.updated_at)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3 text-amber-800">
        <AlertCircle className="shrink-0" size={20} />
        <div className="text-sm">
          <strong>Atenção:</strong> Desativar um gateway em produção pode interromper pagamentos em andamento. Ao configurar um novo gateway, certifique-se de inserir a <strong>Public Key</strong> e a <strong>Secret Key</strong>/<strong>Access Token</strong> corretamente clicando no ícone da engrenagem.
        </div>
      </div>

      {/* Modal de Configuração de Credenciais */}
      {configModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white w-full h-full sm:h-[90vh] sm:w-[90vw] sm:max-w-[1800px] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="font-bold text-lg text-gray-900">
                Configurar {configModal.display_name}
              </h3>
              <button 
                onClick={() => setConfigModal(null)}
                className="text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 p-1.5 rounded-full"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 flex-1 overflow-y-auto flex flex-col gap-6">
              <div>
                <label className={MODAL_LABEL}>Finalidade (Uso do Gateway)</label>
                <select
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className={MODAL_SELECT}
                >
                  <option value="both">Ambos (Vendas e Assinaturas)</option>
                  <option value="sales">Apenas Vendas (Marketplace)</option>
                  <option value="subscriptions">Apenas Assinaturas (Mensalidades)</option>
                </select>
                <p className="text-sm text-gray-500 mt-2">Define que tipo de transação usará este provedor.</p>
              </div>

              <div>
                <label className={MODAL_LABEL}>Public Key</label>
                <input
                  type="text"
                  value={public_key}
                  onChange={(e) => setPublicKey(e.target.value)}
                  className={MODAL_INPUT}
                  placeholder="Ex: pub_key_1234..."
                />
                <p className="text-sm text-gray-500 mt-2">A chave pública usada no frontend.</p>
              </div>

              <div>
                <label className={MODAL_LABEL}>Secret Key / Access Token</label>
                <input
                  type="password"
                  value={secret_key}
                  onChange={(e) => setSecretKey(e.target.value)}
                  className={MODAL_INPUT}
                  placeholder="••••••••••••••••"
                />
                <p className="text-sm text-gray-500 mt-2">A chave secreta e confidencial de acesso à API.</p>
              </div>

              {testResult && (
                <div className={`p-4 rounded-xl text-sm font-medium flex items-start gap-3 ${
                  testResult.success ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
                }`}>
                  {testResult.success ? <CheckCircle2 className="shrink-0 mt-0.5" size={18} /> : <AlertCircle className="shrink-0 mt-0.5" size={18} />}
                  <span>{testResult.message}</span>
                </div>
              )}

              {configModal.name === 'mercadopago' && (
                <div className="border border-dashed border-gray-200 rounded-2xl p-4">
                  <label className={MODAL_LABEL}>Testar Transação Real (Pix R$ 7,00)</label>
                  <p className="text-sm text-gray-500 mt-1 mb-3">
                    Cria uma cobrança Pix de teste de R$ 7,00 direto na conta do Mercado Pago para confirmar que a transação chega ao provedor.
                    Em contas de sandbox (chave <code>TEST-</code>), o e-mail do pagador precisa ser de uma <strong>conta de teste (test user)</strong> cadastrada no painel de desenvolvedores do Mercado Pago — um e-mail comum é rejeitado com "Payer email forbidden".
                  </p>
                  <div className="flex items-center gap-3">
                    <input
                      type="email"
                      value={testPayerEmail}
                      onChange={(e) => setTestPayerEmail(e.target.value)}
                      className={MODAL_INPUT}
                      placeholder="email-do-comprador-teste@testuser.com"
                    />
                    <button
                      onClick={testTransaction}
                      disabled={testingTransaction || !secret_key || !testPayerEmail}
                      className="px-5 py-3.5 font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
                    >
                      {testingTransaction ? <Loader2 className="animate-spin" size={18} /> : <Activity size={18} />}
                      Testar Transação
                    </button>
                  </div>

                  {transactionResult && (
                    <div className={`mt-3 p-4 rounded-xl text-sm font-medium flex items-start gap-3 ${
                      transactionResult.success ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
                    }`}>
                      {transactionResult.success ? <CheckCircle2 className="shrink-0 mt-0.5" size={18} /> : <AlertCircle className="shrink-0 mt-0.5" size={18} />}
                      <div className="flex flex-col gap-1">
                        <span>{transactionResult.message}</span>
                        {transactionResult.qrCode && (
                          <span className="text-xs font-mono text-gray-500 break-all">QR Pix (copia e cola): {transactionResult.qrCode}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3 mt-auto">
              <button
                onClick={testConnection}
                disabled={testingConnection || !secret_key}
                className="px-5 py-2 font-bold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-2"
                title="Valida se a chave funciona antes de salvar"
              >
                {testingConnection ? <Loader2 className="animate-spin" size={18} /> : <Activity size={18} />}
                Testar Conexão
              </button>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setConfigModal(null)}
                  className={MODAL_BTN_SECONDARY}
                  disabled={savingConfig}
                >
                  Cancelar
                </button>
                <button
                  onClick={saveConfig}
                  disabled={savingConfig}
                  className={MODAL_BTN_PRIMARY}
                >
                  {savingConfig ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
                  Salvar Credenciais
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
