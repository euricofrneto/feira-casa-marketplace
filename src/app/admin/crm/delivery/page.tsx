'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Bike, Car, Truck, Zap, MapPin, CheckCircle, Users, Clock, Loader2, Phone, Mail, Send, LayoutGrid, List, Bell, MessageSquare } from 'lucide-react';
import { withAuthRetry } from '@/lib/clientRetry';
import { fetchDeliveryPartnersAction, updateDeliveryPartnerStatusAction } from '@/actions/crm';
import DisparosSectionPanel from '@/components/admin/DisparosSectionPanel';

interface DeliveryPartner {
  id: string;
  full_name: string | null;
  business_name: string | null;
  email: string;
  phone: string | null;
  specialty: string | null; // veículo, texto livre
  status: string | null;
  created_at: string;
}

const statusLabel: Record<string, string> = {
  pending: 'Pendente',
  approved: 'Ativo',
  rejected: 'Recusado',
};
const statusStyle: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

function vehicleIcon(specialty: string | null) {
  const s = (specialty || '').toLowerCase();
  if (s.includes('bike') || s.includes('bicic')) return Bike;
  if (s.includes('carro') || s.includes('car')) return Car;
  if (s.includes('van') || s.includes('truck') || s.includes('caminh')) return Truck;
  return Zap;
}

