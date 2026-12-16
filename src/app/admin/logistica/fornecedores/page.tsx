'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus,
  Navigation,
  Loader2,
  AlertCircle,
  RefreshCw,
  Truck,
  MapPin,
  CheckCircle2,
  XCircle,
  ChevronDown,
  X,
} from 'lucide-react';
import { fetchDeliveryZonesAction, insertDeliveryZoneAction } from '@/actions/logistics_zone';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

type Parceiro = 'pickn' | 'loggi' | 'uber' | 'ifood' | 'propria';
type TipoFrete = 'economico' | 'expresso' | 'agendado' | 'retirada';
type StatusZone = 'ativo' | 'inativo' | 'pendente';

interface DeliveryZone {
  id: string;
  cidade: string;
  estado: string;
  status: StatusZone;
  parceiro: Parceiro;
  tipos_frete: TipoFrete[];
  created_at: string;
}

interface SupplierCard {
  parceiro: Parceiro;
  zones: DeliveryZone[];
  cidades: string[];
  estados: string[];
  activeZones: number;
}

const PARCEIRO_LABELS: Record<Parceiro, string> = {
  pickn: 'PickN',
  loggi: 'Loggi',
  uber: 'Uber Flash',
  ifood: 'iFood Entrega',
  propria: 'Frota Própria',
};

const PARCEIRO_COLORS: Record<Parceiro, string> = {
  pickn: 'bg-purple-50 text-purple-700 border-purple-200',
  loggi: 'bg-blue-50 text-blue-700 border-blue-200',
  uber: 'bg-black/5 text-gray-800 border-gray-200',
  ifood: 'bg-red-50 text-red-700 border-red-200',
  propria: 'bg-green-50 text-green-700 border-green-200',
};

const TIPO_FRETE_LABELS: Record<TipoFrete, string> = {
  economico: 'Econômico',
  expresso: 'Expresso',
  agendado: 'Agendado',
  retirada: 'Retirada',
};

const ALL_PARCEIROS: Parceiro[] = ['pickn', 'loggi', 'uber', 'ifood', 'propria'];
const ALL_TIPOS: TipoFrete[] = ['economico', 'expresso', 'agendado', 'retirada'];

const ESTADOS_BR = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS',
  'MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC',
  'SP','SE','TO',
];

const INPUT_CLASS = MODAL_INPUT;
const LABEL_CLASS = MODAL_LABEL;

function groupByPartner(zones: DeliveryZone[]): SupplierCard[] {
  const map = new Map<Parceiro, DeliveryZone[]>();
  for (const z of zones) {
    const key = z.parceiro as Parceiro;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(z);
  }
  return Array.from(map.entries()).map(([parceiro, zoneList]) => ({
    parceiro,
    zones: zoneList,
    cidades: [...new Set(zoneList.map((z) => z.cidade))],
    estados: [...new Set(zoneList.map((z) => z.estado))],
    activeZones: zoneList.filter((z) => ['active', 'ativo', 'ativa'].includes((z.status ?? '').toLowerCase())).length,
  }));
}

