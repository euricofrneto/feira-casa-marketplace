'use client';

import React, { useState, useEffect } from 'react';
import { fetchPartnersRiskListAction, updatePartnerRiskAction } from '@/actions/feirante';
import { ShieldAlert, CheckCircle2, XCircle, Loader2, AlertTriangle, UserX, BarChart3, TrendingDown, Store, AlertOctagon } from 'lucide-react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MODAL_TEXTAREA, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

interface DBPartner {
  id: string;
  business_name: string | null;
  full_name: string | null;
  status: string;
  financial_status: string;
  risk_level: string;
  rejection_reason: string | null;
  created_at: string;
}

export default function RiscoAprovacaoDashboard() {
  const [partners, setPartners] = useState<DBPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  // Modal de Rejeição
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    loadPartners();
  }, []);

  async function loadPartners() {
    setLoading(true);
    const result = await fetchPartnersRiskListAction();
    if (result.success && result.data) {
      setPartners(result.data);
    }
    setLoading(false);
  }

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  async function updatePartner(id: string, updates: any, successMsg: string) {
    setProcessing(true);
    try {
      const result = await updatePartnerRiskAction(id, updates);
      if (!result.success) throw new Error(result.error);
      showToast(successMsg);
      setPartners(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
    } catch (err) {
      showToast('Erro ao atualizar', 'error');
    } finally {
      setProcessing(false);
      setRejectingId(null);
      setRejectionReason('');
    }
  }

  const pendentes = partners.filter(p => p.status === 'pending');
  const inadimplentes = partners.filter(p => p.financial_status === 'inadimplente');
  const riscoAlto = partners.filter(p => p.risk_level === 'high');
  const aprovados = partners.filter(p => p.status === 'approved');

  return (
    <div className="min-h-screen bg-gray-50/50 p-6 lg:p-12">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/admin/gestao/feirantes" className="p-3 bg-white border border-gray-200 rounded-2xl hover:bg-gray-50 transition-all text-gray-500 hover:text-gray-900">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl font-black text-gray-900">Dashboard de Risco e Triagem</h1>
            <p className="text-gray-500 font-medium mt-1">Aprove novos feirantes e gerencie os indicadores de risco e inadimplência.</p>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Aguardando Aprovação</p>
              <h3 className="text-4xl font-black text-blue-600">{pendentes.length}</h3>
            </div>
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl"><Store size={24} /></div>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Inadimplentes</p>
              <h3 className="text-4xl font-black text-red-600">{inadimplentes.length}</h3>
            </div>
            <div className="p-3 bg-red-50 text-red-600 rounded-2xl"><TrendingDown size={24} /></div>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Risco Alto</p>
              <h3 className="text-4xl font-black text-orange-600">{riscoAlto.length}</h3>
            </div>
            <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl"><ShieldAlert size={24} /></div>
          </div>
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-start justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">Total Ativos</p>
              <h3 className="text-4xl font-black text-green-600">{aprovados.length}</h3>
            </div>
            <div className="p-3 bg-green-50 text-green-600 rounded-2xl"><CheckCircle2 size={24} /></div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Fila de Aprovação */}
          <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-6 md:p-8 border-b border-gray-100 bg-gray-50/50">
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-3">
                <Store className="text-blue-600" /> Fila de Aprovação
              </h2>
            </div>
            <div className="p-6 md:p-8 space-y-4">
              {loading ? (
                <div className="flex justify-center p-8"><Loader2 className="animate-spin text-gray-400" /></div>
              ) : pendentes.length === 0 ? (
                <p className="text-center text-gray-400 font-medium py-8">Nenhum feirante pendente de aprovação.</p>
              ) : (
                pendentes.map(p => (
                  <div key={p.id} className="p-4 border border-gray-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gray-50/50">
                    <div>
                      <p className="font-bold text-gray-900">{p.business_name || p.full_name || 'Sem Nome'}</p>
                      <p className="text-xs text-gray-500 font-medium mt-1">Cadastrado em {new Date(p.created_at).toLocaleDateString('pt-BR')}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => setRejectingId(p.id)} className="px-4 py-2 bg-white border border-gray-200 text-red-600 rounded-xl font-bold text-sm hover:bg-red-50 transition-all flex items-center gap-2">
                        <XCircle size={16} /> Reprovar
                      </button>
                      <button onClick={() => updatePartner(p.id, { status: 'approved' }, 'Feirante aprovado!')} className="px-4 py-2 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 transition-all flex items-center gap-2">
                        <CheckCircle2 size={16} /> Aprovar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Gestão de Risco (Todos) */}
          <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
            <div className="p-6 md:p-8 border-b border-gray-100 bg-gray-50/50">
              <h2 className="text-xl font-black text-gray-900 flex items-center gap-3">
                <AlertOctagon className="text-orange-600" /> Matriz de Risco
              </h2>
            </div>
            <div className="p-6 md:p-8">
              {loading ? (
                <div className="flex justify-center p-8"><Loader2 className="animate-spin text-gray-400" /></div>
              ) : (
                <>
                {/* Cards — mobile/tablet */}
                <div className="md:hidden divide-y divide-gray-50">
                  {partners.filter(p => p.status === 'approved').map(p => (
                    <div key={p.id} className="py-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-gray-900">{p.business_name || p.full_name || 'Sem Nome'}</p>
                        {p.financial_status === 'inadimplente' && <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 px-2 py-0.5 rounded-md mt-1 inline-block">Inadimplente</span>}
                      </div>
                      <select
                        value={p.risk_level}
                        onChange={(e) => updatePartner(p.id, { risk_level: e.target.value }, 'Risco atualizado!')}
                        className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm outline-none cursor-pointer shrink-0"
                      >
                        <option value="low">Baixo</option>
                        <option value="medium">Médio</option>
                        <option value="high">Alto</option>
                      </select>
                    </div>
                  ))}
                </div>

                {/* Tabela — md e acima */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-gray-100">
                        <th className="pb-4 text-[10px] font-black uppercase tracking-widest text-gray-400">Feirante</th>
                        <th className="pb-4 text-[10px] font-black uppercase tracking-widest text-gray-400">Nível de Risco</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {partners.filter(p => p.status === 'approved').map(p => (
                        <tr key={p.id}>
                          <td className="py-4">
                            <p className="font-bold text-gray-900">{p.business_name || p.full_name || 'Sem Nome'}</p>
                            {p.financial_status === 'inadimplente' && <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 px-2 py-0.5 rounded-md mt-1 inline-block">Inadimplente</span>}
                          </td>
                          <td className="py-4">
                            <select
                              value={p.risk_level}
                              onChange={(e) => updatePartner(p.id, { risk_level: e.target.value }, 'Risco atualizado!')}
                              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl font-bold text-sm outline-none cursor-pointer"
                            >
                              <option value="low">Baixo</option>
                              <option value="medium">Médio</option>
                              <option value="high">Alto</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Modal de Rejeição */}
      {rejectingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={() => setRejectingId(null)} />
          <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl shadow-xl relative z-10 animate-in fade-in zoom-in-95 duration-200 p-8">
            <h3 className="text-xl font-black text-gray-900 mb-2">Motivo da Reprovação</h3>
            <p className="text-sm text-gray-500 mb-6">Este motivo ficará salvo no histórico do feirante e poderá ser enviado a ele.</p>

            <textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Descreva por que este cadastro está sendo reprovado..."
              className={`${MODAL_TEXTAREA} min-h-[120px] mb-6`}
            />

            <div className="flex justify-end gap-3">
              <button onClick={() => setRejectingId(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
              <button
                onClick={() => updatePartner(rejectingId, { status: 'rejected', rejection_reason: rejectionReason }, 'Feirante reprovado.')}
                disabled={processing || !rejectionReason.trim()}
                className="px-8 py-4 bg-red-600 text-white rounded-[20px] font-bold shadow-lg shadow-red-600/20 hover:bg-red-700 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60"
              >
                {processing ? <Loader2 className="animate-spin" /> : 'Confirmar Reprovação'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-8 right-8 z-[200] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl text-sm font-bold text-white animate-in fade-in slide-in-from-bottom-5 duration-300 ${toast.type === 'success' ? 'bg-green-700' : 'bg-red-600'}`}>
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
