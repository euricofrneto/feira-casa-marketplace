'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, X, RefreshCw, Package, Clock, CheckCircle2,
  XCircle, Truck, ShoppingBag, User, MapPin, CreditCard,
  Mail, Eye, TrendingUp, AlertCircle, LayoutList, Kanban,
  ChevronDown, AlignJustify, Building2, Send, Phone,
} from 'lucide-react';
import { fetchAdminAllOrdersAction, updateLogisticsOrderStatusAction, resendOrderNotificationAction, fetchLogisticsOriginAddressAction, fetchFairAddressForOrderAction, fetchOrderProducerInfoAction, processPartialRefundAction, fetchCustomerPixInfoAction } from '@/actions/logistica';
import { adminAddSealAndSetReadyAction } from '@/actions/order_seals';

// ─── Types ────────────────────────────────────────────────────────────────────
type OrderItem = {
  product_title: string;
  product_image: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  producer_id: string | null;
  producer_name: string | null;
  producer_business_name: string | null;
  producer_city: string | null;
  producer_state: string | null;
  producer_address: string | null;
  producer_neighborhood: string | null;
};

type Order = {
  id: string;
  order_number: string;
  status: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  delivery_method: string | null;
  payment_method: string | null;
  total_amount: number;
  subtotal: number | null;
  delivery_fee: number | null;
  service_fee: number | null;
  discount_amount: number | null;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  delivery_address: Record<string, any> | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  tracking_url: string | null;
  mp_payment_id: string | null;
  items: OrderItem[];
};

// ─── Status config ─────────────────────────────────────────────────────────
const STATUSES = [
  { key: 'pendente',             label: 'Pendente',       color: 'bg-yellow-100 text-yellow-700',  dot: 'bg-yellow-400',  border: 'border-yellow-200', header: 'bg-yellow-50'  },
  { key: 'aguardando_pagamento', label: 'Aguard. Pgto',   color: 'bg-orange-100 text-orange-700',  dot: 'bg-orange-400',  border: 'border-orange-200', header: 'bg-orange-50'  },
  { key: 'pago',                 label: 'Pago',           color: 'bg-blue-100 text-blue-700',      dot: 'bg-blue-400',    border: 'border-blue-200',   header: 'bg-blue-50'    },
  { key: 'confirmado',           label: 'Separando',      color: 'bg-indigo-100 text-indigo-700',  dot: 'bg-indigo-400',  border: 'border-indigo-200', header: 'bg-indigo-50'  },
  { key: 'pronto',               label: 'Pronto p/ Coleta', color: 'bg-violet-100 text-violet-700', dot: 'bg-violet-500', border: 'border-violet-200', header: 'bg-violet-50'  },
  { key: 'coletado',             label: 'Coletado',       color: 'bg-purple-100 text-purple-700',  dot: 'bg-purple-400',  border: 'border-purple-200', header: 'bg-purple-50'  },
  { key: 'em_entrega',           label: 'Em Entrega',     color: 'bg-cyan-100 text-cyan-700',      dot: 'bg-cyan-400',    border: 'border-cyan-200',   header: 'bg-cyan-50'    },
  { key: 'na_portaria',          label: 'Na Portaria',    color: 'bg-teal-100 text-teal-700',      dot: 'bg-teal-400',    border: 'border-teal-200',   header: 'bg-teal-50'    },
  { key: 'entregue',             label: 'Entregue',       color: 'bg-green-100 text-green-700',    dot: 'bg-green-500',   border: 'border-green-200',  header: 'bg-green-50'   },
  { key: 'cancelado',            label: 'Cancelado',      color: 'bg-red-100 text-red-600',        dot: 'bg-red-400',     border: 'border-red-200',    header: 'bg-red-50'     },
  { key: 'reembolsado',          label: 'Reembolsado',    color: 'bg-gray-100 text-gray-600',      dot: 'bg-gray-400',    border: 'border-gray-200',   header: 'bg-gray-50'    },
];

const FUNNEL_ORDER = ['pendente', 'aguardando_pagamento', 'pago', 'confirmado', 'pronto', 'coletado', 'em_entrega', 'na_portaria', 'entregue', 'cancelado'];