export default function DeliveryProspeccaoPage() {
  const [loading, setLoading] = useState(true);
  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [zonesCount, setZonesCount] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'kanban' | 'lista' | 'followups' | 'disparos' | 'contatos'>('kanban');

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetchDeliveryPartnersAction();
    setPartners(res.data ?? []);
    setZonesCount(res.zonesCount ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function updateStatus(id: string, status: 'approved' | 'rejected') {
    setBusyId(id);
    const res = await withAuthRetry(async () => updateDeliveryPartnerStatusAction(id, status));
    setBusyId(null);
    if (!res.success) {
      alert('Erro ao atualizar status: ' + res.error);
      return;
    }
    loadData();
  }

  const pendentes = partners.filter(p => p.status === 'pending').length;
  const ativos = partners.filter(p => p.status === 'approved').length;

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight">Delivery Partners</h1>
          <p className="text-gray-500 font-medium mt-1">Candidatos e parceiros de entrega cadastrados na plataforma.</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total de Parceiros', value: partners.length, icon: Users, color: '#125d30' },
          { label: 'Ativos', value: ativos, icon: CheckCircle, color: '#125d30' },
          { label: 'Pendentes de Aprovação', value: pendentes, icon: Clock, color: '#fc6c29' },
          { label: 'Cidades com Zona de Entrega', value: zonesCount ?? '—', icon: MapPin, color: '#fc6c29' },
        ].map((kpi, i) => (
          <div key={i} className="bg-white rounded-[24px] border border-gray-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{kpi.label}</span>
              <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ backgroundColor: `${kpi.color}15` }}>
                <kpi.icon size={18} style={{ color: kpi.color }} />
              </div>
            </div>
            <p className="text-3xl font-black text-gray-900">{loading ? '—' : kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-2xl w-fit">
        {([
          { id: 'kanban',    label: 'Kanban',    icon: LayoutGrid },
          { id: 'lista',     label: 'Lista',     icon: List },
          { id: 'followups', label: 'Follow-ups', icon: Bell },
          { id: 'disparos',  label: 'Disparos',  icon: Send },
          { id: 'contatos',  label: 'Contatos',  icon: Users },
        ] as const).map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === t.id ? 'bg-white text-[#125d30] shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {/* Kanban — parceiros por status */}
      {activeTab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(['pending', 'approved', 'rejected'] as const).map(s => {
            const grupo = partners.filter(p => (p.status || 'pending') === s);
            const cfg = { pending: { label: 'Pendentes', cls: 'bg-yellow-100 text-yellow-700' }, approved: { label: 'Ativos', cls: 'bg-green-100 text-green-700' }, rejected: { label: 'Recusados', cls: 'bg-red-100 text-red-700' } }[s];
            const Icon = vehicleIcon;
            return (
              <div key={s} className="bg-white rounded-[24px] border border-gray-100 shadow-sm overflow-hidden">
                <div className={`px-4 py-3 ${cfg.cls} flex items-center justify-between`}>
                  <span className="text-[11px] font-black uppercase tracking-widest">{cfg.label}</span>
                  <span className="text-lg font-black">{grupo.length}</span>
                </div>
                <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
                  {grupo.map(p => {
                    const VI = Icon(p.specialty);
                    return (
                      <div key={p.id} className="p-3 rounded-xl bg-gray-50">
                        <p className="text-sm font-black text-gray-900 truncate">{p.business_name || p.full_name || 'Sem nome'}</p>
                        <div className="flex items-center gap-1 mt-0.5"><VI size={10} className="text-gray-400" /><span className="text-[11px] text-gray-500 truncate">{p.specialty || '—'}</span></div>
                      </div>
                    );
                  })}
                  {grupo.length === 0 && <p className="text-[11px] text-gray-300 text-center py-3">Vazio</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Follow-ups */}
      {activeTab === 'followups' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm flex flex-col items-center justify-center py-24 gap-4">
          <Bell size={48} className="text-gray-200" />
          <p className="text-gray-400 font-bold text-lg">Nenhum follow-up agendado</p>
          <p className="text-gray-400 text-sm text-center max-w-xs">Os follow-ups agendados para delivery partners aparecerão aqui.</p>
        </div>
      )}

      {activeTab === 'disparos' && (
        <DisparosSectionPanel
          section="delivery"
          title="Disparos — Delivery Partners"
          segments={['Todos os Delivery Partners', 'Delivery — Proposta Enviada', 'Delivery Ativos']}
        />
      )}

      {/* Contatos */}
      {activeTab === 'contatos' && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm divide-y divide-gray-50">
          {partners.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-16">Nenhum parceiro cadastrado.</p>
          ) : partners.map(p => (
            <div key={`ct-${p.id}`} className="p-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-2xl bg-[#125d30] flex items-center justify-center text-white text-xs font-black flex-shrink-0">
                {(p.business_name || p.full_name || '?').split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-black text-gray-900 text-sm truncate">{p.business_name || p.full_name || 'Sem nome'}</p>
                <p className="text-[11px] text-gray-500 truncate">{p.email}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                {p.phone && (
                  <a href={`https://wa.me/${p.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
                    className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-all" title="WhatsApp">
                    <MessageSquare size={14} />
                  </a>
                )}
                {p.phone && (
                  <a href={`tel:${p.phone}`}
                    className="p-2 rounded-xl bg-green-50 text-green-700 hover:bg-green-100 transition-all" title="Ligar">
                    <Phone size={14} />
                  </a>
                )}
                <a href={`mailto:${p.email}`}
                  className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all" title="E-mail">
                  <Mail size={14} />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'lista' && <>

      {/* Table */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={28} className="animate-spin text-green-700" />
          </div>
        ) : partners.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-16">Nenhum parceiro de entrega cadastrado ainda.</p>
        ) : (
        <>
        {/* Cards — mobile/tablet */}
        <div className="md:hidden divide-y divide-gray-50">
          {partners.map((p) => {
            const Icon = vehicleIcon(p.specialty);
            const status = p.status || 'pending';
            return (
              <div key={`card-${p.id}`} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-gray-900 truncate">{p.business_name || p.full_name || 'Sem nome'}</p>
                    <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5"><Mail size={11} />{p.email}</p>
                    {p.phone && <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5"><Phone size={11} />{p.phone}</p>}
                  </div>
                  <span className={`px-3 py-1.5 rounded-full text-[11px] font-black shrink-0 ${statusStyle[status] || statusStyle.pending}`}>
                    {statusLabel[status] || status}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black flex items-center gap-1 w-fit bg-gray-100 text-gray-600">
                    <Icon size={11} />
                    {p.specialty || '—'}
                  </span>
                  <span className="text-xs text-gray-600 font-medium">{new Date(p.created_at).toLocaleDateString('pt-BR')}</span>
                </div>

                {status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === p.id}
                      onClick={() => updateStatus(p.id, 'approved')}
                      className="flex-1 px-3 py-1.5 bg-green-700 text-white rounded-lg text-xs font-bold hover:bg-green-800 transition-all disabled:opacity-50"
                    >
                      Aprovar
                    </button>
                    <button
                      disabled={busyId === p.id}
                      onClick={() => updateStatus(p.id, 'rejected')}
                      className="flex-1 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-bold hover:bg-red-100 transition-all disabled:opacity-50"
                    >
                      Recusar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Tabela — md e acima */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100">
                {['Nome', 'Contato', 'Veículo', 'Cadastro', 'Status', 'Ações'].map(h => (
                  <th key={h} className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-7 py-4 text-left whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {partners.map((p, i) => {
                const Icon = vehicleIcon(p.specialty);
                const status = p.status || 'pending';
                return (
                  <tr key={p.id} className={`border-b border-gray-50 hover:bg-gray-50/50 transition-colors ${i === partners.length - 1 ? 'border-0' : ''}`}>
                    <td className="px-7 py-4">
                      <p className="text-sm font-black text-gray-900">{p.business_name || p.full_name || 'Sem nome'}</p>
                    </td>
                    <td className="px-7 py-4">
                      <p className="text-xs text-gray-500 font-medium flex items-center gap-1"><Mail size={11} />{p.email}</p>
                      {p.phone && <p className="text-xs text-gray-500 font-medium flex items-center gap-1 mt-0.5"><Phone size={11} />{p.phone}</p>}
                    </td>
                    <td className="px-7 py-4">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black flex items-center gap-1 w-fit bg-gray-100 text-gray-600">
                        <Icon size={11} />
                        {p.specialty || '—'}
                      </span>
                    </td>
                    <td className="px-7 py-4">
                      <span className="text-sm text-gray-600 font-medium">{new Date(p.created_at).toLocaleDateString('pt-BR')}</span>
                    </td>
                    <td className="px-7 py-4">
                      <span className={`px-3 py-1.5 rounded-full text-[11px] font-black ${statusStyle[status] || statusStyle.pending}`}>
                        {statusLabel[status] || status}
                      </span>
                    </td>
                    <td className="px-7 py-4">
                      {status === 'pending' ? (
                        <div className="flex gap-2">
                          <button
                            disabled={busyId === p.id}
                            onClick={() => updateStatus(p.id, 'approved')}
                            className="px-3 py-1.5 bg-green-700 text-white rounded-lg text-xs font-bold hover:bg-green-800 transition-all disabled:opacity-50"
                          >
                            Aprovar
                          </button>
                          <button
                            disabled={busyId === p.id}
                            onClick={() => updateStatus(p.id, 'rejected')}
                            className="px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-bold hover:bg-red-100 transition-all disabled:opacity-50"
                          >
                            Recusar
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-300 font-medium">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
        )}
      </div>

      </>}
    </div>
  );
}
