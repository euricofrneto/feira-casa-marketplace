'use client';

import React, { useState } from 'react';
import { Save, Webhook, KeyRound, PlayCircle } from 'lucide-react';

export default function WebhookConfigPage() {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  const handleSave = async () => {
    setLoading(true);
    // Aqui no futuro chamará uma server action para salvar na tabela mktplace_feira_logistics_webhooks
    setTimeout(() => {
      setLoading(false);
      alert('Configuração salva com sucesso!');
    }, 1000);
  };

  const handleTest = async () => {
    if (!url) return alert('Insira uma URL primeiro');
    setTestStatus('testing');
    
    // Simulação do disparo do webhook de teste
    setTimeout(() => {
      setTestStatus('success');
      setTimeout(() => setTestStatus('idle'), 3000);
    }, 1500);
  };

  return (
    <div className="max-w-4xl">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Configuração de Integração (Webhooks)</h1>
        <p className="text-gray-500">
          Cadastre seu endpoint para receber as atualizações automáticas de rotas e pedidos do portal da logística.
        </p>
      </header>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 lg:p-8">
        <div className="space-y-6">
          
          {/* Endpoint URL */}
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">URL do Sistema (Endpoint de Destino)</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Webhook className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="https://sua-empresa.com.br/api/webhooks/feira"
                className="pl-10 w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 transition-all"
              />
            </div>
            <p className="text-xs text-gray-400 mt-2">É obrigatório o uso de HTTPS.</p>
          </div>

          {/* Auth Token */}
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Chave de Autenticação (Bearer Token)</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <KeyRound className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                value={token}
                onChange={e => setToken(e.target.value)}
                placeholder="Insira seu Bearer Token ou Chave de API"
                className="pl-10 w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20 transition-all"
              />
            </div>
            <p className="text-xs text-gray-400 mt-2">Este token será enviado no cabeçalho HTTP: <code>Authorization: Bearer seu_token</code></p>
          </div>

          <div className="pt-6 border-t border-gray-100 flex items-center justify-between">
            <button
              onClick={handleTest}
              disabled={testStatus === 'testing' || !url}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all border ${
                testStatus === 'success' 
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : testStatus === 'error'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <PlayCircle size={18} />
              {testStatus === 'testing' ? 'Disparando...' : testStatus === 'success' ? 'Teste OK!' : 'Disparar Teste'}
            </button>

            <button
              onClick={handleSave}
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2.5 bg-[#0e6b17] hover:bg-[#0a4f10] text-white rounded-xl font-bold text-sm transition-colors"
            >
              <Save size={18} />
              {loading ? 'Salvando...' : 'Salvar Configuração'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
