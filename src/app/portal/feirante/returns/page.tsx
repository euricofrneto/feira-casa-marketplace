'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Package, AlertCircle, CheckCircle2, Clock, MessageSquare,
  User, Store, Search, X, Loader2, Send, ArrowRight,
  Shield, UserCheck, RefreshCw, Info,
} from 'lucide-react';
import { fetchReturnsDashboardAction, replyToReturnAction } from '@/actions/feirante_pages';
import { supabase } from '@/lib/supabase';

type AuthorType = 'cliente' | 'feirante' | 'admin' | 'franqueado';

type Message = {
  author_name: string;
  author_type: AuthorType;
  text: string;
  created_at: string;
};

type Devolucao = {
  id: string;
  order_number: string;
  customer_name: string;
  vendor_name: string;
  reason: string;
  description: string | null;
  severity: string;
  status: string;
  refund_amount: number | null;
  resolution_notes: string | null;
  messages: Message[];
  created_at: string;
  updated_at: string;
};

const STATUS_LABEL: Record<string, string> = {
  pendente: 'Pendente', em_analise: 'Em Análise', aprovado: 'Aprovado',
  resolvido: 'Resolvido', rejeitado: 'Rejeitado',
};
const STATUS_STYLE: Record<string, string> = {
  pendente: 'bg-orange-50 text-orange-600', em_analise: 'bg-blue-50 text-blue-600',
  aprovado: 'bg-green-50 text-green-700', resolvido: 'bg-emerald-50 text-emerald-700',
  rejeitado: 'bg-red-50 text-red-600',
};

const BUBBLE: Record<AuthorType, { wrap: string; bubble: string; badge: string }> = {
  cliente:    { wrap: 'justify-start', bubble: 'bg-gray-100 text-gray-900',           badge: 'bg-gray-200 text-gray-600' },
  feirante:   { wrap: 'justify-end',   bubble: 'bg-orange-500 text-white',            badge: 'bg-orange-600 text-orange-100' },
  admin:      { wrap: 'justify-start', bubble: 'bg-[#125d30] text-white',             badge: 'bg-green-800 text-green-100' },
  franqueado: { wrap: 'justify-start', bubble: 'bg-purple-600 text-white',            badge: 'bg-purple-700 text-purple-100' },
};

const AUTHOR_ICON: Record<AuthorType, React.ReactNode> = {
  cliente:    <User size={10} />,
  feirante:   <Store size={10} />,
  admin:      <Shield size={10} />,
  franqueado: <UserCheck size={10} />,
};

function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtCurrency(v: number | null) {
  if (!v) return null;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
}