function si(key: string) {
  return STATUSES.find(s => s.key === key) ?? { key, label: key, color: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400', border: 'border-gray-200', header: 'bg-gray-50' };
}

const money = (v: number | null | undefined) =>
  v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtShort(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
function deliveryLabel(m: string | null) {
  if (!m) return '—';
  const map: Record<string, string> = { entrega: 'Entrega', retirada: 'Retirada', pickup: 'Retirada', delivery: 'Entrega', motoboy: 'Motoboy' };
  return map[m.toLowerCase()] ?? m;
}
function paymentLabel(m: string | null) {
  if (!m) return '—';
  const map: Record<string, string> = { pix: 'PIX', credit_card: 'Cartão', boleto: 'Boleto', dinheiro: 'Dinheiro', online: 'Online' };
  return map[m.toLowerCase()] ?? m;
}

// ─── Order Detail Modal ───────────────────────────────────────────────────────
function OrderModal({ order, onClose, onStatusUpdate }: {
  order: Order;
  onClose: () => void;
  onStatusUpdate: (id: string, status: string) => void;
}) {
  const [selectedStatus, setSelectedStatus] = useState(order.status);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [originAddress, setOriginAddress] = useState<string | null>(null);
  const [fairAddress, setFairAddress] = useState<{ name: string; address: string; cep?: string | null } | null>(null);
  const [producerInfo, setProducerInfo] = useState<{ stall_name: string | null; seller_name: string | null; whatsapp: string | null } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  // Partial refund state
  const [showRefund, setShowRefund] = useState(false);
  const [refundItems, setRefundItems] = useState<Record<number, boolean>>({});
  const [refunding, setRefunding] = useState(false);
  const [refundMsg, setRefundMsg] = useState('');
  // Confirmation modal state
  const [refundConfirmOpen, setRefundConfirmOpen] = useState(false);
  const [pendingRefundTotal, setPendingRefundTotal] = useState(0);
  const [pendingRefundItems, setPendingRefundItems] = useState<{ title: string; price: number }[]>([]);
  const [customerPixInfo, setCustomerPixInfo] = useState<{ customer_name: string | null; email: string | null; phone: string | null; cpf_cnpj: string | null } | null>(null);
  const [fetchingPixInfo, setFetchingPixInfo] = useState(false);
  const [waLink, setWaLink] = useState<string | null>(null);
  // Lacre / despacho (admin override)
  const [lacreCode, setLacreCode] = useState('');
  const [lacreSubmitting, setLacreSubmitting] = useState(false);
  const [lacreMsg, setLacreMsg] = useState('');
  const info = si(order.status);

  useEffect(() => {
    fetchLogisticsOriginAddressAction().then(setOriginAddress).catch(() => {});
    fetchFairAddressForOrderAction(order.id).then(setFairAddress).catch(() => {});
    fetchOrderProducerInfoAction(order.id).then(setProducerInfo).catch(() => {});
  }, [order.id]);
  const addr = order.delivery_address;
  const producers = [...new Set(order.items.map(i => i.producer_name).filter(Boolean))];
  const firstItem = order.items.find(i => i.producer_address || i.producer_city);
  const feiranteAddress = firstItem
    ? [firstItem.producer_address, firstItem.producer_neighborhood, firstItem.producer_city, firstItem.producer_state].filter(Boolean).join(', ')
    : null;

  const toWa = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    const withCountry = digits.startsWith('55') ? digits : `55${digits}`;
    return `https://wa.me/${withCountry}`;
  };

  const copyNum = (num: string, key: string) => {
    navigator.clipboard.writeText(num.replace(/\D/g, '')).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(k => k === key ? null : k), 2000);
  };

  const handleLacreSubmit = async () => {
    if (!lacreCode.trim()) return;
    setLacreSubmitting(true);
    setLacreMsg('');
    try {
      const res = await adminAddSealAndSetReadyAction(order.id, lacreCode);
      if (res.success) {
        onStatusUpdate(order.id, 'pronto');
        setLacreMsg('Lacre registrado! Motoboy acionado.');
        setLacreCode('');
      } else {
        setLacreMsg(res.error ?? 'Erro ao registrar lacre.');
      }
    } catch { setLacreMsg('Erro ao registrar lacre.'); }
    finally { setLacreSubmitting(false); }
  };

  const handleSave = async () => {
    if (selectedStatus === order.status) return;
    setSaving(true);
    try {
      await updateLogisticsOrderStatusAction(order.id, selectedStatus);
      onStatusUpdate(order.id, selectedStatus);
      setSaveMsg('Status atualizado!');
      setTimeout(() => setSaveMsg(''), 2500);
    } catch { setSaveMsg('Erro ao salvar'); }
    setSaving(false);
  };

  const handleResend = async () => {
    setResending(true);
    setResendMsg('');
    try {
      const res = await resendOrderNotificationAction(order.id);
      setResendMsg(res.success ? 'Notificação reenviada!' : (res.error ?? 'Erro ao reenviar'));
    } catch { setResendMsg('Erro ao reenviar'); }
    setResending(false);
    setTimeout(() => setResendMsg(''), 6000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)' }}
      onClick={e => { if (e.target === e.currentTarget && !refundConfirmOpen) onClose(); }}
    >
      {/* Confirmation modal — rendered above the order modal */}
      {refundConfirmOpen && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.5)' }}
        >
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md mx-4 flex flex-col gap-4">
            <div>
              <h3 className="text-lg font-black text-gray-900">Confirmar Devolução Parcial</h3>
              <p className="text-xs text-gray-400 font-medium mt-0.5">Verifique os dados antes de processar o reembolso via Mercado Pago.</p>
            </div>

            {/* Customer PIX keys */}
            <div className="bg-rose-50 rounded-xl p-4 border border-rose-200">
              <p className="text-[10px] font-black text-rose-700 uppercase tracking-widest mb-3">Chaves PIX do Cliente</p>
              {fetchingPixInfo ? (
                <p className="text-xs text-gray-400 animate-pulse">Carregando...</p>
              ) : !customerPixInfo ? (
                <p className="text-xs text-gray-400 italic">Nenhum dado de contato encontrado.</p>
              ) : (
                <div className="space-y-2">
                  {customerPixInfo.customer_name && (
                    <p className="text-sm font-black text-gray-900">{customerPixInfo.customer_name}</p>
                  )}
                  {customerPixInfo.email && (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] text-gray-400 font-medium">E-mail (chave PIX)</p>
                        <p className="text-sm font-bold text-gray-800">{customerPixInfo.email}</p>
                      </div>
                      <button onClick={() => navigator.clipboard.writeText(customerPixInfo.email!)} className="text-[10px] px-2 py-1 bg-white border border-rose-200 text-rose-600 rounded-lg font-bold hover:bg-rose-100 transition-colors shrink-0">copiar</button>
                    </div>
                  )}
                  {customerPixInfo.phone && (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] text-gray-400 font-medium">Telefone (chave PIX)</p>
                        <p className="text-sm font-bold text-gray-800">{customerPixInfo.phone}</p>
                      </div>
                      <button onClick={() => navigator.clipboard.writeText(customerPixInfo.phone!.replace(/\D/g, ''))} className="text-[10px] px-2 py-1 bg-white border border-rose-200 text-rose-600 rounded-lg font-bold hover:bg-rose-100 transition-colors shrink-0">copiar</button>
                    </div>
                  )}
                  {customerPixInfo.cpf_cnpj && (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] text-gray-400 font-medium">CPF/CNPJ (chave PIX)</p>
                        <p className="text-sm font-bold text-gray-800">{customerPixInfo.cpf_cnpj}</p>
                      </div>
                      <button onClick={() => navigator.clipboard.writeText(customerPixInfo.cpf_cnpj!.replace(/\D/g, ''))} className="text-[10px] px-2 py-1 bg-white border border-rose-200 text-rose-600 rounded-lg font-bold hover:bg-rose-100 transition-colors shrink-0">copiar</button>
                    </div>
                  )}
                  {!customerPixInfo.email && !customerPixInfo.phone && !customerPixInfo.cpf_cnpj && (
                    <p className="text-xs text-gray-400 italic">Nenhuma chave PIX cadastrada.</p>
                  )}
                </div>
              )}
            </div>

            {/* Refunded items */}
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Itens a Devolver</p>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {pendingRefundItems.map((item, i) => (
                  <div key={i} className="flex justify-between items-center text-sm">
                    <span className="text-gray-700 font-medium truncate flex-1 mr-3">{item.title}</span>
                    <span className="font-bold text-gray-900 shrink-0">{money(item.price)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-black text-rose-700 text-sm pt-2 border-t border-rose-200 mt-2">
                <span>Total a Devolver</span>
                <span>{money(pendingRefundTotal)}</span>
              </div>
            </div>

            <p className="text-[11px] text-gray-400 bg-gray-50 rounded-xl px-3 py-2 border border-gray-100">
              Após confirmar, o Mercado Pago processará o estorno e uma notificação será enviada ao cliente via n8n informando os itens devolvidos.
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => { setRefundConfirmOpen(false); }}
                disabled={refunding}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-gray-500 font-bold text-sm hover:bg-gray-50 disabled:opacity-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={async () => {
                  setRefunding(true);
                  const res = await processPartialRefundAction(order.id, pendingRefundTotal, pendingRefundItems);
                  setRefunding(false);
                  if (!res.success) {
                    setRefundConfirmOpen(false);
                    setRefundMsg(res.error ?? 'Erro ao processar devolução.');
                    return;
                  }
                  // Gera link WhatsApp com mensagem pré-preenchida
                  const rawPhone = customerPixInfo?.phone?.replace(/\D/g, '') ?? '';
                  if (rawPhone) {
                    const waPhone = rawPhone.startsWith('55') ? rawPhone.slice(2) : rawPhone;
                    const name = customerPixInfo?.customer_name ?? 'Cliente';
                    const num = order.order_number || order.id.slice(0, 8).toUpperCase();
                    const itens = pendingRefundItems.map(i => `• ${i.title} — ${money(i.price)}`).join('\n');
                    const total = money(pendingRefundTotal);
                    const msg = `Olá, ${name}! 😊\n\nSentimos muito informar que os itens abaixo do seu pedido *#${num}* não estavam disponíveis no estoque do feirante:\n\n${itens}\n\nO valor de *${total}* será devolvido integralmente via PIX. Pedimos desculpas pelo transtorno. 🙏`;
                    setWaLink(`https://wa.me/55${waPhone}?text=${encodeURIComponent(msg)}`);
                  } else {
                    setRefundConfirmOpen(false);
                    setRefundMsg(`Devolução de ${money(pendingRefundTotal)} processada!`);
                    setShowRefund(false);
                    setRefundItems({});
                  }
                }}
                disabled={refunding}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {refunding ? <><span className="animate-spin">⟳</span> Processando…</> : 'Confirmar e Processar'}
              </button>
            </div>

            {/* After refund: WhatsApp link to notify customer */}
            {waLink && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex flex-col gap-3">
                <div>
                  <p className="text-xs font-black text-green-700 uppercase tracking-widest mb-1">Devolução Processada!</p>
                  <p className="text-xs text-gray-500">Clique abaixo para abrir o WhatsApp e enviar a mensagem de aviso ao cliente.</p>
                </div>
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 rounded-xl bg-green-600 text-white font-bold text-sm hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Phone size={14} /> Enviar WhatsApp ao Cliente
                </a>
                <button
                  onClick={() => { setWaLink(null); setRefundConfirmOpen(false); setShowRefund(false); setRefundItems({}); setRefundMsg(`Devolução de ${money(pendingRefundTotal)} processada!`); }}
                  className="w-full py-2 rounded-xl border border-gray-200 text-gray-500 font-bold text-sm hover:bg-gray-50 transition-colors"
                >
                  Fechar sem enviar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden" style={{ width: '90vw', height: '90vh' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Pedido</p>
              <h2 className="text-xl font-black text-gray-900">#{order.order_number || order.id.slice(0, 8).toUpperCase()}</h2>
            </div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black ${info.color}`}>
              <span className={`w-2 h-2 rounded-full ${info.dot}`} />{info.label}
            </span>
          </div>
          <button onClick={onClose} className="ml-4 shrink-0 w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-400 hover:text-red-500 hover:border-red-200 transition-colors shadow-sm">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Left */}
            <div className="xl:col-span-1 flex flex-col gap-5">
              <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100">
                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2"><User size={13} /> Cliente</h3>
                <p className="font-black text-gray-900">{order.customer_name || order.customer_email || '—'}</p>
                {order.customer_email && (
                  <a href={`mailto:${order.customer_email}`} className="flex items-center gap-1.5 text-sm text-green-700 font-medium mt-1 hover:underline">
                    <Mail size={13} />{order.customer_email}
                  </a>
                )}
                {order.customer_phone && (
                  <div className="flex items-center gap-2 mt-0.5">
                    <a href={toWa(order.customer_phone)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-green-600 font-medium hover:underline">
                      <Phone size={13} />{order.customer_phone}
                    </a>
                    <button onClick={() => copyNum(order.customer_phone!, 'cliente')} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 hover:bg-green-100 hover:text-green-700 font-bold transition-colors">
                      {copied === 'cliente' ? '✓' : 'copiar'}
                    </button>
                  </div>
                )}
              </div>

              {(producerInfo?.stall_name || producerInfo?.seller_name || producerInfo?.whatsapp) && (
                <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100">
                  <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2"><ShoppingBag size={13} /> Feirante</h3>
                  {producerInfo.stall_name && (
                    <p className="font-black text-gray-900 text-sm">{producerInfo.stall_name}</p>
                  )}
                  {producerInfo.seller_name && (
                    <p className="text-sm text-gray-600 font-medium mt-0.5">{producerInfo.seller_name}</p>
                  )}
                  {producerInfo.whatsapp && (
                    <div className="flex items-center gap-2 mt-1.5">
                      <a href={toWa(producerInfo.whatsapp)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-green-600 font-medium hover:underline">
                        <Phone size={13} />{producerInfo.whatsapp}
                      </a>
                      <button onClick={() => copyNum(producerInfo!.whatsapp!, 'feirante')} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 hover:bg-green-100 hover:text-green-700 font-bold transition-colors">
                        {copied === 'feirante' ? '✓' : 'copiar'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100">
                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Truck size={13} /> Entrega</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400 font-medium">Método</span><span className="font-bold text-gray-900">{deliveryLabel(order.delivery_method)}</span></div>
                  {order.scheduled_date && (
                    <div className="flex justify-between">
                      <span className="text-gray-400 font-medium">Data agendada</span>
                      <span className="font-bold text-gray-900">
                        {new Date(order.scheduled_date + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                        {order.scheduled_time && <span className="text-gray-500 font-medium"> às {order.scheduled_time}</span>}
                      </span>
                    </div>
                  )}
                  {addr && (
                    <div className="mt-3 pt-3 border-t border-gray-100">
                      <p className="text-gray-400 font-medium mb-1 flex items-center gap-1"><MapPin size={12} /> Endereço</p>
                      <p className="font-bold text-gray-900 leading-relaxed">{[addr.rua || addr.street, addr.numero || addr.number, addr.complemento || addr.complement].filter(Boolean).join(', ')}</p>
                      <p className="text-gray-400 text-xs mt-0.5">{[addr.bairro || addr.neighborhood, addr.cidade || addr.city, addr.estado || addr.state].filter(Boolean).join(' · ')}{(addr.cep || addr.zip) && ` · CEP ${addr.cep || addr.zip}`}</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-amber-50 rounded-2xl p-5 border border-amber-200">
                <h3 className="text-xs font-black text-amber-700 uppercase tracking-widest mb-3 flex items-center gap-2"><MapPin size={13} /> Endereço de Retirada do Pedido</h3>
                {fairAddress ? (
                  <div>
                    <p className="text-xs font-black text-green-700 mb-1">{fairAddress.name}</p>
                    <p className="text-sm font-bold text-gray-900 leading-relaxed">{fairAddress.address}</p>
                    {fairAddress.cep && <p className="text-xs text-gray-400 mt-0.5">CEP {fairAddress.cep}</p>}
                  </div>
                ) : feiranteAddress ? (
                  <div>
                    {firstItem?.producer_name && <p className="text-xs font-black text-green-700 mb-1">{firstItem.producer_name}</p>}
                    <p className="text-sm font-bold text-gray-900 leading-relaxed">{feiranteAddress}</p>
                  </div>
                ) : originAddress ? (
                  <p className="text-sm font-bold text-gray-900 leading-relaxed">{originAddress}</p>
                ) : (
                  <p className="text-xs text-gray-400 font-medium italic">Endereço da feira não cadastrado para este dia.</p>
                )}
              </div>

              <div className="bg-gray-50 rounded-2xl p-5 border border-gray-100">
                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2"><CreditCard size={13} /> Pagamento</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-400 font-medium">Método</span><span className="font-bold text-gray-900">{paymentLabel(order.payment_method)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400 font-medium">Pago em</span><span className="font-bold text-gray-900">{fmtDate(order.paid_at)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400 font-medium">Criado em</span><span className="font-bold text-gray-900">{fmtDate(order.created_at)}</span></div>
                </div>
              </div>

              {/* Lacre — override de suporte para pedidos em separação */}
              {order.status === 'confirmado' && (
                <div className="bg-violet-50 rounded-2xl p-5 border-2 border-violet-200">
                  <h3 className="text-xs font-black text-violet-800 uppercase tracking-widest mb-1 flex items-center gap-2">
                    🔒 Registrar Lacre + Acionar Motoboy
                  </h3>
                  <p className="text-xs text-violet-500 font-medium mb-3">
                    Use quando o feirante não enviar o código. Registra o lacre, marca como <strong>Pronto</strong> e despacha automaticamente.
                  </p>
                  <input
                    type="text"
                    value={lacreCode}
                    onChange={e => setLacreCode(e.target.value.toUpperCase())}
                    placeholder="Ex: 94102-GO"
                    className="w-full border border-violet-200 rounded-xl px-3 py-2.5 text-sm font-bold text-gray-900 bg-white outline-none focus:border-violet-500 mb-3 uppercase tracking-widest"
                    onKeyDown={e => e.key === 'Enter' && handleLacreSubmit()}
                  />
                  <button
                    onClick={handleLacreSubmit}
                    disabled={lacreSubmitting || !lacreCode.trim()}
                    className="w-full bg-violet-600 text-white py-2.5 rounded-xl font-bold text-sm hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {lacreSubmitting ? 'Registrando…' : 'Registrar Lacre e Acionar Motoboy'}
                  </button>
                  {lacreMsg && <p className={`text-center text-xs font-bold mt-2 ${lacreMsg.includes('Erro') ? 'text-red-600' : 'text-violet-700'}`}>{lacreMsg}</p>}
                </div>
              )}

              <div className="bg-white rounded-2xl p-5 border-2 border-green-700/20">
                <h3 className="text-xs font-black text-gray-900 uppercase tracking-widest mb-4 flex items-center gap-2"><RefreshCw size={13} /> Atualizar Status</h3>
                <select value={selectedStatus} onChange={e => setSelectedStatus(e.target.value)} className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-bold text-gray-900 bg-gray-50 outline-none focus:border-green-700 mb-3">
                  {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
                <button onClick={handleSave} disabled={saving || selectedStatus === order.status} className="w-full bg-green-700 text-white py-2.5 rounded-xl font-bold text-sm hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                  {saving ? 'Salvando…' : 'Salvar Status'}
                </button>
                {saveMsg && <p className="text-center text-xs font-bold text-green-700 mt-2">{saveMsg}</p>}
              </div>

              <div className="bg-white rounded-2xl p-5 border border-gray-100">
                <h3 className="text-xs font-black text-gray-900 uppercase tracking-widest mb-4 flex items-center gap-2"><Send size={13} /> Reenviar para Entrega</h3>
                <p className="text-xs text-gray-400 font-medium mb-3">Reenvia o pedido para a empresa de entrega via webhook configurado em Logística &gt; Integrações.</p>
                <button
                  onClick={handleResend}
                  disabled={resending}
                  className="w-full bg-gray-900 text-white py-2.5 rounded-xl font-bold text-sm hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  <Send size={14} className={resending ? 'animate-pulse' : ''} />
                  {resending ? 'Enviando…' : 'Reenviar para Empresa de Entrega'}
                </button>
                {resendMsg && (
                  <div className={`mt-3 px-3 py-2 rounded-xl text-center text-xs font-bold ${resendMsg.toLowerCase().includes('erro') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>{resendMsg}</div>
                )}
              </div>
              {/* Devolução Parcial — visível para pedidos PIX */}
              {(order.mp_payment_id || order.payment_method?.toLowerCase().includes('pix') || order.payment_method?.toLowerCase().includes('mercadopago')) && (
                <div className="bg-white rounded-2xl p-5 border border-rose-200">
                  <h3 className="text-xs font-black text-rose-700 uppercase tracking-widest mb-1 flex items-center gap-2">
                    <CreditCard size={13} /> Devolução Parcial (PIX)
                  </h3>
                  <p className="text-[11px] text-gray-400 font-medium mb-3">Selecione os itens indisponíveis para calcular o valor a devolver via Mercado Pago.</p>
                  {!order.mp_payment_id && (
                    <div className="mb-3 px-3 py-2 bg-yellow-50 border border-yellow-200 rounded-xl text-xs text-yellow-700 font-medium">
                      ID de pagamento MP não registrado neste pedido. O estorno automático não estará disponível.
                    </div>
                  )}
                  {!showRefund ? (
                    <button
                      onClick={() => { setShowRefund(true); setRefundItems({}); setRefundMsg(''); }}
                      className="w-full bg-rose-50 text-rose-700 border border-rose-200 py-2 rounded-xl font-bold text-sm hover:bg-rose-100 transition-colors"
                    >
                      Iniciar Devolução Parcial
                    </button>
                  ) : (
                    <div>
                      <div className="space-y-2 mb-3 max-h-48 overflow-y-auto pr-1">
                        {order.items.map((item, idx) => (
                          <label key={idx} className="flex items-center gap-3 p-2 rounded-xl hover:bg-rose-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!refundItems[idx]}
                              onChange={e => setRefundItems(prev => ({ ...prev, [idx]: e.target.checked }))}
                              className="w-4 h-4 accent-rose-600 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-gray-900 truncate">{item.product_title}</p>
                              <p className="text-[11px] text-gray-400">{item.quantity}× {money(item.unit_price)}</p>
                            </div>
                            <p className="text-xs font-black text-gray-700 shrink-0">{money(item.total_price)}</p>
                          </label>
                        ))}
                      </div>
                      {(() => {
                        const total = order.items.reduce((sum, item, idx) => refundItems[idx] ? sum + item.total_price : sum, 0);
                        return (
                          <div>
                            <div className="flex justify-between items-center mb-3 px-2 py-2 bg-rose-50 rounded-xl border border-rose-200">
                              <span className="text-xs font-bold text-rose-700">Total a devolver</span>
                              <span className="text-sm font-black text-rose-700">{money(total)}</span>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setShowRefund(false); setRefundMsg(''); }}
                                className="flex-1 py-2 rounded-xl border border-gray-200 text-gray-500 font-bold text-sm hover:bg-gray-50 transition-colors"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={async () => {
                                  if (total <= 0) return;
                                  const items = order.items
                                    .filter((_, idx) => refundItems[idx])
                                    .map(i => ({ title: i.product_title, price: i.total_price }));
                                  setPendingRefundTotal(total);
                                  setPendingRefundItems(items);
                                  setRefundConfirmOpen(true);
                                  setFetchingPixInfo(true);
                                  const pixInfo = await fetchCustomerPixInfoAction(order.id);
                                  setCustomerPixInfo(pixInfo);
                                  setFetchingPixInfo(false);
                                }}
                                disabled={total <= 0}
                                className="flex-1 py-2 rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-700 disabled:opacity-50 transition-colors"
                              >
                                Confirmar Devolução
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                      {refundMsg && (
                        <div className={`mt-2 px-3 py-2 rounded-xl text-center text-xs font-bold ${refundMsg.toLowerCase().includes('erro') || refundMsg.toLowerCase().includes('falha') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'}`}>{refundMsg}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right */}
            <div className="xl:col-span-2 flex flex-col gap-5">
              {producers.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {producers.map((n, i) => (
                    <span key={i} className="inline-flex items-center gap-1.5 bg-green-50 text-green-700 border border-green-200 text-xs font-black px-3 py-1.5 rounded-full">
                      <ShoppingBag size={11} />{n}
                    </span>
                  ))}
                </div>
              )}
              <div className="bg-gray-50 rounded-2xl border border-gray-100 overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2"><Package size={13} /> Itens ({order.items.length})</h3>
                </div>
                {order.items.length === 0
                  ? <p className="text-center text-sm text-gray-400 py-8 font-medium">Nenhum item registrado.</p>
                  : (
                    <div className="divide-y divide-gray-100">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-4 px-5 py-4">
                          {item.product_image
                            ? <img src={item.product_image} alt={item.product_title} className="w-12 h-12 rounded-xl object-cover border border-gray-100 shrink-0" />
                            : <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center shrink-0 text-xl">🥬</div>
                          }
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-gray-900 text-sm truncate">{item.product_title}</p>
                            {item.producer_name && <p className="text-xs text-gray-400 font-medium">por {item.producer_name}</p>}
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-xs text-gray-400 font-medium">{item.quantity}× {money(item.unit_price)}</p>
                            <p className="font-black text-gray-900 text-sm">{money(item.total_price)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                }
              </div>
              <div className="bg-white rounded-2xl border border-gray-100 p-5">
                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2"><TrendingUp size={13} /> Resumo Financeiro</h3>
                <div className="space-y-2 text-sm">
                  {([['Subtotal', money(order.subtotal)], ['Frete', money(order.delivery_fee)], ['Taxa de serviço', money(order.service_fee)], ['Desconto', order.discount_amount ? `- ${money(order.discount_amount)}` : '—']] as [string, string][]).map(([l, v]) => (
                    <div key={l} className="flex justify-between"><span className="text-gray-400 font-medium">{l}</span><span className="font-bold text-gray-900">{v}</span></div>
                  ))}
                  <div className="flex justify-between pt-3 border-t border-gray-100 mt-2">
                    <span className="font-black text-gray-900">Total</span>
                    <span className="font-black text-green-700 text-lg">{money(order.total_amount)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Draggable Order Card (shared by Kanban + Accordion) ─────────────────────
function DraggableCard({
  order,
  onClick,
  onDragStart,
}: {
  order: Order;
  onClick: () => void;
  onDragStart: (e: React.DragEvent, order: Order) => void;
}) {
  const producers = [...new Set(order.items.map(i => i.producer_name).filter(Boolean))];
  // Business names: prefer producer_business_name, fallback to producer_name
  const businesses = [...new Set(order.items.map(i => i.producer_business_name || i.producer_name).filter(Boolean))];
  const city = order.delivery_address?.cidade || order.delivery_address?.city || null;

  return (
    <div
      draggable
      onDragStart={e => onDragStart(e, order)}
      onClick={onClick}
      className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm hover:shadow-md hover:border-green-200 cursor-grab active:cursor-grabbing transition-all group select-none"
    >
      {/* Header: order number + date + eye */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <p className="font-black text-gray-900 text-sm">#{order.order_number || order.id.slice(0, 8).toUpperCase()}</p>
          <p className="text-[11px] text-gray-400 font-medium">{fmtShort(order.created_at)}</p>
        </div>
        <Eye size={14} className="text-gray-300 group-hover:text-green-700 transition-colors shrink-0 mt-0.5" />
      </div>

      {/* Customer + city */}
      {(order.customer_name || city) && (
        <div className="mb-2 space-y-0.5">
          {order.customer_name && <p className="text-xs font-bold text-gray-700 truncate">{order.customer_name}</p>}
          {city && (
            <div className="flex items-center gap-1">
              <MapPin size={10} className="text-gray-400 shrink-0" />
              <span className="text-[11px] text-gray-400 font-medium truncate">{city}</span>
            </div>
          )}
        </div>
      )}

      {/* Company (business name) */}
      {businesses.length > 0 && (
        <div className="flex items-center gap-1 mb-2">
          <Building2 size={10} className="text-gray-400 shrink-0" />
          <span className="text-[11px] text-gray-500 font-bold truncate">
            {businesses.slice(0, 2).join(' · ')}
            {businesses.length > 2 && <span className="text-gray-400"> +{businesses.length - 2}</span>}
          </span>
        </div>
      )}

      {/* Producer stall tags */}
      {producers.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {producers.slice(0, 2).map((p, i) => (
            <span key={i} className="text-[10px] font-bold bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full truncate max-w-[90px]">{p}</span>
          ))}
          {producers.length > 2 && <span className="text-[10px] text-gray-400 font-bold">+{producers.length - 2}</span>}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-gray-50">
        <span className="text-[11px] text-gray-400 font-medium">{order.items.length} {order.items.length === 1 ? 'item' : 'itens'}</span>
        <span className="font-black text-gray-900 text-sm">{money(order.total_amount)}</span>
      </div>
    </div>
  );
}

// ─── Kanban View ──────────────────────────────────────────────────────────────
function KanbanView({
  columns,
  onCardClick,
  onMove,
}: {
  columns: Array<ReturnType<typeof si> & { orders: Order[] }>;
  onCardClick: (o: Order) => void;
  onMove: (orderId: string, newStatus: string) => void;
}) {
  const dragOrderRef = useRef<Order | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);

  const handleDragStart = (_e: React.DragEvent, order: Order) => {
    dragOrderRef.current = order;
  };

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setOverCol(colKey);
  };

  const handleDrop = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setOverCol(null);
    const order = dragOrderRef.current;
    if (!order || order.status === colKey) return;
    onMove(order.id, colKey);
    dragOrderRef.current = null;
  };

  const handleDragLeave = () => setOverCol(null);

  return (
    /* Horizontal scroll + fixed height so the scrollbar always appears */
    <div
      className="flex gap-4 overflow-x-auto overflow-y-hidden pb-3"
      style={{ height: 'calc(100vh - 380px)', minHeight: 420 }}
    >
      {columns.map(col => (
        <div
          key={col.key}
          onDragOver={e => handleDragOver(e, col.key)}
          onDrop={e => handleDrop(e, col.key)}
          onDragLeave={handleDragLeave}
          className={`flex-shrink-0 w-72 flex flex-col rounded-2xl border overflow-hidden transition-colors ${
            overCol === col.key ? 'border-green-400 bg-green-50' : 'border-gray-100 bg-gray-50'
          }`}
          style={{ minWidth: 272 }}
        >
          {/* Column header */}
          <div className={`px-4 py-3 flex items-center justify-between border-b border-gray-100 shrink-0 ${col.header}`}>
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
              <span className="text-sm font-black text-gray-900">{col.label}</span>
            </div>
            <span className={`text-xs font-black px-2 py-0.5 rounded-full ${col.color}`}>{col.orders.length}</span>
          </div>
          {/* Cards — vertical scroll per column */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {col.orders.length === 0 ? (
              <div className={`flex flex-col items-center justify-center py-10 gap-2 rounded-xl border-2 border-dashed transition-colors ${overCol === col.key ? 'border-green-300 text-green-400' : 'border-gray-200 text-gray-300'}`}>
                <ShoppingBag size={24} />
                <p className="text-xs font-medium text-gray-400">Nenhum pedido</p>
              </div>
            ) : (
              col.orders.map(o => (
                <DraggableCard key={o.id} order={o} onClick={() => onCardClick(o)} onDragStart={handleDragStart} />
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Accordion View ───────────────────────────────────────────────────────────
function AccordionView({
  columns,
  onCardClick,
  onMove,
}: {
  columns: Array<ReturnType<typeof si> & { orders: Order[] }>;
  onCardClick: (o: Order) => void;
  onMove: (orderId: string, newStatus: string) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => {
    // Auto-open statuses that have orders
    const s = new Set<string>();
    columns.forEach(c => { if (c.orders.length > 0) s.add(c.key); });
    return s;
  });
  const dragOrderRef = useRef<Order | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);

  const toggle = (key: string) =>
    setOpen(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  const handleDragStart = (_e: React.DragEvent, order: Order) => {
    dragOrderRef.current = order;
  };

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setOverCol(colKey);
    // Auto-open section when dragging over it
    setOpen(prev => { const n = new Set(prev); n.add(colKey); return n; });
  };

  const handleDrop = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setOverCol(null);
    const order = dragOrderRef.current;
    if (!order || order.status === colKey) return;
    onMove(order.id, colKey);
    dragOrderRef.current = null;
  };

  const handleDragLeave = () => setOverCol(null);

  return (
    <div className="space-y-2">
      {columns.map(col => {
        const isOpen = open.has(col.key);
        const isOver = overCol === col.key;
        return (
          <div
            key={col.key}
            onDragOver={e => handleDragOver(e, col.key)}
            onDrop={e => handleDrop(e, col.key)}
            onDragLeave={handleDragLeave}
            className={`rounded-2xl border overflow-hidden transition-all ${isOver ? 'border-green-400 shadow-md shadow-green-100' : 'border-gray-100'}`}
          >
            {/* Accordion Header */}
            <button
              onClick={() => toggle(col.key)}
              className={`w-full flex items-center gap-4 px-5 py-4 transition-colors ${isOpen ? col.header : 'bg-white hover:bg-gray-50'}`}
            >
              <span className={`w-3 h-3 rounded-full shrink-0 ${col.dot}`} />
              <span className="font-black text-gray-900 flex-1 text-left text-sm">{col.label}</span>
              <span className={`text-xs font-black px-2.5 py-0.5 rounded-full ${col.color}`}>{col.orders.length}</span>
              <ChevronDown size={16} className={`text-gray-400 transition-transform shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Accordion Body */}
            {isOpen && (
              <div className={`border-t border-gray-100 p-4 ${isOver ? 'bg-green-50/60' : 'bg-gray-50/60'}`}>
                {col.orders.length === 0 ? (
                  <div className={`flex flex-col items-center py-8 gap-2 rounded-xl border-2 border-dashed ${isOver ? 'border-green-300 text-green-400' : 'border-gray-200 text-gray-300'}`}>
                    <ShoppingBag size={22} />
                    <p className="text-xs font-medium text-gray-400">Arraste um pedido aqui</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {col.orders.map(o => (
                      <DraggableCard key={o.id} order={o} onClick={() => onCardClick(o)} onDragStart={handleDragStart} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
type ViewMode = 'table' | 'kanban' | 'accordion';

export default function AdminPedidosPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [selected, setSelected] = useState<Order | null>(null);
  const [view, setView] = useState<ViewMode>('kanban');

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setOrders(await fetchAdminAllOrdersAction() as Order[]); setLastUpdated(new Date()); }
    catch (e: any) { setError(e.message ?? 'Erro ao carregar'); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Polling a cada 30s para capturar confirmações de pagamento automáticas
  useEffect(() => {
    const interval = setInterval(() => { load(); }, 30_000);
    return () => clearInterval(interval);
  }, [load]);

  const handleStatusUpdate = (id: string, status: string) => {
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o));
    setSelected(prev => prev?.id === id ? { ...prev, status } : prev);
  };

  // Optimistic move from drag-and-drop
  const handleMove = useCallback(async (orderId: string, newStatus: string) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    try {
      await updateLogisticsOrderStatusAction(orderId, newStatus);
    } catch {
      // Revert on error by reloading
      load();
    }
  }, [load]);

  const funnelCounts = FUNNEL_ORDER.map(k => ({ ...si(k), count: orders.filter(o => o.status === k).length }));

  const filtered = orders.filter(o => {
    const matchStatus = statusFilter === 'todos' || o.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q
      || (o.order_number ?? '').toLowerCase().includes(q)
      || (o.customer_name ?? '').toLowerCase().includes(q)
      || (o.customer_email ?? '').toLowerCase().includes(q)
      || o.id.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const viewColumns = FUNNEL_ORDER.map(k => ({
    ...si(k),
    orders: filtered.filter(o => o.status === k),
  }));

  const ViewBtn = ({ v, icon, label }: { v: ViewMode; icon: React.ReactNode; label: string }) => (
    <button
      onClick={() => setView(v)}
      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold transition-all ${view === v ? 'bg-white shadow-sm text-gray-900' : 'text-gray-400 hover:text-gray-700'}`}
    >
      {icon} {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-6 min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">Painel de Pedidos</h1>
          <p className="text-gray-400 font-medium mt-1">Acompanhe e gerencie todos os pedidos da plataforma</p>
        </div>
        <div className="flex items-center gap-3">
          {/* View toggle */}
          <div className="flex items-center bg-gray-100 rounded-xl p-1 gap-1">
            <ViewBtn v="table"    icon={<LayoutList size={16} />}    label="Tabela" />
            <ViewBtn v="kanban"   icon={<Kanban size={16} />}        label="Kanban" />
            <ViewBtn v="accordion" icon={<AlignJustify size={16} />} label="Acordeão" />
          </div>
          <div className="flex items-center gap-2">
            {lastUpdated && !loading && (
              <span className="text-xs text-gray-400 font-medium hidden sm:block">
                Atualizado {lastUpdated.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
            <button onClick={load} disabled={loading} className="flex items-center gap-2 bg-white border border-gray-200 text-gray-500 px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-50">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Atualizar
            </button>
          </div>
        </div>
      </div>

      {/* Funnel KPIs */}
      <div>
        <p className="text-xs font-black text-gray-400 uppercase tracking-widest mb-3">Funil de Pedidos</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {funnelCounts.map(f => (
            <button
              key={f.key}
              onClick={() => setStatusFilter(statusFilter === f.key ? 'todos' : f.key)}
              className={`p-3 rounded-2xl border text-left transition-all ${statusFilter === f.key ? 'border-green-700 bg-green-700 text-white shadow-md' : 'border-gray-100 bg-white hover:border-green-200 hover:shadow-sm'}`}
            >
              <p className={`text-2xl font-black ${statusFilter === f.key ? 'text-white' : f.key === 'cancelado' ? 'text-red-500' : 'text-gray-900'}`}>{f.count}</p>
              <p className={`text-xs font-bold mt-0.5 truncate ${statusFilter === f.key ? 'text-white/80' : 'text-gray-400'}`}>{f.label}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="text" placeholder="Buscar por nº pedido, cliente ou e-mail…" value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 bg-white outline-none focus:border-green-700 placeholder:text-gray-300" />
          {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-600"><X size={14} /></button>}
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-bold text-gray-500 bg-white outline-none focus:border-green-700 sm:w-52">
          <option value="todos">Todos os status</option>
          {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-2xl px-5 py-4">
          <AlertCircle size={18} /><span className="font-bold text-sm">{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-32 gap-3 text-gray-400">
          <RefreshCw size={20} className="animate-spin" /><span className="font-bold">Carregando pedidos…</span>
        </div>
      ) : (
        <>
          {/* ── TABLE VIEW ─────────────────────────────────────────────── */}
          {view === 'table' && (
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              {filtered.length === 0 ? (
                <div className="text-center py-24">
                  <ShoppingBag size={40} className="mx-auto mb-4 text-gray-200" />
                  <p className="font-black text-gray-700">Nenhum pedido encontrado</p>
                  <p className="text-sm text-gray-400 mt-1 font-medium">{search || statusFilter !== 'todos' ? 'Ajuste os filtros.' : 'Ainda não há pedidos.'}</p>
                </div>
              ) : (
                <>
                  <div className="hidden md:grid grid-cols-[1fr_1.5fr_1fr_1fr_1fr_60px] gap-4 px-6 py-3 bg-gray-50 border-b border-gray-100 text-[11px] font-black text-gray-400 uppercase tracking-widest">
                    <span>Pedido</span><span>Cliente</span><span>Feirante(s)</span><span>Total</span><span>Status</span><span />
                  </div>
                  <div className="divide-y divide-gray-50">
                    {filtered.map(o => {
                      const info = si(o.status);
                      const producers = [...new Set(o.items.map(i => i.producer_name).filter(Boolean))];
                      return (
                        <div key={o.id} onClick={() => setSelected(o)}
                          className="grid grid-cols-1 md:grid-cols-[1fr_1.5fr_1fr_1fr_1fr_60px] gap-2 md:gap-4 px-6 py-4 hover:bg-gray-50 cursor-pointer transition-colors items-center group"
                        >
                          <div>
                            <p className="font-black text-gray-900 text-sm">#{o.order_number || o.id.slice(0, 8).toUpperCase()}</p>
                            <p className="text-xs text-gray-400 font-medium">{fmtShort(o.created_at)}</p>
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 text-sm truncate">{o.customer_name ?? '—'}</p>
                            <p className="text-xs text-gray-400 font-medium truncate">{o.customer_email ?? ''}</p>
                          </div>
                          <div className="flex flex-wrap gap-1 min-w-0">
                            {producers.length === 0 ? <span className="text-xs text-gray-300">—</span>
                              : producers.slice(0, 2).map((p, i) => (
                                <span key={i} className="text-xs font-bold bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full truncate max-w-[100px]">{p}</span>
                              ))}
                            {producers.length > 2 && <span className="text-xs text-gray-400 font-bold">+{producers.length - 2}</span>}
                          </div>
                          <div>
                            <p className="font-black text-gray-900 text-sm">{money(o.total_amount)}</p>
                            <p className="text-xs text-gray-400 font-medium">{o.items.length} {o.items.length === 1 ? 'item' : 'itens'}</p>
                          </div>
                          <div>
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black ${info.color}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${info.dot}`} />{info.label}
                            </span>
                          </div>
                          <div className="flex justify-end">
                            <button className="w-8 h-8 rounded-xl border border-gray-100 bg-white flex items-center justify-center text-gray-400 group-hover:border-green-200 group-hover:text-green-700 transition-colors shadow-sm">
                              <Eye size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 text-xs font-bold text-gray-400">
                    {filtered.length} pedido{filtered.length !== 1 ? 's' : ''} exibido{filtered.length !== 1 ? 's' : ''}
                    {(statusFilter !== 'todos' || search) ? ` (de ${orders.length} total)` : ''}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── KANBAN VIEW ────────────────────────────────────────────── */}
          {view === 'kanban' && (
            <KanbanView
              columns={viewColumns}
              onCardClick={setSelected}
              onMove={handleMove}
            />
          )}

          {/* ── ACCORDION VIEW ─────────────────────────────────────────── */}
          {view === 'accordion' && (
            <AccordionView
              columns={viewColumns}
              onCardClick={setSelected}
              onMove={handleMove}
            />
          )}
        </>
      )}

      {/* Modal */}
      {selected && (
        <OrderModal order={selected} onClose={() => setSelected(null)} onStatusUpdate={handleStatusUpdate} />
      )}
    </div>
  );
}
