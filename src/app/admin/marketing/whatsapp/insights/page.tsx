'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ChevronRight, Loader2, MessageCircle, Clock, ThumbsUp, ThumbsDown,
  Lightbulb, Smile, Meh, Frown, BarChart3, Zap, ShieldCheck,
} from 'lucide-react';
import { fetchWhatsappInsightsAction, fetchConversationsAction } from '@/actions/whatsapp_business';
import { withAuthRetry } from '@/lib/clientRetry';

const FEEDBACK_META: Record<string, { label: string; icon: any; color: string }> = {
  elogio: { label: 'Elogios', icon: ThumbsUp, color: 'text-green-600 bg-green-50' },
  reclamacao: { label: 'Reclamações', icon: ThumbsDown, color: 'text-red-600 bg-red-50' },
  sugestao: { label: 'Sugestões', icon: Lightbulb, color: 'text-yellow-600 bg-yellow-50' },
};

const SENTIMENT_META: Record<string, { label: string; icon: any; color: string }> = {
  positivo: { label: 'Positivo', icon: Smile, color: 'text-green-600 bg-green-50' },
  neutro: { label: 'Neutro', icon: Meh, color: 'text-gray-500 bg-gray-50' },
  negativo: { label: 'Negativo', icon: Frown, color: 'text-red-600 bg-red-50' },
};

const PERIOD_OPTIONS = [
  { label: '7 dias', value: 7 },
  { label: '30 dias', value: 30 },
  { label: '90 dias', value: 90 },
];

