'use client';

import React, { useState, useEffect, useRef } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import styles from './page.module.css';
import { MapPin, CreditCard, ShieldCheck, ChevronRight, ChevronLeft, Store, Truck, Clock, ShoppingBag, Info, ChevronDown, Plus, X, Trash2, Pencil, Loader2, CheckCircle, Home, Briefcase, MapPinned, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';
import { supabasePublic } from '@/lib/supabase';
import { fetchPublicCredentialAction } from '@/actions/logistics_zone';
import { computeFreight } from '@/lib/freight';
import { createOrderAction, getActiveGatewayAction, applyCouponAction } from '@/actions/purchase';
import { getMyDocumentStatusAction } from '@/actions/account';
import DocumentRequiredModal from '@/components/account/DocumentRequiredModal';
import { fetchSavedCardsAction, saveCardAction, deleteCardAction } from '@/actions/wallet';
import { fetchDefaultAddressAction, saveAddressAction, fetchZoneFreightDataAction, fetchCheckoutScheduleAction } from '@/actions/checkout';
import { timeSlotsForRange } from '@/lib/schedule';
import { useCart } from '@/context/CartContext';
import { fetchCep, formatCep } from '@/lib/cep';

function detectCardBrand(rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^(4011|4312|4389|4514|4576|5041|5066|5090|6277|6362|6363|650|6516|6550)/.test(digits)) return 'Elo';
  return 'Cartão';
}

// payment_method_id que o Mercado Pago espera por bandeira — valores
// diferentes do texto de exibição (ex: "Mastercard" vira "master"). Sem
// isso, o backend mandava sempre "master" fixo pra API, fazendo qualquer
// cartão que não fosse Mastercard ser recusado ou processado errado.
const MP_PAYMENT_METHOD_ID: Record<string, string> = {
  Visa: 'visa',
  Mastercard: 'master',
  Amex: 'amex',
  Elo: 'elo',
};

function mpPaymentMethodId(brand: string): string {
  return MP_PAYMENT_METHOD_ID[brand] || 'master';
}

const CARD_BRAND_STYLE: Record<string, { color: string; initials: string }> = {
  Visa: { color: '#1a1f71', initials: 'vi' },
  Mastercard: { color: '#eb001b', initials: 'mc' },
  Amex: { color: '#2e77bc', initials: 'ax' },
  Elo: { color: '#000000', initials: 'el' },
};

function cardDisplayFor(brand: string, last4: string) {
  const style = CARD_BRAND_STYLE[brand] || { color: '#333', initials: brand.slice(0, 2).toLowerCase() };
  return { label: brand, last4, color: style.color, initials: style.initials, benefit: 'Crédito' };
}

function formatCardNumberMask(rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, '');
  if (!digits) return '•••• •••• •••• ••••';
  const groups = ['••••', '••••', '••••', '••••'];
  const lastGroupDigits = digits.slice(-4);
  if (digits.length <= 4) {
    groups[0] = digits.padEnd(4, '•');
  } else {
    groups[3] = lastGroupDigits;
  }
  return groups.join(' ');
}

