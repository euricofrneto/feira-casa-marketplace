'use client';

import React from 'react';
import { BookOpen, CheckCircle2, Code2, ShieldAlert } from 'lucide-react';

export default function WebhookDocsPage() {
  return (
    <div className="max-w-4xl pb-16">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Documentação da API (Webhooks)</h1>
        <p className="text-gray-500">
          Guia técnico para integração do seu sistema com o módulo de logística da Feira.Casa.
        </p>
      </header>

      <div className="space-y-8">
        
        {/* Intro */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 lg:p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-green-50 text-green-700 rounded-xl flex items-center justify-center">
              <BookOpen size={20} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Como Funciona?</h2>
          </div>
          <p className="text-gray-600 leading-relaxed mb-4">
            A integração de logística funciona no formato de <strong>Webhooks (Push)</strong>. 
            Em vez de o seu sistema fazer requisições constantes para perguntar se há novas rotas, o nosso servidor da Feira.Casa envia um <code className="bg-gray-100 px-2 py-0.5 rounded text-sm text-pink-600 font-mono">POST HTTP</code> contendo os dados (no formato JSON) diretamente para o seu endpoint, no exato momento em que um evento ocorre na plataforma.
          </p>
        </section>

        {/* Security */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 lg:p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-50 text-blue-700 rounded-xl flex items-center justify-center">
              <ShieldAlert size={20} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Segurança & Autenticação</h2>
          </div>
          <p className="text-gray-600 leading-relaxed mb-4">
            Todas as requisições enviadas por nós ao seu servidor contarão com um cabeçalho de autenticação padrão. Você deve configurar a sua chave de autenticação na tela de <strong>Configurações</strong>.
          </p>
          <div className="bg-gray-900 text-gray-300 p-4 rounded-xl font-mono text-sm overflow-x-auto">
            POST /seu-endpoint HTTP/1.1<br/>
            Host: sua-empresa.com.br<br/>
            Content-Type: application/json<br/>
            <span className="text-green-400 font-bold">Authorization: Bearer SUA_CHAVE_AQUI</span>
          </div>
        </section>

        {/* Events */}
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 lg:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center">
              <Code2 size={20} />
            </div>
            <h2 className="text-xl font-bold text-gray-900">Catálogo de Eventos</h2>
          </div>

          <div className="space-y-6">
            {/* Event: route.created */}
            <div className="border border-gray-100 rounded-xl p-5 bg-gray-50/50">
              <div className="flex items-center gap-3 mb-3">
                <span className="px-3 py-1 bg-green-100 text-green-800 text-xs font-bold rounded-lg font-mono">route.created</span>
                <h3 className="font-bold text-gray-900">Nova Rota Despachada</h3>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                Disparado quando uma rota de entrega é montada e atribuída a um entregador. O Payload inclui detalhes do veículo, entregador e uma lista completa das paradas (pedidos).
              </p>
              <pre className="bg-gray-900 text-gray-300 p-4 rounded-xl text-xs font-mono overflow-x-auto">
{`{
  "event": "route.created",
  "data": {
    "route_id": "8fa1...",
    "driver": { "id": "123", "name": "João da Silva" },
    "vehicle": { "plate": "ABC-1234", "model": "Fiorino" },
    "status": "in_progress",
    "stops": [
      {
        "sequence": 1,
        "order_id": "ped-456",
        "customer": { "name": "Maria", "address": "Rua A, 100", "lat": -23.5, "lng": -46.6 },
        "status": "pending"
      }
    ]
  }
}`}
              </pre>
            </div>

            {/* Event: delivery.completed */}
            <div className="border border-gray-100 rounded-xl p-5 bg-gray-50/50">
              <div className="flex items-center gap-3 mb-3">
                <span className="px-3 py-1 bg-blue-100 text-blue-800 text-xs font-bold rounded-lg font-mono">delivery.completed</span>
                <h3 className="font-bold text-gray-900">Entrega Concluída</h3>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                Disparado quando o motorista informa no aplicativo/portal que finalizou a entrega no cliente daquela parada específica.
              </p>
              <pre className="bg-gray-900 text-gray-300 p-4 rounded-xl text-xs font-mono overflow-x-auto">
{`{
  "event": "delivery.completed",
  "data": {
    "route_id": "8fa1...",
    "stop_id": "stop-001",
    "order_id": "ped-456",
    "delivered_at": "2026-08-18T10:30:00Z"
  }
}`}
              </pre>
            </div>

            {/* Event: delivery.failed */}
            <div className="border border-gray-100 rounded-xl p-5 bg-gray-50/50">
              <div className="flex items-center gap-3 mb-3">
                <span className="px-3 py-1 bg-red-100 text-red-800 text-xs font-bold rounded-lg font-mono">delivery.failed</span>
                <h3 className="font-bold text-gray-900">Falha na Entrega</h3>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                Disparado se o motorista não conseguiu entregar o pacote (ex: Cliente Ausente).
              </p>
              <pre className="bg-gray-900 text-gray-300 p-4 rounded-xl text-xs font-mono overflow-x-auto">
{`{
  "event": "delivery.failed",
  "data": {
    "route_id": "8fa1...",
    "order_id": "ped-456",
    "reason": "Cliente ausente",
    "failed_at": "2026-08-18T11:00:00Z"
  }
}`}
              </pre>
            </div>

          </div>
        </section>

      </div>
    </div>
  );
}