export default function WhatsappInsightsPage() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);
  const [insights, setInsights] = useState<any>(null);

  const [feedbackFilter, setFeedbackFilter] = useState<string | null>(null);
  const [loadingMural, setLoadingMural] = useState(false);
  const [muralConversations, setMuralConversations] = useState<any[]>([]);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    const res = await withAuthRetry(() => fetchWhatsappInsightsAction(period));
    if (res.success) setInsights(res.data);
    setLoading(false);
  }, [period]);

  useEffect(() => { loadInsights(); }, [loadInsights]);

  const loadMural = useCallback(async (tag: string | null) => {
    setLoadingMural(true);
    const res = await withAuthRetry(() => fetchConversationsAction(tag ? { feedbackTag: tag } : undefined));
    if (res.success) setMuralConversations(tag ? res.data : res.data.filter((c: any) => !!c.feedback_tag));
    setLoadingMural(false);
  }, []);

  useEffect(() => { loadMural(feedbackFilter); }, [feedbackFilter, loadMural]);

  const maxPorDia = insights?.mensagensPorDia?.length
    ? Math.max(...insights.mensagensPorDia.map((d: any) => d.count))
    : 0;

  return (
    <div className="space-y-6 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/marketing/comunicacao" className="hover:text-green-700 transition-colors">Comunicação</Link>
        <ChevronRight size={14} />
        <Link href="/admin/marketing/whatsapp/configuracao" className="hover:text-green-700 transition-colors">WhatsApp</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Insights</span>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight">Insights & Feedback</h1>
          <p className="text-gray-500 font-medium mt-1">Métricas de volume, tempo de resposta, sentimento e feedback das conversas.</p>
        </div>
        <div className="flex gap-2">
          {PERIOD_OPTIONS.map(p => (
            <button key={p.value} onClick={() => setPeriod(p.value)}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${period === p.value ? 'bg-green-700 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24"><Loader2 size={28} className="animate-spin text-green-700" /></div>
      ) : !insights ? (
        <div className="bg-white rounded-[28px] border border-gray-100 p-16 text-center">
          <p className="text-sm text-gray-400 font-bold">Não foi possível carregar os insights.</p>
        </div>
      ) : (
        <>
          {/* Cards de métricas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
              <div className="w-10 h-10 bg-green-50 text-green-700 rounded-2xl flex items-center justify-center mb-4"><MessageCircle size={18} /></div>
              <p className="text-3xl font-black text-gray-900">{insights.totalConversas}</p>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Conversas no período</p>
            </div>
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
              <div className="w-10 h-10 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center mb-4"><BarChart3 size={18} /></div>
              <p className="text-3xl font-black text-gray-900">{insights.totalMensagens}</p>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Mensagens no período</p>
            </div>
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
              <div className="w-10 h-10 bg-purple-50 text-purple-700 rounded-2xl flex items-center justify-center mb-4"><Clock size={18} /></div>
              <p className="text-3xl font-black text-gray-900">
                {insights.avgResponseMinutes !== null ? `${insights.avgResponseMinutes} min` : '—'}
              </p>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Tempo médio de 1ª resposta</p>
            </div>
            <div className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
              <div className="w-10 h-10 bg-yellow-50 text-yellow-700 rounded-2xl flex items-center justify-center mb-4"><Zap size={18} /></div>
              <p className="text-3xl font-black text-gray-900">
                {Object.values(insights.feedbackCounts || {}).reduce((s: number, v: any) => s + v, 0)}
              </p>
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mt-1">Conversas com feedback</p>
            </div>
          </div>

          {/* Mensagens por dia */}
          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest mb-5">Mensagens por dia</h2>
            {insights.mensagensPorDia?.length === 0 ? (
              <p className="text-sm text-gray-400 font-medium py-8 text-center">Sem dados no período selecionado.</p>
            ) : (
              <div className="flex items-end gap-1.5 h-40 overflow-x-auto">
                {insights.mensagensPorDia.map((d: any) => (
                  <div key={d.day} className="flex flex-col items-center gap-1.5 shrink-0" style={{ width: 28 }}>
                    <div
                      className="w-full bg-green-600 rounded-t-md hover:bg-green-700 transition-colors"
                      style={{ height: `${maxPorDia ? Math.max(4, (d.count / maxPorDia) * 120) : 4}px` }}
                      title={`${d.day}: ${d.count} mensagens`}
                    />
                    <span className="text-[9px] font-bold text-gray-300 rotate-0">{d.day.slice(8, 10)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Sentimento (IA) */}
            <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
              <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest mb-5">Sentimento (IA)</h2>
              {Object.keys(insights.sentimentCounts || {}).length === 0 ? (
                <p className="text-sm text-gray-400 font-medium py-4">
                  Nenhuma mensagem classificada ainda. Ative a análise automática em Configuração.
                </p>
              ) : (
                <div className="space-y-3">
                  {Object.entries(SENTIMENT_META).map(([key, meta]) => {
                    const count = insights.sentimentCounts?.[key] || 0;
                    return (
                      <div key={key} className={`flex items-center justify-between p-3 rounded-2xl ${meta.color}`}>
                        <span className="flex items-center gap-2 text-sm font-bold"><meta.icon size={16} /> {meta.label}</span>
                        <span className="font-black">{count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Feedback */}
            <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
              <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest mb-5">Feedback manual</h2>
              <div className="space-y-3">
                {Object.entries(FEEDBACK_META).map(([key, meta]) => {
                  const count = insights.feedbackCounts?.[key] || 0;
                  return (
                    <button key={key} onClick={() => setFeedbackFilter(feedbackFilter === key ? null : key)}
                      className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all ${meta.color} ${feedbackFilter === key ? 'ring-2 ring-offset-1 ring-gray-300' : ''}`}>
                      <span className="flex items-center gap-2 text-sm font-bold"><meta.icon size={16} /> {meta.label}</span>
                      <span className="font-black">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mural de conversas marcadas */}
          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-sm font-black text-gray-700 uppercase tracking-widest">
                Mural de feedback {feedbackFilter && `— ${FEEDBACK_META[feedbackFilter]?.label}`}
              </h2>
              {feedbackFilter && (
                <button onClick={() => setFeedbackFilter(null)} className="text-xs font-bold text-gray-400 hover:text-gray-700">
                  Limpar filtro
                </button>
              )}
            </div>
            {loadingMural ? (
              <div className="flex items-center justify-center py-10"><Loader2 size={22} className="animate-spin text-green-700" /></div>
            ) : muralConversations.length === 0 ? (
              <p className="text-sm text-gray-400 font-medium py-8 text-center">Nenhuma conversa marcada como feedback ainda.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {muralConversations.map((c) => {
                  const meta = c.feedback_tag ? FEEDBACK_META[c.feedback_tag] : null;
                  return (
                    <Link key={c.id} href="/admin/caixa-de-entrada" className="flex items-center gap-3 p-4 bg-gray-50 rounded-2xl hover:bg-gray-100 transition-colors">
                      {c.provider === 'official' ? <ShieldCheck size={16} className="text-blue-500 shrink-0" /> : <Zap size={16} className="text-orange-500 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-gray-900 truncate">{c.contact?.name || c.contact?.phone || '—'}</p>
                        <p className="text-xs text-gray-400 font-medium truncate">{c.contact?.phone}</p>
                      </div>
                      {meta && (
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${meta.color}`}>{meta.label}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
