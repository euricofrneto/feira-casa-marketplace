'use client';

import { useState, useEffect } from 'react';
import {
  CheckCircle2, XCircle, Clock, MapPin, Loader2,
  UserCircle2, Phone, Mail, BadgeCheck, AlertCircle,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_SELECT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchPendingFranqueadosAction, updateFranqueadoStatusAction } from '@/actions/franqueados';

interface Partner {
  id: string;
  email: string;
  full_name: string;
  business_name: string | null;
  specialty: string | null;
  user_type: string | null;
  status: string;
  avatar_url: string | null;
  phone: string | null;
  cpf_cnpj: string | null;
  created_at: string;
}

export default function FranqueadosAprovacaoPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<Partner | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Partner | null>(null);
  const [rejectMotivo, setRejectMotivo] = useState('Documentação incompleta');
  const [rejectObs, setRejectObs] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchPending = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPendingFranqueadosAction();
      setPartners(data ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar solicitações.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPending();
  }, []);

  const handleApprove = async () => {
    if (!approveTarget) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await updateFranqueadoStatusAction(approveTarget.id, 'approved');
      setPartners(prev => prev.filter(p => p.id !== approveTarget.id));
      setApproveTarget(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Erro ao aprovar.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await updateFranqueadoStatusAction(rejectTarget.id, 'rejected');
      setPartners(prev => prev.filter(p => p.id !== rejectTarget.id));
      setRejectTarget(null);
      setRejectMotivo('Documentação incompleta');
      setRejectObs('');
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Erro ao recusar.');
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const initials = (p: Partner) => {
    const name = p.business_name ?? p.full_name ?? '';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'P';
  };

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">
            Aprovação de Franqueados
          </h1>
          <p className="text-gray-500 font-medium mt-1">
            Analise as solicitações pendentes e aprove ou recuse cada candidato.
          </p>
        </div>
        <div className="bg-white border border-gray-100 rounded-[20px] px-6 py-4 text-center shadow-sm shrink-0">
          <p className="text-2xl font-black text-yellow-600">{loading ? '—' : partners.length}</p>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Aguardando</p>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 flex flex-col items-center gap-4">
          <Loader2 size={36} className="text-green-700 animate-spin" />
          <p className="text-gray-500 font-medium">Carregando solicitações...</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-center gap-4">
          <AlertCircle size={22} className="text-red-500 shrink-0" />
          <div>
            <p className="font-black text-red-700">Erro ao carregar dados</p>
            <p className="text-sm text-red-500 mt-0.5">{error}</p>
          </div>
          <button
            onClick={fetchPending}
            className="ml-auto px-4 py-2 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition-all"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && partners.length === 0 && (
        <div className="bg-white rounded-[32px] border border-gray-100 p-16 text-center shadow-sm">
          <CheckCircle2 size={40} className="text-green-600 mx-auto mb-4" />
          <p className="font-black text-gray-900 text-lg">Tudo em dia!</p>
          <p className="text-gray-400 font-medium mt-1">Nenhum franqueado aguardando aprovação.</p>
        </div>
      )}

      {/* Cards */}
      {!loading && !error && partners.length > 0 && (
        <div className="space-y-4">
          {partners.map(partner => (
            <div
              key={partner.id}
              className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 transition-all hover:shadow-md"
            >
              <div className="flex flex-col lg:flex-row lg:items-center gap-5">

                {/* Avatar + Identity */}
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div className="w-12 h-12 bg-green-700/10 rounded-2xl flex items-center justify-center font-black text-green-700 text-lg shrink-0">
                    {partner.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={partner.avatar_url} alt={partner.full_name} className="w-12 h-12 rounded-2xl object-cover" />
                    ) : (
                      initials(partner)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-black text-gray-900 truncate">
                      {partner.business_name ?? partner.full_name}
                    </p>
                    {partner.business_name && (
                      <p className="text-xs text-gray-500 truncate">{partner.full_name}</p>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
                      {partner.cpf_cnpj && (
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <BadgeCheck size={10} /> {partner.cpf_cnpj}
                        </span>
                      )}
                      {partner.email && (
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <Mail size={10} /> {partner.email}
                        </span>
                      )}
                      {partner.phone && (
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <Phone size={10} /> {partner.phone}
                        </span>
                      )}
                    </div>
                    {partner.specialty && (
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                        <MapPin size={10} /> {partner.specialty}
                      </p>
                    )}
                  </div>
                </div>

                {/* Type badge */}
                {partner.user_type && (
                  <div className="shrink-0">
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Tipo</p>
                    <span className="px-3 py-1 rounded-full text-[10px] font-black bg-blue-50 text-blue-700 border border-blue-200">
                      {partner.user_type}
                    </span>
                  </div>
                )}

                {/* Date */}
                <div className="text-right shrink-0 hidden lg:block">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Solicitado em</p>
                  <p className="text-sm font-bold text-gray-600 flex items-center gap-1 justify-end mt-1">
                    <Clock size={12} /> {formatDate(partner.created_at)}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => { setActionError(null); setApproveTarget(partner); }}
                    className="px-4 py-2 bg-green-700 text-white rounded-xl font-bold text-xs hover:bg-green-800 transition-all shadow-sm shadow-green-900/10 flex items-center gap-1.5"
                  >
                    <CheckCircle2 size={13} /> Aprovar
                  </button>
                  <button
                    onClick={() => { setActionError(null); setRejectMotivo('Documentação incompleta'); setRejectObs(''); setRejectTarget(partner); }}
                    className="px-4 py-2 bg-red-50 text-red-600 rounded-xl font-bold text-xs hover:bg-red-100 transition-all flex items-center gap-1.5"
                  >
                    <XCircle size={13} /> Recusar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: Aprovar */}
      <Modal isOpen={!!approveTarget} onClose={() => { if (!actionLoading) setApproveTarget(null); }} title="Aprovar Franqueado">
        {approveTarget && (
          <div className="space-y-5">
            <div className="p-5 bg-green-50 border border-green-100 rounded-[24px] flex items-center gap-4">
              <div className="w-11 h-11 bg-green-700/15 rounded-xl flex items-center justify-center font-black text-green-700 text-base shrink-0">
                {initials(approveTarget)}
              </div>
              <div>
                <p className="font-black text-green-800">{approveTarget.business_name ?? approveTarget.full_name}</p>
                <p className="text-sm text-green-700">{approveTarget.email}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 font-medium">
              A aprovação liberará o acesso ao painel do franqueado e iniciará o processo de onboarding.
            </p>
            {actionError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 font-medium">
                {actionError}
              </div>
            )}
            <div className="flex gap-4">
              <button
                onClick={() => setApproveTarget(null)}
                disabled={actionLoading}
                className={`flex-1 ${MODAL_BTN_SECONDARY} disabled:opacity-50`}
              >
                Cancelar
              </button>
              <button
                onClick={handleApprove}
                disabled={actionLoading}
                className={`flex-1 ${MODAL_BTN_PRIMARY}`}
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                Confirmar Aprovação
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Recusar */}
      <Modal isOpen={!!rejectTarget} onClose={() => { if (!actionLoading) setRejectTarget(null); }} title="Recusar Solicitação">
        {rejectTarget && (
          <div className="space-y-5">
            <div className="p-5 bg-red-50 border border-red-100 rounded-[24px] flex items-center gap-4">
              <div className="w-11 h-11 bg-red-100 rounded-xl flex items-center justify-center font-black text-red-600 text-base shrink-0">
                <UserCircle2 size={22} />
              </div>
              <div>
                <p className="font-black text-red-800">{rejectTarget.business_name ?? rejectTarget.full_name}</p>
                <p className="text-sm text-red-600">{rejectTarget.email}</p>
              </div>
            </div>
            <div className="space-y-2">
              <label className={MODAL_LABEL}>
                Motivo da Recusa
              </label>
              <select
                value={rejectMotivo}
                onChange={e => setRejectMotivo(e.target.value)}
                className={MODAL_SELECT}
              >
                <option>Documentação incompleta</option>
                <option>KYC reprovado</option>
                <option>Capital insuficiente</option>
                <option>Região já ocupada</option>
                <option>Perfil fora dos critérios</option>
                <option>Outro</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className={MODAL_LABEL}>
                Observações
              </label>
              <textarea
                value={rejectObs}
                onChange={e => setRejectObs(e.target.value)}
                placeholder="Detalhe o motivo para o solicitante..."
                className={`${MODAL_TEXTAREA} min-h-[90px]`}
              />
            </div>
            {actionError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 font-medium">
                {actionError}
              </div>
            )}
            <div className="flex gap-4">
              <button
                onClick={() => setRejectTarget(null)}
                disabled={actionLoading}
                className={`flex-1 ${MODAL_BTN_SECONDARY} disabled:opacity-50`}
              >
                Cancelar
              </button>
              <button
                onClick={handleReject}
                disabled={actionLoading}
                className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <XCircle size={18} />}
                Recusar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
