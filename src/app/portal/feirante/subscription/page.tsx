'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Check, Zap, Star, ShieldCheck, Crown, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchAvailablePlansAction } from '@/actions/subscription_plans';
import { fetchMySubscriptionAction, changeSubscriptionPlanAction } from '@/actions/subscriptions';
import { fetchProductsAction } from '@/actions/products';
import { fetchMyPointsAction } from '@/actions/pos_management';
import { withAuthRetry } from '@/lib/clientRetry';

const PLAN_ICONS = [ShieldCheck, Star, Crown, Zap];

function fmtPrice(price: number, recurrence: string) {
  if (price === 0) return 'Grátis';
  return `${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price)}/${recurrence === 'mensal' ? 'mês' : recurrence}`;
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
}

export default function SubscriptionPage() {
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<any[]>([]);
  const [mySub, setMySub] = useState<any>(null);
  const [itemsUsed, setItemsUsed] = useState(0);
  const [stallsUsed, setStallsUsed] = useState(0);
  const [changingId, setChangingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [plansRes, subRes, productsRes] = await Promise.all([
      withAuthRetry(() => fetchAvailablePlansAction('feirante')),
      withAuthRetry(fetchMySubscriptionAction),
      withAuthRetry(fetchProductsAction),
    ]);
    if (plansRes.success) setPlans(plansRes.data);
    if (subRes.success) setMySub(subRes.data);
    if (productsRes.success) setItemsUsed((productsRes.data ?? []).length);

    const { data: authData } = await supabase.auth.getUser();
    const userId = authData.user?.id;
    if (userId) {
      const posRes = await withAuthRetry(() => fetchMyPointsAction(userId));
      if (posRes.success) setStallsUsed((posRes.data ?? []).length);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleChangePlan = async (planId: string) => {
    setChangingId(planId);
    const res = await withAuthRetry(() => changeSubscriptionPlanAction(planId));
    setChangingId(null);
    if (res.success) loadAll();
    else alert(res.error || 'Erro ao mudar de plano.');
  };

  const currentPlanId = mySub?.plan?.id;
  const limits = mySub?.plan?.limits ?? {};

  if (loading) {
    return (
      <div className="subscription-container" style={{ display: 'flex', justifyContent: 'center', paddingTop: '80px' }}>
        <Loader2 size={32} className="animate-spin" style={{ color: 'var(--leaf-green)' }} />
      </div>
    );
  }

  return (
    <div className="subscription-container">
      <header className="page-header">
        <h1>Minha Assinatura</h1>
        <p>Escolha o plano ideal para escalar suas vendas na feira</p>
      </header>

      {mySub ? (
        <div className="current-plan-banner">
          <div className="plan-info">
            <span className="label">Plano Atual</span>
            <h2>{mySub.plan?.name || '—'}</h2>
            <p>Próxima renovação: {fmtDate(mySub.next_billing_date)}</p>
          </div>
          <div className="plan-badge">{mySub.status === 'ativo' ? 'Ativo' : mySub.status}</div>
        </div>
      ) : (
        <div className="current-plan-banner">
          <div className="plan-info">
            <span className="label">Sem plano atribuído</span>
            <h2>Escolha um plano abaixo</h2>
          </div>
        </div>
      )}

      {mySub && (limits.max_items != null || limits.max_stalls != null) && (
        <div className="usage-grid">
          {limits.max_items != null && (
            <div className="usage-card">
              <p className="usage-label">Itens Cadastrados</p>
              <p className="usage-value">{itemsUsed} de {limits.max_items}</p>
              <div className="usage-bar"><div className="usage-fill" style={{ width: `${Math.min(100, (itemsUsed / limits.max_items) * 100)}%` }} /></div>
            </div>
          )}
          {limits.max_stalls != null && (
            <div className="usage-card">
              <p className="usage-label">Barracas / Pontos de Venda</p>
              <p className="usage-value">{stallsUsed} de {limits.max_stalls}</p>
              <div className="usage-bar"><div className="usage-fill" style={{ width: `${Math.min(100, (stallsUsed / limits.max_stalls) * 100)}%` }} /></div>
            </div>
          )}
        </div>
      )}

      <div className="plans-grid">
        {plans.map((plan, i) => {
          const Icon = PLAN_ICONS[i % PLAN_ICONS.length];
          const isCurrent = plan.id === currentPlanId;
          return (
            <div key={plan.id} className={`plan-card ${!isCurrent && i === 1 ? 'recommended' : ''}`}>
              {!isCurrent && i === 1 && <div className="recommended-tag">MAIS POPULAR</div>}
              <div className="plan-icon"><Icon size={32} /></div>
              <h3>{plan.name}</h3>
              <div className="price">{fmtPrice(Number(plan.price), plan.recurrence)}</div>
              <ul className="features">
                {(plan.features ?? []).map((f: string) => (
                  <li key={f}><Check size={16} /> {f}</li>
                ))}
              </ul>
              <button
                className={`plan-btn ${isCurrent ? 'current' : ''}`}
                disabled={isCurrent || changingId === plan.id}
                onClick={() => handleChangePlan(plan.id)}
              >
                {changingId === plan.id ? 'Alterando...' : isCurrent ? 'Seu Plano Atual' : 'Mudar para este plano'}
              </button>
            </div>
          );
        })}
        {plans.length === 0 && (
          <p style={{ color: '#888', textAlign: 'center', gridColumn: '1 / -1' }}>Nenhum plano disponível no momento.</p>
        )}
      </div>

      <section className="faq-section">
        <h2>Perguntas Frequentes</h2>
        <div className="faq-grid">
          <div className="faq-item">
            <h4>Como funcionam as taxas?</h4>
            <p>As taxas são descontadas automaticamente de cada venda realizada na plataforma.</p>
          </div>
          <div className="faq-item">
            <h4>Posso cancelar a qualquer momento?</h4>
            <p>Sim, você pode cancelar ou mudar de plano sem fidelidade ou multas.</p>
          </div>
        </div>
      </section>

      <style jsx>{`
        .subscription-container {
          padding: 20px;
          max-width: 1200px;
        }
        .page-header {
          margin-bottom: 40px;
        }
        h1 {
          font-size: 28px;
          margin-bottom: 8px;
        }
        .page-header p {
          color: #666;
        }
        .current-plan-banner {
          background: white;
          padding: 32px;
          border-radius: 24px;
          border: 1px solid #eee;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 32px;
        }
        .plan-info h2 {
          font-size: 24px;
          margin: 8px 0;
          color: var(--leaf-green);
        }
        .plan-info p {
          color: #888;
          font-size: 14px;
        }
        .plan-badge {
          background: #eef7f2;
          color: var(--leaf-green);
          padding: 8px 16px;
          border-radius: 10px;
          font-weight: 700;
          font-size: 13px;
        }
        .usage-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 20px;
          margin-bottom: 60px;
        }
        .usage-card {
          background: white;
          padding: 20px 24px;
          border-radius: 20px;
          border: 1px solid #eee;
        }
        .usage-label {
          font-size: 11px;
          font-weight: 900;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #999;
          margin-bottom: 6px;
        }
        .usage-value {
          font-size: 18px;
          font-weight: 900;
          color: #1b1c19;
          margin-bottom: 10px;
        }
        .usage-bar {
          height: 6px;
          background: #f0f0f0;
          border-radius: 100px;
          overflow: hidden;
        }
        .usage-fill {
          height: 100%;
          background: var(--leaf-green);
          border-radius: 100px;
        }
        .plans-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 32px;
          margin-bottom: 80px;
        }
        .plan-card {
          background: white;
          padding: 40px;
          border-radius: 32px;
          border: 2px solid #eee;
          position: relative;
          display: flex;
          flex-direction: column;
        }
        .plan-card.recommended {
          border-color: #ff7a22;
          transform: scale(1.05);
          box-shadow: 0 20px 40px rgba(0,0,0,0.08);
          z-index: 2;
        }
        .recommended-tag {
          position: absolute;
          top: -15px;
          left: 50%;
          transform: translateX(-50%);
          background: #ff7a22;
          color: white;
          padding: 8px 20px;
          border-radius: 100px;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 1.5px;
          box-shadow: 0 4px 12px rgba(255, 122, 34, 0.3);
        }
        .plan-icon {
          color: var(--leaf-green);
          margin-bottom: 24px;
        }
        .plan-card h3 {
          font-size: 24px;
          font-weight: 900;
          margin-bottom: 12px;
          color: #1b1c19;
        }
        .price {
          font-size: 32px;
          font-weight: 900;
          margin-bottom: 32px;
          color: var(--leaf-green);
        }
        .features {
          list-style: none;
          margin-bottom: 40px;
          flex: 1;
        }
        .features li {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
          font-size: 14px;
          color: #555;
        }
        .features li :global(svg) {
          color: var(--leaf-green);
          flex-shrink: 0;
        }
        .plan-btn {
          width: 100%;
          padding: 18px;
          border-radius: 20px;
          border: none;
          font-weight: 800;
          font-size: 14px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          cursor: pointer;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
        }
        .plan-card .plan-btn:not(.current) {
          background: #ff7a22;
          color: white;
          box-shadow: 0 4px 14px rgba(255, 122, 34, 0.3);
        }
        .plan-card .plan-btn:not(.current):hover {
          background: #e66a1a;
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(255, 122, 34, 0.4);
        }
        .plan-btn.current {
          background: #f0faf4 !important;
          color: #125d30 !important;
          border: 1px solid #c9e7d4 !important;
          box-shadow: none !important;
          cursor: default;
        }
        .plan-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .faq-section h2 {
          margin-bottom: 32px;
        }
        .faq-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 40px;
        }
        .faq-item h4 {
          font-size: 16px;
          margin-bottom: 8px;
        }
        .faq-item p {
          color: #666;
          line-height: 1.6;
        }

        @media (max-width: 1000px) {
          .plans-grid {
            grid-template-columns: 1fr;
          }
          .plan-card.recommended {
            transform: none;
          }
        }

        @media (max-width: 640px) {
          .subscription-container {
            padding: 16px;
          }
          .page-header {
            margin-bottom: 24px;
          }
          h1 {
            font-size: 22px;
          }
          .current-plan-banner {
            flex-direction: column;
            align-items: flex-start;
            gap: 16px;
            padding: 20px;
          }
          .usage-grid {
            grid-template-columns: 1fr;
            margin-bottom: 32px;
          }
          .plan-card {
            padding: 24px;
          }
          .faq-grid {
            grid-template-columns: 1fr;
            gap: 24px;
          }
        }
      `}</style>
    </div>
  );
}
