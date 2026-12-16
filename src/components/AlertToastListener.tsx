'use client';

import { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';

const ALERT_TYPES = ['plan_expiring_soon', 'plan_overdue', 'plan_limit_reached'];

interface AlertNotification {
  id: string;
  title: string;
  message: string;
  type: string;
}

/**
 * Toast estilo mobile (snackbar fixo na base da tela) para alertas de
 * assinatura — vencimento próximo, vencida, ou limite do plano atingido.
 * Consome mktplace_feira_notifications (mesma tabela usada pelo cron de
 * vencimento e pelo checkPlanLimitAction), então funciona igual para
 * qualquer client futuro (web hoje, app Expo depois) que leia essa tabela.
 */
export default function AlertToastListener() {
  const [alerts, setAlerts] = useState<AlertNotification[]>([]);

  const loadAlerts = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from(getTableName('notifications'))
      .select('id, title, message, type')
      .eq('user_id', user.id)
      .eq('read', false)
      .in('type', ALERT_TYPES)
      .order('created_at', { ascending: false })
      .limit(3);

    setAlerts(data ?? []);
  }, []);

  useEffect(() => {
    loadAlerts();
    const interval = setInterval(loadAlerts, 60000);
    return () => clearInterval(interval);
  }, [loadAlerts]);

  const dismiss = async (id: string) => {
    setAlerts(prev => prev.filter(a => a.id !== id));
    await supabase.from(getTableName('notifications')).update({ read: true }).eq('id', id);
  };

  if (alerts.length === 0) return null;

  return (
    <div className="alert-toast-stack">
      {alerts.map(alert => (
        <div key={alert.id} className="alert-toast">
          <AlertTriangle size={20} className="alert-toast-icon" />
          <div className="alert-toast-body">
            <p className="alert-toast-title">{alert.title}</p>
            <p className="alert-toast-message">{alert.message}</p>
          </div>
          <button onClick={() => dismiss(alert.id)} className="alert-toast-dismiss" aria-label="Dispensar">
            <X size={16} />
          </button>
        </div>
      ))}

      <style jsx>{`
        .alert-toast-stack {
          position: fixed;
          left: 16px;
          right: 16px;
          bottom: 16px;
          z-index: 1000;
          display: flex;
          flex-direction: column;
          gap: 10px;
          max-width: 420px;
          margin: 0 auto;
        }
        @media (min-width: 768px) {
          .alert-toast-stack {
            left: auto;
            right: 24px;
            bottom: 24px;
          }
        }
        .alert-toast {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          background: #1b1c19;
          color: white;
          padding: 16px 18px;
          border-radius: 20px;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
          animation: alert-toast-in 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .alert-toast-icon {
          color: #ff7a22;
          flex-shrink: 0;
          margin-top: 2px;
        }
        .alert-toast-body {
          flex: 1;
          min-width: 0;
        }
        .alert-toast-title {
          font-weight: 900;
          font-size: 13px;
          margin: 0 0 2px;
        }
        .alert-toast-message {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
          line-height: 1.4;
        }
        .alert-toast-dismiss {
          background: rgba(255, 255, 255, 0.1);
          border: none;
          color: white;
          border-radius: 10px;
          padding: 6px;
          cursor: pointer;
          flex-shrink: 0;
        }
        .alert-toast-dismiss:hover {
          background: rgba(255, 255, 255, 0.2);
        }
        @keyframes alert-toast-in {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
