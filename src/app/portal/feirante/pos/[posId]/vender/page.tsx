'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft, Search, Plus, Minus, QrCode, Link2,
  Banknote, CheckCircle2, Loader2, X, Copy, Share2, RotateCcw,
  Package, ChevronRight, AlertCircle, CreditCard, Wifi, PenLine,
} from 'lucide-react';
import { useRouter, useParams } from 'next/navigation';
import {
  fetchPdvProductsAction,
  createPdvOrderAction,
  confirmPdvPaymentAction,
  cancelPdvOrderAction,
  type PdvItem,
} from '@/actions/pdv';

type Step = 'catalog' | 'review' | 'payment';
type PayMethod = 'pix' | 'link' | 'cartao' | 'dinheiro';

interface CartEntry extends PdvItem { qty: number }

interface OrderResult {
  orderId: string;
  orderNumber?: string;
  qrCode: string | null;
  qrBase64: string | null;
  paymentLink: string | null;
  method: PayMethod;
  total: number;
  items: CartEntry[];
  posName: string;
}

const BRL = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function PDVVenderPage() {
  const router = useRouter();
  const { posId } = useParams<{ posId: string }>();

  const [posName, setPosName] = useState('');
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, CartEntry>>({});

  const [step, setStep] = useState<Step>('catalog');
  const [customerName, setCustomerName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Manual item modal
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualQty, setManualQty] = useState('1');

  function addManualItem() {
    const price = parseFloat(manualPrice.replace(',', '.'));
    const qty = parseInt(manualQty) || 1;
    if (!manualName.trim() || isNaN(price) || price <= 0) return;
    const id = `manual_${Date.now()}`;
    setCart(prev => ({
      ...prev,
      [id]: {
        product_id: id,
        product_title: manualName.trim(),
        unit_price: price,
        quantity: qty,
        qty,
      },
    }));
    setManualName('');
    setManualPrice('');
    setManualQty('1');
    setShowManual(false);
  }

  const [result, setResult] = useState<OrderResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nfcSupported, setNfcSupported] = useState(false);
  const [nfcWriting, setNfcWriting] = useState(false);
  const [nfcDone, setNfcDone] = useState(false);
  const nfcAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setNfcSupported(typeof window !== 'undefined' && 'NDEFReader' in window);
  }, []);

  useEffect(() => {
    fetchPdvProductsAction(posId).then(res => {
      if (res.success) {
        setPosName(res.posName);
        setProducts(res.data);
      }
      setLoading(false);
    });
  }, [posId]);

  const filtered = products.filter(p =>
    p.title.toLowerCase().includes(search.toLowerCase())
  );

  const setQty = useCallback((product: any, qty: number) => {
    if (qty <= 0) {
      setCart(prev => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    } else {
      setCart(prev => ({
        ...prev,
        [product.id]: {
          product_id: product.id,
          product_title: product.title,
          product_image: product.image_url,
          unit_price: product.price,
          quantity: qty,
          qty,
        },
      }));
    }
  }, []);

  const cartEntries = Object.values(cart);
  const total = cartEntries.reduce((s, e) => s + e.unit_price * e.qty, 0);
  const itemCount = cartEntries.reduce((s, e) => s + e.qty, 0);

  async function handlePay(method: PayMethod) {
    setCreating(true);
    setCreateError('');
    try {
      const res = await createPdvOrderAction({
        posId,
        items: cartEntries.map(e => ({
          product_id: e.product_id,
          product_title: e.product_title,
          product_image: e.product_image,
          unit_price: e.unit_price,
          quantity: e.qty,
        })),
        paymentMethod: method,
        walkInCustomer: customerName.trim() || undefined,
      });

      if (!res.success) {
        setCreateError(res.error);
        return;
      }

      setResult({
        orderId: res.orderId,
        orderNumber: res.orderNumber,
        qrCode: res.qrCode,
        qrBase64: res.qrBase64,
        paymentLink: res.paymentLink,
        method,
        total,
        items: cartEntries,
        posName,
      });
      setStep('payment');
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirm() {
    if (!result) return;
    setConfirming(true);
    await confirmPdvPaymentAction(result.orderId);
    setConfirming(false);
    setResult(prev => prev ? { ...prev, method: prev.method } : prev);
    // show done state inline
    setResult(prev => prev ? { ...prev, qrCode: '__confirmed__' } : prev);
  }

  async function handleCancel() {
    if (!result) return;
    if (!confirm('Cancelar este pedido?')) return;
    await cancelPdvOrderAction(result.orderId);
    resetSale();
  }

  function resetSale() {
    if (nfcAbortRef.current) { nfcAbortRef.current.abort(); nfcAbortRef.current = null; }
    setCart({});
    setCustomerName('');
    setResult(null);
    setStep('catalog');
    setCreateError('');
    setCopied(false);
    setNfcWriting(false);
    setNfcDone(false);
  }

  async function activateNfc() {
    if (!result?.paymentLink) return;
    try {
      setNfcWriting(true);
      setNfcDone(false);
      const abort = new AbortController();
      nfcAbortRef.current = abort;
      const ndef = new (window as any).NDEFReader();
      await ndef.write(
        { records: [{ recordType: 'url', data: result.paymentLink }] },
        { signal: abort.signal }
      );
      setNfcDone(true);
    } catch (err: any) {
      if (err?.name !== 'AbortError') console.error('[NFC]', err?.message);
    } finally {
      setNfcWriting(false);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function whatsappShare(link: string) {
    const msg = `Olá! Aqui é da banca *${posName}*. Segue o link para pagar seu pedido de *${BRL(result!.total)}*:\n\n${link}\n\nAbra, escolha Pix ou cartão e pague. Assim que confirmar, separo seus produtos! 🌱`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  }

  /* ── STEP: CATALOG ───────────────────────────────────────────────── */
  if (step === 'catalog') {
    return (
      <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">

        {/* Top bar */}
        <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-600">
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[#707a6f] font-semibold uppercase tracking-wider">Nova Venda Presencial</p>
            <h1 className="font-black text-[#1b1c19] text-lg leading-tight truncate">{posName || '...'}</h1>
          </div>
          {itemCount > 0 && (
            <div className="bg-[#fc6c29] text-white text-sm font-black px-3 py-1 rounded-full">
              {itemCount} {itemCount === 1 ? 'item' : 'itens'}
            </div>
          )}
        </div>

        {/* Search */}
        <div className="flex-none px-4 py-3 bg-white border-b border-[#efeee9]">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar produto..."
              className="w-full pl-9 pr-4 py-2.5 bg-[#f8f9f8] rounded-xl border border-[#efeee9] text-sm font-medium outline-none focus:border-[#fc6c29]/50 transition-colors"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Product grid */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 size={32} className="animate-spin text-[#fc6c29]" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 space-y-4">
              <Package size={40} className="mx-auto text-gray-300" />
              <p className="text-[#707a6f] font-semibold">
                {search ? 'Nenhum produto encontrado.' : 'Nenhum produto ativo neste ponto.'}
              </p>
              {!search && (
                <button
                  onClick={() => setShowManual(true)}
                  className="inline-flex items-center gap-2 bg-[#fc6c29] text-white font-bold px-5 py-3 rounded-xl hover:bg-[#e0561b] transition-colors"
                >
                  <PenLine size={16} /> Adicionar item manual
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {filtered.map(p => {
                const qty = cart[p.id]?.qty ?? 0;
                const lowStock = p.stock > 0 && p.stock <= (p.low_stock_threshold || 3);
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-[#efeee9] overflow-hidden shadow-sm">
                    {p.image_url ? (
                      <div className="relative h-28 bg-gray-50">
                        <img src={p.image_url} alt={p.title} className="w-full h-full object-cover" />
                        {qty > 0 && (
                          <div className="absolute top-2 right-2 bg-[#fc6c29] text-white text-xs font-black w-6 h-6 rounded-full flex items-center justify-center">
                            {qty}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="relative h-20 bg-orange-50 flex items-center justify-center">
                        <Package size={28} className="text-orange-200" />
                        {qty > 0 && (
                          <div className="absolute top-2 right-2 bg-[#fc6c29] text-white text-xs font-black w-6 h-6 rounded-full flex items-center justify-center">
                            {qty}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="font-bold text-sm text-[#1b1c19] leading-tight mb-0.5 line-clamp-2">{p.title}</p>
                      <p className="text-[#fc6c29] font-black text-sm">{BRL(p.price)}<span className="text-gray-400 font-normal text-xs">/{p.unit}</span></p>
                      {lowStock && (
                        <p className="text-xs text-amber-600 font-semibold mt-0.5">Estoque: {p.stock}</p>
                      )}
                      <div className="flex items-center justify-between mt-2">
                        {qty === 0 ? (
                          <button
                            onClick={() => setQty(p, 1)}
                            className="w-full flex items-center justify-center gap-1 bg-[#fc6c29] text-white text-xs font-black py-2 rounded-xl hover:bg-[#e0561b] transition-colors"
                          >
                            <Plus size={14} /> Adicionar
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 w-full justify-between">
                            <button
                              onClick={() => setQty(p, qty - 1)}
                              className="w-8 h-8 bg-orange-50 text-[#fc6c29] rounded-xl flex items-center justify-center hover:bg-orange-100 transition-colors"
                            >
                              <Minus size={14} />
                            </button>
                            <span className="font-black text-[#1b1c19] text-base">{qty}</span>
                            <button
                              onClick={() => setQty(p, qty + 1)}
                              className="w-8 h-8 bg-[#fc6c29] text-white rounded-xl flex items-center justify-center hover:bg-[#e0561b] transition-colors"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom total bar */}
        <div className="flex-none bg-white border-t border-[#efeee9] px-4 py-4 flex items-center gap-3">
          {itemCount > 0 ? (
            <>
              <div className="flex-1">
                <p className="text-xs text-[#707a6f] font-semibold">{itemCount} {itemCount === 1 ? 'item' : 'itens'}</p>
                <p className="font-black text-[#1b1c19] text-xl">{BRL(total)}</p>
              </div>
              <button
                onClick={() => setShowManual(true)}
                className="flex items-center gap-1.5 border border-[#efeee9] text-[#707a6f] font-bold px-3 py-3 rounded-xl hover:bg-gray-50 transition-colors"
                title="Adicionar item manual"
              >
                <PenLine size={16} />
              </button>
              <button
                onClick={() => setStep('review')}
                className="flex items-center gap-2 bg-[#1b1c19] text-white font-bold px-5 py-3 rounded-xl hover:bg-black transition-colors"
              >
                Cobrar <ChevronRight size={18} />
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowManual(true)}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-[#fc6c29]/40 text-[#fc6c29] font-bold px-5 py-3 rounded-xl hover:bg-orange-50 transition-colors"
            >
              <PenLine size={16} /> Adicionar item manual
            </button>
          )}
        </div>

        {/* Manual item modal */}
        {showManual && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4">
            <div className="bg-white w-full max-w-sm rounded-2xl sm:rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-black text-[#1b1c19] text-lg">Adicionar item</h2>
                <button onClick={() => setShowManual(false)} className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-black uppercase tracking-widest text-[#707a6f] block mb-1">Produto / serviço</label>
                  <input
                    autoFocus
                    type="text"
                    value={manualName}
                    onChange={e => setManualName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addManualItem()}
                    placeholder="Ex: Tomate cereja"
                    className="w-full bg-[#f8f9f8] rounded-xl px-4 py-2.5 border border-[#efeee9] text-sm font-medium outline-none focus:border-[#fc6c29]/50 transition-colors"
                  />
                </div>

                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="text-xs font-black uppercase tracking-widest text-[#707a6f] block mb-1">Preço (R$)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={manualPrice}
                      onChange={e => setManualPrice(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && addManualItem()}
                      placeholder="0,00"
                      className="w-full bg-[#f8f9f8] rounded-xl px-4 py-2.5 border border-[#efeee9] text-sm font-medium outline-none focus:border-[#fc6c29]/50 transition-colors"
                    />
                  </div>
                  <div className="w-24">
                    <label className="text-xs font-black uppercase tracking-widest text-[#707a6f] block mb-1">Qtd</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={manualQty}
                      onChange={e => setManualQty(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && addManualItem()}
                      className="w-full bg-[#f8f9f8] rounded-xl px-4 py-2.5 border border-[#efeee9] text-sm font-medium outline-none focus:border-[#fc6c29]/50 transition-colors"
                    />
                  </div>
                </div>

                {manualName && manualPrice && (
                  <p className="text-xs text-[#707a6f] text-center font-medium">
                    Total: {BRL((parseFloat(manualPrice.replace(',', '.')) || 0) * (parseInt(manualQty) || 1))}
                  </p>
                )}
              </div>

              <button
                onClick={addManualItem}
                disabled={!manualName.trim() || !manualPrice}
                className="w-full flex items-center justify-center gap-2 bg-[#fc6c29] text-white font-bold py-3.5 rounded-xl hover:bg-[#e0561b] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus size={18} /> Adicionar ao carrinho
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ── STEP: REVIEW ────────────────────────────────────────────────── */
  if (step === 'review') {
    return (
      <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">
        <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
          <button onClick={() => setStep('catalog')} className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-600">
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1">
            <p className="text-xs text-[#707a6f] font-semibold uppercase tracking-wider">Resumo do Pedido</p>
            <h1 className="font-black text-[#1b1c19] text-lg">{posName}</h1>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Items */}
          <div className="bg-white rounded-2xl border border-[#efeee9] p-4">
            <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-3">Itens</p>
            <div className="space-y-2.5">
              {cartEntries.map(e => (
                <div key={e.product_id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="w-7 h-7 bg-orange-50 rounded-lg flex items-center justify-center shrink-0 text-xs font-black text-[#fc6c29]">
                      {e.qty}×
                    </div>
                    <p className="font-semibold text-sm text-[#1b1c19] truncate">{e.product_title}</p>
                  </div>
                  <p className="font-bold text-sm text-[#1b1c19] shrink-0">{BRL(e.unit_price * e.qty)}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-[#efeee9] mt-3 pt-3 flex justify-between">
              <span className="font-black text-[#1b1c19]">Total</span>
              <span className="font-black text-[#fc6c29] text-lg">{BRL(total)}</span>
            </div>
          </div>

          {/* Customer name */}
          <div className="bg-white rounded-2xl border border-[#efeee9] p-4">
            <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-2">Cliente (opcional)</p>
            <input
              type="text"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              placeholder="Nome do cliente..."
              className="w-full bg-[#f8f9f8] rounded-xl px-4 py-2.5 border border-[#efeee9] text-sm font-medium outline-none focus:border-[#fc6c29]/50 transition-colors"
            />
          </div>

          {/* Error */}
          {createError && (
            <div className="flex items-start gap-2 bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm font-semibold">
              <AlertCircle size={16} className="shrink-0 mt-0.5" /> {createError}
            </div>
          )}

          {/* Payment method buttons */}
          <div className="bg-white rounded-2xl border border-[#efeee9] p-4">
            <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-3">Forma de cobrança</p>
            <div className="space-y-3">

              <button
                onClick={() => handlePay('pix')}
                disabled={creating}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-[#00b4d8] bg-[#f0fbff] hover:bg-[#e0f7ff] transition-colors disabled:opacity-60"
              >
                <div className="w-11 h-11 bg-[#00b4d8] rounded-xl flex items-center justify-center shrink-0">
                  <QrCode size={22} className="text-white" />
                </div>
                <div className="text-left flex-1">
                  <p className="font-black text-[#1b1c19]">QR Code Pix</p>
                  <p className="text-xs text-[#707a6f] font-medium">Gera o QR code na tela</p>
                </div>
                {creating ? <Loader2 size={18} className="animate-spin text-[#00b4d8]" /> : <ChevronRight size={18} className="text-[#00b4d8]" />}
              </button>

              <button
                onClick={() => handlePay('cartao')}
                disabled={creating}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-[#f59e0b] bg-[#fffbeb] hover:bg-[#fef3c7] transition-colors disabled:opacity-60"
              >
                <div className="w-11 h-11 bg-[#f59e0b] rounded-xl flex items-center justify-center shrink-0">
                  <CreditCard size={22} className="text-white" />
                </div>
                <div className="text-left flex-1">
                  <p className="font-black text-[#1b1c19]">Cartão (QR / NFC)</p>
                  <p className="text-xs text-[#707a6f] font-medium">Cliente paga pelo celular via QR ou NFC</p>
                </div>
                {creating ? <Loader2 size={18} className="animate-spin text-[#f59e0b]" /> : <ChevronRight size={18} className="text-[#f59e0b]" />}
              </button>

              <button
                onClick={() => handlePay('link')}
                disabled={creating}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-[#8b5cf6] bg-[#faf5ff] hover:bg-[#f3e8ff] transition-colors disabled:opacity-60"
              >
                <div className="w-11 h-11 bg-[#8b5cf6] rounded-xl flex items-center justify-center shrink-0">
                  <Link2 size={22} className="text-white" />
                </div>
                <div className="text-left flex-1">
                  <p className="font-black text-[#1b1c19]">Link de pagamento</p>
                  <p className="text-xs text-[#707a6f] font-medium">Envie pelo WhatsApp ou mensagem</p>
                </div>
                {creating ? <Loader2 size={18} className="animate-spin text-[#8b5cf6]" /> : <ChevronRight size={18} className="text-[#8b5cf6]" />}
              </button>

              <button
                onClick={() => handlePay('dinheiro')}
                disabled={creating}
                className="w-full flex items-center gap-4 p-4 rounded-2xl border-2 border-[#059669] bg-[#f0fdf4] hover:bg-[#dcfce7] transition-colors disabled:opacity-60"
              >
                <div className="w-11 h-11 bg-[#059669] rounded-xl flex items-center justify-center shrink-0">
                  <Banknote size={22} className="text-white" />
                </div>
                <div className="text-left flex-1">
                  <p className="font-black text-[#1b1c19]">Dinheiro / Já pago</p>
                  <p className="text-xs text-[#707a6f] font-medium">Registra a venda imediatamente</p>
                </div>
                {creating ? <Loader2 size={18} className="animate-spin text-[#059669]" /> : <ChevronRight size={18} className="text-[#059669]" />}
              </button>

            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── STEP: PAYMENT ───────────────────────────────────────────────── */
  if (!result) return null;

  const confirmed = result.qrCode === '__confirmed__' || result.method === 'dinheiro';

  return (
    <div className="flex flex-col h-screen bg-[#f8f9f8] font-['Be_Vietnam_Pro']">
      <div className="flex-none bg-white border-b border-[#efeee9] px-4 pt-4 pb-3 flex items-center gap-3">
        {!confirmed && (
          <button onClick={() => handleCancel()} className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-600" title="Cancelar pedido">
            <X size={20} />
          </button>
        )}
        <div className="flex-1">
          <p className="text-xs text-[#707a6f] font-semibold uppercase tracking-wider">
            {result.method === 'pix' ? 'Pix' : result.method === 'cartao' ? 'Cartão — QR / NFC' : result.method === 'link' ? 'Link de Pagamento' : 'Dinheiro'}
          </p>
          <h1 className="font-black text-[#1b1c19] text-lg">{result.posName}</h1>
        </div>
        {confirmed && (
          <div className="bg-green-100 text-green-700 text-xs font-black px-3 py-1 rounded-full">PAGO</div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        {/* Amount */}
        <div className="bg-white rounded-2xl border border-[#efeee9] p-5 text-center">
          <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-1">Total a cobrar</p>
          <p className="font-black text-3xl text-[#1b1c19]">{BRL(result.total)}</p>
          {result.orderNumber && (
            <p className="text-xs text-[#707a6f] mt-1">Pedido {result.orderNumber}</p>
          )}
        </div>

        {/* PIX QR code */}
        {result.method === 'pix' && !confirmed && (
          <div className="bg-white rounded-2xl border border-[#efeee9] p-5 text-center space-y-4">
            {result.qrBase64 ? (
              <img
                src={`data:image/png;base64,${result.qrBase64}`}
                alt="QR Code Pix"
                className="w-52 h-52 mx-auto rounded-xl"
              />
            ) : (
              <div className="w-52 h-52 mx-auto bg-gray-100 rounded-xl flex items-center justify-center">
                <QrCode size={48} className="text-gray-300" />
              </div>
            )}
            <p className="text-sm text-[#707a6f] font-medium">
              {result.qrBase64 ? 'Mostre o QR code para o cliente escanear' : 'QR code não disponível — use o código Pix abaixo'}
            </p>
            {result.qrCode && result.qrCode !== '__confirmed__' && (
              <button
                onClick={() => copy(result.qrCode!)}
                className="w-full flex items-center justify-center gap-2 bg-[#f0fbff] text-[#00b4d8] border border-[#00b4d8]/30 font-bold py-3 rounded-xl hover:bg-[#e0f7ff] transition-colors text-sm"
              >
                {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                {copied ? 'Código copiado!' : 'Copiar código Pix'}
              </button>
            )}
            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="w-full flex items-center justify-center gap-2 bg-[#059669] text-white font-bold py-3 rounded-xl hover:bg-[#047857] transition-colors disabled:opacity-60"
            >
              {confirming ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              Confirmar pagamento recebido
            </button>
          </div>
        )}

        {/* Card payment: QR code + NFC */}
        {result.method === 'cartao' && !confirmed && (
          <div className="bg-white rounded-2xl border border-[#efeee9] p-5 space-y-4">

            {/* QR Code */}
            <div className="text-center space-y-3">
              <p className="text-xs font-black uppercase tracking-widest text-[#707a6f]">
                Cliente escaneia com a câmera
              </p>
              {result.qrBase64 ? (
                <img
                  src={result.qrBase64}
                  alt="QR Code pagamento com cartão"
                  className="w-56 h-56 mx-auto rounded-2xl border-4 border-[#f59e0b]/30"
                />
              ) : (
                <div className="w-56 h-56 mx-auto bg-amber-50 rounded-2xl border-4 border-[#f59e0b]/30 flex items-center justify-center">
                  <QrCode size={48} className="text-amber-300" />
                </div>
              )}
              <p className="text-xs text-[#707a6f] font-medium">
                Aponte a câmera do celular para o QR Code e pague com cartão ou Pix
              </p>
            </div>

            {/* NFC button — only on devices with NFC support */}
            {nfcSupported && result.paymentLink && (
              <button
                onClick={activateNfc}
                disabled={nfcWriting}
                className={`w-full flex items-center justify-center gap-3 py-3.5 rounded-2xl font-bold transition-colors text-sm border-2 ${
                  nfcDone
                    ? 'border-green-400 bg-green-50 text-green-700'
                    : 'border-[#f59e0b] bg-[#fffbeb] text-[#b45309] hover:bg-[#fef3c7]'
                } disabled:opacity-60`}
              >
                {nfcWriting ? (
                  <><Loader2 size={18} className="animate-spin" /> Aproxime um tag NFC...</>
                ) : nfcDone ? (
                  <><CheckCircle2 size={18} /> Tag NFC gravada!</>
                ) : (
                  <><Wifi size={18} /> Gravar link em tag NFC</>
                )}
              </button>
            )}

            {/* Copy link */}
            {result.paymentLink && (
              <button
                onClick={() => copy(result.paymentLink!)}
                className="w-full flex items-center justify-center gap-2 bg-amber-50 text-[#b45309] border border-amber-200 font-bold py-3 rounded-xl hover:bg-amber-100 transition-colors text-sm"
              >
                {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                {copied ? 'Link copiado!' : 'Copiar link de pagamento'}
              </button>
            )}

            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="w-full flex items-center justify-center gap-2 bg-[#059669] text-white font-bold py-3 rounded-xl hover:bg-[#047857] transition-colors disabled:opacity-60"
            >
              {confirming ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              Confirmar pagamento recebido
            </button>
          </div>
        )}

        {/* Payment link */}
        {result.method === 'link' && !confirmed && (
          <div className="bg-white rounded-2xl border border-[#efeee9] p-5 space-y-4">
            <div className="bg-purple-50 border border-purple-200 rounded-xl p-4">
              <p className="text-xs font-black uppercase tracking-widest text-purple-500 mb-1">Mensagem pronta</p>
              <p className="text-sm text-gray-700 font-medium leading-relaxed">
                Olá! Aqui é da banca <strong>{result.posName}</strong>. Segue o link para pagar seu pedido de <strong>{BRL(result.total)}</strong>:
                {result.paymentLink ? ` ${result.paymentLink}` : ' (gerando link...)'}
                {'\n'}É só abrir, escolher Pix ou cartão e pagar. 🌱
              </p>
            </div>

            {result.paymentLink ? (
              <>
                <button
                  onClick={() => copy(result.paymentLink!)}
                  className="w-full flex items-center justify-center gap-2 bg-purple-50 text-purple-700 border border-purple-200 font-bold py-3 rounded-xl hover:bg-purple-100 transition-colors text-sm"
                >
                  {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                  {copied ? 'Link copiado!' : 'Copiar link'}
                </button>
                <button
                  onClick={() => whatsappShare(result.paymentLink!)}
                  className="w-full flex items-center justify-center gap-2 bg-[#25D366] text-white font-bold py-3 rounded-xl hover:bg-[#1db954] transition-colors"
                >
                  <Share2 size={16} /> Enviar pelo WhatsApp
                </button>
              </>
            ) : (
              <div className="flex items-center justify-center gap-2 py-3 text-gray-400">
                <Loader2 size={16} className="animate-spin" /> Gerando link...
              </div>
            )}

            <button
              onClick={handleConfirm}
              disabled={confirming}
              className="w-full flex items-center justify-center gap-2 bg-[#059669] text-white font-bold py-3 rounded-xl hover:bg-[#047857] transition-colors disabled:opacity-60"
            >
              {confirming ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              Confirmar pagamento recebido
            </button>
          </div>
        )}

        {/* Cash / confirmed state */}
        {confirmed && (
          <div className="bg-white rounded-2xl border border-green-200 p-6 text-center space-y-3">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 size={36} className="text-[#059669]" />
            </div>
            <div>
              <p className="font-black text-xl text-[#1b1c19]">Venda registrada!</p>
              <p className="text-sm text-[#707a6f] mt-1">
                {result.method === 'dinheiro' ? 'Dinheiro recebido.' : 'Pagamento confirmado.'} Estoque atualizado.
              </p>
            </div>
            {result.orderNumber && (
              <p className="text-xs text-[#707a6f] bg-gray-50 px-4 py-2 rounded-xl inline-block">
                Pedido {result.orderNumber}
              </p>
            )}
          </div>
        )}

        {/* Order items summary */}
        <div className="bg-white rounded-2xl border border-[#efeee9] p-4">
          <p className="text-xs font-black uppercase tracking-widest text-[#707a6f] mb-3">Itens</p>
          <div className="space-y-2">
            {result.items.map(e => (
              <div key={e.product_id} className="flex justify-between text-sm">
                <span className="text-[#1b1c19] font-medium">{e.qty}× {e.product_title}</span>
                <span className="font-bold text-[#1b1c19]">{BRL(e.unit_price * e.qty)}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Bottom action */}
      <div className="flex-none bg-white border-t border-[#efeee9] px-4 py-4">
        <button
          onClick={resetSale}
          className="w-full flex items-center justify-center gap-2 bg-[#1b1c19] text-white font-bold py-3.5 rounded-xl hover:bg-black transition-colors"
        >
          <RotateCcw size={18} /> Nova venda
        </button>
      </div>
    </div>
  );
}