export default function FornecedoresLogisticaPage() {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [formCidade, setFormCidade] = useState('');
  const [formEstado, setFormEstado] = useState('');
  const [formParceiro, setFormParceiro] = useState<Parceiro>('loggi');
  const [formTipos, setFormTipos] = useState<TipoFrete[]>([]);
  const [formStatus, setFormStatus] = useState<StatusZone>('ativo');

  async function fetchZones() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDeliveryZonesAction();
      setZones((data as unknown as DeliveryZone[]) ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar zonas de entrega.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchZones();
  }, []);

  function toggleTipo(tipo: TipoFrete) {
    setFormTipos((prev) =>
      prev.includes(tipo) ? prev.filter((t) => t !== tipo) : [...prev, tipo]
    );
  }

  async function handleSave() {
    if (!formCidade.trim() || !formEstado || !formParceiro) {
      setSaveError('Preencha cidade, estado e parceiro.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const result = await insertDeliveryZoneAction({
        cidade: formCidade.trim(),
        estado: formEstado,
        parceiro: formParceiro,
        tipos_frete: formTipos,
        status: formStatus,
      });
      if (!result.success) throw new Error(result.error);
      setShowModal(false);
      setFormCidade('');
      setFormEstado('');
      setFormParceiro('loggi');
      setFormTipos([]);
      setFormStatus('ativo');
      await fetchZones();
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  }

  const suppliers = groupByPartner(zones);

  return (
    <div className="p-8 pb-32">
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight flex items-center gap-3">
            <Navigation className="text-green-700" size={32} />
            Fornecedores Logísticos
          </h1>
          <p className="text-gray-500 mt-1 font-medium">
            Parceiros de entrega configurados por zona de atendimento.
          </p>
        </div>
        <button
          onClick={() => { setSaveError(null); setShowModal(true); }}
          className="bg-green-700 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-green-800 transition-colors shadow-lg shadow-green-900/20"
        >
          <Plus size={20} />
          Nova Zona de Entrega
        </button>
      </div>

      {/* States */}
      {loading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="animate-spin text-green-700" size={36} />
        </div>
      )}

      {!loading && error && (
        <div className="bg-red-50 border border-red-100 rounded-2xl p-8 flex flex-col items-center gap-4">
          <AlertCircle className="text-red-500" size={32} />
          <p className="text-red-700 font-bold text-center">{error}</p>
          <button
            onClick={fetchZones}
            className="flex items-center gap-2 bg-red-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-red-700 transition-colors"
          >
            <RefreshCw size={16} /> Tentar Novamente
          </button>
        </div>
      )}

      {!loading && !error && zones.length === 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-16 flex flex-col items-center gap-4">
          <Truck className="text-gray-300" size={48} />
          <p className="text-gray-500 font-bold text-lg">Nenhuma zona de entrega cadastrada</p>
          <p className="text-gray-400 text-sm">Clique em "Nova Zona de Entrega" para começar.</p>
        </div>
      )}

      {!loading && !error && suppliers.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {suppliers.map((s) => (
            <div key={s.parceiro} className="bg-white rounded-2xl border border-gray-100 p-6 flex flex-col gap-4">
              {/* Card header */}
              <div className="flex items-center justify-between">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wide border ${PARCEIRO_COLORS[s.parceiro]}`}>
                  <Truck size={13} />
                  {PARCEIRO_LABELS[s.parceiro]}
                </span>
                <span className="text-xs text-gray-400 font-semibold">
                  {s.zones.length} zona{s.zones.length !== 1 ? 's' : ''}
                </span>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">Cidades</p>
                  <p className="text-2xl font-black text-gray-900">{s.cidades.length}</p>
                </div>
                <div className="bg-green-50 rounded-xl p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-green-600 mb-1">Ativas</p>
                  <p className="text-2xl font-black text-green-700">{s.activeZones}</p>
                </div>
              </div>

              {/* States */}
              {s.estados.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {s.estados.map((e) => (
                    <span key={e} className="bg-gray-100 text-gray-600 text-[10px] font-black px-2 py-0.5 rounded-lg">
                      {e}
                    </span>
                  ))}
                </div>
              )}

              {/* Zone list */}
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {s.zones.map((z) => (
                  <div key={z.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-2">
                      <MapPin size={13} className="text-gray-400 shrink-0" />
                      <span className="text-xs font-bold text-gray-800">
                        {z.cidade} – {z.estado}
                      </span>
                    </div>
                    {['active', 'ativo', 'ativa'].includes((z.status ?? '').toLowerCase()) ? (
                      <CheckCircle2 size={14} className="text-green-600 shrink-0" />
                    ) : (
                      <XCircle size={14} className="text-gray-300 shrink-0" />
                    )}
                  </div>
                ))}
              </div>

              {/* Tipos frete summary */}
              {s.zones.some((z) => z.tipos_frete?.length > 0) && (
                <div className="flex flex-wrap gap-1 pt-1 border-t border-gray-50">
                  {[...new Set(s.zones.flatMap((z) => z.tipos_frete ?? []))].map((t) => (
                    <span key={t} className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded-lg">
                      {TIPO_FRETE_LABELS[t as TipoFrete] ?? t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-h-[90vh] overflow-y-auto p-8 relative">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-5 right-5 p-2 text-gray-400 hover:text-gray-700 rounded-xl transition-colors"
            >
              <X size={20} />
            </button>

            <h2 className="text-xl font-black text-gray-900 mb-6">Nova Zona de Entrega</h2>

            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className={LABEL_CLASS}>Cidade</label>
                  <input
                    type="text"
                    value={formCidade}
                    onChange={(e) => setFormCidade(e.target.value)}
                    placeholder="Ex: São Paulo"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={LABEL_CLASS}>Estado</label>
                  <div className="relative">
                    <select
                      value={formEstado}
                      onChange={(e) => setFormEstado(e.target.value)}
                      className={MODAL_SELECT}
                    >
                      <option value="">Selecione</option>
                      {ESTADOS_BR.map((uf) => (
                        <option key={uf} value={uf}>{uf}</option>
                      ))}
                    </select>
                    <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Parceiro</label>
                <div className="relative">
                  <select
                    value={formParceiro}
                    onChange={(e) => setFormParceiro(e.target.value as Parceiro)}
                    className={MODAL_SELECT}
                  >
                    {ALL_PARCEIROS.map((p) => (
                      <option key={p} value={p}>{PARCEIRO_LABELS[p]}</option>
                    ))}
                  </select>
                  <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div className="space-y-2">
                <label className={LABEL_CLASS}>Tipos de Frete</label>
                <div className="flex flex-wrap gap-2">
                  {ALL_TIPOS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTipo(t)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        formTipos.includes(t)
                          ? 'bg-green-700 text-white border-green-700'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-green-400'
                      }`}
                    >
                      {TIPO_FRETE_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Status</label>
                <div className="relative">
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as StatusZone)}
                    className={MODAL_SELECT}
                  >
                    <option value="ativo">Ativo</option>
                    <option value="inativo">Inativo</option>
                    <option value="pendente">Pendente</option>
                  </select>
                  <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
              </div>

              {saveError && (
                <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3 flex items-center gap-2">
                  <AlertCircle size={16} className="text-red-500 shrink-0" />
                  <p className="text-red-700 text-sm font-medium">{saveError}</p>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowModal(false)}
                  className={`flex-1 ${MODAL_BTN_SECONDARY}`}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className={`flex-1 ${MODAL_BTN_PRIMARY}`}
                >
                  {saving && <Loader2 size={16} className="animate-spin" />}
                  {saving ? 'Salvando...' : 'Salvar Zona'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
