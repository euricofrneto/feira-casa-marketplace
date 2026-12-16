'use client';

import React, { useEffect, useState } from 'react';
import { Tag, Clock, Info, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('mktplace_feira_coupons')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) {
          setCoupons(data.map(c => ({
            code: c.code,
            description: c.discount_type === 'percent' ? `${c.value || 0}% de desconto` : `R$ ${c.value || 0} de desconto`,
            expiry: c.expires_at ? new Date(c.expires_at).toLocaleDateString('pt-BR') : 'Validade indeterminada',
            minPurchase: c.min_purchase ? `Min: R$ ${c.min_purchase}` : 'Sem valor mínimo',
            status: c.active ? 'active' : 'expired'
          })));
        }
        setLoading(false);
      });
  }, []);

  return (
    <>
      <div className="content-card">
        <div className="card-header">
          <h2>Meus Cupons</h2>
          <div className="add-coupon">
            <input type="text" placeholder="Tem um código?" />
            <button>Resgatar</button>
          </div>
        </div>

      <div className="coupons-list">
        {loading ? (
          <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-[#125d30]" size={32} /></div>
        ) : coupons.length > 0 ? (
          coupons.map((coupon, idx) => (
            <div key={idx} className={`coupon-card ${coupon.status}`}>
              <div className="coupon-left">
                <div className="icon-circle">
                  <Tag size={24} />
                </div>
                <div className="coupon-main">
                  <div className="code-row">
                    <span className="code">{coupon.code}</span>
                    {coupon.status === 'active' && <span className="status-badge">Ativo</span>}
                  </div>
                  <h3>{coupon.description}</h3>
                  <div className="coupon-meta">
                    <span><Clock size={12} /> Expira em: {coupon.expiry}</span>
                    <span><Info size={12} /> {coupon.minPurchase}</span>
                  </div>
                </div>
              </div>
              <div className="coupon-right">
                <button disabled={coupon.status === 'expired'}>
                  {coupon.status === 'active' ? 'Copiar Código' : 'Indisponível'}
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="py-12 text-center text-gray-500">Nenhum cupom disponível no momento.</div>
        )}
      </div>
      </div>

      <style jsx>{`
        .content-card { background: white; padding: 32px; border-radius: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); }
        .card-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 32px; }
        .card-header h2 { font-size: 20px; color: #1b1c19; margin: 0; }
        .add-coupon {
          display: flex;
          gap: 8px;
          background: #f5f5f5;
          padding: 4px;
          border-radius: 12px;
          flex: 1 1 240px;
          max-width: 100%;
        }
        .add-coupon input {
          background: transparent;
          border: none;
          padding: 8px 16px;
          font-size: 14px;
          min-width: 0;
          flex: 1;
          color: #333;
        }
        .add-coupon input::placeholder {
          color: #999;
        }
        .add-coupon button {
          background: #125d30;
          color: white;
          border: none;
          padding: 8px 20px;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
          flex-shrink: 0;
          white-space: nowrap;
        }
        .coupons-list {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .coupon-card {
          background: white;
          border-radius: 24px;
          border: 1px solid #eee;
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          overflow: hidden;
          transition: transform 0.2s;
        }
        .coupon-card:hover {
          transform: translateX(5px);
        }
        .coupon-card.expired {
          opacity: 0.6;
          filter: grayscale(1);
        }
        .coupon-left {
          padding: 24px;
          display: flex;
          gap: 20px;
          flex: 1 1 240px;
          min-width: 0;
        }
        .icon-circle {
          width: 56px;
          height: 56px;
          background: #fdf2f0;
          color: var(--market-orange);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .coupon-main {
          min-width: 0;
          flex: 1;
        }
        .code-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px 12px;
          margin-bottom: 8px;
        }
        .code {
          font-family: monospace;
          font-size: 18px;
          font-weight: 800;
          color: var(--text-main);
          letter-spacing: 1px;
        }
        .status-badge {
          background: #eef7f2;
          color: var(--leaf-green);
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 6px;
        }
        h3 {
          font-size: 15px;
          color: #555;
          margin-bottom: 12px;
        }
        .coupon-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 12px 20px;
          font-size: 12px;
          color: #888;
        }
        .coupon-meta span {
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
        }
        .coupon-right {
          background: #fafafa;
          border-left: 2px dashed #eee;
          flex: 0 0 160px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .coupon-right button {
          background: white;
          border: 1px solid #125d30;
          color: #125d30;
          padding: 10px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          width: 100%;
        }
        .coupon-right button:disabled {
          border-color: #ddd;
          color: #999;
          cursor: not-allowed;
        }

        /* Abaixo de 640px: cupom vira card empilhado — ação some da coluna
           lateral fixa (que sempre vazava/cortava em telas estreitas) e
           passa a ser uma faixa inteira abaixo dos dados do cupom. */
        @media (max-width: 640px) {
          .card-header { flex-direction: column; align-items: stretch; }
          .add-coupon { width: 100%; }

          .coupon-left { padding: 20px; flex-basis: 100%; }
          .coupon-right {
            flex-basis: 100%;
            border-left: none;
            border-top: 2px dashed #eee;
            padding: 16px 20px;
          }
        }
      `}</style>
    </>
  );
}
