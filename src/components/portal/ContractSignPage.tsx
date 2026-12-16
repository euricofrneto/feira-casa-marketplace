'use client';

import React, { useState, useEffect, useRef } from 'react';
import { CheckCircle, AlertCircle, Loader2, FileText, ArrowRight, MessageCircle, Mail } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  getPublishedContractAction,
  signContractAction,
  type FeiranteContract,
  type ContractType,
} from '@/actions/feirante_contracts';

interface ContractSignPageProps {
  contractType: ContractType;
  redirectAfterSign: string;
  theme?: {
    primary: string;         // ex: 'green'
    primaryHex: string;      // ex: '#0e6b17'
    primaryBg: string;       // ex: 'bg-green-100'
    primaryText: string;     // ex: 'text-green-700'
    primaryBtn: string;      // ex: 'bg-green-600 hover:bg-green-700'
    primaryBorder: string;   // ex: 'border-green-200'
  };
}

const DEFAULT_THEME: ContractSignPageProps['theme'] = {
  primary: 'green',
  primaryHex: '#0e6b17',
  primaryBg: 'bg-green-100',
  primaryText: 'text-green-700',
  primaryBtn: 'bg-green-600 hover:bg-green-700',
  primaryBorder: 'border-green-200',
};

export default function ContractSignPage({
  contractType,
  redirectAfterSign,
  theme = DEFAULT_THEME,
}: ContractSignPageProps) {
  const router = useRouter();
  const [contract, setContract] = useState<FeiranteContract | null>(null);
  const [loading, setLoading] = useState(true);
  const [signing, setSigning] = useState(false);
  const [signed, setSigned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [whatsappOptin, setWhatsappOptin] = useState(true);
  const [emailOptin, setEmailOptin] = useState(true);
  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const contractBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getPublishedContractAction(contractType).then(res => {
      if (res.success && res.data) setContract(res.data);
      setLoading(false);
    });
  }, [contractType]);

  const handleScroll = () => {
    const el = contractBodyRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 32) {
      setScrolledToEnd(true);
    }
  };

  const handleSign = async () => {
    if (!accepted) { setError('Você precisa marcar o checkbox de aceite.'); return; }
    if (!contract?.id) { setError('Nenhum contrato publicado encontrado.'); return; }

    setSigning(true);
    setError(null);

    const res = await signContractAction({
      contractId: contract.id,
      whatsappOptin,
      emailOptin,
      contractType,
    });

    if (res.success) {
      setSigned(true);
      setTimeout(() => router.push(redirectAfterSign), 2000);
    } else {
      setError(res.error ?? 'Erro ao registrar aceite. Tente novamente.');
    }
    setSigning(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 size={32} className="animate-spin text-gray-400" />
      </div>
    );
  }

  if (!contract) {
    // Gate ativo mas sem contrato publicado ainda — mostra card "em preparação".
    // Não redireciona ao portal pois o layout rebateria o feirante de volta aqui.
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="w-full max-w-sm text-center bg-white rounded-2xl shadow-sm border border-gray-200 p-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gray-100 mb-4">
            <FileText size={28} className="text-gray-400" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Contrato em preparação</h2>
          <p className="text-sm text-gray-500 mb-6">
            O contrato de adesão ainda está sendo finalizado pelo administrador.
            Em breve estará disponível para você.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gray-800 text-white text-sm font-semibold rounded-xl hover:bg-gray-700 transition-colors"
          >
            Verificar novamente
          </button>
        </div>
      </div>
    );
  }

  if (signed) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', background: '#f9fafb', padding: '24px' }}>
        <div style={{ width: '100%', maxWidth: '460px', minWidth: '280px' }} className="text-center bg-white rounded-2xl shadow-sm border border-gray-200 p-10">
          <CheckCircle size={48} className={`mx-auto mb-4 ${theme!.primaryText}`} />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Contrato aceito!</h2>
          <p className="text-sm text-gray-500">Seu aceite foi registrado com sucesso. Redirecionando…</p>
          <Loader2 size={20} className="animate-spin text-gray-400 mx-auto mt-4" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">

        {/* Cabeçalho */}
        <div className="text-center mb-8">
          <div className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl ${theme!.primaryBg} mb-4`}>
            <FileText size={28} className={theme!.primaryText} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{contract.title}</h1>
          <p className="text-sm text-gray-500 mt-2">
            Versão {contract.version} · Publicado em{' '}
            {contract.published_at ? new Date(contract.published_at).toLocaleDateString('pt-BR') : '—'}
          </p>
        </div>

        {/* Corpo do contrato (rolável) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm mb-6 overflow-hidden">
          <div className="bg-amber-50 border-b border-amber-200 px-5 py-3 flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle size={15} />
            Leia o contrato até o final antes de assinar.
          </div>
          <div
            ref={contractBodyRef}
            onScroll={handleScroll}
            className="p-8 max-h-[480px] overflow-y-auto text-sm text-gray-800 leading-relaxed contract-view"
            style={{ fontFamily: 'Georgia, serif' }}
            dangerouslySetInnerHTML={{ __html: contract.body_html }}
          />
          {!scrolledToEnd && (
            <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-400 text-center">
              ↓ Role até o fim para habilitar o aceite
            </div>
          )}
        </div>

        {/* Opt-ins de comunicação */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-6">
          <h3 className="font-semibold text-gray-800 mb-4 text-sm">Preferências de comunicação</h3>
          <label className="flex items-start gap-3 cursor-pointer mb-3 group">
            <input
              type="checkbox"
              checked={whatsappOptin}
              onChange={e => setWhatsappOptin(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                <MessageCircle size={15} className="text-green-600" /> WhatsApp
              </div>
              <p className="text-xs text-gray-500 mt-0.5">Receber notificações, avisos e comunicados pelo WhatsApp.</p>
            </div>
          </label>
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={emailOptin}
              onChange={e => setEmailOptin(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                <Mail size={15} className="text-blue-600" /> E-mail
              </div>
              <p className="text-xs text-gray-500 mt-0.5">Receber relatórios, faturas e comunicados por e-mail.</p>
            </div>
          </label>
        </div>

        {/* Aceite e assinatura */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <label className={`flex items-start gap-3 cursor-pointer mb-6 ${!scrolledToEnd ? 'opacity-40 pointer-events-none' : ''}`}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={e => setAccepted(e.target.checked)}
              disabled={!scrolledToEnd}
              className="mt-0.5 h-5 w-5 rounded border-gray-300 text-green-600 focus:ring-green-500"
            />
            <span className="text-sm text-gray-800">
              Li e aceito os termos do <strong>{contract.title}</strong> (versão {contract.version}).
              Estou ciente de que esta declaração possui valor jurídico e fica registrada com data, hora e dispositivo.
            </span>
          </label>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 px-4 py-3 rounded-xl mb-4">
              <AlertCircle size={15} /> {error}
            </div>
          )}

          <button
            onClick={handleSign}
            disabled={!accepted || signing || !scrolledToEnd}
            className={`w-full flex items-center justify-center gap-2 py-3.5 ${theme!.primaryBtn} disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-colors text-sm`}
          >
            {signing
              ? <><Loader2 size={18} className="animate-spin" /> Registrando aceite…</>
              : <><CheckCircle size={18} /> Assinar e continuar <ArrowRight size={16} /></>
            }
          </button>

          <p className="text-xs text-gray-400 text-center mt-3">
            Aceite registrado com data/hora, IP e user-agent do dispositivo.
          </p>
        </div>
      </div>

      <style jsx global>{`
        .contract-view h1 { font-size: 1.4rem; font-weight: 700; margin: 1.2em 0 0.5em; }
        .contract-view h2 { font-size: 1.1rem; font-weight: 600; margin: 1em 0 0.4em; }
        .contract-view h3 { font-size: 0.95rem; font-weight: 600; margin: 0.8em 0 0.3em; }
        .contract-view p  { margin: 0.6em 0; }
        .contract-view ul, .contract-view ol { padding-left: 1.5em; margin: 0.5em 0; }
        .contract-view li { margin: 0.3em 0; }
      `}</style>
    </div>
  );
}
