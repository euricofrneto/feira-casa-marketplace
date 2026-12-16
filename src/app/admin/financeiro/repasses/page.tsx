'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  DollarSign, Loader2, CheckCircle, Clock, AlertCircle,
  RefreshCw, X, Trash2, RotateCcw, Mail, ChevronRight,
  User, CreditCard, Package, Phone, MapPin, Truck, Store,
} from 'lucide-react';
import {
  fetchPendingPayoutsAction, authorizePayoutAction, cancelPayoutAction,
  fetchPayoutDetailAction, PayoutData, PayoutDetail,
} from '@/actions/financeiro_repasses';

function formatCurrency(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

function formatDate(iso: string | null | undefined) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatDateOnly(iso: string | null | undefined) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending:     { label: 'Pendente',    cls: 'bg-orange-50 text-orange-600' },
    scheduled:   { label: 'Agendado',   cls: 'bg-blue-50 text-blue-600' },
    transferred: { label: 'Transferido', cls: 'bg-green-50 text-green-700' },
    reversed:    { label: 'Estornado',  cls: 'bg-red-50 text-red-600' },
  };
  const s = map[status] ?? { label: status, cls: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${s.cls}`}>
      {s.label}
    </span>
  );
}

// ── Modal 2: Detalhe completo do pedido ──────────────────────────────────────
function OrderDetailModal({
  payoutId,
  onClose,
  onAuthorized,
  onDeleted,
}: {
  payoutId: string;
  onClose: () => void;
  onAuthorized: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  const [detail, setDetail] = useState<PayoutDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [authorizing, setAuthorizing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchPayoutDetailAction(payoutId).then(res => {
      if (res.success && res.data) setDetail(res.data);
      setLoading(false);
    });
  }, [payoutId]);

  const handleAuthorize = async () => {
    if (!confirm('Confirma a liberação deste repasse? O feirante receberá um e-mail com o comprovante.')) return;
    setAuthorizing(true);
    const res = await authorizePayoutAction(payoutId);
    setAuthorizing(false);
    if (res.success) { onAuthorized(payoutId); onClose(); }
    else alert(res.error ?? 'Erro ao autorizar.');
  };

  const handleDelete = async () => {
    const isTransferred = detail?.status === 'transferred';
    const msg = isTransferred
      ? 'Deseja registrar o ESTORNO deste repasse?'
      : 'Deseja EXCLUIR este repasse? Esta ação não pode ser desfeita.';
    if (!confirm(msg)) return;
    setDeleting(true);
    const res = await cancelPayoutAction(payoutId);
    setDeleting(false);
    if (res.success) { onDeleted(payoutId); onClose(); }
    else alert(res.error ?? 'Erro ao excluir.');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-white rounded-[28px] shadow-2xl w-[90vw] max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-7 pt-6 pb-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-[28px]">
          <div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Pedido</p>
            <h2 className="text-xl font-black text-gray-900">
              {detail ? `#${detail.order_number}` : 'Carregando...'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {detail && <StatusBadge status={detail.status} />}
            <button onClick={onClose} className="w-9 h-9 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
              <X size={18} className="text-gray-600" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-24 flex justify-center"><Loader2 size={28} className="animate-spin text-gray-300" /></div>
        ) : !detail ? (
          <div className="py-16 text-center text-gray-400">Não foi possível carregar os detalhes.</div>
        ) : (
          <div className="px-7 pb-7 pt-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Coluna Esquerda */}
              <div className="space-y-4">

                {/* Comprador */}
                <div className="bg-gray-50 rounded-2xl p-4">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    <User size={11} /> Cliente
                  </p>
                  <p className="font-black text-gray-900 text-sm">{detail.customer_name || '—'}</p>
                  {detail.customer_email && (
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                      <Mail size={11} /> {detail.customer_email}
                    </p>
                  )}
                  {detail.customer_phone && (
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                      <Phone size={11} /> {detail.customer_phone}
                    </p>
                  )}
                </div>

                {/* Feirante */}
                <div className="bg-green-50 rounded-2xl p-4">
                  <p className="text-[10px] font-black text-green-600 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    <Store size={11} /> Feirante
                  </p>
                  <p className="font-black text-gray-900 text-sm">
                    {(detail as any).producer_stall_name || detail.producer_name}
                  </p>
                  {(detail as any).producer_stall_name && (detail as any).producer_stall_name !== detail.producer_name && (
                    <p className="text-xs text-gray-500 mt-0.5">{detail.producer_name}</p>
                  )}
                  {detail.producer_email && (
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                      <Mail size={11} /> {detail.producer_email}
                    </p>
                  )}
                  {detail.pix_key && (
                    <p className="text-xs text-blue-600 flex items-center gap-1 mt-2 font-bold">
                      <CreditCard size={11} /> PIX: {detail.pix_key}
                    </p>
                  )}
                </div>

                {/* Entrega */}
                {(detail.delivery_method || detail.delivery_address || detail.pickup_location_name) && (
                  <div className="bg-gray-50 rounded-2xl p-4">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <Truck size={11} /> Entrega
                    </p>
                    {detail.delivery_method && (
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-500">Método</span>
                        <span className="font-bold text-gray-800 capitalize">{detail.delivery_method}</span>
                      </div>
                    )}
                    {detail.scheduled_date && (
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-500">Data agendada</span>
                        <span className="font-bold text-gray-800">
                          {formatDateOnly(detail.scheduled_date)}
                          {detail.scheduled_time_start && ` às ${detail.scheduled_time_start}${detail.scheduled_time_end ? ` – ${detail.scheduled_time_end}` : ''}`}
                        </span>
                      </div>
                    )}
                    {detail.delivery_address && (
                      <div className="mt-2 text-xs text-gray-600 flex gap-1.5">
                        <MapPin size={12} className="shrink-0 mt-0.5 text-gray-400" />
                        <span>{detail.delivery_address}</span>
                      </div>
                    )}
                    {detail.pickup_location_name && (
                      <div className="mt-2 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                        <p className="text-[10px] font-black text-amber-600 uppercase tracking-wider mb-1">
                          <MapPin size={10} className="inline mr-1" />
                          Endereço de Retirada
                        </p>
                        <p className="text-xs font-bold text-amber-800">{detail.pickup_location_name}</p>
                        {detail.pickup_address && <p className="text-xs text-amber-700">{detail.pickup_address}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* Valores */}
                <div className="bg-white border border-gray-100 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 flex justify-between border-b border-gray-50">
                    <span className="text-sm text-gray-500">Valor bruto</span>
                    <span className="text-sm font-bold text-gray-800">{formatCurrency(Number(detail.gross_amount))}</span>
                  </div>
                  <div className="px-4 py-3 flex justify-between border-b border-gray-50">
                    <span className="text-sm text-gray-500">Taxa da plataforma</span>
                    <span className="text-sm font-bold text-red-500">- {formatCurrency(Number(detail.platform_fee))}</span>
                  </div>
                  <div className="px-4 py-4 flex justify-between bg-green-50/60">
                    <span className="text-sm font-black text-gray-900">Repasse líquido</span>
                    <span className="text-lg font-black text-green-700">{formatCurrency(Number(detail.net_amount))}</span>
                  </div>
                </div>
              </div>

              {/* Coluna Direita — Itens */}
              <div className="space-y-4">
                {detail.order_items && detail.order_items.length > 0 && (
                  <div>
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                      <Package size={11} /> Itens do Pedido ({detail.order_items.length})
                    </p>
                    <div className="space-y-2">
                      {detail.order_items.map((item, i) => (
                        <div key={i} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3">
                          {(item as any).product_image_url && (
                            <img src={(item as any).product_image_url} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                          )}
                          <span className="text-sm text-gray-700 flex-1 truncate">{item.quantity}× {item.product_title}</span>
                          <span className="text-sm font-bold text-gray-900 shrink-0">{formatCurrency(Number(item.unit_price))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Datas */}
                <div className="text-xs text-gray-400 font-medium space-y-1 pt-2">
                  {detail.created_at && <p>Criado em: {formatDate(detail.created_at)}</p>}
                </div>

                {/* Aviso e-mail */}
                {detail.producer_email && (detail.status === 'pending' || detail.status === 'scheduled') && (
                  <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3 flex items-start gap-2 text-xs text-amber-700">
                    <Mail size={14} className="shrink-0 mt-0.5" />
                    <span>Ao autorizar, um relatório será enviado para <strong>{detail.producer_email}</strong>.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Ações */}
            <div className="flex gap-3 pt-5 mt-2 border-t border-gray-100">
              {(detail.status === 'pending' || detail.status === 'scheduled') && (
                <button
                  onClick={handleAuthorize}
                  disabled={authorizing}
                  className="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-green-700 hover:bg-green-800 disabled:opacity-50 text-white rounded-2xl text-sm font-black transition-all"
                >
                  {authorizing ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                  {authorizing ? 'Autorizando...' : 'Autorizar e Enviar'}
                </button>
              )}
              <button
                onClick={handleDelete}
                disabled={deleting}
                className={`flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-sm font-black transition-all disabled:opacity-50 ${
                  detail.status === 'transferred'
                    ? 'bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200'
                    : 'bg-red-50 hover:bg-red-100 text-red-600 border border-red-200'
                }`}
              >
                {deleting ? <Loader2 size={16} className="animate-spin" /> :
                  detail.status === 'transferred' ? <RotateCcw size={16} /> : <Trash2 size={16} />}
                {detail.status === 'transferred' ? 'Estornar' : 'Excluir'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Modal 1: Feirante + lista de pedidos pendentes ───────────────────────────
function ProducerModal({
  producer,
  onClose,
  onPayoutChange,
}: {
  producer: { producer_id: string; producer_name: string; producer_stall_name?: string; producer_email: string; payouts: PayoutData[] };
  onClose: () => void;
  onPayoutChange: (id: string) => void;
}) {
  const [selectedPayoutId, setSelectedPayoutId] = useState<string | null>(null);

  const totalGross = producer.payouts.reduce((s, p) => s + Number(p.gross_amount), 0);
  const totalNet   = producer.payouts.reduce((s, p) => s + Number(p.net_amount), 0);
  const totalFee   = producer.payouts.reduce((s, p) => s + Number(p.platform_fee), 0);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
        <div
          className="bg-white rounded-[28px] shadow-2xl w-[90vw] max-h-[90vh] overflow-y-auto"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-7 pt-6 pb-4 border-b border-gray-100 sticky top-0 bg-white z-10 rounded-t-[28px]">
            <div className="flex items-center gap-4">
              <div className="w-11 h-11 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0">
                <Store size={20} />
              </div>
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  {producer.producer_stall_name || producer.producer_name}
                </h2>
                {producer.producer_stall_name && producer.producer_stall_name !== producer.producer_name && (
                  <p className="text-sm text-gray-500 font-medium">{producer.producer_name}</p>
                )}
                {producer.producer_email && (
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <Mail size={11} /> {producer.producer_email}
                  </p>
                )}
              </div>
            </div>
            <button onClick={onClose} className="w-9 h-9 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
              <X size={18} className="text-gray-600" />
            </button>
          </div>

          <div className="px-7 py-5 space-y-5">
            {/* Totais */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-gray-50 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">Total Bruto</p>
                <p className="text-lg font-black text-gray-900">{formatCurrency(totalGross)}</p>
              </div>
              <div className="bg-red-50 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-red-400 uppercase tracking-wider mb-1">Taxas</p>
                <p className="text-lg font-black text-red-600">- {formatCurrency(totalFee)}</p>
              </div>
              <div className="bg-green-50 rounded-2xl px-4 py-3 text-center">
                <p className="text-[10px] font-black text-green-600 uppercase tracking-wider mb-1">A Repassar</p>
                <p className="text-lg font-black text-green-700">{formatCurrency(totalNet)}</p>
              </div>
            </div>

            {/* Lista de pedidos */}
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">
                {producer.payouts.length} pedido{producer.payouts.length !== 1 ? 's' : ''} pendente{producer.payouts.length !== 1 ? 's' : ''}
              </p>
              <div className="divide-y divide-gray-50 border border-gray-100 rounded-2xl overflow-hidden">
                {producer.payouts.map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPayoutId(p.id)}
                    className="w-full text-left px-5 py-4 hover:bg-gray-50 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <div>
                        <p className="text-sm font-black text-gray-900">Pedido #{(p as any).order_number || p.order_id?.substring(0, 8) || '—'}</p>
                        <p className="text-xs text-gray-400">{formatDate(p.created_at ?? null)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right hidden sm:block">
                        <p className="text-xs text-gray-400">Bruto: <span className="font-bold text-gray-700">{formatCurrency(Number(p.gross_amount))}</span></p>
                        <p className="text-xs text-red-400">Taxa: <span className="font-bold">- {formatCurrency(Number(p.platform_fee))}</span></p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-black text-green-700">{formatCurrency(Number(p.net_amount))}</p>
                        <StatusBadge status={p.status} />
                      </div>
                      <ChevronRight size={16} className="text-gray-300" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedPayoutId && (
        <OrderDetailModal
          payoutId={selectedPayoutId}
          onClose={() => setSelectedPayoutId(null)}
          onAuthorized={(id) => { onPayoutChange(id); setSelectedPayoutId(null); }}
          onDeleted={(id) => { onPayoutChange(id); setSelectedPayoutId(null); }}
        />
      )}
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function RepassesPage() {
  const [loading, setLoading] = useState(true);
  const [payouts, setPayouts] = useState<PayoutData[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedProducerId, setSelectedProducerId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    const res = await fetchPendingPayoutsAction();
    if (res.success && res.data) setPayouts(res.data);
    else setError(res.error || 'Erro ao buscar repasses.');
    setLoading(false);
  };

  useEffect(() => { loadData(); }, []);

  // Agrupa por producer_id
  const producers = useMemo(() => {
    const map = new Map<string, { producer_id: string; producer_name: string; producer_stall_name?: string; producer_email: string; payouts: PayoutData[] }>();
    for (const p of payouts) {
      if (!map.has(p.producer_id)) {
        map.set(p.producer_id, {
          producer_id: p.producer_id,
          producer_name: p.producer_name || 'Feirante Desconhecido',
          producer_stall_name: p.producer_stall_name,
          producer_email: p.producer_email || '',
          payouts: [],
        });
      }
      map.get(p.producer_id)!.payouts.push(p);
    }
    return Array.from(map.values());
  }, [payouts]);

  const totalPendente = payouts.reduce((s, p) => s + Number(p.net_amount), 0);
  const totalTaxas    = payouts.reduce((s, p) => s + Number(p.platform_fee), 0);

  const handlePayoutChange = (id: string) => {
    setPayouts(prev => prev.filter(p => p.id !== id));
  };

  const selectedProducer = producers.find(pr => pr.producer_id === selectedProducerId) ?? null;

  return (
    <div className="p-8 max-w-6xl mx-auto min-h-screen">
      {selectedProducer && (
        <ProducerModal
          producer={selectedProducer}
          onClose={() => setSelectedProducerId(null)}
          onPayoutChange={(id) => { handlePayoutChange(id); if (selectedProducer.payouts.length <= 1) setSelectedProducerId(null); }}
        />
      )}

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">Repasses a Feirantes</h1>
          <p className="text-gray-500 mt-2">Gerencie e autorize o envio de valores das vendas para os parceiros.</p>
        </div>
        <button
          onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-700 font-semibold transition-all shadow-sm"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Atualizar Lista
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 text-red-700 border border-red-200 rounded-2xl flex items-start gap-3">
          <AlertCircle size={20} className="shrink-0 mt-0.5" />
          <p className="font-medium text-sm">{error}</p>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-gray-500 font-bold text-sm">Total a Repassar (Pendente)</h3>
            <div className="p-2 bg-orange-50 text-orange-600 rounded-xl"><Clock size={20} /></div>
          </div>
          <span className="text-3xl font-black text-gray-900">{formatCurrency(totalPendente)}</span>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-gray-500 font-bold text-sm">Receita da Plataforma (Retida)</h3>
            <div className="p-2 bg-green-50 text-green-600 rounded-xl"><DollarSign size={20} /></div>
          </div>
          <span className="text-3xl font-black text-gray-900">{formatCurrency(totalTaxas)}</span>
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-gray-500 font-bold text-sm">Repasses Pendentes</h3>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl"><CheckCircle size={20} /></div>
          </div>
          <span className="text-3xl font-black text-gray-900">
            {payouts.length} <span className="text-base text-gray-400 font-semibold">operações</span>
          </span>
        </div>
      </div>

      {/* Tabela agrupada por feirante */}
      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
        {loading && payouts.length === 0 ? (
          <div className="py-24 flex justify-center"><Loader2 size={32} className="animate-spin text-gray-300" /></div>
        ) : producers.length === 0 ? (
          <div className="py-24 text-center">
            <div className="w-16 h-16 bg-gray-50 text-gray-300 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">Tudo em dia!</h3>
            <p className="text-gray-500 max-w-sm mx-auto mt-2">Não há repasses pendentes no momento.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider">Feirante / Loja</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-center">Pedidos</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">Total Bruto</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">Taxas</th>
                  <th className="px-6 py-4 text-xs font-black text-gray-500 uppercase tracking-wider text-right">A Repassar</th>
                  <th className="px-6 py-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {producers.map(pr => {
                  const gross = pr.payouts.reduce((s, p) => s + Number(p.gross_amount), 0);
                  const net   = pr.payouts.reduce((s, p) => s + Number(p.net_amount), 0);
                  const fee   = pr.payouts.reduce((s, p) => s + Number(p.platform_fee), 0);
                  return (
                    <tr
                      key={pr.producer_id}
                      onClick={() => setSelectedProducerId(pr.producer_id)}
                      className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0">
                            <Store size={16} />
                          </div>
                          <div>
                            <p className="font-bold text-gray-900">
                              {pr.producer_stall_name || pr.producer_name}
                            </p>
                            {pr.producer_stall_name && pr.producer_stall_name !== pr.producer_name && (
                              <p className="text-xs text-gray-500">{pr.producer_name}</p>
                            )}
                            {pr.producer_email && <p className="text-xs text-gray-400">{pr.producer_email}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-black bg-orange-50 text-orange-600">
                          {pr.payouts.length} pedido{pr.payouts.length !== 1 ? 's' : ''}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-gray-600">{formatCurrency(gross)}</td>
                      <td className="px-6 py-4 text-right font-medium text-red-500">- {formatCurrency(fee)}</td>
                      <td className="px-6 py-4 text-right font-black text-green-700">{formatCurrency(net)}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-gray-400">
                          Ver pedidos <ChevronRight size={14} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