// ── Chat thread ───────────────────────────────────────────────────────────────
function ChatThread({ messages }: { messages: Message[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  if (!messages?.length) return (
    <div className="flex items-center justify-center py-12 text-gray-300">
      <div className="text-center">
        <MessageSquare size={36} className="mx-auto mb-2 opacity-30" />
        <p className="text-sm font-bold">Nenhuma mensagem ainda</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {messages.map((msg, i) => {
        const s = BUBBLE[msg.author_type] ?? BUBBLE.cliente;
        return (
          <div key={i} className={`flex ${s.wrap}`}>
            <div className="max-w-[70%]">
              <div className={`flex items-center gap-1.5 mb-1.5 ${msg.author_type === 'feirante' ? 'justify-end' : 'justify-start'}`}>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${s.badge}`}>
                  {AUTHOR_ICON[msg.author_type]} {msg.author_name}
                </span>
              </div>
              <div className={`px-5 py-3.5 rounded-2xl ${s.bubble}`}>
                <p className="text-sm font-medium leading-relaxed">{msg.text}</p>
                <p className="text-[10px] mt-2 font-medium opacity-50">{fmtDate(msg.created_at)}</p>
              </div>
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}

// ── Ticket Modal (feirante view) ──────────────────────────────────────────────
function TicketModal({ ticket, vendorName, onClose, onUpdate }: {
  ticket: Devolucao; vendorName: string; onClose: () => void; onUpdate: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'info' | 'messages'>('info');
  const [newMsg, setNewMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [localMessages, setLocalMessages] = useState<Message[]>(ticket.messages ?? []);

  const handleSend = async () => {
    if (!newMsg.trim()) return;
    setSending(true);
    try {
      const msg: Message = {
        author_name: vendorName,
        author_type: 'feirante',
        text: newMsg.trim(),
        created_at: new Date().toISOString(),
      };
      const updated = [...localMessages, msg];
      const res = await replyToReturnAction(ticket.id, updated);
      if (!res.success) throw new Error(res.error);
      setLocalMessages(updated);
      setNewMsg('');
      await onUpdate();
    } catch (e: any) { alert('Erro ao enviar: ' + e.message); }
    finally { setSending(false); }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white w-[95vw] sm:w-[90vw] sm:max-w-[1800px] h-[92vh] sm:h-[90vh] rounded-[24px] sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-8 py-4 sm:py-5 border-b border-gray-100 shrink-0 gap-2">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-orange-50 rounded-xl flex items-center justify-center shrink-0">
              <Package size={20} className="text-orange-500" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <span className="text-base sm:text-lg font-black text-gray-900">Pedido {ticket.order_number}</span>
                <span className={`px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest ${STATUS_STYLE[ticket.status]}`}>
                  {STATUS_LABEL[ticket.status]}
                </span>
              </div>
              <p className="text-xs text-gray-400 font-medium mt-0.5">Aberto em {fmtDate(ticket.created_at)}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-100 transition-all shrink-0"><X size={20} /></button>
        </div>

        {/* Info strip */}
        <div className="flex items-start sm:items-center gap-2 px-4 sm:px-8 py-3 bg-orange-50/60 border-b border-orange-100 shrink-0">
          <Info size={14} className="text-orange-500 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs text-orange-700 font-medium">
            Você está visualizando como <strong>Feirante</strong>. Pode participar do chat. A resolução final é feita pelo Admin/Franqueado.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 sm:gap-6 px-4 sm:px-8 border-b border-gray-100 shrink-0 overflow-x-auto">
          {[
            { id: 'info', label: 'Detalhes', icon: Package },
            { id: 'messages', label: `Chat (${localMessages.length})`, icon: MessageSquare },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id as any)}
              className={`flex items-center gap-2 py-4 text-sm font-black transition-all relative ${tab === t.id ? 'text-orange-600' : 'text-gray-400 hover:text-gray-600'}`}>
              <t.icon size={16} /> {t.label}
              {tab === t.id && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-t-full" />}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col">

          {tab === 'info' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 max-w-2xl">
                {[
                  { label: 'Cliente', value: ticket.customer_name, icon: User },
                  { label: 'Motivo', value: ticket.reason, icon: AlertCircle },
                  { label: 'Nº do Pedido', value: ticket.order_number, icon: Package },
                  { label: 'Prioridade', value: ticket.severity === 'Media' ? 'Média' : ticket.severity, icon: AlertCircle },
                ].map(f => (
                  <div key={f.label} className="bg-gray-50 rounded-2xl p-5">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-2"><f.icon size={11} /> {f.label}</p>
                    <p className="text-sm font-black text-gray-900">{f.value}</p>
                  </div>
                ))}

                {ticket.description && (
                  <div className="md:col-span-2 bg-amber-50 border border-amber-100 rounded-2xl p-5">
                    <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest mb-2">Descrição do cliente</p>
                    <p className="text-sm text-gray-700 font-medium leading-relaxed">{ticket.description}</p>
                  </div>
                )}

                {ticket.refund_amount && (
                  <div className="bg-green-50 border border-green-200 rounded-2xl p-5">
                    <p className="text-[10px] font-black text-green-600 uppercase tracking-widest mb-2">Valor do Estorno</p>
                    <p className="text-lg font-black text-green-700">{fmtCurrency(ticket.refund_amount)}</p>
                  </div>
                )}

                {ticket.resolution_notes && (
                  <div className={`${ticket.refund_amount ? '' : 'md:col-span-2'} bg-blue-50 border border-blue-100 rounded-2xl p-5`}>
                    <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-2">Resolução do Admin</p>
                    <p className="text-sm text-gray-700 font-medium leading-relaxed">{ticket.resolution_notes}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'messages' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center gap-2 sm:gap-4 px-4 sm:px-6 py-2 bg-gray-50/50 border-b border-gray-100 shrink-0 overflow-x-auto">
                <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest shrink-0">Participantes:</span>
                {(['cliente', 'feirante', 'admin', 'franqueado'] as AuthorType[]).map(t => (
                  <span key={t} className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${BUBBLE[t].badge}`}>
                    {AUTHOR_ICON[t]} {t}
                  </span>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <ChatThread messages={localMessages} />
              </div>
              <div className="shrink-0 px-4 sm:px-6 pb-4 sm:pb-6 pt-3 border-t border-gray-100">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <Store size={11} className="text-orange-500" /> Respondendo como feirante
                </p>
                <div className="flex gap-2 sm:gap-3">
                  <input type="text"
                    placeholder="Sua resposta ao cliente e ao admin..."
                    value={newMsg} onChange={e => setNewMsg(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
                    className="flex-1 min-w-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-gray-50 rounded-2xl text-sm font-medium outline-none focus:ring-2 focus:ring-orange-500/20" />
                  <button onClick={handleSend} disabled={sending || !newMsg.trim()}
                    className="px-4 sm:px-6 py-3 sm:py-3.5 bg-orange-500 text-white rounded-2xl font-black hover:bg-orange-600 transition-colors flex items-center gap-2 disabled:opacity-60 shrink-0">
                    {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function FeiranteReturnsPage() {
  const [tickets, setTickets] = useState<Devolucao[]>([]);
  const [loading, setLoading] = useState(true);
  const [vendorName, setVendorName] = useState('Minha Banca');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [selectedTicket, setSelectedTicket] = useState<Devolucao | null>(null);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get vendor name
      const res = await fetchReturnsDashboardAction();
      if (res.success && res.returns) {
        setTickets(res.returns as Devolucao[]);
        // If vendorName wasn't loaded we can try to extract it from the first return's pos
        if (res.returns.length > 0 && res.returns[0].pos?.name) {
          setVendorName(res.returns[0].pos.name);
        }
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  const pendentes = tickets.filter(t => t.status === 'pendente' || t.status === 'em_analise').length;
  const unreadMsgs = tickets.reduce((sum, t) => sum + (t.messages?.filter(m => m.author_type !== 'feirante').length ?? 0), 0);

  const filtered = tickets.filter(t => {
    const q = search.toLowerCase();
    const match = !q || t.order_number.toLowerCase().includes(q) || t.customer_name.toLowerCase().includes(q) || t.reason.toLowerCase().includes(q);
    return match && (statusFilter === 'todos' || t.status === statusFilter);
  });

  return (
    <div className="p-4 sm:p-10 font-['Be_Vietnam_Pro'] space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex flex-row justify-between items-start md:items-end gap-4 sm:gap-6">
        <div>
          <h1 className="text-2xl sm:text-[36px] font-black text-gray-900 leading-tight tracking-tight mb-1">Devoluções & Reclamações</h1>
          <p className="text-gray-500 font-medium text-sm sm:text-base">Tickets dos seus clientes. Acompanhe e participe do chat de resolução.</p>
        </div>
        <button onClick={fetchTickets} className="p-3 bg-white border border-gray-200 rounded-2xl text-gray-400 hover:text-orange-600 hover:border-orange-400 transition-all shrink-0">
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Info box */}
      <div className="bg-orange-50 border border-orange-100 rounded-[24px] sm:rounded-[28px] p-4 sm:p-6 flex items-start gap-3 sm:gap-4">
        <div className="w-10 h-10 bg-orange-100 rounded-2xl flex items-center justify-center shrink-0">
          <Info size={20} className="text-orange-600" />
        </div>
        <div>
          <p className="text-sm font-black text-orange-800 mb-1">Como funciona?</p>
          <p className="text-sm text-orange-700 font-medium leading-relaxed">
            Quando um cliente abre uma reclamação sobre um pedido da sua banca, você recebe uma cópia aqui.
            Você pode participar do chat para explicar a situação. A resolução final (estorno, aprovação ou rejeição) é feita pelo <strong>Admin ou Franqueado</strong>.
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-white p-5 sm:p-7 rounded-[24px] sm:rounded-[32px] border border-gray-100 shadow-sm space-y-3">
          <div className="p-3.5 bg-orange-50 text-orange-600 rounded-2xl w-fit"><Clock size={22} /></div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Aguardando resolução</p>
            <h3 className="text-3xl font-black text-gray-900 mt-1">{loading ? '—' : String(pendentes).padStart(2, '0')}</h3>
          </div>
        </div>
        <div className="bg-white p-5 sm:p-7 rounded-[24px] sm:rounded-[32px] border border-gray-100 shadow-sm space-y-3">
          <div className="p-3.5 bg-blue-50 text-blue-600 rounded-2xl w-fit"><MessageSquare size={22} /></div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Mensagens no chat</p>
            <h3 className="text-3xl font-black text-gray-900 mt-1">{loading ? '—' : unreadMsgs}</h3>
          </div>
        </div>
        <div className="bg-white p-5 sm:p-7 rounded-[24px] sm:rounded-[32px] border border-gray-100 shadow-sm space-y-3">
          <div className="p-3.5 bg-green-50 text-green-700 rounded-2xl w-fit"><CheckCircle2 size={22} /></div>
          <div>
            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Resolvidos</p>
            <h3 className="text-3xl font-black text-gray-900 mt-1">{loading ? '—' : tickets.filter(t => t.status === 'resolvido').length}</h3>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
        <h3 className="text-lg font-black text-gray-900">Meus Tickets <span className="text-sm font-bold text-gray-400">({filtered.length})</span></h3>
        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-auto">
            <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input type="text" placeholder="Buscar pedido ou cliente..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="pl-10 pr-4 py-2.5 bg-white border border-gray-100 rounded-2xl outline-none text-sm font-medium shadow-sm w-full sm:w-52" />
            {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"><X size={13} /></button>}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {['todos', 'pendente', 'em_analise', 'aprovado', 'resolvido', 'rejeitado'].map(s => (
              <button key={s} onClick={() => setStatusFilter(s)}
                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all whitespace-nowrap ${statusFilter === s ? 'bg-orange-500 text-white' : 'bg-white border border-gray-100 text-gray-500 hover:border-orange-300'}`}>
                {s === 'todos' ? 'Todos' : STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400 gap-3">
          <Loader2 size={24} className="animate-spin" />
          <span className="font-bold text-sm">Carregando seus tickets...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-[40px] border border-gray-100 p-16 text-center">
          <Package size={40} className="mx-auto mb-3 text-gray-200" />
          <p className="text-sm font-bold text-gray-400">
            {tickets.length === 0 ? 'Nenhum ticket registrado ainda.' : 'Nenhum ticket encontrado para este filtro.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(ticket => (
            <div key={ticket.id}
              className="bg-white p-5 sm:p-7 rounded-[24px] sm:rounded-[32px] border border-gray-100 shadow-sm hover:shadow-lg hover:border-orange-200 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
              <div className="flex items-center gap-4 sm:gap-5 flex-1 min-w-0 w-full">
                <div className="w-14 h-14 bg-orange-50 rounded-2xl flex items-center justify-center text-orange-500 shrink-0">
                  <Package size={22} />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-black text-gray-900">Pedido {ticket.order_number}</span>
                    {ticket.messages?.length > 0 && (
                      <span className="flex items-center gap-1 text-[9px] font-black text-blue-500 bg-blue-50 px-2 py-0.5 rounded uppercase tracking-widest">
                        <MessageSquare size={9} /> {ticket.messages.length} msg
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    <p className="text-xs font-bold text-gray-500 flex items-center gap-1"><User size={10} /> {ticket.customer_name}</p>
                    <p className="text-xs font-bold text-red-500 flex items-center gap-1"><AlertCircle size={10} /> {ticket.reason}</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 sm:gap-6 flex-wrap shrink-0 w-full md:w-auto justify-between md:justify-end">
                <div className="text-right">
                  <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Abertura</p>
                  <p className="text-xs font-black text-gray-700 whitespace-nowrap">{new Date(ticket.created_at).toLocaleDateString('pt-BR')}</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Status</p>
                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-lg whitespace-nowrap ${STATUS_STYLE[ticket.status]}`}>
                    {STATUS_LABEL[ticket.status]}
                  </span>
                </div>
                {ticket.refund_amount && (
                  <div className="text-right">
                    <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1">Estorno</p>
                    <p className="text-xs font-black text-green-700 whitespace-nowrap">{fmtCurrency(ticket.refund_amount)}</p>
                  </div>
                )}
                <button onClick={() => setSelectedTicket(ticket)}
                  className="p-3 bg-orange-500 text-white rounded-2xl hover:bg-orange-600 transition-all shrink-0">
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedTicket && (
        <TicketModal
          ticket={tickets.find(t => t.id === selectedTicket.id) ?? selectedTicket}
          vendorName={vendorName}
          onClose={() => setSelectedTicket(null)}
          onUpdate={fetchTickets}
        />
      )}
    </div>
  );
}
