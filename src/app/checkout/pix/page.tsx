'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle, Copy, Clock, Loader2, RefreshCw, XCircle } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

type PixStatus = 'loading' | 'waiting' | 'approved' | 'expired' | 'error';

const POLL_INTERVAL_MS = 4000;
const PIX_TIMEOUT_MS = 30 * 60 * 1000; // 30 min

export default function PixPage() {
  const router = useRouter();
  const params = useSearchParams();

  const orderId = params.get('order_id') ?? '';
  // Só aceita o formato atual (FC- + 12 caracteres); links antigos com o código
  // longo são ignorados e o código certo vem da API de status.
  const paramCode = params.get('order') ?? '';
  const [publicCode, setPublicCode] = useState(/^FC-[0-9A-Z]{12}$/.test(paramCode) ? paramCode : '');
  const amountParam = params.get('amount') ?? '0';
  const amount = parseFloat(amountParam);

  const [status, setStatus] = useState<PixStatus>('loading');
  const [qrCode, setQrCode] = useState('');
  const [qrBase64, setQrBase64] = useState('');
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [timeLeft, setTimeLeft] = useState('');
  const [copied, setCopied] = useState(false);
  const [mpPaymentId, setMpPaymentId] = useState('');
  const [errorDetail, setErrorDetail] = useState('');

  // ── Load Pix QR code ────────────────────────────────────────────────────────

  const loadPix = useCallback(async () => {
    if (!orderId) return;
    const customerEmail = localStorage.getItem('user_email') ?? 'cliente@feiracasa.com.br';

    try {
      const res = await fetch('/api/payment/pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, customer_email: customerEmail }),
      });

      const rawText = await res.text();
      let data: any = {};
      try { data = rawText ? JSON.parse(rawText) : {}; } catch { /* resposta não é JSON (ex: página de erro HTML) */ }

      if (!res.ok || data.error) {
        const base = `HTTP ${res.status} — ${data.error || rawText.slice(0, 300) || 'sem corpo de resposta'}`;
        setErrorDetail(data.raw ? `${base}\n\n${data.raw}` : base);
        setStatus('error');
        return;
      }

      setQrCode(data.qr_code ?? '');
      setQrBase64(data.qr_code_base64 ?? '');
      setMpPaymentId(data.mp_payment_id ?? '');
      if (data.expires_at) setExpiresAt(new Date(data.expires_at));
      setStatus('waiting');
    } catch (err: any) {
      setErrorDetail(`Erro de rede: ${err?.message || String(err)}`);
      setStatus('error');
    }
  }, [orderId, amount]);

  useEffect(() => { loadPix(); }, [loadPix]);

  // ── Countdown timer ─────────────────────────────────────────────────────────

  useEffect(() => {
    if (!expiresAt) return;

    const update = () => {
      const diff = expiresAt.getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft('00:00');
        setStatus('expired');
        return;
      }
      const totalSeconds = Math.floor(diff / 1000);
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      // O Mercado Pago costuma devolver expiração de 24h pro Pix — mostrar
      // isso como "1439:23" (minutos totais) fica ilegível; com hora,
      // vira "23:59:23", e sem hora continua "MM:SS" como antes.
      setTimeLeft(
        h > 0
          ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
          : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      );
    };

    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  // Fallback expiry when MP doesn't return date_of_expiration (sandbox)
  useEffect(() => {
    if (status !== 'waiting' || expiresAt) return;
    setExpiresAt(new Date(Date.now() + PIX_TIMEOUT_MS));
  }, [status, expiresAt]);

  // ── Poll payment status ─────────────────────────────────────────────────────

  useEffect(() => {
    if (status !== 'waiting' || !orderId) return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/payment/status?order_id=${orderId}`);
        const data = await res.json();
        if (data.public_code) setPublicCode(data.public_code);
        if (data.status === 'pago' || data.status === 'confirmado') {
          setStatus('approved');
          setTimeout(() => {
            router.push(`/checkout/confirmation?order=${data.public_code || publicCode}`);
          }, 2500);
        }
      } catch {
        // Silently ignore transient errors — keep polling
      }
    };

    poll();
    const id = setInterval(poll, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [status, orderId, publicCode, router]);

  // ── Copy to clipboard ───────────────────────────────────────────────────────

  const handleCopy = () => {
    if (!qrCode) return;
    navigator.clipboard.writeText(qrCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  };

  // ── Render helpers ──────────────────────────────────────────────────────────

  const formatAmount = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  if (status === 'loading') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', color: '#6c757d' }}>
            <Loader2 size={40} style={{ animation: 'spin 1s linear infinite', marginBottom: '16px' }} />
            <p>Gerando Pix...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (status === 'approved') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <CheckCircle size={64} color="#00a650" style={{ marginBottom: '16px' }} />
            <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#333', marginBottom: '8px' }}>Pagamento confirmado!</h1>
            <p style={{ color: '#6c757d' }}>Redirecionando para confirmação do pedido...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (status === 'expired' || status === 'error') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Header />
        <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', maxWidth: '400px' }}>
            <XCircle size={64} color="#e53e3e" style={{ marginBottom: '16px' }} />
            <h1 style={{ fontSize: '24px', fontWeight: 700, color: '#333', marginBottom: '8px' }}>
              {status === 'expired' ? 'Pix expirado' : 'Erro ao gerar Pix'}
            </h1>
            <p style={{ color: '#6c757d', marginBottom: '24px' }}>
              {status === 'expired'
                ? 'O QR Code expirou. Gere um novo para continuar.'
                : 'Não foi possível gerar o QR Code. Tente novamente.'}
            </p>
            {status === 'error' && errorDetail && (
              <pre style={{ color: '#e53e3e', fontSize: '12px', fontFamily: 'monospace', background: '#fff5f5', border: '1px solid #fed7d7', borderRadius: '8px', padding: '10px', marginBottom: '24px', textAlign: 'left', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '220px', overflowY: 'auto' }}>
                {errorDetail}
              </pre>
            )}
            <button
              onClick={() => { setStatus('loading'); loadPix(); }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '8px',
                background: '#00bdae', color: 'white', border: 'none',
                borderRadius: '8px', padding: '12px 28px', fontSize: '16px',
                fontWeight: 600, cursor: 'pointer',
              }}
            >
              <RefreshCw size={18} /> Gerar novo Pix
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#f8f9fa' }}>
      <Header />
      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px' }}>
        <div style={{ width: '100%', maxWidth: '480px' }}>

          {/* Header card */}
          <div style={{ background: 'white', borderRadius: '16px', padding: '32px', textAlign: 'center', marginBottom: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', border: '2px solid #00bdae', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <div style={{ width: '28px', height: '28px', background: '#00bdae', borderRadius: '4px', transform: 'rotate(45deg)' }} />
            </div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#333', marginBottom: '4px' }}>Pague com Pix</h1>
            <p style={{ color: '#6c757d', fontSize: '14px', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
              {publicCode && <>Pedido <strong style={{ overflowWrap: 'anywhere' }}>{publicCode}</strong> · </>}
              <strong style={{ color: '#333' }}>{formatAmount(amount)}</strong>
            </p>
          </div>

          {/* QR Code */}
          <div style={{ background: 'white', borderRadius: '16px', padding: '32px', textAlign: 'center', marginBottom: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            {qrBase64 ? (
              <img
                src={`data:image/png;base64,${qrBase64}`}
                alt="QR Code Pix"
                style={{ width: '220px', height: '220px', margin: '0 auto', display: 'block' }}
              />
            ) : (
              <div style={{ width: '220px', height: '220px', background: '#f0f0f0', borderRadius: '8px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#aaa', fontSize: '13px' }}>
                QR Code indisponível
              </div>
            )}

            {/* Timer */}
            {timeLeft && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginTop: '20px', color: '#e53e3e', fontWeight: 600 }}>
                <Clock size={16} />
                <span>Expira em {timeLeft}</span>
              </div>
            )}
          </div>

          {/* Copy paste code */}
          {qrCode && (
            <div style={{ background: 'white', borderRadius: '16px', padding: '24px', marginBottom: '16px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
              <p style={{ fontSize: '13px', color: '#6c757d', marginBottom: '12px', fontWeight: 500 }}>
                Ou copie o código Pix:
              </p>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'stretch' }}>
                <div
                  style={{
                    flex: 1, padding: '12px 14px', background: '#f8f9fa', borderRadius: '8px',
                    border: '1px solid #e9ecef', fontSize: '12px', color: '#495057',
                    wordBreak: 'break-all', fontFamily: 'monospace', lineHeight: 1.5,
                    maxHeight: '80px', overflowY: 'auto',
                  }}
                >
                  {qrCode}
                </div>
                <button
                  onClick={handleCopy}
                  title="Copiar código"
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    background: copied ? '#00a650' : '#00bdae',
                    color: 'white', border: 'none', borderRadius: '8px',
                    padding: '0 18px', fontWeight: 600, fontSize: '14px',
                    cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background 0.2s',
                  }}
                >
                  {copied ? <CheckCircle size={16} /> : <Copy size={16} />}
                  {copied ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            </div>
          )}

          {/* Instructions */}
          <div style={{ background: 'white', borderRadius: '16px', padding: '24px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <p style={{ fontSize: '13px', fontWeight: 600, color: '#333', marginBottom: '12px' }}>Como pagar:</p>
            <ol style={{ paddingLeft: '20px', margin: 0, color: '#6c757d', fontSize: '13px', lineHeight: '2' }}>
              <li>Abra o app do seu banco</li>
              <li>Escolha a opção <strong>Pix</strong> e escaneie o QR Code</li>
              <li>Confirme o pagamento de <strong>{formatAmount(amount)}</strong></li>
              <li>Pronto — seu pedido será confirmado automaticamente</li>
            </ol>
          </div>

        </div>
      </main>
      <Footer />

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
