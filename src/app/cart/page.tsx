'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Link from 'next/link';
import { Trash2, Plus, Minus, ArrowRight, Tag, Info, ShoppingBag, Loader2, CheckCircle2, X, BadgeCheck, Leaf, ArrowUpRight } from 'lucide-react';
import { useCart, type CartItem } from '@/context/CartContext';
import { fetchCartContextAction, validateCouponAction } from '@/actions/cart';

type AppliedCoupon = { code: string; discount: number; message: string };
type ProductInfo = { categoryName?: string; isOrganic?: boolean; producerId?: string };
type CrossSellProduct = { id: string; title: string; price: number; unit: string; imageUrl: string };

function initialsOf(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

export default function CartPage() {
  const { items, addToCart, updateQuantity, removeFromCart, clearCart, subtotal } = useCart();
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  // NOTA: o modal de seleção de feirante (VendorSelectorModal) grava no
  // carrinho `vendorId` = id do PRODUTO (não do produtor) e `productId` =
  // nome do produto (não um id real) — mislabeling de origem, não daqui.
  // Por isso: productInfo é indexado por vendorId (que É um id de produto
  // de verdade), e o agrupamento por banca usa o NOME do produtor em vez de
  // vendorId, que não é estável entre produtos do mesmo feirante.
  const [productInfo, setProductInfo] = useState<Record<string, ProductInfo>>({});
  const [verifiedProducers, setVerifiedProducers] = useState<Record<string, boolean>>({});
  const [crossSell, setCrossSell] = useState<Record<string, CrossSellProduct[]>>({});

  useEffect(() => {
    const productRowIds = [...new Set(items.map((i) => i.vendorId).filter(Boolean))];
    if (productRowIds.length === 0) return;

    const cartTitles = items.map((i) => i.title);
    fetchCartContextAction(productRowIds, cartTitles).then((res) => {
      if (!res.success) return;
      setProductInfo(res.productInfo as Record<string, ProductInfo>);
      setVerifiedProducers(res.verifiedProducers);
      setCrossSell(res.crossSell as Record<string, CrossSellProduct[]>);
    });
  }, [items]);

  // Frete não é mais estimado aqui — diverge do valor real calculado em
  // /checkout (que já tem CEP/endereço e a config de frete de verdade).
  // Cart só mostra subtotal/desconto; frete e forma de recebimento
  // (entrega/retirada) são decididos na próxima etapa.
  const discountAmount = appliedCoupon?.discount ?? 0;
  const total = Math.max(0, subtotal - discountAmount);

  // Agrupa por NOME do produtor (dado estável hoje) — ver nota acima sobre
  // por que não dá pra confiar em vendorId para isso.
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; producer: string; items: CartItem[] }>();
    for (const item of items) {
      const key = item.producer.trim().toLowerCase();
      if (!map.has(key)) map.set(key, { key, producer: item.producer, items: [] });
      map.get(key)!.items.push(item);
    }
    return Array.from(map.values());
  }, [items]);

  // producer_id real (resolvido via productInfo) representativo de cada
  // grupo — usado pro selo de verificado e pras sugestões.
  const groupProducerId = (group: { items: CartItem[] }): string | undefined => {
    for (const item of group.items) {
      const pid = productInfo[item.vendorId]?.producerId;
      if (pid) return pid;
    }
    return undefined;
  };

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;

    setApplyingCoupon(true);
    setCouponError('');

    try {
      const res = await validateCouponAction(code, subtotal);
      if (!res.success) {
        setCouponError(res.error || 'Cupom inválido ou expirado.');
        return;
      }
      setAppliedCoupon({ code, discount: res.discount!, message: res.message! });
      setCouponCode('');
    } catch (err) {
      console.error(err);
      setCouponError('Erro ao validar cupom. Tente novamente.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
  };

  return (
    <div className="min-h-screen bg-[#faf9f7]">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-green-700 bg-green-50 px-3 py-1.5 rounded-full">
            <CheckCircle2 size={12} /> Colheita de Hoje
          </span>
          <span className="text-xs text-gray-400 font-medium">Entrega direta do produtor rural</span>
        </div>
        <h1 className="text-3xl font-black text-gray-900 mb-8">Meu Carrinho de Feira</h1>

        {items.length === 0 ? (
          <div className="bg-white rounded-[32px] shadow-sm p-16 flex flex-col items-center text-center gap-4">
            <ShoppingBag size={48} className="text-gray-300" />
            <p className="text-gray-500 font-medium">Seu carrinho está vazio</p>
            <Link href="/" className="px-6 py-3 bg-green-700 hover:bg-green-800 text-white rounded-2xl font-bold text-sm transition-all">
              Voltar para a feira
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
            {/* ── Itens, agrupados por banca ── */}
            <div className="space-y-6">
              {groups.map((group) => {
                const groupSubtotal = group.items.reduce((s, it) => s + it.price * it.quantity, 0);
                const producerId = groupProducerId(group);
                const suggestions = producerId ? crossSell[producerId] : undefined;
                return (
                  <div key={group.key} className="bg-white rounded-[32px] shadow-sm border border-gray-100 overflow-hidden">
                    <div className="flex items-center gap-3 px-6 sm:px-8 py-5 border-b border-gray-50">
                      <div className="w-10 h-10 rounded-full bg-green-700 text-white flex items-center justify-center shrink-0 font-black text-xs">
                        {initialsOf(group.producer)}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-black text-gray-900">{group.producer}</p>
                        {producerId && verifiedProducers[producerId] && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                            <BadgeCheck size={11} /> Feirante Oficial
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="px-6 sm:px-8">
                      {group.items.map((item, idx) => {
                        const info = productInfo[item.vendorId];
                        return (
                          <div key={item.id} className={`flex items-center gap-4 py-5 ${idx > 0 ? 'border-t border-gray-50' : ''}`}>
                            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-50 shrink-0 flex items-center justify-center">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                              ) : (
                                <Leaf size={24} className="text-green-200" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              {(info?.categoryName || info?.isOrganic) && (
                                <p className="text-[10px] font-black uppercase tracking-widest text-green-700 mb-1 flex items-center gap-1">
                                  {info?.isOrganic && <Leaf size={10} />}
                                  {[info?.categoryName, info?.isOrganic ? 'Orgânico' : null].filter(Boolean).join(' · ')}
                                </p>
                              )}
                              <h3 className="font-bold text-gray-900 truncate">{item.title}</h3>
                              <p className="text-xs text-gray-400 mt-0.5">
                                Unidade: {item.unit}{item.variationName ? ` · ${item.variationName}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 bg-gray-50 rounded-xl p-1 shrink-0">
                              <button onClick={() => updateQuantity(item.id, -1)} className="w-8 h-8 rounded-lg bg-white flex items-center justify-center hover:bg-gray-100 transition-all">
                                <Minus size={14} />
                              </button>
                              <span className="w-8 text-center font-bold text-sm">{item.quantity}</span>
                              <button onClick={() => updateQuantity(item.id, 1)} className="w-8 h-8 rounded-lg bg-white flex items-center justify-center hover:bg-gray-100 transition-all">
                                <Plus size={14} />
                              </button>
                            </div>
                            <p className="font-black text-gray-900 w-24 text-right shrink-0">R$ {(item.price * item.quantity).toFixed(2)}</p>
                            <button onClick={() => removeFromCart(item.id)} className="text-gray-300 hover:text-red-500 transition-all shrink-0" title="Remover">
                              <Trash2 size={18} />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between px-6 sm:px-8 py-4 bg-gray-50/50 border-t border-gray-50">
                      <p className="text-[11px] text-gray-400 font-medium flex items-center gap-1.5">
                        <CheckCircle2 size={13} className="text-green-600" /> Itens separados diretamente na banca
                      </p>
                      <p className="text-xs font-bold text-gray-500">Subtotal da banca: <span className="text-gray-900">R$ {groupSubtotal.toFixed(2)}</span></p>
                    </div>

                    {suggestions && suggestions.length > 0 && (
                      <div className="px-6 sm:px-8 py-5 border-t border-gray-50">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <p className="font-black text-gray-900 text-sm flex items-center gap-2">
                              Adicione também à sua feira
                              <span className="text-[9px] font-black uppercase tracking-widest bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">Mesma Banca</span>
                            </p>
                            <p className="text-[11px] text-gray-400">Aproveite a mesma entrega sem custo adicional de frete</p>
                          </div>
                          {producerId && (
                            <Link href={`/feirantes/${producerId}`} className="text-xs font-black text-green-700 hover:text-green-800 flex items-center gap-1 shrink-0">
                              Ver tudo da banca <ArrowUpRight size={13} />
                            </Link>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {suggestions.map((prod) => (
                            <div key={prod.id} className="flex items-center gap-3 bg-gray-50 rounded-2xl p-3">
                              <div className="w-12 h-12 rounded-xl overflow-hidden bg-white shrink-0">
                                <img src={prod.imageUrl} alt={prod.title} className="w-full h-full object-cover" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-gray-800 truncate">{prod.title}</p>
                                <p className="text-xs font-black text-gray-900">R$ {prod.price.toFixed(2)}</p>
                              </div>
                              <button
                                onClick={() => addToCart({
                                  productId: prod.title,
                                  vendorId: prod.id,
                                  title: prod.title,
                                  price: prod.price,
                                  unit: prod.unit,
                                  quantity: 1,
                                  imageUrl: prod.imageUrl,
                                  producer: group.producer,
                                })}
                                className="px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-xl text-xs font-black transition-all shrink-0"
                              >
                                + Adicionar
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between">
                <Link href="/" className="inline-flex items-center gap-1 text-sm font-bold text-green-700 hover:text-green-800 transition-all">
                  ← Continuar Comprando
                </Link>
                <button
                  onClick={() => confirm('Esvaziar todo o carrinho?') && clearCart()}
                  className="text-xs font-bold text-gray-400 hover:text-red-500 underline transition-all"
                >
                  Esvaziar meu carrinho
                </button>
              </div>
            </div>

            {/* ── Resumo do Pedido ── */}
            <aside className="bg-white rounded-[32px] shadow-sm border border-gray-100 p-6 sm:p-7 lg:sticky lg:top-24">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-lg font-black text-gray-900">Resumo do Pedido</h2>
                <span className="text-[10px] font-black text-gray-400 bg-gray-50 px-2.5 py-1 rounded-full uppercase tracking-widest">
                  {items.reduce((s, i) => s + i.quantity, 0)} itens
                </span>
              </div>

              <div className="mb-6">
                <label className="block text-xs font-bold text-gray-600 mb-2">Cupom de Desconto</label>
                {appliedCoupon ? (
                  <div className="bg-green-50 border border-green-100 rounded-2xl p-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Tag size={15} className="text-green-700 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-black text-green-800 truncate">{appliedCoupon.code}</p>
                        <p className="text-[11px] text-green-700 flex items-center gap-1"><CheckCircle2 size={11} /> {appliedCoupon.message}</p>
                      </div>
                    </div>
                    <button onClick={handleRemoveCoupon} title="Remover cupom" className="p-1.5 text-green-700 hover:text-red-600 hover:bg-white rounded-lg transition-all shrink-0">
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-1">
                      <Tag size={14} className="text-gray-400 shrink-0" />
                      <input
                        type="text"
                        placeholder="Digite seu cupom"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                        disabled={applyingCoupon}
                        className="flex-1 bg-transparent border-none outline-none text-sm py-2.5 disabled:opacity-60"
                      />
                      <button
                        onClick={handleApplyCoupon}
                        disabled={applyingCoupon || !couponCode.trim()}
                        className="px-4 py-2 bg-gray-900 text-white rounded-lg font-bold text-xs hover:bg-black transition-all disabled:opacity-50 shrink-0"
                      >
                        {applyingCoupon ? <Loader2 size={14} className="animate-spin" /> : 'Aplicar'}
                      </button>
                    </div>
                    {couponError && <p className="text-xs text-red-500 font-semibold mt-2">{couponError}</p>}
                  </>
                )}
              </div>

              <div className="space-y-2.5 border-t border-gray-100 pt-5">
                <div className="flex justify-between text-sm text-gray-500">
                  <span>Subtotal</span>
                  <span className="font-bold text-gray-900">R$ {subtotal.toFixed(2)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-600 font-bold">
                    <span>Desconto</span>
                    <span>- R$ {discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-3 border-t border-gray-100 mt-3">
                  <span className="text-base font-black text-gray-900">Total</span>
                  <span className="text-2xl font-black text-gray-900">R$ {total.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 bg-orange-50 text-orange-700 rounded-2xl p-4 my-6 text-xs font-bold">
                <Info size={18} className="shrink-0" />
                <span>Frete e forma de recebimento (entrega ou retirada) são definidos na próxima etapa.</span>
              </div>

              <Link href="/checkout" className="w-full flex items-center justify-center gap-2 bg-green-700 hover:bg-green-800 text-white rounded-2xl py-4 font-black text-sm transition-all">
                Finalizar Compra <ArrowRight size={18} />
              </Link>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
