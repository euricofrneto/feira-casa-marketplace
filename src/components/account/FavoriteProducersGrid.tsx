'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Store, BadgeCheck, X, ExternalLink, ShoppingBag, Repeat, Receipt, CalendarDays, ImageOff } from 'lucide-react';
import FavoriteButton from '@/components/account/FavoriteButton';
import { brl } from '@/lib/orderStatus';
import type { FavoriteProducer } from '@/lib/accountData';

function slugify(str: string) {
  if (!str) return 'feirante';
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
}

// Os dados chegam prontos do servidor (SSR). Este componente só cuida da
// interação: abrir/fechar o modal do feirante.

function Logo({ producer, size }: { producer: FavoriteProducer; size: number }) {
  const common: React.CSSProperties = {
    width: size, height: size, borderRadius: '50%', border: '4px solid white',
    background: '#eef7f2', boxShadow: '0 2px 10px rgba(0,0,0,0.15)', overflow: 'hidden',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  };
  return (
    <div style={common}>
      {producer.logoUrl ? (
        <img src={producer.logoUrl} alt={`Logo de ${producer.stallName}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <Store size={size * 0.42} color="#125d30" />
      )}
    </div>
  );
}

function Banner({ producer, height }: { producer: FavoriteProducer; height: number | string }) {
  return (
    <div
      style={{
        height, width: '100%', position: 'relative', overflow: 'hidden',
        background: 'linear-gradient(135deg, #125d30 0%, #1e8e3e 55%, #8bc34a 100%)',
      }}
    >
      {producer.bannerUrl && (
        <img src={producer.bannerUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0 }} />
      )}
    </div>
  );
}

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function ProducerModal({ producer, onClose }: { producer: FavoriteProducer; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    // trava a rolagem da página por trás do modal
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(15, 23, 15, 0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Loja ${producer.stallName}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '90vw', height: '90vh', background: 'white', borderRadius: 24, overflow: 'hidden',
          display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.35)',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
        }}
      >
        {/* Banner + ações */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <Banner producer={producer} height="clamp(120px, 22vh, 220px)" />
          <div style={{ position: 'absolute', top: 16, right: 16, display: 'flex', gap: 10 }}>
            <Link
              href={`/feirantes/${slugify(producer.stallName)}`}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px', borderRadius: 99,
                background: 'white', color: '#125d30', fontWeight: 800, fontSize: 14, textDecoration: 'none',
                boxShadow: '0 2px 10px rgba(0,0,0,0.2)',
              }}
            >
              <ExternalLink size={16} /> Acessar loja
            </Link>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              style={{
                width: 42, height: 42, borderRadius: '50%', border: 'none', background: 'white', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.2)',
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Conteúdo com rolagem própria */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 clamp(20px, 4vw, 48px) 40px' }}>
          <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'flex-end', gap: 20, marginTop: -44, flexWrap: 'wrap' }}>
            <Logo producer={producer} size={104} />
            <div style={{ paddingBottom: 6, minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)', fontWeight: 800, color: '#1b1c19', display: 'flex', alignItems: 'center', gap: 8 }}>
                {producer.stallName}
                {producer.isVerified && <BadgeCheck size={22} color="#1e8e3e" />}
              </h2>
              {producer.bio && <p style={{ margin: '4px 0 0', color: '#707a6b', fontSize: 14, maxWidth: 640 }}>{producer.bio}</p>}
            </div>
          </div>

          {/* Resumo da sua relação com a banca */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '24px 0 8px' }}>
            {[
              { icon: <Receipt size={16} />, label: 'Pedidos', value: String(producer.ordersCount) },
              { icon: <ShoppingBag size={16} />, label: 'Total gasto', value: brl(producer.totalSpent) },
              { icon: <CalendarDays size={16} />, label: 'Última compra', value: fmtDate(producer.lastPurchaseAt) },
            ].map((s) => (
              <div key={s.label} style={{ background: '#f6f8f6', borderRadius: 16, padding: '12px 18px', minWidth: 150 }}>
                <p style={{ margin: 0, fontSize: 11, fontWeight: 800, color: '#707a6b', textTransform: 'uppercase', letterSpacing: 1, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {s.icon} {s.label}
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 18, fontWeight: 800, color: '#1b1c19' }}>{s.value}</p>
              </div>
            ))}
          </div>

          <h3 style={{ margin: '28px 0 16px', fontSize: 18, fontWeight: 800, color: '#1b1c19', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Repeat size={18} color="#125d30" /> O que você mais compra aqui
          </h3>

          {producer.topProducts.length === 0 ? (
            <div style={{ background: '#f6f8f6', borderRadius: 20, padding: 40, textAlign: 'center', color: '#707a6b' }}>
              <ShoppingBag size={36} style={{ opacity: 0.4, marginBottom: 8 }} />
              <p style={{ margin: 0, fontWeight: 700 }}>Você ainda não comprou desta banca.</p>
              <p style={{ margin: '4px 0 16px', fontSize: 14 }}>Quando comprar, os itens que você mais pede aparecem aqui.</p>
              <Link href={`/feirantes/${slugify(producer.stallName)}`} style={{ color: '#125d30', fontWeight: 800 }}>Ver produtos da loja</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
              {producer.topProducts.map((p, idx) => {
                const body = (
                  <>
                    <div style={{ aspectRatio: '4 / 3', background: '#f3f4f3', position: 'relative', overflow: 'hidden' }}>
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9aa59d' }}><ImageOff size={32} /></div>
                      )}
                      {idx === 0 && (
                        <span style={{ position: 'absolute', top: 10, left: 10, background: '#125d30', color: 'white', fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 99 }}>
                          Mais comprado
                        </span>
                      )}
                    </div>
                    <div style={{ padding: 14 }}>
                      <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: '#1b1c19', lineHeight: 1.3 }}>{p.title}</p>
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#707a6b', fontWeight: 600 }}>
                        {p.timesBought} {p.timesBought === 1 ? 'pedido' : 'pedidos'} · {p.quantity} {p.quantity === 1 ? 'unidade' : 'unidades'}
                      </p>
                      <p style={{ margin: '8px 0 0', fontSize: 15, fontWeight: 800, color: p.isActive ? '#125d30' : '#b26a00' }}>
                        {p.price !== null && p.isActive ? `${brl(p.price)}${p.unit ? ` / ${p.unit}` : ''}` : 'Indisponível no momento'}
                      </p>
                    </div>
                  </>
                );
                const boxStyle: React.CSSProperties = {
                  display: 'block', background: 'white', border: '1px solid #e8ece8', borderRadius: 18,
                  overflow: 'hidden', textDecoration: 'none', color: 'inherit',
                };
                return p.productId && p.isActive ? (
                  <Link key={p.productId} href={`/produto/${p.productId}`} style={boxStyle}>{body}</Link>
                ) : (
                  <div key={p.productId ?? p.title} style={{ ...boxStyle, opacity: 0.7 }}>{body}</div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function FavoriteProducersGrid({ producers }: { producers: FavoriteProducer[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = producers.find((p) => p.id === selectedId) ?? null;

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
        {producers.map((p) => (
          <div
            key={p.id}
            role="button"
            tabIndex={0}
            onClick={() => setSelectedId(p.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(p.id); } }}
            aria-label={`Ver detalhes de ${p.stallName}`}
            className="content-card"
            style={{ padding: 0, overflow: 'hidden', cursor: 'pointer', transition: 'box-shadow .2s, transform .2s' }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 8px 28px rgba(0,0,0,0.12)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.boxShadow = ''; e.currentTarget.style.transform = ''; }}
          >
            <div style={{ position: 'relative' }}>
              <Banner producer={p} height={112} />
              {/* O clique no coração não abre o modal (o FavoriteButton para a propagação). */}
              <div
                style={{
                  position: 'absolute', top: 10, right: 10, width: 38, height: 38, borderRadius: '50%',
                  background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                }}
              >
                <FavoriteButton kind="producer" targetId={p.id} size={18} />
              </div>
            </div>
            <div style={{ padding: '0 20px 20px' }}>
              <div style={{ position: 'relative', zIndex: 2, marginTop: -34, marginBottom: 10 }}>
                <Logo producer={p} size={68} />
              </div>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#1b1c19', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.stallName}</span>
                {p.isVerified && <BadgeCheck size={16} color="#1e8e3e" style={{ flexShrink: 0 }} />}
              </p>
              <p style={{ margin: '4px 0 14px', fontSize: 12, color: '#707a6b', fontWeight: 600 }}>
                {p.ordersCount > 0
                  ? `${p.ordersCount} ${p.ordersCount === 1 ? 'pedido' : 'pedidos'} · última compra ${fmtDate(p.lastPurchaseAt)}`
                  : 'Você ainda não comprou desta banca'}
              </p>
              <Link
                href={`/feirantes/${slugify(p.stallName)}`}
                onClick={(e) => e.stopPropagation()}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 99,
                  background: '#eef7f2', color: '#125d30', fontWeight: 800, fontSize: 13, textDecoration: 'none',
                }}
              >
                <ExternalLink size={14} /> Visitar loja
              </Link>
            </div>
          </div>
        ))}
      </div>

      {selected && <ProducerModal producer={selected} onClose={() => setSelectedId(null)} />}
    </>
  );
}