const CheckoutPage = () => {
  const router = useRouter();
  const { items: cartItems, subtotal: baseCartValue, isLoaded, clearCart } = useCart();
  const [deliveryMethod, setDeliveryMethod] = useState<'delivery' | 'pickup'>('delivery');

  // Herda a escolha feita no carrinho (?mode=pickup|delivery) via
  // window.location em vez de useSearchParams para não exigir um
  // Suspense boundary nesta página só por causa de um valor opcional.
  useEffect(() => {
    const mode = new URLSearchParams(window.location.search).get('mode');
    if (mode === 'pickup' || mode === 'delivery') setDeliveryMethod(mode);
  }, []);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeGateway, setActiveGateway] = useState<any>(null);
  
  // Estados dinâmicos
  const [storeName, setStoreName] = useState<string>('Carregando Loja...');
  const [availableDates, setAvailableDates] = useState<{ label: string; date: string; dayKey: string }[]>([]);
  const [availableTimes, setAvailableTimes] = useState<string[]>([]);
  const [scheduleMap, setScheduleMap] = useState<Record<string, { range: string; intervalMin?: number }>>({});
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [isAddCardModalOpen, setIsAddCardModalOpen] = useState(false);
  const [isAddAddressModalOpen, setIsAddAddressModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<{ id: string; label: string; last4: string } | null>(null);
  const [savedCards, setSavedCards] = useState<Array<{ id: string; label: string; last4: string; color: string; initials: string; benefit: string; gatewayToken?: string }>>([]);
  const [selectedPayment, setSelectedPayment] = useState('');

  // Cartões salvos de verdade (token do Mercado Pago + bandeira/final,
  // nunca o número completo) — antes nascia com um Nubank fake fixo que
  // nunca vinha do banco.
  useEffect(() => {
    fetchSavedCardsAction().then(res => {
      if (res.success && res.data) {
        const cards = res.data.map((c: any) => ({
          id: c.id,
          ...cardDisplayFor(c.brand, c.last4),
          gatewayToken: c.gateway_token,
        }));
        setSavedCards(cards);
        const defaultRow = res.data.find((d: any) => d.is_default);
        setSelectedPayment(defaultRow?.id || cards[0]?.id || 'pix');
      } else {
        setSelectedPayment('pix');
      }
    });
  }, []);

  // MP Card State
  const [cardToken, setCardToken] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardDocType, setCardDocType] = useState('CPF');
  const [cardDocNumber, setCardDocNumber] = useState('');
  const [isTokenizing, setIsTokenizing] = useState(false);

  // Customer Location & Freight States
  const [customerCep, setCustomerCep] = useState('');
  const [calculatingFreight, setCalculatingFreight] = useState(false);
  // Frete base (da tabela da cidade) + adicional de fim de semana (% do banco) quando a
  // data de entrega escolhida cai em sábado ou domingo. O adicional é recalculado ao
  // trocar a data, sem nova consulta de distância.
  const [baseFreightValue, setFreightValue] = useState(0);
  const [weekendTaxPct, setWeekendTaxPct] = useState(0);
  const [rainTaxPct, setRainTaxPct] = useState(0); // já vem 0 se a chuva não está ativa na cidade
  const isWeekendDelivery = !!selectedDate && [0, 6].includes(new Date(`${selectedDate}T12:00:00`).getDay());
  const weekendSurcharge = isWeekendDelivery ? Math.round(baseFreightValue * weekendTaxPct) / 100 : 0;
  const rainSurcharge = Math.round(baseFreightValue * rainTaxPct) / 100;
  const freightValue = baseFreightValue + weekendSurcharge + rainSurcharge;
  const [couponCode, setCouponCode] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const discountAmount = appliedCoupon?.discount ?? 0;
  const [freightDistance, setFreightDistance] = useState<number | null>(null);

  // Full address fields (auto-filled by ViaCEP)
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNumber, setAddrNumber] = useState('');
  const [addrComplement, setAddrComplement] = useState('');
  const [addrNeighborhood, setAddrNeighborhood] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrRecipientName, setAddrRecipientName] = useState('');
  const [addrType, setAddrType] = useState<'casa' | 'trabalho' | 'outro'>('casa');
  const [addrIsPrimary, setAddrIsPrimary] = useState(true);
  const [cepLoading, setCepLoading] = useState(false);
  
  // POS Data
  const [posLat, setPosLat] = useState<number | null>(null);
  const [posLng, setPosLng] = useState<number | null>(null);
  const [isLojaFisica, setIsLojaFisica] = useState(false);
  const [posCity, setPosCity] = useState('');
  const [posState, setPosState] = useState('');
  const [posAddress, setPosAddress] = useState('');
  const [isGoogleLoaded, setIsGoogleLoaded] = useState(false);
  const [googleMapsKey, setGoogleMapsKey] = useState<string | null>(null);

  useEffect(() => {
    if (window.google) { setIsGoogleLoaded(true); return; }
    fetchPublicCredentialAction('google_maps').then(key => {
      const apiKey = key || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
      if (apiKey) setGoogleMapsKey(apiKey);
    });
  }, []);

  const orderPlacedRef = useRef(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (orderPlacedRef.current) return;
    (async () => {
      let uid = localStorage.getItem('user_id');
      if (!uid) {
        // Alguns fluxos de login (ex: admin logando sem nunca ter passado
        // por /logincliente neste navegador) não setam user_id, mesmo com
        // sessão real do Supabase válida — mesmo padrão de "backfill" já
        // usado em portal/feirante e portal/usuario.
        const { data } = await supabasePublic.auth.getSession();
        if (data.session?.user?.id) {
          uid = data.session.user.id;
          localStorage.setItem('user_id', uid);
        }
      }
      if (!uid) {
        alert('Você precisa estar logado para finalizar a compra.');
        router.push('/logincliente');
        return;
      }
      if (cartItems.length === 0) {
        alert('Seu carrinho está vazio.');
        router.push('/cart');
        return;
      }
      
      // Load user default address
      fetchDefaultAddressAction(uid).then((res) => {
        const addr = res.address;
        if (addr) {
          setCustomerCep(addr.zip_code || '');
          setAddrStreet(addr.street || '');
          setAddrNumber(addr.number || '');
          setAddrComplement(addr.complement || '');
          setAddrNeighborhood(addr.neighborhood || '');
          setAddrCity(addr.city || '');
          setAddrState(addr.state || '');
        }
      });
    })();
  }, [isLoaded, cartItems, router]);

  // Calendar state
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();
  const daysInMonth = getDaysInMonth(currentMonth.getFullYear(), currentMonth.getMonth());

  const renderCalendar = () => {
    const days = [];
    const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    
    // Empty slots for days before the 1st
    for (let i = 0; i < firstDayOfMonth; i++) {
      days.push(<div key={`empty-${i}`} className="p-2"></div>);
    }
    
    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      const isAvailable = availableDates.some(d => d.date === dateStr);
      const isSelected = selectedDate === dateStr;

      days.push(
        <button
          key={i}
          disabled={!isAvailable}
          onClick={() => isAvailable && setSelectedDate(dateStr)}
          style={{
            padding: '8px 0',
            textAlign: 'center',
            borderRadius: '8px',
            background: isSelected ? '#d9534f' : isAvailable ? '#f8f9fa' : 'white',
            color: isSelected ? 'white' : isAvailable ? '#212529' : '#dee2e6',
            fontWeight: isSelected ? 'bold' : 'normal',
            border: isAvailable && !isSelected ? '1px solid #e9ecef' : '1px solid transparent',
            cursor: isAvailable ? 'pointer' : 'not-allowed',
            transition: 'all 0.2s'
          }}
        >
          {i}
        </button>
      );
    }
    return (
      <div style={{ width: '100%', background: 'white', borderRadius: '12px', border: '1px solid #dee2e6', padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <button 
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
            style={{ padding: '4px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }}
          >
            <ChevronLeft size={20} color="#6c757d" />
          </button>
          <strong style={{ color: '#343a40', textTransform: 'capitalize' }}>
            {currentMonth.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
          </strong>
          <button 
            onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
            style={{ padding: '4px', background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex' }}
          >
            <ChevronRight size={20} color="#6c757d" />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px', marginBottom: '8px' }}>
          {weekDays.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: '12px', fontWeight: 'bold', color: '#adb5bd' }}>
              {d}
            </div>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px' }}>
          {days}
        </div>
      </div>
    );
  };

  useEffect(() => {
    if (cartItems.length === 0) return;
    setLoadingSchedule(true);
    const scheduleQuery = cartItems.map(i => ({
      producerId: i.producerId,
      vendorId: i.vendorId,
      title: i.title,
      producer: i.producer,
    }));
    fetchCheckoutScheduleAction(scheduleQuery)
      .then((res) => {
        setStoreName(res.storeName);
        setIsLojaFisica(res.isLojaFisica);
        setPosLat(res.posLat);
        setPosLng(res.posLng);
        setPosCity(res.posCity);
        setPosState(res.posState);
        setPosAddress(res.posAddress);
        setAvailableDates(res.dates);
        setScheduleMap(res.schedule || {});
        if (res.dates.length > 0) {
          const first = res.dates[0];
          setSelectedDate(first.date);
          const firstDaySchedule = res.schedule?.[first.dayKey];
          const times = timeSlotsForRange(firstDaySchedule?.range, firstDaySchedule?.intervalMin);
          setAvailableTimes(times.length > 0 ? times : res.times);
          if (times.length > 0) setSelectedTime(times[0]);
          else if (res.times.length > 0) setSelectedTime(res.times[0]);
        } else {
          setAvailableTimes(res.times);
          if (res.times.length > 0) setSelectedTime(res.times[0]);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoadingSchedule(false));
  }, [cartItems]);

  // Cada dia da feira pode ter uma janela de entrega diferente (ex: quarta
  // 16h-20h, sábado 07h-13h) — recalcula os horários disponíveis sempre que
  // o usuário troca o dia selecionado no calendário, em vez de manter fixos
  // os horários do primeiro dia retornado pela action.
  useEffect(() => {
    if (!selectedDate || availableDates.length === 0) return;
    const dateEntry = availableDates.find((d) => d.date === selectedDate);
    if (!dateEntry) return;
    const daySchedule = scheduleMap[dateEntry.dayKey];
    const times = timeSlotsForRange(daySchedule?.range, daySchedule?.intervalMin);
    setAvailableTimes(times);
    setSelectedTime((prev) => (times.includes(prev) ? prev : times[0] || ''));
  }, [selectedDate, availableDates, scheduleMap]);

  const calculateFreight = async () => {
    if (!customerCep || customerCep.length < 8) return;
    if (!isGoogleLoaded) return;
    if (isLojaFisica && (!posLat || !posLng)) return;
    if (!isLojaFisica && !posAddress && !posCity) {
      setFreightValue(12.00); // Fallback para barraca sem feira vinculada
      return;
    }

    setCalculatingFreight(true);

    try {
      // Fonte real de frete: mesma config que /admin/logistica/rotas
      // (Gestão de Rotas) já lê e escreve — mktplace_feira_delivery_zones +
      // mktplace_feira_logistics_configs. Antes esta função lia de uma
      // tabela paralela (mktplace_feira_logistics_freight_rules) que fica
      // vazia porque nada a alimenta, e caía em regras por cidade
      // hardcoded como último recurso — nunca refletindo o que o admin
      // realmente cadastrou.
      const zone = await fetchZoneFreightDataAction(posCity, posState);
      setWeekendTaxPct(zone?.weekendTaxPct ?? 0);
      setRainTaxPct(zone?.freightConfig?.rainActive ? (zone?.rainTaxPct ?? 0) : 0);

      // Sem precisar de distância (frete fixo / frete grátis por valor
      // mínimo) — não precisa nem carregar o Google Maps pra isso.
      if (zone) {
        const flatFee = computeFreight(zone, { subtotal: baseCartValue });
        if (flatFee != null) {
          setFreightValue(flatFee);
          setCalculatingFreight(false);
          return;
        }
      }

      // Precisa de distância real (frete por km) — só entra aqui se a zona
      // tiver 'distancia' entre os tipos de frete ativos.
      const service = new window.google.maps.DistanceMatrixService();
      const origin = isLojaFisica && posLat && posLng
        ? new window.google.maps.LatLng(posLat, posLng)
        : (posAddress || posCity);

      const destination = customerCep;

      service.getDistanceMatrix({
        origins: [origin],
        destinations: [destination],
        travelMode: window.google.maps.TravelMode.DRIVING,
        unitSystem: window.google.maps.UnitSystem.METRIC,
      }, (response, status) => {
        setCalculatingFreight(false);
        if (status === 'OK' && response && response.rows[0].elements[0].status === 'OK') {
          const distElement = response.rows[0].elements[0];
          const distKm = distElement.distance.value / 1000;
          setFreightDistance(distKm);

          const fee = zone ? computeFreight(zone, { distanceKm: distKm, subtotal: baseCartValue }) : null;
          setFreightValue(fee != null ? fee : 15.00);
        } else {
          alert('Não foi possível calcular a distância para o CEP informado.');
          setFreightValue(15.00); // fallback value
        }
      });
    } catch (e) {
      console.error(e);
      setCalculatingFreight(false);
      alert('Erro ao calcular o frete com o Google Maps.');
    }
  };

  // Automatically calculate freight when dependencies are loaded
  useEffect(() => {
    if (deliveryMethod === 'delivery' && customerCep && customerCep.length === 8 && isGoogleLoaded) {
      calculateFreight();
    }
  }, [customerCep, posCity, posState, posAddress, deliveryMethod, isGoogleLoaded, posLat, posLng, isLojaFisica]);

  // Load active payment gateway on mount
  useEffect(() => {
    getActiveGatewayAction().then(r => { if (r.success) setActiveGateway(r.gateway); });
  }, []);

  const handleApplyCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    setApplyingCoupon(true);
    setCouponError('');
    try {
      const res = await applyCouponAction(code, baseCartValue);
      if (!res.success) {
        setCouponError(res.error || 'Cupom inválido.');
        return;
      }
      setAppliedCoupon({ code, discount: res.discount ?? 0 });
      setCouponCode('');
    } catch (err: any) {
      setCouponError('Erro ao validar cupom. Tente novamente.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
  };

  const [showDocModal, setShowDocModal] = useState(false);
  const [docKind, setDocKind] = useState<'cpf' | 'cnpj'>('cpf');
  // O modal de CPF precisa chamar a versão mais recente de handlePlaceOrder (com o estado atual da tela).
  const placeOrderRef = useRef<() => Promise<void>>(async () => {});

  const handlePlaceOrder = async () => {
    const uid = localStorage.getItem('user_id');
    if (!uid) { setOrderError('Você precisa estar logado para finalizar a compra.'); return; }

    // Nota fiscal exige documento: CPF (pessoa física) ou CNPJ (B2B). Sem ele no
    // cadastro, abre o modal antes de fechar a compra; ao salvar, o modal chama
    // handlePlaceOrder de novo e a compra segue.
    const docStatus = await getMyDocumentStatusAction();
    if (!docStatus.loggedIn) { setOrderError('Sua sessão expirou. Entre novamente para finalizar a compra.'); return; }
    if (!docStatus.hasValidDocument) { setDocKind(docStatus.kind); setShowDocModal(true); return; }

    setPlacingOrder(true);
    setOrderError('');
    try {
      if (!cartItems.length) {
        setOrderError('Seu carrinho está vazio.');
        setPlacingOrder(false);
        return;
      }

      // Validate delivery address fields
      if (deliveryMethod === 'delivery') {
        if (!customerCep || customerCep.length < 8) {
          setOrderError('Informe o CEP de entrega.');
          setPlacingOrder(false);
          return;
        }
        if (!addrStreet.trim()) {
          setOrderError('Informe a rua/logradouro.');
          setPlacingOrder(false);
          return;
        }
        if (!addrNumber.trim()) {
          setOrderError('Informe o número do endereço.');
          setPlacingOrder(false);
          return;
        }
        if (!addrNeighborhood.trim()) {
          setOrderError('Informe o bairro.');
          setPlacingOrder(false);
          return;
        }
      }

      const payMethod: 'pix' | 'credit_card' | 'boleto' =
        selectedPayment === 'pix' ? 'pix'
        : selectedPayment === 'boleto' ? 'boleto'
        : 'credit_card';

      const result = await createOrderAction({
        customer_id: uid,
        items: cartItems.map(c => ({
          product_id:    c.productId,
          product_title: c.title,
          product_image: c.imageUrl || undefined,
          producer_id:   c.vendorId || undefined,
          unit_price:    c.price,
          quantity:      c.quantity,
          variation_data: c.variationName ? { name: c.variationName } : undefined,
        })),
        delivery_method: deliveryMethod,
        delivery_fee: deliveryMethod === 'delivery' ? freightValue : 0,
        coupon_code: appliedCoupon?.code || undefined,
        discount_amount: discountAmount || undefined,
        payment_method: payMethod,
        scheduled_date: selectedDate || undefined,
        scheduled_time: selectedTime || undefined,
        delivery_address: deliveryMethod === 'delivery' ? {
          street: addrStreet.trim(),
          number: addrNumber.trim(),
          complement: addrComplement.trim() || undefined,
          neighborhood: addrNeighborhood.trim(),
          city: addrCity,
          state: addrState,
          zip: customerCep,
        } : undefined,
        // cardToken = cartão recém-tokenizado nesta sessão; senão, usa o
        // token já salvo do cartão escolhido na lista (agora persistida de
        // verdade — antes um cartão salvo não tinha token nenhum pra cobrar).
        card_token: cardToken || savedCards.find(c => c.id === selectedPayment)?.gatewayToken || undefined,
        // Bandeira real do cartão (antes o backend mandava "master" fixo pro
        // Mercado Pago pra qualquer cartão) — detecta pelo número se acabou
        // de ser digitado, ou usa a bandeira já salva se for um cartão da lista.
        card_payment_method_id: cardToken
          ? mpPaymentMethodId(detectCardBrand(cardNumber))
          : mpPaymentMethodId(savedCards.find(c => c.id === selectedPayment)?.label || ''),
      });

      if (!result.success) {
        setPlacingOrder(false);
        if ('code' in result && result.code === 'DOCUMENT_REQUIRED') { setShowDocModal(true); return; }
        setOrderError(result.error || 'Erro ao finalizar pedido.');
        return;
      }

      // Clear cart
      orderPlacedRef.current = true;
      clearCart();

      // Pix: go to QR code waiting screen; other methods go straight to confirmation.
      // Usa order_ref (código opaco) na URL/tela, não o order_number sequencial
      // — esse revelaria quantos pedidos a loja fecha por dia pra quem visse a tela.
      const orderRef = encodeURIComponent(result.order_ref || result.order_number);
      if (payMethod === 'pix') {
        const total = (deliveryMethod === 'delivery' ? baseCartValue + freightValue : baseCartValue) - discountAmount;
        router.push(
          `/checkout/pix?order_id=${result.order_id}&order=${orderRef}&amount=${total.toFixed(2)}`
        );
      } else {
        router.push(`/checkout/confirmation?order=${orderRef}`);
      }
    } catch (err: any) {
      setOrderError(err.message || 'Erro inesperado ao finalizar pedido.');
      setPlacingOrder(false);
    }
  };

  useEffect(() => { placeOrderRef.current = handlePlaceOrder; });

  return (
    <div className="bg-slate-50 text-slate-800 font-sans antialiased min-h-screen flex flex-col">
      {showDocModal && (
        <DocumentRequiredModal
          kind={docKind}
          onCancel={() => setShowDocModal(false)}
          onSaved={() => { setShowDocModal(false); void placeOrderRef.current(); }}
        />
      )}
      <Script src="https://sdk.mercadopago.com/js/v2" strategy="lazyOnload" />
      {googleMapsKey && (
        <Script
          src={`https://maps.googleapis.com/maps/api/js?key=${googleMapsKey}&libraries=places`}
          strategy="afterInteractive"
          onLoad={() => setIsGoogleLoaded(true)}
        />
      )}
      <Header />
      
      {/* Checkout Progress Banner */}
      <section className="bg-white border-b border-slate-200/80 py-4" data-purpose="checkout-stepper">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link href="/cart" className="text-slate-400 hover:text-slate-600 transition flex items-center gap-1 text-sm font-medium">
                <ChevronLeft size={16} /> Voltar ao carrinho
              </Link>
              <div className="h-4 w-px bg-slate-200"></div>
              <span className="text-xs font-semibold uppercase tracking-wider text-feira-700 bg-feira-50 px-2.5 py-0.5 rounded-md border border-feira-200">
                Passo 2 de 3
              </span>
            </div>
            <div className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <CheckCircle size={16} className="text-emerald-600" />
              <span>Sincronizado: Horário de Brasília (America/Sao_Paulo)</span>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Left Column */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Vendor Card */}
            <article className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/90 relative overflow-hidden" data-purpose="vendor-card">
              <div className="absolute -right-8 -top-8 w-32 h-32 bg-emerald-50 rounded-full blur-2xl pointer-events-none"></div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-gradient-to-br from-amber-500 to-citrus-600 rounded-2xl flex items-center justify-center text-white shadow-md font-bold text-xl">
                    🍉
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl font-bold text-slate-900 tracking-tight">{storeName}</h1>
                      <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-100/70 border border-emerald-300 px-2 py-0.5 rounded-full">
                        <CheckCircle size={12} className="mr-1" />
                        Feirante Oficial
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5">
                      {isLojaFisica ? 'Loja Física e Retirada' : 'Produtos Orgânicos e Frescos'} • {posCity || 'Quirinópolis'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/70 px-3.5 py-2 rounded-2xl text-xs">
                  <div className="flex items-center text-amber-500 font-bold">
                    ★ <span className="text-slate-800 ml-1">4.9</span>
                    <span className="text-slate-400 font-normal ml-0.5">(348)</span>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div className="flex items-center text-emerald-700 font-medium">
                    ⚡ Separação em até 40 min
                  </div>
                </div>
              </div>
            </article>

            {/* Delivery Mode Selector */}
            <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90" data-purpose="delivery-mode-selector">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <Truck size={20} className="text-feira-600" />
                Como prefere receber seus alimentos frescos?
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label 
                  className={`relative flex flex-col p-5 rounded-2xl border-2 cursor-pointer transition duration-200 ${deliveryMethod === 'delivery' ? 'border-feira-600 bg-feira-50/40 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'}`}
                  onClick={() => setDeliveryMethod('delivery')}
                >
                  <input type="radio" name="shipping_method" value="delivery" className="sr-only" checked={deliveryMethod === 'delivery'} readOnly />
                  <div className="flex justify-between items-start mb-2">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${deliveryMethod === 'delivery' ? 'bg-feira-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                      <Truck size={20} />
                    </div>
                    <span className="text-sm font-bold text-slate-900 bg-white px-3 py-1 rounded-full border border-slate-200 shadow-xs">R$ {freightValue.toFixed(2).replace('.', ',')}</span>
                  </div>
                  <div className="font-bold text-slate-900 text-base">Entrega em Domicílio</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">Embalado em caixa térmica ecológica, direto da banca para a sua porta.</p>
                  <div className="mt-3 inline-flex items-center text-[11px] font-semibold text-emerald-800 bg-emerald-100/80 px-2.5 py-1 rounded-lg w-fit">
                    🚚 Entrega expressa na região
                  </div>
                </label>

                <label 
                  className={`relative flex flex-col p-5 rounded-2xl border-2 cursor-pointer transition duration-200 ${deliveryMethod === 'pickup' ? 'border-feira-600 bg-feira-50/40 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'}`}
                  onClick={() => setDeliveryMethod('pickup')}
                >
                  <input type="radio" name="shipping_method" value="pickup" className="sr-only" checked={deliveryMethod === 'pickup'} readOnly />
                  <div className="flex justify-between items-start mb-2">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${deliveryMethod === 'pickup' ? 'bg-feira-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                      <Store size={20} />
                    </div>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">Grátis</span>
                  </div>
                  <div className="font-bold text-slate-900 text-base">Retirada no Local</div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">Pronto no balcão da loja física ou banca selecionada.</p>
                  <div className="mt-3 inline-flex items-center text-[11px] font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg w-fit">
                    📍 Sem taxa de entrega
                  </div>
                </label>
              </div>
            </section>

            {/* Address Section */}
            {deliveryMethod === 'delivery' && (
              <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90" data-purpose="addresses-section">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <MapPin size={20} className="text-feira-600" />
                      Endereço de Entrega
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">Selecione onde você gostaria que sua feira fosse entregue</p>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setIsAddAddressModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-feira-600 hover:bg-feira-700 text-white text-xs font-bold rounded-xl shadow-xs transition duration-200 active:scale-95"
                  >
                    <Plus size={16} /> Cadastrar novo endereço
                  </button>
                </div>

                {/* Selected Address Preview */}
                {addrStreet ? (
                  <div className="relative border-2 border-feira-600 bg-feira-50/20 rounded-2xl p-4.5 cursor-pointer flex flex-col justify-between shadow-xs transition hover:shadow-md">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle size={16} className="text-feira-600" />
                        <span className="font-bold text-sm text-slate-900">Endereço Principal</span>
                      </div>
                      <button type="button" onClick={() => setIsAddAddressModalOpen(true)} className="text-slate-400 hover:text-slate-600 text-xs font-medium p-1">Editar</button>
                    </div>
                    <div className="mt-3 text-xs text-slate-600 space-y-0.5 pl-6">
                      <p className="font-semibold text-slate-800">{addrStreet}, {addrNumber} {addrComplement}</p>
                      <p>{addrNeighborhood} - {addrCity} / {addrState}</p>
                      <p className="text-slate-400 font-mono text-[11px] pt-1">CEP: {customerCep}</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center p-6 border-2 border-dashed border-slate-300 rounded-2xl text-slate-500 text-sm">
                    Nenhum endereço definido. <button onClick={() => setIsAddAddressModalOpen(true)} className="text-feira-600 font-bold">Adicionar agora</button>.
                  </div>
                )}
              </section>
            )}

            {/* Schedule Section */}
            <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90" data-purpose="schedule-section">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Clock size={20} className="text-feira-600" />
                    Janela de Horário da Feira
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Seus itens são retirados das bancas poucos minutos antes deste intervalo</p>
                </div>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Colheita Fresca
                </span>
              </div>
              
              {loadingSchedule ? (
                <div className="flex justify-center p-4"><Loader2 className="animate-spin text-feira-600" /></div>
              ) : availableDates.length === 0 || (availableDates.length === 1 && !availableDates[0].date) ? (
                <div className="flex items-center gap-2.5 bg-amber-50 text-amber-700 rounded-2xl p-4 text-sm font-semibold">
                  <Info size={18} className="shrink-0" />
                  Esta banca ainda não configurou dias e horários de retirada. Fale com o feirante antes de finalizar.
                </div>
              ) : (
                <div className="space-y-4">
                  {renderCalendar()}

                  <div className="relative">
                    <select
                      value={selectedTime}
                      onChange={(e) => setSelectedTime(e.target.value)}
                      className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs appearance-none bg-white font-medium text-slate-700"
                    >
                      <option value="" disabled>Selecionar intervalo de tempo</option>
                      {availableTimes.map((t, i) => (
                        <option key={i} value={t}>{t}</option>
                      ))}
                    </select>
                    <ChevronDown size={20} className="text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}
            </section>
            
            {/* Payment Selection */}
            <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/90" data-purpose="payment-section">
              <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                <CreditCard size={20} className="text-feira-600" />
                Como você prefere pagar?
              </h2>
              
              <div className="space-y-4">
                {/* Saved Cards */}
                {savedCards.map(card => (
                  <label key={card.id} className={`group flex items-center p-4 rounded-2xl border cursor-pointer transition ${selectedPayment === card.id ? 'border-feira-600 bg-feira-50/20 shadow-xs' : 'border-slate-200 hover:border-slate-300'}`}>
                    <input type="radio" name="payment" checked={selectedPayment === card.id} onChange={() => setSelectedPayment(card.id)} className="w-4 h-4 text-feira-600 border-slate-300 focus:ring-feira-500 mr-4" />
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold mr-3" style={{ background: card.color }}>
                      {card.initials}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-slate-800">{card.label} **** {card.last4}</p>
                      <p className="text-[11px] text-emerald-600 font-semibold">{card.benefit}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!confirm(`Remover o cartão **** ${card.last4}?`)) return;
                        setSavedCards(prev => prev.filter(c => c.id !== card.id));
                        if (selectedPayment === card.id) setSelectedPayment('pix');
                        await deleteCardAction(card.id);
                      }}
                      title="Remover cartão"
                      className="opacity-0 group-hover:opacity-100 p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all shrink-0"
                    >
                      <Trash2 size={16} />
                    </button>
                  </label>
                ))}

                {/* Pix */}
                <label className={`flex items-center p-4 rounded-2xl border cursor-pointer transition ${selectedPayment === 'pix' ? 'border-feira-600 bg-feira-50/20 shadow-xs' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="radio" name="payment" checked={selectedPayment === 'pix'} onChange={() => setSelectedPayment('pix')} className="w-4 h-4 text-feira-600 border-slate-300 focus:ring-feira-500 mr-4" />
                  <div className="w-10 h-10 rounded-lg border border-[#00bdae] flex items-center justify-center mr-3">
                    <div className="w-4 h-4 bg-[#00bdae] rounded-[2px] transform rotate-45"></div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-slate-800 flex items-center gap-2">Pix <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold">Aprovação imediata</span></p>
                    <p className="text-[11px] text-slate-500">O código QR será gerado após confirmar.</p>
                  </div>
                </label>
                
                {/* Add New Card */}
                <button type="button" onClick={() => setIsAddCardModalOpen(true)} className="flex items-center w-full p-4 rounded-2xl border border-dashed border-slate-300 hover:bg-slate-50 hover:border-slate-400 transition cursor-pointer">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center mr-3">
                    <Plus size={20} />
                  </div>
                  <span className="text-sm font-bold text-slate-700">Novo cartão de crédito ou débito</span>
                </button>
              </div>
            </section>

          </div>

          {/* Right Column: Order Summary */}
          <aside className="lg:col-span-4" data-purpose="order-summary-sidebar">
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/90 sticky top-28 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-black text-slate-900">Resumo da compra</h2>
                <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2.5 py-1 rounded-full">{cartItems.length} produtos</span>
              </div>

              {/* Items */}
              <div className="space-y-3.5 max-h-56 overflow-y-auto pr-1 custom-scroll" data-purpose="cart-items-preview">
                {cartItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex-shrink-0 flex items-center justify-center overflow-hidden">
                      {item.imageUrl ? <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" /> : '🛒'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs font-bold text-slate-800 truncate">{item.title}</h3>
                      <p className="text-[11px] text-slate-400">{item.quantity}x Unidade</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-slate-900">R$ {(item.price * item.quantity).toFixed(2).replace('.', ',')}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Discount / Coupon */}
              <div className="pt-2 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">Cupom de desconto</label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-dashed border-emerald-500 rounded-xl px-3 py-2">
                    <span className="text-xs font-mono font-bold text-emerald-800 uppercase tracking-wide">{appliedCoupon.code}</span>
                    <button type="button" onClick={handleRemoveCoupon} className="text-xs font-bold text-emerald-700 hover:text-red-600 flex items-center gap-1 shrink-0">
                      <X size={13} /> Remover
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                      disabled={applyingCoupon}
                      placeholder="Digite seu cupom"
                      className="flex-1 text-xs font-mono font-bold bg-slate-50 border border-slate-200 text-slate-800 rounded-xl px-3 py-2 uppercase tracking-wide focus:ring-feira-500 focus:border-feira-500 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={applyingCoupon || !couponCode.trim()}
                      className="text-xs font-bold text-white bg-feira-600 hover:bg-feira-700 px-3 py-2 rounded-xl transition disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                    >
                      {applyingCoupon ? <Loader2 size={13} className="animate-spin" /> : 'Aplicar'}
                    </button>
                  </div>
                )}
                {couponError && <p className="text-[11px] text-red-500 font-semibold mt-1.5">{couponError}</p>}
              </div>

              {/* Value Table */}
              <div className="space-y-2.5 pt-4 border-t border-slate-100 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal dos produtos</span>
                  <span className="font-medium text-slate-900">R$ {baseCartValue.toFixed(2).replace('.', ',')}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span className="flex items-center gap-1">
                    Taxa de Entrega
                    <Info size={12} className="text-slate-400" />
                  </span>
                  <span className="font-semibold text-slate-900">
                    {deliveryMethod === 'delivery' ? `R$ ${freightValue.toFixed(2).replace('.', ',')}` : 'Grátis'}
                    {deliveryMethod === 'delivery' && weekendSurcharge > 0 && (
                      <span className="block text-[11px] font-medium text-slate-400 text-right">inclui {weekendTaxPct}% de fim de semana</span>
                    )}
                    {deliveryMethod === 'delivery' && rainSurcharge > 0 && (
                      <span className="block text-[11px] font-medium text-slate-400 text-right">inclui {rainTaxPct}% de dia de chuva</span>
                    )}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Desconto com cupom</span>
                    <span className="font-bold">- R$ {discountAmount.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
              </div>

              {/* Total */}
              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-baseline justify-between mb-1">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">Você pagará</span>
                    {discountAmount > 0 && (
                      <span className="text-xs text-slate-400 line-through">R$ {((deliveryMethod === 'delivery' ? baseCartValue + freightValue : baseCartValue)).toFixed(2).replace('.', ',')}</span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-3xl font-black text-slate-900 tracking-tight">
                      R$ {((deliveryMethod === 'delivery' ? baseCartValue + freightValue : baseCartValue) - discountAmount).toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                </div>
                {discountAmount > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-2 text-center mt-2">
                    <p className="text-xs font-bold text-emerald-800">🎉 Você economizou R$ {discountAmount.toFixed(2).replace('.', ',')} nesta compra!</p>
                  </div>
                )}
              </div>

              {orderError && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-sm font-semibold">
                  {orderError}
                </div>
              )}

              {/* Checkout Button */}
              <button 
                onClick={handlePlaceOrder}
                disabled={placingOrder}
                className="w-full py-4 bg-feira-600 hover:bg-feira-700 text-white font-black text-base rounded-2xl shadow-lg shadow-feira-600/25 transition duration-200 flex items-center justify-center gap-2 disabled:bg-slate-400 disabled:shadow-none"
              >
                {placingOrder ? <Loader2 size={20} className="animate-spin" /> : <span>Continuar para Pagamento</span>}
                {!placingOrder && <ChevronRight size={20} />}
              </button>

              <div className="flex items-center justify-center gap-4 pt-2 text-[11px] text-slate-400">
                <div className="flex items-center gap-1"><ShieldCheck size={14} className="text-emerald-600" /> Pagamento Seguro</div>
                <span>•</span>
                <div className="flex items-center gap-1"><CheckCircle size={14} className="text-emerald-600" /> Garantia de Frescor</div>
              </div>

            </div>
          </aside>
        </div>
      </main>

      {/* Address Modal */}
      {isAddAddressModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 sm:pt-[132px]" onClick={() => setIsAddAddressModalOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full h-full sm:h-auto sm:max-h-[calc(100vh-172px)] sm:w-[90vw] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between px-6 sm:px-10 py-6 border-b border-slate-100 bg-slate-50/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-feira-100 text-feira-700 flex items-center justify-center">
                  <MapPin size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-slate-900">Cadastrar novo endereço de entrega</h3>
                  <p className="text-xs text-slate-500">Preencha os dados de entrega para receber sua feira fresca</p>
                </div>
              </div>
              <button onClick={() => setIsAddAddressModalOpen(false)} className="w-9 h-9 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center">
                <X size={20} />
              </button>
            </div>

            <div className="px-6 sm:px-10 py-8 space-y-6 flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">CEP *</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        placeholder="00000-000"
                        value={formatCep(customerCep)}
                        onChange={(e) => setCustomerCep(e.target.value.replace(/\D/g, '').substring(0, 8))}
                        className="w-full text-sm font-mono rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs"
                      />
                      {cepLoading && <Loader2 size={16} className="absolute right-3 top-3 animate-spin text-feira-600" />}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (customerCep.length !== 8) return;
                        setCepLoading(true);
                        const result = await fetchCep(customerCep);
                        setCepLoading(false);
                        if (result) {
                          setAddrStreet(result.logradouro);
                          setAddrNeighborhood(result.bairro);
                          setAddrCity(result.localidade);
                          setAddrState(result.uf);
                          if (result.complemento) setAddrComplement(result.complemento);
                          calculateFreight();
                        }
                      }}
                      disabled={cepLoading || customerCep.length !== 8}
                      className="px-5 py-3 rounded-xl bg-feira-600 hover:bg-feira-700 text-white text-xs font-black shadow-md shadow-feira-600/20 transition disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                    >
                      <Search size={14} /> Buscar
                    </button>
                  </div>
                  {addrCity && (
                    <p className="text-[11px] text-feira-700 font-semibold mt-1.5 flex items-center gap-1">
                      <CheckCircle size={12} /> Preenchimento automático ativado
                    </p>
                  )}
                </div>
                <div className="md:col-span-7">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Nome de quem receberá *</label>
                  <input type="text" value={addrRecipientName} onChange={e => setAddrRecipientName(e.target.value)} placeholder="Nome completo" className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-9">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Rua / Logradouro *</label>
                  <input type="text" value={addrStreet} onChange={e => setAddrStreet(e.target.value)} className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs" />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Número *</label>
                  <input type="text" value={addrNumber} onChange={e => setAddrNumber(e.target.value)} className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-6">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Complemento (Apto, Bloco...)</label>
                  <input type="text" value={addrComplement} onChange={e => setAddrComplement(e.target.value)} placeholder="Ex: Apto 102, Bloco B" className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs" />
                </div>
                <div className="md:col-span-6">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Bairro *</label>
                  <input type="text" value={addrNeighborhood} onChange={e => setAddrNeighborhood(e.target.value)} className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-3 px-4 shadow-2xs" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-8">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Cidade *</label>
                  <input type="text" value={addrCity} readOnly className="w-full text-sm rounded-xl border-slate-300 bg-slate-50 py-3 px-4 shadow-2xs" />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">UF (Estado) *</label>
                  <input type="text" value={addrState} readOnly className="w-full text-sm rounded-xl border-slate-300 bg-slate-50 py-3 px-4 shadow-2xs" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">Tipo de Local</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {([
                    { value: 'casa' as const, label: 'Casa', icon: Home },
                    { value: 'trabalho' as const, label: 'Trabalho / Comercial', icon: Briefcase },
                    { value: 'outro' as const, label: 'Outro', icon: MapPinned },
                  ]).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAddrType(opt.value)}
                      className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-bold transition ${
                        addrType === opt.value ? 'border-feira-600 bg-feira-50 text-feira-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <opt.icon size={16} /> {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={addrIsPrimary} onChange={e => setAddrIsPrimary(e.target.checked)} className="w-4 h-4 text-feira-600 rounded border-slate-300 focus:ring-feira-500" />
                <span className="text-sm font-semibold text-slate-700">Salvar como endereço principal</span>
              </label>

              <div className="flex items-center justify-end gap-4 pt-6 border-t border-slate-100">
                <button type="button" onClick={() => setIsAddAddressModalOpen(false)} className="px-6 py-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition">
                  Cancelar
                </button>
                <button 
                  type="button" 
                  onClick={async () => {
                    const uid = localStorage.getItem('user_id');
                    if (uid && customerCep.length === 8 && addrStreet && addrNumber && addrNeighborhood && addrCity) {
                      await saveAddressAction({
                        userId: uid,
                        label: addrType,
                        street: addrStreet,
                        number: addrNumber,
                        complement: addrComplement,
                        neighborhood: addrNeighborhood,
                        city: addrCity,
                        state: addrState,
                        zipCode: customerCep,
                        isDefault: addrIsPrimary,
                      });
                    }
                    setIsAddAddressModalOpen(false);
                  }} 
                  className="px-8 py-3 rounded-xl bg-feira-600 hover:bg-feira-700 text-white text-xs font-black shadow-md shadow-feira-600/20"
                >
                  Salvar endereço
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Card Modal */}
      {isAddCardModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 sm:pt-[132px]" onClick={() => setIsAddCardModalOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full h-full sm:h-auto sm:max-h-[calc(100vh-172px)] sm:w-[90vw] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between px-6 sm:px-8 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-feira-100 text-feira-700 flex items-center justify-center">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Adicionar Novo Cartão de Crédito</h3>
                  <p className="text-xs text-slate-500">Transações criptografadas com segurança Mercado Pago</p>
                </div>
              </div>
              <button onClick={() => setIsAddCardModalOpen(false)} className="w-8 h-8 rounded-full bg-slate-200/60 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 sm:p-8 flex-1 overflow-y-auto">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center h-full">

                {/* Visual Card Representation — front + back, atualiza ao vivo.
                    Centralização via mx-auto num bloco de largura fixa, sem
                    flex+items-center (esse combo já quebrou a largura de
                    filhos em outro lugar do painel — evitando de propósito). */}
                <div className="lg:col-span-5 bg-slate-50 p-6 rounded-2xl border border-slate-200/60">
                <div className="mx-auto space-y-5" style={{ maxWidth: 384 }}>
                  <div
                    className="text-white rounded-2xl p-6 relative overflow-hidden shadow-2xl border border-slate-700/60"
                    style={{ background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 50%, #1e1b4b 100%)' }}
                  >
                    <div className="flex justify-between items-center mb-6">
                      <div className="w-11 h-8 rounded-md bg-amber-400/90 border border-amber-300"></div>
                      <span className="text-xs font-mono font-bold uppercase tracking-widest text-slate-300">{detectCardBrand(cardNumber)}</span>
                    </div>
                    <div className="font-mono text-lg sm:text-xl tracking-widest text-white mb-6 font-semibold">
                      {formatCardNumberMask(cardNumber)}
                    </div>
                    <div className="flex justify-between items-end text-xs">
                      <div className="flex-1 pr-2">
                        <span className="text-[9px] uppercase tracking-wider text-slate-400 block font-semibold">Nome do Titular</span>
                        <span className="font-semibold uppercase tracking-wide truncate block text-slate-100">{cardName || 'SEU NOME AQUI'}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] uppercase tracking-wider text-slate-400 block font-semibold">Validade</span>
                        <span className="font-mono font-bold text-slate-100">{cardExp || 'MM/AA'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-800 text-white rounded-2xl pt-4 pb-5 shadow-md border border-slate-700">
                    <div className="w-full h-9 bg-slate-950 mb-3"></div>
                    <div className="px-5 flex items-center justify-between">
                      <div className="flex-1 bg-white h-7 rounded-sm flex items-center justify-end px-3 mr-3">
                        <span className="font-mono text-xs font-bold text-slate-900 tracking-wider">{cardCvv ? '•'.repeat(cardCvv.length) : '•••'}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">CVV</span>
                    </div>
                    <div className="px-5 pt-3 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="flex items-center gap-1">🔒 Mercado Pago 256-bit SSL</span>
                      <span>Uso Pessoal</span>
                    </div>
                  </div>
                </div>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Número do Cartão *</label>
                    <input type="text" maxLength={19} value={cardNumber} onChange={e => setCardNumber(e.target.value)} placeholder="0000 0000 0000 0000" className="w-full text-sm font-mono rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5" />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Nome e Sobrenome do titular *</label>
                    <input type="text" value={cardName} onChange={e => setCardName(e.target.value)} placeholder="Como está impresso no cartão" className="w-full text-sm uppercase rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Data de Expiração (MM/AA) *</label>
                      <input type="text" maxLength={5} value={cardExp} onChange={e => setCardExp(e.target.value)} placeholder="12/28" className="w-full text-sm font-mono rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Código de Segurança (CVV) *</label>
                      <input type="password" maxLength={4} value={cardCvv} onChange={e => setCardCvv(e.target.value)} placeholder="123" className="w-full text-sm font-mono rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">CPF / CNPJ do Titular *</label>
                      <input type="text" maxLength={18} value={cardDocNumber} onChange={e => setCardDocNumber(e.target.value)} placeholder="000.000.000-00" className="w-full text-sm font-mono rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Tipo de Documento</label>
                      <select value={cardDocType} onChange={e => setCardDocType(e.target.value)} className="w-full text-sm rounded-xl border-slate-300 focus:border-feira-500 focus:ring-feira-500 py-2.5 px-3.5">
                        <option>CPF</option>
                        <option>CNPJ</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-5 border-t border-slate-100">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
                      <span className="text-[11px] font-medium">Mercado Pago • SSL 256 bits</span>
                    </div>
                    <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                     <button type="button" onClick={() => setIsAddCardModalOpen(false)} className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition w-full sm:w-auto">
                      Cancelar
                     </button>
                     <button
                       type="button"
                       disabled={isTokenizing}
                       onClick={async () => {
                         if (!(window as any).MercadoPago) { alert('SDK Mercado Pago não carregado.'); return; }
                         const pk = activeGateway?.public_key;
                         if (!pk) { alert('Chave Pública do Mercado Pago não configurada no painel de administração.'); return; }
                         setIsTokenizing(true);
                         try {
                           const mp = new (window as any).MercadoPago(pk);
                           const [month, year] = cardExp.split('/');
                           const response = await mp.createCardToken({
                             cardNumber: cardNumber.replace(/\D/g, ''),
                             cardholderName: cardName,
                             cardExpirationMonth: month,
                             cardExpirationYear: year?.length === 2 ? `20${year}` : year,
                             securityCode: cardCvv,
                             identificationType: cardDocType,
                             identificationNumber: cardDocNumber.replace(/\D/g, ''),
                           });
                           if (response && response.id) {
                             setCardToken(response.id);
                             const last4 = cardNumber.slice(-4);
                             const brand = detectCardBrand(cardNumber);

                             // Persiste de verdade (token + bandeira + final) — o
                             // número completo não é enviado, só existiu aqui no
                             // formulário local até a tokenização acima.
                             const saved = await saveCardAction({
                               brand,
                               last4,
                               holderName: cardName,
                               expiry: cardExp,
                               gatewayToken: response.id,
                               isDefault: savedCards.length === 0,
                             });

                             const newCardId = saved.success && saved.data ? saved.data.id : `card-${Date.now()}`;
                             setSavedCards(prev => [...prev, { id: newCardId, ...cardDisplayFor(brand, last4), gatewayToken: response.id }]);
                             setSelectedPayment(newCardId);
                             setIsAddCardModalOpen(false);
                           } else {
                             alert('Erro ao validar cartão.');
                           }
                         } catch (e) {
                           alert('Erro ao processar cartão.');
                           console.error(e);
                         } finally {
                           setIsTokenizing(false);
                         }
                       }}
                       className="px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-black shadow-md transition flex items-center justify-center gap-2"
                     >
                       {isTokenizing && <Loader2 size={16} className="animate-spin" />}
                       {isTokenizing ? 'Validando...' : 'Salvar Cartão'}
                     </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default CheckoutPage;
