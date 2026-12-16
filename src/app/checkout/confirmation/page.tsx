'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { CheckCircle, Package, ArrowRight, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

function ConfirmationContent() {
  const searchParams = useSearchParams();
  // Só exibe o formato atual (FC- + 12 caracteres); links antigos com o código longo mostram '—'.
  const rawOrder = searchParams.get('order') || '';
  const orderNumber = /^FC-[0-9A-Z]{12}$/.test(rawOrder) ? rawOrder : '—';
  const userName = typeof window !== 'undefined' ? localStorage.getItem('user_name') || '' : '';
  const firstName = userName.split(' ')[0];

  return (
    <div style={{ backgroundColor: 'var(--background)' }}>
      <Header />
      <main className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
        <div style={{
          maxWidth: '560px', margin: '0 auto', background: 'white',
          padding: '48px', borderRadius: '32px',
          boxShadow: '0 4px 32px rgba(0,0,0,0.08)',
        }}>
          <div style={{ width: 80, height: 80, background: '#eef7f2', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <CheckCircle size={48} color="#0e6b17" />
          </div>
          <h1 style={{ fontFamily: 'var(--font-plus-jakarta)', fontSize: '28px', fontWeight: 800, marginBottom: '8px', color: '#1b1c19' }}>
            Pedido Confirmado!
          </h1>
          <p style={{ color: '#707a6f', fontSize: '16px', marginBottom: '8px' }}>
            {firstName ? `Obrigado, ${firstName}!` : 'Obrigado!'} Seu pedido foi recebido e já está sendo preparado.
          </p>
          <div style={{ background: '#f8f9f8', borderRadius: '16px', padding: '16px 24px', margin: '24px 0', display: 'inline-block', maxWidth: '100%', boxSizing: 'border-box' }}>
            <p style={{ fontSize: '12px', fontWeight: 700, color: '#707a6f', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>Número do Pedido</p>
            <p style={{ fontSize: '22px', fontWeight: 800, color: '#0e6b17', letterSpacing: '2px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>{orderNumber}</p>
          </div>
          <p style={{ color: '#aaa', fontSize: '13px', marginBottom: '32px' }}>
            Você receberá atualizações de status por e-mail e WhatsApp.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Link href="/account/orders" style={{ textDecoration: 'none' }}>
              <button style={{ width: '100%', background: '#0e6b17', color: 'white', border: 'none', borderRadius: '16px', padding: '16px 24px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <Package size={18} /> Acompanhar Pedido <ArrowRight size={16} />
              </button>
            </Link>
            <Link href="/" style={{ textDecoration: 'none' }}>
              <button style={{ width: '100%', background: 'transparent', color: '#0e6b17', border: '2px solid #0e6b17', borderRadius: '16px', padding: '14px 24px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <ShoppingBag size={18} /> Continuar Comprando
              </button>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function ConfirmationPage() {
  return (
    <Suspense fallback={<div style={{ textAlign: 'center', padding: '120px' }}>Carregando...</div>}>
      <ConfirmationContent />
    </Suspense>
  );
}
