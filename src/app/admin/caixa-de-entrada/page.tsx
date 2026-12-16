'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MessageCircle, Send, Loader2, Phone, RefreshCw,
  ThumbsUp, ThumbsDown, Lightbulb, Zap, ShieldCheck,
  FileText, Mic, Video, Image as ImageIcon, Download, ExternalLink,
  Tag, UserCircle, PlusCircle, Archive, ChevronDown, ChevronUp,
  CheckCircle2, X, Sparkles, Info, Paperclip,
  CheckCheck, Clock, BellOff, Trash2, Eye, EyeOff, UserPlus, MessageSquarePlus,
  Calendar, ListTodo, Palette, SlidersHorizontal, Users,
} from 'lucide-react';
import {
  fetchConversationsAction,
  fetchConversationMessagesAction,
  sendMessageAction,
  setConversationFeedbackTagAction,
  fetchEvoLiveConversationsAction,
  fetchEvoLiveMessagesAction,
  sendEvoLiveMessageAction,
  fetchEvoMediaBase64Action,
  sendEvoMediaAction,
  updateConversationStatusAction,
  markConversationReadAction,
  fetchEvoConvStatusesAction,
  upsertEvoConvStatusAction,
  fetchAtendentesAction,
  createAtendenteAction,
  fetchConvAssigneesAction,
  setConvAssigneesAction,
} from '@/actions/whatsapp_business';
import {
  addInboxContactToCrmAction,
  sendWhatsAppDirectAction,
  sendWhatsAppMediaAction,
  fetchCrmContactsAction,
  fetchCrmLeadsAction,
  fetchFeirantesPartnersAction,
  fetchRestaurantesPartnersAction,
  fetchDeliveryPartnersAction,
  fetchFeirasListAction,
  fetchFeirantesForFairAction,
  fetchClientesForDisparoAction,
} from '@/actions/crm';
import { createDisparoAction } from '@/actions/crm_disparos';
import { withAuthRetry } from '@/lib/clientRetry';
import { supabase } from '@/lib/supabase';

const FEEDBACK_OPTIONS = [
  { tag: 'elogio', label: 'Elogio', icon: ThumbsUp, color: 'text-green-600 bg-green-50' },
  { tag: 'reclamacao', label: 'Reclamação', icon: ThumbsDown, color: 'text-red-600 bg-red-50' },
  { tag: 'sugestao', label: 'Sugestão', icon: Lightbulb, color: 'text-yellow-600 bg-yellow-50' },
];

const SENTIMENT_STYLE: Record<string, string> = {
  positivo: 'bg-green-100 text-green-700',
  neutro: 'bg-gray-100 text-gray-600',
  negativo: 'bg-red-100 text-red-700',
};

const QUICK_TAGS = [
  { label: 'Suporte', color: 'bg-blue-100 text-blue-700' },
  { label: 'Pagamento', color: 'bg-green-100 text-green-700' },
  { label: 'Reclamação', color: 'bg-red-100 text-red-700' },
  { label: 'Elogio', color: 'bg-emerald-100 text-emerald-700' },
  { label: 'Pedido', color: 'bg-purple-100 text-purple-700' },
  { label: 'Entrega', color: 'bg-orange-100 text-orange-700' },
  { label: 'Feirante', color: 'bg-yellow-100 text-yellow-700' },
  { label: 'VIP', color: 'bg-pink-100 text-pink-700' },
];

const QUICK_TEMPLATES = [
  {
    label: '👋 Boas-vindas',
    text: 'Olá! Sou da equipe Feira.Casa. Como posso te ajudar hoje?',
  },
  {
    label: '✅ Revisão de produtos',
    text: 'Olá! Passando para verificar se sua loja está atualizada 🛒\n\nPor favor, revise:\n• Produtos disponíveis\n• Preços atualizados\n• Itens em falta (oculte os que não estão disponíveis)\n\nAssim garantimos a melhor experiência para seus clientes! 🌿',
  },
  {
    label: '📢 Convite lista de transmissão',
    text: 'Olá! 👋 Que tal divulgar sua loja para mais clientes?\n\nSalve nosso número e compartilhe o link da sua loja na sua lista de transmissão. Com a Feira.Casa você tem:\n✅ Vitrine digital gratuita\n✅ Pedidos organizados\n✅ Mais visibilidade\n\nAcesse: {{link_loja}} 🌱',
  },
  {
    label: '📦 Pedido confirmado',
    text: 'Seu pedido foi confirmado! Em breve o feirante entrará em contato para combinar a entrega. Obrigado por comprar na Feira.Casa 🛒🌿',
  },
  {
    label: '⏰ Lembrete de entrega',
    text: 'Olá! Lembrete: seu pedido está a caminho. Por favor, esteja disponível para receber. Qualquer dúvida, estamos aqui! 🌿',
  },
];

function isWindowOpen(lastCustomerMessageAt: string | null) {
  if (!lastCustomerMessageAt) return false;
  return Date.now() - new Date(lastCustomerMessageAt).getTime() < 24 * 60 * 60 * 1000;
}

function evoMsgText(m: any): string {
  if (!m) return '';
  const msg = m?.message ?? m;
  return (
    msg?.conversation ??
    msg?.extendedTextMessage?.text ??
    msg?.imageMessage?.caption ??
    msg?.videoMessage?.caption ??
    (msg?.templateMessage ? '[Template]' : null) ??
    (msg?.audioMessage ? '[Áudio]' : null) ??
    (msg?.stickerMessage ? '[Sticker]' : null) ??
    (msg?.documentMessage ? '[Documento]' : null) ??
    (m?.messageType ? `[${m.messageType}]` : null) ??
    '[Mídia]'
  );
}

function evoPhone(c: any): string {
  const jid: string = c?.remoteJid ?? c?.id ?? '';
  if (!jid.includes('@lid')) return jid.split('@')[0];
  // LID-based JID — real phone is in lastMessage.key.remoteJidAlt
  const alt: string = c?.lastMessage?.key?.remoteJidAlt ?? '';
  return alt ? alt.split('@')[0] : jid.split('@')[0];
}

function evoContactName(c: any): string {
  return c?.pushName || c?.name || evoPhone(c) || '—';
}

function evoJid(c: any): string {
  return c?.remoteJid ?? c?.id ?? '';
}

// ─── Context Menu ─────────────────────────────────────────────────────────────

type CtxMenu = { x: number; y: number; conv: any; source: 'db' | 'evo' };

function ConvContextMenu({
  menu, onClose, onAction,
}: {
  menu: CtxMenu;
  onClose: () => void;
  onAction: (action: string, conv: any, source: 'db' | 'evo') => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const style: React.CSSProperties = {
    position: 'fixed',
    zIndex: 9999,
    top: Math.min(menu.y, window.innerHeight - 400),
    left: Math.min(menu.x, window.innerWidth - 220),
  };

  const isDb = menu.source === 'db';

  const Item = ({ icon: Icon, label, action, danger, disabled }: { icon: React.ElementType; label: string; action: string; danger?: boolean; disabled?: boolean }) => (
    <button
      onClick={() => { if (!disabled) { onAction(action, menu.conv, menu.source); onClose(); } }}
      disabled={disabled}
      className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm font-medium transition-colors rounded-xl
        ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-100'}
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
      <Icon size={14} className={danger ? 'text-red-500' : 'text-gray-400'} />
      {label}
    </button>
  );

  const Divider = () => <div className="my-1 border-t border-gray-100" />;

  return (
    <div ref={ref} style={style} className="bg-white rounded-2xl shadow-2xl border border-gray-100 p-1.5 w-56">
      <Item icon={MessageSquarePlus} label="Abrir conversa" action="open" />
      <Divider />
      <Item icon={Eye} label="Marcar como lido" action="mark_read" />
      <Item icon={EyeOff} label="Marcar como não lido" action="mark_unread" />
      <Divider />
      <Item icon={CheckCheck} label="Resolver" action="resolve" />
      <Item icon={Clock} label="Colocar em espera" action="pending" />
      <Item icon={BellOff} label="Reabrir" action="reopen" />
      <Divider />
      <Item icon={Users} label="Atribuir atendente" action="atendentes" />
      <Item icon={UserPlus} label="Adicionar ao CRM" action="crm" />
      <Item icon={Tag} label="Adicionar tag" action="tag" />
      <Item icon={Calendar} label="Agendar ocorrência" action="agendar" />
      <Item icon={ListTodo} label="Adicionar ação" action="acao" />
      <Divider />
      <Item icon={Archive} label="Arquivar" action="archive" />
      <Item icon={Trash2} label="Excluir" action="delete" danger />
    </div>
  );
}

// ─── Modal CRM ────────────────────────────────────────────────────────────────
function CrmModal({ conv, source, onClose, onSaved }: { conv: any; source: 'db' | 'evo'; onClose: () => void; onSaved: () => void }) {
  const name = source === 'evo' ? evoContactName(conv) : (conv.customer_name ?? conv.contact?.name ?? '');
  const phone = source === 'evo' ? evoPhone(conv) : (conv.customer_phone ?? conv.contact?.phone ?? '');
  const [form, setForm] = React.useState({ name, phone, email: '', type: 'comprador', stage: 'novo', notes: '' });
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [phoneWarning, setPhoneWarning] = React.useState('');

  const save = async () => {
    setSaving(true);
    await addInboxContactToCrmAction({ name: form.name, phone: form.phone, email: form.email || undefined, type: form.type, source: 'whatsapp_inbox' });
    setSaving(false);
    setSaved(true);
    setTimeout(() => { onSaved(); onClose(); }, 1000);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-3xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-black text-gray-900">Adicionar ao CRM</h2>
            <p className="text-sm text-gray-500 mt-0.5">Salvar contato do inbox como lead no funil</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 transition-colors"><X size={18} /></button>
        </div>
        <div className="px-8 py-6 grid grid-cols-2 gap-5">
          <div className="col-span-2 md:col-span-1">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Nome</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div className="col-span-2 md:col-span-1">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Telefone</label>
            <input value={form.phone} onChange={e => {
              const v = e.target.value;
              const digits = v.replace(/\D/g, '');
              setPhoneWarning(digits.startsWith('55') && digits.length > 11 ? 'Retire o 55 do início — só DDD + número' : '');
              setForm(f => ({ ...f, phone: v }));
            }}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
            {phoneWarning && <p className="text-xs text-amber-600 font-medium mt-1 flex items-center gap-1">⚠ {phoneWarning}</p>}
          </div>
          <div className="col-span-2 md:col-span-1">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">E-mail</label>
            <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="Opcional"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div className="col-span-2 md:col-span-1">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Tipo</label>
            <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="comprador">Comprador</option>
              <option value="feirante">Feirante</option>
              <option value="restaurante">Restaurante / Chef</option>
              <option value="delivery">Delivery</option>
              <option value="parceiro">Parceiro</option>
            </select>
          </div>
          <div className="col-span-2 md:col-span-1">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Etapa no funil</label>
            <select value={form.stage} onChange={e => setForm(f => ({ ...f, stage: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="novo">Novo</option>
              <option value="qualificado">Qualificado</option>
              <option value="proposta">Proposta enviada</option>
              <option value="negociacao">Em negociação</option>
              <option value="fechado">Fechado</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Observações</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3} placeholder="Contexto da conversa, origem, etc."
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400 resize-none" />
          </div>
        </div>
        <div className="px-8 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-3 rounded-2xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
          <button onClick={save} disabled={saving || saved}
            className={`px-8 py-3 rounded-2xl text-sm font-black text-white transition-colors ${saved ? 'bg-green-500' : 'bg-green-700 hover:bg-green-800'}`}>
            {saved ? '✓ Salvo!' : saving ? 'Salvando…' : 'Salvar no CRM'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal Tags ───────────────────────────────────────────────────────────────
const TAG_COLORS = [
  { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Azul' },
  { bg: 'bg-green-100', text: 'text-green-700', label: 'Verde' },
  { bg: 'bg-red-100', text: 'text-red-700', label: 'Vermelho' },
  { bg: 'bg-orange-100', text: 'text-orange-700', label: 'Laranja' },
  { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Roxo' },
  { bg: 'bg-pink-100', text: 'text-pink-700', label: 'Rosa' },
  { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Amarelo' },
  { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Cinza' },
];

function TagModal({ convKey, currentTags, onClose, onSave }: { convKey: string; currentTags: string[]; onClose: () => void; onSave: (tags: string[]) => void }) {
  const baseTags = QUICK_TAGS.map(t => ({ label: t.label, color: t.color }));
  const [allTags, setAllTags] = React.useState(baseTags);
  const [selected, setSelected] = React.useState<string[]>(currentTags);
  const [newLabel, setNewLabel] = React.useState('');
  const [newColor, setNewColor] = React.useState(0);

  const toggle = (label: string) => setSelected(s => s.includes(label) ? s.filter(x => x !== label) : [...s, label]);

  const addTag = () => {
    const label = newLabel.trim();
    if (!label || allTags.find(t => t.label === label)) return;
    const color = `${TAG_COLORS[newColor].bg} ${TAG_COLORS[newColor].text}`;
    setAllTags(t => [...t, { label, color }]);
    setSelected(s => [...s, label]);
    setNewLabel('');
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-7 py-5 border-b border-gray-100">
          <h2 className="text-xl font-black text-gray-900">Adicionar tags</h2>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100"><X size={16} /></button>
        </div>
        <div className="px-7 py-5">
          <p className="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Tags disponíveis</p>
          <div className="flex flex-wrap gap-2 mb-6">
            {allTags.map(t => (
              <button key={t.label} onClick={() => toggle(t.label)}
                className={`px-3 py-1.5 rounded-full text-xs font-black border-2 transition-all ${t.color} ${selected.includes(t.label) ? 'border-current scale-105 shadow-sm' : 'border-transparent opacity-60'}`}>
                {selected.includes(t.label) && '✓ '}{t.label}
              </button>
            ))}
          </div>
          <div className="border-t border-gray-100 pt-5">
            <p className="text-xs font-black text-gray-500 uppercase tracking-wider mb-3">Criar nova tag</p>
            <div className="flex gap-2 mb-3">
              <input value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTag()} placeholder="Nome da tag"
                className="flex-1 px-4 py-2.5 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
              <button onClick={addTag} className="px-4 py-2.5 rounded-2xl bg-green-700 text-white text-sm font-black hover:bg-green-800 transition-colors">
                <PlusCircle size={16} />
              </button>
            </div>
            <div className="flex gap-2 flex-wrap">
              {TAG_COLORS.map((c, i) => (
                <button key={c.label} onClick={() => setNewColor(i)}
                  className={`px-3 py-1 rounded-full text-xs font-bold ${c.bg} ${c.text} ${newColor === i ? 'ring-2 ring-offset-1 ring-current' : 'opacity-60'}`}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="px-7 py-4 border-t border-gray-100 flex justify-between items-center">
          <span className="text-xs text-gray-400">{selected.length} tag(s) selecionada(s)</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-5 py-2.5 rounded-2xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50">Cancelar</button>
            <button onClick={() => { onSave(selected); onClose(); }} className="px-6 py-2.5 rounded-2xl bg-green-700 text-white text-sm font-black hover:bg-green-800">Salvar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Modal Agendar Ocorrência ─────────────────────────────────────────────────
function AgendarModal({ conv, source, onClose }: { conv: any; source: 'db' | 'evo'; onClose: () => void }) {
  const name = source === 'evo' ? evoContactName(conv) : (conv.customer_name ?? conv.contact?.name ?? 'Contato');
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const [form, setForm] = React.useState({
    titulo: `Follow-up com ${name}`,
    data: dateStr,
    hora: timeStr,
    tipo: 'followup',
    prioridade: 'normal',
    notas: '',
  });
  const [saved, setSaved] = React.useState(false);

  const save = () => {
    // Salva localmente no localStorage por enquanto (sem tabela DB criada ainda)
    const ocorrencias = JSON.parse(localStorage.getItem('fc_ocorrencias') || '[]');
    ocorrencias.push({ ...form, id: Date.now(), convId: conv?.id ?? evoPhone(conv), criadoEm: new Date().toISOString() });
    localStorage.setItem('fc_ocorrencias', JSON.stringify(ocorrencias));
    setSaved(true);
    setTimeout(onClose, 900);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-black text-gray-900">Agendar Ocorrência</h2>
            <p className="text-sm text-gray-500 mt-0.5">Follow-up, retorno ou tarefa vinculada a esta conversa</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="px-8 py-6 grid grid-cols-2 gap-5">
          <div className="col-span-2">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Título / Assunto</label>
            <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Data</label>
            <input type="date" value={form.data} onChange={e => setForm(f => ({ ...f, data: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Horário</label>
            <input type="time" value={form.hora} onChange={e => setForm(f => ({ ...f, hora: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Tipo</label>
            <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="followup">Follow-up</option>
              <option value="retorno">Retorno de chamada</option>
              <option value="reuniao">Reunião</option>
              <option value="visita">Visita</option>
              <option value="prazo">Prazo / Deadline</option>
              <option value="outro">Outro</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Prioridade</label>
            <select value={form.prioridade} onChange={e => setForm(f => ({ ...f, prioridade: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="baixa">Baixa</option>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="urgente">Urgente</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Notas</label>
            <textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))} rows={3} placeholder="Detalhe o que deve ser feito nesta ocorrência…"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400 resize-none" />
          </div>
        </div>
        <div className="px-8 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-3 rounded-2xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={save} disabled={saved}
            className={`px-8 py-3 rounded-2xl text-sm font-black text-white transition-colors ${saved ? 'bg-green-500' : 'bg-green-700 hover:bg-green-800'}`}>
            {saved ? '✓ Agendado!' : 'Agendar'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal Adicionar Ação ─────────────────────────────────────────────────────
function AcaoModal({ conv, source, onClose }: { conv: any; source: 'db' | 'evo'; onClose: () => void }) {
  const name = source === 'evo' ? evoContactName(conv) : (conv.customer_name ?? conv.contact?.name ?? 'Contato');
  const [form, setForm] = React.useState({ tipo: 'tarefa', descricao: '', prazo: '', responsavel: '', status: 'pendente' });
  const [saved, setSaved] = React.useState(false);

  const save = () => {
    const acoes = JSON.parse(localStorage.getItem('fc_acoes') || '[]');
    acoes.push({ ...form, id: Date.now(), contato: name, convId: conv?.id ?? evoPhone(conv), criadoEm: new Date().toISOString() });
    localStorage.setItem('fc_acoes', JSON.stringify(acoes));
    setSaved(true);
    setTimeout(onClose, 900);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-black text-gray-900">Adicionar Ação</h2>
            <p className="text-sm text-gray-500 mt-0.5">Registrar tarefa ou ação vinculada a <span className="font-bold text-gray-700">{name}</span></p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="px-8 py-6 grid grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Tipo de ação</label>
            <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="tarefa">Tarefa</option>
              <option value="ligar">Ligar</option>
              <option value="email">Enviar e-mail</option>
              <option value="proposta">Enviar proposta</option>
              <option value="visita">Visita presencial</option>
              <option value="revisao">Revisão de loja</option>
              <option value="cobranca">Cobrança</option>
              <option value="onboarding">Onboarding</option>
              <option value="outro">Outro</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Status</label>
            <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400">
              <option value="pendente">Pendente</option>
              <option value="em_progresso">Em progresso</option>
              <option value="concluida">Concluída</option>
              <option value="cancelada">Cancelada</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Descrição</label>
            <textarea value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} rows={3} placeholder="Detalhe o que precisa ser feito…"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400 resize-none" />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Prazo</label>
            <input type="date" value={form.prazo} onChange={e => setForm(f => ({ ...f, prazo: e.target.value }))}
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
          <div>
            <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-1.5">Responsável</label>
            <input value={form.responsavel} onChange={e => setForm(f => ({ ...f, responsavel: e.target.value }))} placeholder="Nome ou e-mail"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
          </div>
        </div>
        <div className="px-8 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-3 rounded-2xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={save} disabled={saved}
            className={`px-8 py-3 rounded-2xl text-sm font-black text-white transition-colors ${saved ? 'bg-green-500' : 'bg-green-700 hover:bg-green-800'}`}>
            {saved ? '✓ Salvo!' : 'Salvar ação'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal Atendentes ─────────────────────────────────────────────────────────
function AtendentesModal({
  conv, source, currentIds, onClose, onSaved,
}: {
  conv: any; source: 'db' | 'evo'; currentIds: string[]; onClose: () => void; onSaved: (ids: string[]) => void;
}) {
  const name = source === 'evo' ? evoContactName(conv) : (conv.contact?.name || conv.contact?.phone || '—');
  const convId = source === 'evo' ? evoJid(conv) : conv.id;
  const [atendentes, setAtendentes] = React.useState<any[]>([]);
  const [selected, setSelected] = React.useState<string[]>(currentIds);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [showAdd, setShowAdd] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [addingNew, setAddingNew] = React.useState(false);

  React.useEffect(() => {
    fetchAtendentesAction().then(r => {
      if (r.success) setAtendentes(r.data);
      setLoading(false);
    });
  }, []);

  const toggle = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const save = async () => {
    setSaving(true);
    await setConvAssigneesAction(convId, source, selected);
    setSaving(false);
    onSaved(selected);
    onClose();
  };

  const addNew = async () => {
    if (!newName.trim()) return;
    setAddingNew(true);
    await createAtendenteAction(newName.trim(), newEmail.trim() || undefined);
    const r = await fetchAtendentesAction();
    if (r.success) setAtendentes(r.data);
    setNewName(''); setNewEmail(''); setShowAdd(false); setAddingNew(false);
  };

  const COLORS = ['bg-green-500','bg-blue-500','bg-purple-500','bg-orange-500','bg-pink-500','bg-cyan-500','bg-yellow-500','bg-red-500'];
  const colorFor = (name: string) => COLORS[name.charCodeAt(0) % COLORS.length];

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-[90vw] max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl font-black text-gray-900">Atribuir Atendentes</h2>
            <p className="text-sm text-gray-500 mt-0.5">Conversa com <span className="font-bold text-gray-700">{name}</span></p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100"><X size={18} /></button>
        </div>

        <div className="px-8 py-6 space-y-3 max-h-[50vh] overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-8"><Loader2 size={24} className="animate-spin text-green-700" /></div>
          ) : atendentes.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">Nenhum atendente cadastrado ainda.</p>
          ) : atendentes.map((a: any) => {
            const isSel = selected.includes(a.id);
            return (
              <button key={a.id} onClick={() => toggle(a.id)}
                className={`w-full flex items-center gap-4 px-4 py-3 rounded-2xl border-2 transition-all ${isSel ? 'border-green-500 bg-green-50' : 'border-gray-100 hover:border-gray-200 bg-gray-50'}`}>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-sm shrink-0 ${a.color || colorFor(a.name)}`}>
                  {a.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 text-left">
                  <p className="font-bold text-gray-900 text-sm">{a.name}</p>
                  {a.email && <p className="text-xs text-gray-400">{a.email}</p>}
                </div>
                {isSel && <CheckCircle2 size={18} className="text-green-600 shrink-0" />}
              </button>
            );
          })}

          {/* Adicionar novo atendente inline */}
          {showAdd ? (
            <div className="border-2 border-dashed border-green-300 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-black text-gray-500 uppercase tracking-wider">Novo atendente</p>
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nome completo"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
              <input value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="E-mail (opcional)"
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-400" />
              <div className="flex gap-2">
                <button onClick={() => setShowAdd(false)} className="flex-1 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-500 hover:bg-gray-50">Cancelar</button>
                <button onClick={addNew} disabled={addingNew || !newName.trim()}
                  className="flex-1 py-2 rounded-xl bg-green-700 text-white text-sm font-black hover:bg-green-800 disabled:opacity-50">
                  {addingNew ? <Loader2 size={14} className="animate-spin mx-auto" /> : 'Adicionar'}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setShowAdd(true)}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400 hover:border-green-300 hover:text-green-600 transition-all text-sm font-bold">
              <PlusCircle size={16} /> Adicionar novo atendente
            </button>
          )}
        </div>

        <div className="px-8 py-5 border-t border-gray-100 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-3 rounded-2xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={save} disabled={saving}
            className="px-8 py-3 rounded-2xl text-sm font-black text-white bg-green-700 hover:bg-green-800 disabled:opacity-60 flex items-center gap-2">
            {saving ? <><Loader2 size={14} className="animate-spin" /> Salvando…</> : `Atribuir (${selected.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

function EvoMediaMessage({ m, isOut }: { m: any; isOut: boolean }) {
  const [fullMedia, setFullMedia] = useState<{ base64: string; mimetype: string } | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const msg = m?.message ?? {};

  const fetchMedia = async () => {
    setLoadingMedia(true);
    const res = await fetchEvoMediaBase64Action({ key: m.key, message: m.message });
    if (res.success && res.base64) {
      setFullMedia({ base64: res.base64, mimetype: res.mimetype ?? 'application/octet-stream' });
    }
    setLoadingMedia(false);
  };

  const downloadBase64 = (base64: string, mime: string, filename: string) => {
    const link = document.createElement('a');
    link.href = `data:${mime};base64,${base64}`;
    link.download = filename;
    link.click();
  };

  const textColor = isOut ? 'text-white/70' : 'text-gray-400';

  if (msg.imageMessage) {
    const thumb = msg.imageMessage.jpegThumbnail;
    const caption = msg.imageMessage.caption;
    const src = fullMedia ? `data:${fullMedia.mimetype};base64,${fullMedia.base64}` : thumb ? `data:image/jpeg;base64,${thumb}` : null;
    return (
      <div className="space-y-1.5">
        {src ? (
          <div className="relative">
            <img src={src} alt="imagem" className="rounded-xl max-w-[220px] max-h-[220px] object-cover cursor-pointer" onClick={() => window.open(src, '_blank')} />
            {!fullMedia && (
              <button onClick={fetchMedia} disabled={loadingMedia} className="absolute bottom-2 right-2 bg-black/50 text-white rounded-full p-1.5">
                {loadingMedia ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
              </button>
            )}
          </div>
        ) : (
          <button onClick={fetchMedia} disabled={loadingMedia} className={`flex items-center gap-2 text-sm ${isOut ? 'text-white/80' : 'text-gray-600'}`}>
            <ImageIcon size={16} /> {loadingMedia ? 'Carregando...' : 'Ver imagem'}
          </button>
        )}
        {caption && <p className="text-sm">{caption}</p>}
      </div>
    );
  }

  if (msg.videoMessage) {
    const thumb = msg.videoMessage.jpegThumbnail;
    return (
      <div className="space-y-1.5">
        {thumb ? (
          <div className="relative">
            <img src={`data:image/jpeg;base64,${thumb}`} alt="vídeo" className="rounded-xl max-w-[220px] opacity-80 object-cover" />
            <div className="absolute inset-0 flex items-center justify-center">
              <button onClick={fetchMedia} disabled={loadingMedia} className="bg-black/60 text-white rounded-full p-2">
                {loadingMedia ? <Loader2 size={16} className="animate-spin" /> : <Video size={16} />}
              </button>
            </div>
          </div>
        ) : (
          <span className={`flex items-center gap-2 text-sm ${isOut ? 'text-white/80' : 'text-gray-600'}`}><Video size={14} /> Vídeo</span>
        )}
        {msg.videoMessage.caption && <p className="text-sm">{msg.videoMessage.caption}</p>}
        {fullMedia && (
          <button onClick={() => downloadBase64(fullMedia.base64, fullMedia.mimetype, 'video.mp4')} className={`flex items-center gap-1 text-xs ${textColor} hover:underline`}>
            <Download size={11} /> Baixar vídeo
          </button>
        )}
      </div>
    );
  }

  if (msg.documentMessage) {
    const fname = msg.documentMessage.fileName || 'Documento';
    const mime = msg.documentMessage.mimetype || 'application/octet-stream';
    return (
      <div className="flex items-center gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isOut ? 'bg-white/20' : 'bg-gray-100'}`}>
          <FileText size={16} className={isOut ? 'text-white' : 'text-gray-500'} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold truncate max-w-[160px]">{fname}</p>
          {fullMedia ? (
            <button onClick={() => downloadBase64(fullMedia.base64, fullMedia.mimetype, fname)} className={`text-xs flex items-center gap-1 ${textColor} hover:underline`}>
              <Download size={10} /> Baixar
            </button>
          ) : (
            <button onClick={fetchMedia} disabled={loadingMedia} className={`text-xs flex items-center gap-1 ${textColor} hover:underline`}>
              {loadingMedia ? <><Loader2 size={10} className="animate-spin" /> Carregando...</> : <><Download size={10} /> Baixar</>}
            </button>
          )}
        </div>
        <span className={`text-[9px] ${textColor} uppercase shrink-0`}>{mime.split('/')[1]?.slice(0, 4) ?? 'doc'}</span>
      </div>
    );
  }

  if (msg.audioMessage || m?.messageType === 'audioMessage') {
    return (
      <div className="flex items-center gap-2">
        {fullMedia ? (
          <audio controls className="max-w-[200px] h-8" src={`data:audio/ogg;base64,${fullMedia.base64}`} />
        ) : (
          <button onClick={fetchMedia} disabled={loadingMedia} className={`flex items-center gap-2 text-sm ${isOut ? 'text-white/80' : 'text-gray-600'}`}>
            <Mic size={15} /> {loadingMedia ? 'Carregando áudio...' : 'Ouvir áudio'}
          </button>
        )}
      </div>
    );
  }

  return <p className="text-sm">{evoMsgText(m)}</p>;
}

// ─── Disparo Inbox Modal ──────────────────────────────────────────────────────

type DisparoContact = { id: string; name: string; phone: string };
type DisparoSegment = 'evo' | 'clientes' | 'feirantes' | 'restaurantes' | 'delivery' | 'leads';

const INBOX_DISPARO_STORAGE_KEY = 'feiracasa_crm_templates_inbox_disparo';

const SEGMENT_TEMPLATES: Record<DisparoSegment, { label: string; text: string }[]> = {
  evo: [
    { label: '👋 Boas-vindas', text: 'Olá {{nome}}! Seja bem-vindo(a) à Feira.Casa 🎉 Estamos felizes em ter você aqui. Qualquer dúvida, estou à disposição!' },
    { label: '📢 Convite lista', text: 'Oi {{nome}}! 🌿 Já conhece sua loja digital na Feira.Casa? Acesse e compartilhe com seus clientes!' },
    { label: '📦 Lembrete de pedido', text: 'Olá {{nome}}! Lembrete: seu pedido está a caminho. Por favor, esteja disponível para receber. 🌱' },
    { label: '🔁 Reengajamento', text: 'Olá {{nome}}, tudo bem? Faz um tempinho que não te vejo por aqui na Feira.Casa. Que tal dar uma olhada nas novidades? 😊' },
  ],
  clientes: [
    { label: '🛍️ Convite para Feira', text: 'Olá {{nome}}! 🌿 Tem uma feira chegando pertinho de você amanhã. Que tal conferir os produtores locais? Acesse: feira.casa' },
    { label: '🔁 Reengajamento', text: 'Olá {{nome}}, tudo bem? Faz um tempinho que não te vejo por aqui na Feira.Casa. Que tal dar uma olhada nas novidades? 😊' },
    { label: '⭐ Programa Insider', text: 'Olá {{nome}}! Você foi selecionado(a) para nosso programa Insider exclusivo. Vantagens especiais, acesso antecipado e muito mais!' },
    { label: '📦 Lembrete de pedido', text: 'Olá {{nome}}! Lembrete: seu pedido está a caminho. Por favor, esteja disponível para receber. 🌱' },
  ],
  feirantes: [
    { label: '🛒 Convite — Divulgue sua Loja', text: 'Oi {{nome}}! 🌿 Você sabia que divulgar sua loja da Feira.Casa para seus clientes pode aumentar muito suas vendas? 📲 Mande o link da sua loja para sua **lista de transmissão** hoje!' },
    { label: '📦 Revisão de Produtos da Loja', text: 'Oi {{nome}}! 👋 Passando para te lembrar de dar uma olhadinha na sua loja aqui na Feira.Casa 🛒 ✅ Confira se todos os seus produtos estão com fotos, preços e descrições atualizados!' },
    { label: '📣 Promoção de Fechamento', text: 'Olá {{nome}}! Temos uma oferta especial hoje para fechar o plano Premium! Posso te contar mais detalhes? 🌿' },
  ],
  restaurantes: [
    { label: '🍽️ Proposta B2B', text: 'Olá {{nome}}! Somos da Feira.Casa e trabalhamos com fornecedores locais de hortifrutis e produtos da roça. Podemos fornecer para seu estabelecimento com entrega programada e preços diretos do produtor. Posso te enviar nossa tabela?' },
    { label: '🤝 Follow-up', text: 'Oi {{nome}}, tudo bem? Passando para ver se tiveram dúvidas sobre nossa proposta de fornecimento. Estamos à disposição!' },
  ],
  delivery: [
    { label: '🚀 Parceria Delivery', text: 'Olá {{nome}}! Somos da Feira.Casa e estamos buscando parceiros de entrega na sua região. Trabalhamos com feiras orgânicas e produtos locais. Você teria disponibilidade?' },
  ],
  leads: [
    { label: '👋 Boas-vindas', text: 'Olá {{nome}}, seja bem-vindo à Feira.Casa! 🌿 Estou disponível para qualquer dúvida sobre como começar a usar a plataforma.' },
    { label: '🔄 Reengajamento', text: 'Olá {{nome}}, tudo bem? Notei que você se cadastrou há alguns dias mas ainda não finalizou seu perfil. Posso te ajudar?' },
    { label: '📣 Promoção de Fechamento', text: 'Olá {{nome}}! Temos uma oferta especial hoje para fechar o plano Premium! Posso te contar mais detalhes? 🌿' },
  ],
};

const SEGMENT_LABELS: Record<DisparoSegment, string> = {
  evo: 'WhatsApp', clientes: 'Clientes', feirantes: 'Feirantes',
  restaurantes: 'Restaurantes', delivery: 'Delivery', leads: 'Leads',
};

const DISPARO_VARIABLES = ['{{nome}}', '{{cidade}}', '{{categoria}}', '{{link_loja}}', '{{data_feira}}'];

type DisparoMode = 'manual' | 'intel_feirantes' | 'intel_clientes';

type FairItem = { id: string; name: string; city: string; state: string; operating_days: string[] };

// helper: próxima ocorrência de uma feira dado operating_days
function nextFairDate(operatingDays: string[]): Date | null {
  const days = operatingDays.map(d => d.toLowerCase());
  const today = new Date();
  for (let offset = 1; offset <= 7; offset++) {
    const candidate = new Date(today);
    candidate.setDate(today.getDate() + offset);
    const wd = candidate.toLocaleDateString('pt-BR', { weekday: 'long' }).toLowerCase();
    if (days.some(d => wd.includes(d.replace('-feira', '').trim()))) return candidate;
  }
  return null;
}

function fmtDatetimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function DisparoInboxModal({ evoConvs, onClose }: {
  conversations: any[];
  evoConvs: any[];
  onClose: () => void;
}) {
  const [mode, setMode] = React.useState<DisparoMode>('manual');
  const [segment, setSegment] = React.useState<DisparoSegment>('evo');
  const [dbContacts, setDbContacts] = React.useState<DisparoContact[]>([]);
  const [loadingContacts, setLoadingContacts] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [manualNumbers, setManualNumbers] = React.useState('');
  const [manualWarning, setManualWarning] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [imageFile, setImageFile] = React.useState<File | null>(null);
  const [imageBase64, setImageBase64] = React.useState('');
  const [imagePreview, setImagePreview] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [progress, setProgress] = React.useState<{ current: number; total: number } | null>(null);
  const [results, setResults] = React.useState<{ number: string; name: string; ok: boolean; error?: string }[]>([]);
  const [done, setDone] = React.useState(false);
  const [customTpls, setCustomTpls] = React.useState<{ label: string; text: string; custom?: boolean }[]>([]);
  const [showAddTpl, setShowAddTpl] = React.useState(false);
  const [tplLabel, setTplLabel] = React.useState('');
  const [tplText, setTplText] = React.useState('');

  // Intelligence mode states
  const [fairs, setFairs] = React.useState<FairItem[]>([]);
  const [selectedFairId, setSelectedFairId] = React.useState('');
  const [intelContacts, setIntelContacts] = React.useState<DisparoContact[]>([]);
  const [intelSelectedIds, setIntelSelectedIds] = React.useState<Set<string>>(new Set());
  const [intelLoading, setIntelLoading] = React.useState(false);
  const [intelMessage, setIntelMessage] = React.useState('');
  const [scheduleAt, setScheduleAt] = React.useState('');
  const [intelSending, setIntelSending] = React.useState(false);
  const [intelProgress, setIntelProgress] = React.useState<{ current: number; total: number } | null>(null);
  const [intelDone, setIntelDone] = React.useState(false);
  const [intelResults, setIntelResults] = React.useState<{ number: string; name: string; ok: boolean; error?: string }[]>([]);

  React.useEffect(() => {
    try { setCustomTpls(JSON.parse(localStorage.getItem(INBOX_DISPARO_STORAGE_KEY) || '[]')); } catch { /**/ }
  }, []);

  // Load fairs list once
  React.useEffect(() => {
    fetchFeirasListAction().then(r => { if (r.success) setFairs((r.data || []) as FairItem[]); });
  }, []);

  // Load DB contacts when segment changes
  React.useEffect(() => {
    setSelectedIds(new Set());
    if (segment === 'evo') return;
    setLoadingContacts(true);
    (async () => {
      let contacts: DisparoContact[] = [];
      if (segment === 'clientes') {
        const r = await fetchCrmContactsAction();
        contacts = (r.data || []).filter((c: any) => c.phone)
          .map((c: any) => ({ id: c.id, name: c.name, phone: c.phone }));
      } else if (segment === 'feirantes') {
        const r = await fetchFeirantesPartnersAction();
        contacts = (r.data || []).filter((c: any) => c.phone)
          .map((c: any) => ({ id: c.id, name: c.full_name || c.business_name || '', phone: c.phone }));
      } else if (segment === 'restaurantes') {
        const r = await fetchRestaurantesPartnersAction();
        contacts = (r.data || []).filter((c: any) => c.phone)
          .map((c: any) => ({ id: c.id, name: c.full_name || c.business_name || '', phone: c.phone }));
      } else if (segment === 'delivery') {
        const r = await fetchDeliveryPartnersAction();
        contacts = (r.data || []).filter((c: any) => c.phone)
          .map((c: any) => ({ id: c.id, name: c.full_name || c.business_name || '', phone: c.phone }));
      } else if (segment === 'leads') {
        const r = await fetchCrmLeadsAction();
        contacts = (r.data || []).filter((c: any) => c.phone)
          .map((c: any) => ({ id: c.id, name: c.name || '', phone: c.phone }));
      }
      setDbContacts(contacts);
      setLoadingContacts(false);
    })();
  }, [segment]);

  const allTpls = [...(SEGMENT_TEMPLATES[segment] || []), ...customTpls];

  const handleAddTpl = () => {
    if (!tplLabel.trim() || !tplText.trim()) return;
    const tpl = { label: tplLabel.trim(), text: tplText.trim(), custom: true };
    const updated = [...customTpls, tpl];
    setCustomTpls(updated);
    localStorage.setItem(INBOX_DISPARO_STORAGE_KEY, JSON.stringify(updated));
    setTplLabel(''); setTplText(''); setShowAddTpl(false);
  };

  const handleManualChange = (val: string) => {
    setManualNumbers(val);
    const hasPrefix55 = val.split(/[\n,;]/).some(n => n.replace(/\D/g, '').startsWith('55') && n.replace(/\D/g, '').length > 11);
    setManualWarning(hasPrefix55 ? 'Retire o 55 do início dos números — só DDD + número' : '');
  };

  // Load intel contacts when fair or mode changes
  React.useEffect(() => {
    if (!selectedFairId) { setIntelContacts([]); setIntelSelectedIds(new Set()); return; }
    setIntelLoading(true);
    setIntelSelectedIds(new Set());
    (async () => {
      if (mode === 'intel_feirantes') {
        const r = await fetchFeirantesForFairAction(selectedFairId);
        const contacts = (r.data || []) as DisparoContact[];
        setIntelContacts(contacts);
        setIntelSelectedIds(new Set(contacts.map(c => c.id)));
        // Pre-fill message
        const fair = fairs.find(f => f.id === selectedFairId);
        setIntelMessage(`Olá {{nome}}! 👋 Lembrete importante: a *${fair?.name || 'feira'}* acontece em breve!\n\n📦 Você tem 24h para ajustar seus preços, estoque e ocultar itens sazonais na sua barraca.\n\nAcesse agora seu painel: https://feira.casa/admin\n\n🌿 Feira.Casa`);
      } else if (mode === 'intel_clientes') {
        const r = await fetchClientesForDisparoAction();
        const contacts = (r.data || []) as DisparoContact[];
        setIntelContacts(contacts);
        setIntelSelectedIds(new Set(contacts.map(c => c.id)));
        // Pre-fill message
        const fair = fairs.find(f => f.id === selectedFairId);
        setIntelMessage(`Olá {{nome}}! 🛍️ A *${fair?.name || 'feira'}* está chegando!\n\nQue tal preparar sua lista de compras? Produtos frescos e locais te esperam. 🌿\n\nAcesse e faça seu pedido: https://feira.casa\n\nFeira.Casa — O frescor da feira na sua mesa.`);
      }
      setIntelLoading(false);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFairId, mode]);

  // Intel send (immediate or scheduled)
  const handleIntelSend = async () => {
    if (!intelMessage.trim()) return;
    const selectedContacts = intelContacts.filter(c => intelSelectedIds.has(c.id));
    if (selectedContacts.length === 0) return;

    if (scheduleAt) {
      // Save to crm_disparos as 'agendado'
      const fair = fairs.find(f => f.id === selectedFairId);
      await createDisparoAction({
        channel: 'whatsapp',
        target: mode === 'intel_feirantes' ? 'feirantes' : 'clientes',
        message: intelMessage.trim(),
        scheduled_at: new Date(scheduleAt).toISOString(),
        section: `intel_${fair?.name || selectedFairId}`,
        count: selectedContacts.length,
      });
      setIntelDone(true);
      setIntelResults([{ number: '', name: `Agendado para ${new Date(scheduleAt).toLocaleString('pt-BR')} — ${selectedContacts.length} destinatário(s)`, ok: true }]);
      return;
    }

    // Send immediately
    setIntelSending(true);
    setIntelProgress({ current: 0, total: selectedContacts.length });
    const res: { number: string; name: string; ok: boolean; error?: string }[] = [];
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    for (let i = 0; i < selectedContacts.length; i++) {
      const { phone, name } = selectedContacts[i];
      const r = await sendWhatsAppDirectAction(phone, intelMessage.trim());
      res.push({ number: phone, name, ok: r.success, error: r.success ? undefined : (r.error ?? 'Erro') });
      setIntelProgress({ current: i + 1, total: selectedContacts.length });
      if (i < selectedContacts.length - 1) await sleep(Math.floor(Math.random() * 7000) + 3000);
    }
    setIntelResults(res);
    setIntelSending(false);
    setIntelDone(true);
  };

  const toggleId = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const contactList = segment === 'evo'
    ? evoConvs.map(c => ({ id: evoJid(c), name: evoContactName(c), phone: evoPhone(c) }))
    : dbContacts;

  const toggleAll = () => {
    if (loadingContacts) return;
    const ids = contactList.map(c => c.id);
    if (ids.length === 0) return;
    if (selectedIds.size === ids.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(ids));
  };

  const manualCount = manualNumbers.split(/[\n,;]/).filter(n => n.replace(/\D/g, '').length >= 10).length;

  const handleSend = async () => {
    if (!message.trim()) return;
    setSending(true);

    let phones: { name: string; phone: string }[] = [];
    if (segment === 'evo') {
      phones = evoConvs.filter(c => selectedIds.has(evoJid(c)))
        .map(c => ({ name: evoContactName(c), phone: evoPhone(c) }))
        .filter(p => !!p.phone);
    } else {
      phones = dbContacts.filter(c => selectedIds.has(c.id))
        .map(c => ({ name: c.name, phone: c.phone }));
    }
    const manualList = manualNumbers.split(/[\n,;]/)
      .map(n => n.replace(/\D/g, '').trim())
      .filter(n => n.length >= 10)
      .map(n => ({ name: n, phone: n }));

    const deduped = [...new Map([...phones, ...manualList].map(p => [p.phone, p])).values()];
    setProgress({ current: 0, total: deduped.length });
    const res: { number: string; name: string; ok: boolean; error?: string }[] = [];

    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    for (let i = 0; i < deduped.length; i++) {
      const { phone, name } = deduped[i];
      const r = imageBase64
        ? await sendWhatsAppMediaAction(phone, imageBase64, imageFile!.type, message.trim())
        : await sendWhatsAppDirectAction(phone, message.trim());
      res.push({ number: phone, name, ok: r.success, error: r.success ? undefined : (r.error ?? 'Erro') });
      setProgress({ current: i + 1, total: deduped.length });
      if (i < deduped.length - 1) await sleep(Math.floor(Math.random() * 7000) + 3000);
    }

    setResults(res);
    setSending(false);
    setDone(true);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white w-full h-full sm:h-[90vh] sm:w-[90vw] sm:max-w-[1400px] rounded-none sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden">

        <div className="flex-none px-8 py-5 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-2xl font-black text-gray-900 tracking-tight">Disparo em Massa</h3>
            <p className="text-gray-500 font-medium mt-0.5 text-sm">Envio manual ou inteligência de marketing automática por feira.</p>
          </div>
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 hover:text-gray-700 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Mode selector */}
        <div className="flex-none px-8 py-4 border-b border-gray-100 grid grid-cols-3 gap-3">
          {[
            { key: 'manual' as DisparoMode, icon: '📤', title: 'Disparo Manual', desc: 'Envie para segmentos e contatos selecionados' },
            { key: 'intel_feirantes' as DisparoMode, icon: '🧠', title: 'Inteligência Feirantes', desc: '48h antes da feira — ajuste estoque e preços' },
            { key: 'intel_clientes' as DisparoMode, icon: '🛍️', title: 'Inteligência Clientes', desc: '1 dia antes — lembrete de compra de semana' },
          ].map(m => (
            <button key={m.key} onClick={() => { setMode(m.key); setIntelDone(false); setIntelResults([]); }}
              className={`p-4 rounded-2xl border-2 text-left transition-all ${
                mode === m.key
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-gray-100 bg-gray-50 hover:border-gray-200'
              }`}>
              <div className="text-xl mb-1">{m.icon}</div>
              <p className={`text-sm font-black ${mode === m.key ? 'text-emerald-800' : 'text-gray-800'}`}>{m.title}</p>
              <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{m.desc}</p>
            </button>
          ))}
        </div>

        {/* ── Intelligence panel (Feirantes / Clientes) ── */}
        {(mode === 'intel_feirantes' || mode === 'intel_clientes') && (
          intelDone ? (
            <div className="flex-1 overflow-y-auto p-8">
              <h4 className="font-black text-gray-900 mb-4">
                {scheduleAt ? 'Disparo Agendado ✓' : `Resultado — ${intelResults.filter(r => r.ok).length}/${intelResults.length} enviados`}
              </h4>
              <div className="space-y-2">
                {intelResults.map((r, i) => (
                  <div key={i} className={`flex items-center gap-3 p-3 rounded-2xl border ${r.ok ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                    <span className={`text-sm font-black ${r.ok ? 'text-emerald-700' : 'text-red-600'}`}>{r.ok ? '✓' : '✗'}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-gray-800 truncate">{r.name}</p>
                      {r.number && <p className="text-[11px] text-gray-400">{r.number}</p>}
                    </div>
                    {!r.ok && <span className="text-xs text-red-500">{r.error}</span>}
                  </div>
                ))}
              </div>
              <button onClick={onClose} className="mt-6 px-6 py-3 bg-emerald-600 text-white font-black rounded-2xl hover:bg-emerald-700 transition-all">
                Fechar
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-hidden flex">

              {/* Coluna esquerda — Feira + contatos */}
              <div className="w-72 border-r border-gray-100 flex flex-col overflow-hidden">
                <div className="px-4 py-3 border-b border-gray-100 shrink-0">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Selecionar Feira</label>
                  <select value={selectedFairId} onChange={e => setSelectedFairId(e.target.value)}
                    className="w-full text-sm rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400 bg-white">
                    <option value="">— escolha uma feira —</option>
                    {fairs.map(f => (
                      <option key={f.id} value={f.id}>{f.name} · {f.city}/{f.state}</option>
                    ))}
                  </select>
                  {selectedFairId && (() => {
                    const fair = fairs.find(f => f.id === selectedFairId);
                    const next = fair ? nextFairDate(fair.operating_days || []) : null;
                    return next ? (
                      <p className="text-[11px] text-emerald-600 font-bold mt-1.5">
                        📅 Próxima: {next.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
                      </p>
                    ) : null;
                  })()}
                </div>

                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 shrink-0">
                  <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">
                    {intelLoading ? 'Carregando...' : `${intelContacts.length} contato(s)`}
                  </p>
                  {intelContacts.length > 0 && (
                    <button onClick={() => {
                      if (intelSelectedIds.size === intelContacts.length) setIntelSelectedIds(new Set());
                      else setIntelSelectedIds(new Set(intelContacts.map(c => c.id)));
                    }} className="text-[11px] font-black text-emerald-600 hover:underline">
                      {intelSelectedIds.size === intelContacts.length ? 'Desmarcar' : 'Todos'}
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto">
                  {intelLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 size={20} className="animate-spin text-emerald-600" />
                    </div>
                  ) : !selectedFairId ? (
                    <p className="text-xs text-gray-400 p-4 text-center">Selecione uma feira acima para carregar os contatos.</p>
                  ) : intelContacts.length === 0 ? (
                    <p className="text-xs text-gray-400 p-4 text-center">Nenhum contato com telefone encontrado para esta feira.</p>
                  ) : (
                    intelContacts.map(c => {
                      const checked = intelSelectedIds.has(c.id);
                      return (
                        <label key={c.id} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-gray-50 transition-colors ${checked ? 'bg-emerald-50' : ''}`}>
                          <input type="checkbox" checked={checked}
                            onChange={() => setIntelSelectedIds(prev => { const s = new Set(prev); if (s.has(c.id)) s.delete(c.id); else s.add(c.id); return s; })}
                            className="rounded accent-emerald-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-gray-800 truncate">{c.name || '—'}</p>
                            <p className="text-[11px] text-gray-400">{c.phone}</p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                {intelSelectedIds.size > 0 && (
                  <div className="px-4 py-2 border-t border-gray-100 bg-emerald-50 shrink-0">
                    <p className="text-xs font-black text-emerald-700">{intelSelectedIds.size} selecionado(s)</p>
                  </div>
                )}
              </div>

              {/* Coluna central — Mensagem + agendamento */}
              <div className="flex-1 flex flex-col px-6 py-5 gap-4 overflow-y-auto">
                <div className="space-y-1.5 flex-1 flex flex-col">
                  <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest block">
                    Mensagem
                    <span className="text-gray-300 font-medium normal-case ml-2">— variáveis: {'{{'+'nome'+'}}'},  {'{{'+'feira_nome'+'}}'},  {'{{'+'data'+'}}'}</span>
                  </label>
                  <textarea
                    value={intelMessage}
                    onChange={e => setIntelMessage(e.target.value)}
                    rows={8}
                    className="flex-1 w-full text-sm rounded-2xl border border-gray-200 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                  />
                  <p className="text-[11px] text-gray-400">{intelMessage.length} caracteres</p>
                  <div className="flex flex-wrap gap-1.5">
                    {['{{nome}}', '{{feira_nome}}', '{{data}}', '{{cidade}}', '{{link_painel}}', '{{link_feira}}'].map(v => (
                      <button key={v} type="button" onClick={() => setIntelMessage(prev => prev + v)}
                        className="text-[11px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg hover:bg-emerald-100 transition-all">
                        {v}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Agendamento */}
                <div className="space-y-2 p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <label className="text-[11px] font-black text-gray-500 uppercase tracking-widest block">
                    ⏰ Agendamento
                  </label>
                  <div className="flex gap-3 items-center">
                    <input
                      type="datetime-local"
                      value={scheduleAt}
                      onChange={e => setScheduleAt(e.target.value)}
                      className="flex-1 text-sm rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                    {scheduleAt && (
                      <button onClick={() => setScheduleAt('')}
                        className="text-xs text-gray-400 hover:text-gray-600 font-bold px-2 py-1 rounded-lg hover:bg-gray-200 transition-all">
                        Enviar agora
                      </button>
                    )}
                  </div>
                  {scheduleAt && (
                    <p className="text-[11px] text-emerald-600 font-bold">
                      📅 Será agendado para {new Date(scheduleAt).toLocaleString('pt-BR')} — {intelSelectedIds.size} destinatário(s)
                    </p>
                  )}
                  {!scheduleAt && selectedFairId && (() => {
                    const fair = fairs.find(f => f.id === selectedFairId);
                    const next = fair ? nextFairDate(fair.operating_days || []) : null;
                    if (!next) return null;
                    const suggested = new Date(next);
                    suggested.setDate(suggested.getDate() - (mode === 'intel_feirantes' ? 2 : 1));
                    suggested.setHours(8, 0, 0, 0);
                    return (
                      <button onClick={() => setScheduleAt(fmtDatetimeLocal(suggested))}
                        className="text-[11px] text-emerald-600 font-bold hover:underline">
                        💡 Sugerir: {suggested.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} ({mode === 'intel_feirantes' ? '2 dias antes' : '1 dia antes'} às 8h)
                      </button>
                    );
                  })()}
                </div>

                {/* Send button / progress */}
                {intelSending && intelProgress ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Enviando {intelProgress.current}/{intelProgress.total}...</span>
                      <span>{Math.round((intelProgress.current / intelProgress.total) * 100)}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all rounded-full"
                        style={{ width: `${(intelProgress.current / intelProgress.total) * 100}%` }} />
                    </div>
                    <p className="text-[11px] text-gray-400">Delay aleatório entre envios para evitar bloqueio.</p>
                  </div>
                ) : (
                  <button
                    onClick={handleIntelSend}
                    disabled={intelSending || !intelMessage.trim() || intelSelectedIds.size === 0}
                    className="w-full py-3.5 bg-emerald-600 text-white font-black rounded-2xl hover:bg-emerald-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2">
                    {scheduleAt ? (
                      <><Calendar size={16} /> Agendar para {intelSelectedIds.size} destinatário(s)</>
                    ) : (
                      <><Send size={16} /> Enviar agora para {intelSelectedIds.size} destinatário(s)</>
                    )}
                  </button>
                )}
              </div>

            </div>
          )
        )}

        {/* ── Manual mode ── */}
        {mode === 'manual' && done ? (
          <div className="flex-1 overflow-y-auto p-8">
            <h4 className="font-black text-gray-900 mb-4">
              Resultado — {results.filter(r => r.ok).length}/{results.length} enviados com sucesso
            </h4>
            <div className="space-y-2">
              {results.map((r, i) => (
                <div key={i} className={`flex items-center gap-3 p-3 rounded-2xl border ${r.ok ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                  <span className={`text-sm font-black ${r.ok ? 'text-emerald-700' : 'text-red-600'}`}>{r.ok ? '✓' : '✗'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-gray-800 truncate">{r.name}</p>
                    <p className="text-[11px] text-gray-400">{r.number}</p>
                  </div>
                  {!r.ok && <span className="text-xs text-red-500">{r.error}</span>}
                </div>
              ))}
            </div>
            <button onClick={onClose} className="mt-6 px-6 py-3 bg-emerald-600 text-white font-black rounded-2xl hover:bg-emerald-700 transition-all">
              Fechar
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden flex">

            {/* Coluna 1 — Segmentos + lista de contatos */}
            <div className="w-64 border-r border-gray-100 flex flex-col overflow-hidden">
              {/* Segment tabs */}
              <div className="flex flex-wrap gap-1 p-2 border-b border-gray-100 shrink-0">
                {(Object.keys(SEGMENT_LABELS) as DisparoSegment[]).map(seg => (
                  <button key={seg} onClick={() => setSegment(seg)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-black transition-all ${
                      segment === seg ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}>
                    {SEGMENT_LABELS[seg]}
                  </button>
                ))}
              </div>

              {/* Select all + count */}
              <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 shrink-0">
                <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">
                  {loadingContacts ? 'Carregando...' : `${contactList.length} contato(s)`}
                </p>
                {contactList.length > 0 && (
                  <button onClick={toggleAll}
                    className="text-[11px] font-black text-emerald-600 hover:underline">
                    {selectedIds.size === contactList.length ? 'Desmarcar' : 'Todos'}
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto">
                {loadingContacts ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 size={20} className="animate-spin text-emerald-600" />
                  </div>
                ) : contactList.length === 0 ? (
                  <p className="text-xs text-gray-400 p-4 text-center">Nenhum contato com telefone cadastrado.</p>
                ) : (
                  contactList.map(c => {
                    const checked = selectedIds.has(c.id);
                    return (
                      <label key={c.id} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-gray-50 transition-colors ${checked ? 'bg-emerald-50' : ''}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleId(c.id)}
                          className="rounded accent-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-800 truncate">{c.name || '—'}</p>
                          <p className="text-[11px] text-gray-400">{c.phone}</p>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              {selectedIds.size > 0 && (
                <div className="px-4 py-2 border-t border-gray-100 bg-emerald-50 shrink-0">
                  <p className="text-xs font-black text-emerald-700">{selectedIds.size} selecionado(s)</p>
                </div>
              )}
            </div>

            {/* Coluna 2 — Mensagem + imagem + manuais */}
            <div className="flex-1 flex flex-col px-6 py-5 gap-4 overflow-y-auto">
              {/* Manual numbers */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest block">
                  Números Manuais <span className="text-gray-300 font-medium normal-case">(separados por vírgula, enter ou ponto-vírgula — sem o 55)</span>
                </label>
                <textarea
                  value={manualNumbers}
                  onChange={e => handleManualChange(e.target.value)}
                  placeholder={'11999887766\n21988776655\n62993334455'}
                  rows={3}
                  className="w-full text-sm rounded-2xl border border-gray-200 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none font-mono"
                />
                {manualWarning && (
                  <p className="text-xs text-amber-600 font-medium">⚠ {manualWarning}</p>
                )}
              </div>

              {/* Message */}
              <div className="space-y-1.5 flex-1 flex flex-col">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest block">Mensagem</label>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder="Digite a mensagem ou selecione um modelo..."
                  rows={5}
                  className="flex-1 w-full text-sm rounded-2xl border border-gray-200 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                />
                <p className="text-[11px] text-gray-400">{message.length} caracteres</p>

                {/* Variable chips */}
                <div className="flex flex-wrap gap-1.5">
                  {DISPARO_VARIABLES.map(v => (
                    <button key={v} type="button" onClick={() => setMessage(prev => prev + v)}
                      className="text-[11px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-lg hover:bg-emerald-100 transition-all">
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo attachment */}
              <div className="flex items-center gap-3">
                <label htmlFor="disparo-inbox-photo"
                  className="cursor-pointer text-xs font-black text-gray-500 bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-xl flex items-center gap-1.5 transition-all shrink-0">
                  <Paperclip size={13} /> Adicionar Foto
                </label>
                <input id="disparo-inbox-photo" type="file" accept="image/*" className="hidden"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setImageFile(file);
                    const reader = new FileReader();
                    reader.onload = () => {
                      const dataUrl = reader.result as string;
                      setImagePreview(dataUrl);
                      setImageBase64(dataUrl.split(',')[1]);
                    };
                    reader.readAsDataURL(file);
                  }} />
                {imagePreview && (
                  <div className="relative shrink-0">
                    <img src={imagePreview} className="h-16 w-auto rounded-xl border border-gray-200" alt="preview" />
                    <button type="button" onClick={() => { setImageFile(null); setImageBase64(''); setImagePreview(''); }}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full text-[10px] flex items-center justify-center hover:bg-red-600">
                      ✕
                    </button>
                  </div>
                )}
                {!imagePreview && <p className="text-[11px] text-gray-400">Sem foto — só texto</p>}
              </div>

              {/* Progress bar or send button */}
              {sending && progress ? (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Enviando {progress.current}/{progress.total}...</span>
                    <span>{Math.round((progress.current / progress.total) * 100)}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all rounded-full"
                      style={{ width: `${(progress.current / progress.total) * 100}%` }} />
                  </div>
                  <p className="text-[11px] text-gray-400">Delay aleatório entre envios para evitar bloqueio.</p>
                </div>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={sending || !message.trim() || (selectedIds.size === 0 && manualCount === 0)}
                  className="w-full py-3.5 bg-emerald-600 text-white font-black rounded-2xl hover:bg-emerald-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2">
                  <Send size={16} />
                  {`Enviar para ${selectedIds.size + manualCount} destinatário(s)`}
                  {imageBase64 && <span className="text-emerald-200 text-xs font-medium">+ foto</span>}
                </button>
              )}
            </div>

            {/* Coluna 3 — Templates por segmento */}
            <div className="w-72 border-l border-gray-100 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between shrink-0">
                <span className="font-black text-sm text-gray-700">Modelos — {SEGMENT_LABELS[segment]}</span>
                <button onClick={() => setShowAddTpl(v => !v)}
                  className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl hover:bg-emerald-100 transition-all">
                  + Cadastrar
                </button>
              </div>

              {showAddTpl && (
                <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 space-y-2 shrink-0">
                  <input value={tplLabel} onChange={e => setTplLabel(e.target.value)} placeholder="Nome do modelo"
                    className="w-full text-xs rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400" />
                  <textarea value={tplText} onChange={e => setTplText(e.target.value)}
                    placeholder="Texto... Use {{nome}}" rows={3}
                    className="w-full text-xs rounded-xl border border-gray-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none" />
                  <div className="flex gap-2">
                    <button onClick={() => setShowAddTpl(false)}
                      className="flex-1 py-1.5 rounded-xl text-xs font-black text-gray-500 bg-gray-200 hover:bg-gray-300 transition-all">Cancelar</button>
                    <button onClick={handleAddTpl} disabled={!tplLabel.trim() || !tplText.trim()}
                      className="flex-1 py-1.5 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 transition-all">Salvar</button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {allTpls.map((t, i) => (
                  <div key={i} className="bg-gray-50 hover:bg-emerald-50 border border-gray-100 hover:border-emerald-200 rounded-2xl p-3 cursor-pointer transition-all group"
                    onClick={() => setMessage(t.text)}>
                    <p className="text-xs font-black text-gray-700 mb-1">{t.label}</p>
                    <p className="text-[11px] text-gray-500 line-clamp-3">{t.text}</p>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}

export default function WhatsappConversasPage() {
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState<any[]>([]);
  const [providerFilter, setProviderFilter] = useState<'todos' | 'evolution' | 'official'>('todos');

  // DB-backed conversation state
  const [selected, setSelected] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Evolution API live state
  const [evoConvs, setEvoConvs] = useState<any[]>([]);
  const [evoSelected, setEvoSelected] = useState<any>(null);
  const [evoMessages, setEvoMessages] = useState<any[]>([]);
  const [loadingEvoConvs, setLoadingEvoConvs] = useState(false);
  const [loadingEvoMsgs, setLoadingEvoMsgs] = useState(false);
  const [evoError, setEvoError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);

  // Info panel state
  const [convTags, setConvTags] = useState<Record<string, string[]>>({});
  const [showTemplates, setShowTemplates] = useState(false);
  const [addingToCrm, setAddingToCrm] = useState(false);
  const [crmSuccess, setCrmSuccess] = useState(false);

  // Attachment state
  const [attachment, setAttachment] = useState<{ base64: string; mimetype: string; filename: string; previewUrl: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Audio recording state
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // activeSource: qual tipo de conversa está aberta na thread
  const [activeSource, setActiveSource] = useState<'db' | 'evo' | null>(null);
  const isEvoLive = activeSource === 'evo';
  const showEvo = providerFilter === 'evolution' || providerFilter === 'todos';
  const showDb = providerFilter === 'official' || providerFilter === 'todos';

  // ── Evo status (persistido no banco) ───────────────────────────────────────
  const [evoStatuses, setEvoStatuses] = useState<Record<string, any>>({});

  const loadEvoStatuses = useCallback(async () => {
    const res = await withAuthRetry(() => fetchEvoConvStatusesAction());
    if (res.success) setEvoStatuses(res.data);
  }, [setEvoStatuses]);

  useEffect(() => { loadEvoStatuses(); }, [loadEvoStatuses]);

  const setEvoStatus = async (jid: string, patch: Partial<{ status: string; is_read: boolean; tags: string[]; assignee: string }>) => {
    await upsertEvoConvStatusAction(jid, patch);
    setEvoStatuses(prev => ({ ...prev, [jid]: { ...(prev[jid] ?? {}), ...patch } }));
  };

  // ── Context menu + modals + info panel ────────────────────────────────────
  const [ctxMenu, setCtxMenu] = useState<CtxMenu | null>(null);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [crmModal, setCrmModal] = useState<{ conv: any; source: 'db' | 'evo' } | null>(null);
  const [tagModal, setTagModal] = useState<{ conv: any; source: 'db' | 'evo' } | null>(null);
  const [agendarModal, setAgendarModal] = useState<{ conv: any; source: 'db' | 'evo' } | null>(null);
  const [acaoModal, setAcaoModal] = useState<{ conv: any; source: 'db' | 'evo' } | null>(null);
  const [atendentesModal, setAtendentesModal] = useState<{ conv: any; source: 'db' | 'evo'; currentIds: string[] } | null>(null);
  // convAssignees: map convId -> atendente ids atribuídos (carregado sob demanda)
  const [convAssignees, setConvAssignees] = useState<Record<string, string[]>>({});
  const [showDisparoInbox, setShowDisparoInbox] = useState(false);

  // ── Supabase Realtime ────────────────────────────────────────────────────
  // Referência mutável para o selected atual (evita recapturar no closure do canal)
  const selectedRef = useRef<any>(null);
  useEffect(() => { selectedRef.current = selected; }, [selected]);

  useEffect(() => {
    // Novas mensagens → appenda na thread aberta
    const msgSub = supabase
      .channel('inbox-new-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whatsapp_messages' }, (payload) => {
        const cur = selectedRef.current;
        if (cur && payload.new.conversation_id === cur.id) {
          setMessages(prev => [...prev, payload.new as any]);
        }
      })
      .subscribe();

    // Qualquer mudança nas conversas → recarrega a lista (debounced para evitar
    // corridas quando um burst de webhooks dispara 20 eventos seguidos)
    let convDebounce: ReturnType<typeof setTimeout> | null = null;
    const convSub = supabase
      .channel('inbox-conv-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversations' }, () => {
        if (convDebounce) clearTimeout(convDebounce);
        convDebounce = setTimeout(() => loadConversations(), 300);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(msgSub);
      supabase.removeChannel(convSub);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── DB conversations ────────────────────────────────────────────────────
  const loadConversations = useCallback(async () => {
    if (!showDb) return;
    setLoading(true);
    const res = await withAuthRetry(() =>
      fetchConversationsAction(providerFilter === 'official' ? { provider: 'official' } : undefined)
    );
    if (res.success) setConversations(res.data);
    setLoading(false);
  }, [providerFilter, showDb]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  const openConversation = async (conversation: any) => {
    setSelected(conversation);
    setEvoSelected(null);
    setActiveSource('db');
    setLoadingMessages(true);
    const res = await withAuthRetry(() => fetchConversationMessagesAction(conversation.id));
    if (res.success) setMessages(res.data);
    setLoadingMessages(false);
    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  const handleSend = async () => {
    if (!replyText.trim() || !selected) return;
    setSending(true);
    const res = await withAuthRetry(() => sendMessageAction(selected.id, replyText.trim()));
    setSending(false);
    if (res.success) {
      setReplyText('');
      openConversation(selected);
    } else {
      alert(res.error || 'Erro ao enviar mensagem.');
    }
  };

  const handleFeedbackTag = async (tag: string) => {
    if (!selected) return;
    const newTag = selected.feedback_tag === tag ? null : tag;
    await withAuthRetry(() => setConversationFeedbackTagAction(selected.id, newTag));
    setSelected((prev: any) => ({ ...prev, feedback_tag: newTag }));
    loadConversations();
  };

  // ── Evolution API live ──────────────────────────────────────────────────
  const loadEvoConvs = useCallback(async () => {
    if (!showEvo) return;
    setLoadingEvoConvs(true);
    setEvoError(null);
    const res = await withAuthRetry(() => fetchEvoLiveConversationsAction());
    if (res.success) setEvoConvs(res.data);
    else setEvoError(res.error || 'Erro ao buscar conversas da Evolution API.');
    setLoadingEvoConvs(false);
  }, [showEvo]);

  useEffect(() => {
    if (showEvo) loadEvoConvs();
    else { setEvoConvs([]); setEvoSelected(null); setEvoMessages([]); }
  }, [showEvo, loadEvoConvs]);

  const openEvoConversation = async (chat: any) => {
    setEvoSelected(chat);
    setSelected(null);
    setActiveSource('evo');
    setLoadingEvoMsgs(true);
    const res = await withAuthRetry(() => fetchEvoLiveMessagesAction(evoJid(chat)));
    if (res.success) setEvoMessages(res.data);
    setLoadingEvoMsgs(false);
    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
  };

  const handleCtxAction = async (action: string, conv: any, source: 'db' | 'evo') => {
    if (action === 'open') {
      if (source === 'evo') openEvoConversation(conv);
      else openConversation(conv);
      return;
    }
    if (action === 'atendentes') {
      const id = source === 'evo' ? evoJid(conv) : conv.id;
      let currentIds = convAssignees[id] ?? [];
      if (source === 'db' && !convAssignees[id]) {
        const r = await withAuthRetry(() => fetchConvAssigneesAction(id));
        if (r.success) { currentIds = r.data; setConvAssignees(prev => ({ ...prev, [id]: r.data })); }
      } else if (source === 'evo') {
        const evoSt = evoStatuses[id];
        currentIds = evoSt?.assignee ? evoSt.assignee.split(',').filter(Boolean) : [];
      }
      setAtendentesModal({ conv, source, currentIds });
      return;
    }
    if (action === 'crm') { setCrmModal({ conv, source }); return; }
    if (action === 'tag') { setTagModal({ conv, source }); return; }
    if (action === 'agendar') { setAgendarModal({ conv, source }); return; }
    if (action === 'acao') { setAcaoModal({ conv, source }); return; }

    if (source === 'db') {
      const id = conv.id;
      if (action === 'mark_read') await markConversationReadAction(id, false);
      else if (action === 'mark_unread') await markConversationReadAction(id, true);
      else if (action === 'resolve') await updateConversationStatusAction(id, 'resolved');
      else if (action === 'pending') await updateConversationStatusAction(id, 'pending');
      else if (action === 'reopen') await updateConversationStatusAction(id, 'open');
      else if (action === 'archive') await updateConversationStatusAction(id, 'resolved');
      else if (action === 'delete') {
        if (window.confirm('Excluir esta conversa? Esta ação não pode ser desfeita.')) {
          await updateConversationStatusAction(id, 'resolved');
        }
      }
      loadConversations();
    } else {
      // Evo API — persiste no banco via upsertEvoConvStatusAction
      const jid = evoJid(conv);
      if (action === 'resolve') await setEvoStatus(jid, { status: 'resolved' });
      else if (action === 'pending') await setEvoStatus(jid, { status: 'pending' });
      else if (action === 'reopen') await setEvoStatus(jid, { status: 'open' });
      else if (action === 'archive') await setEvoStatus(jid, { status: 'archived' });
      else if (action === 'mark_read') await setEvoStatus(jid, { is_read: true });
      else if (action === 'mark_unread') await setEvoStatus(jid, { is_read: false });
      else if (action === 'delete') {
        if (window.confirm('Excluir da view? A conversa continuará no WhatsApp.')) {
          await setEvoStatus(jid, { status: 'deleted' });
        }
      }
    }
  };

  const handleSendEvo = async () => {
    if (!replyText.trim() || !evoSelected) return;
    setSending(true);
    const jid = evoJid(evoSelected);
    const phone = evoPhone(evoSelected);
    // Se o JID contém @lid ou é um CUID (sem @), passar o telefone real como override
    const needsPhoneOverride = jid.includes('@lid') || !jid.includes('@');
    const res = await withAuthRetry(() =>
      sendEvoLiveMessageAction(jid, replyText.trim(), needsPhoneOverride ? phone : undefined)
    );
    setSending(false);
    if (res.success) {
      setReplyText('');
      openEvoConversation(evoSelected);
    } else {
      alert(res.error || 'Erro ao enviar mensagem.');
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/ogg;codecs=opus') ? 'audio/ogg;codecs=opus' : 'audio/webm' });
      const chunks: BlobPart[] = [];
      mr.ondataavailable = e => chunks.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: mr.mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          setAttachment({ base64: dataUrl.split(',')[1], mimetype: blob.type, filename: 'audio.ogg', previewUrl: dataUrl });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = setInterval(() => setRecSeconds(s => s + 1), 1000);
    } catch {
      alert('Permissão de microfone negada ou não disponível.');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    if (recTimerRef.current) clearInterval(recTimerRef.current);
    setRecording(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1];
      setAttachment({ base64, mimetype: file.type, filename: file.name, previewUrl: dataUrl });
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSendEvoWithAttachment = async () => {
    if (!evoSelected) return;
    setSending(true);
    const jid = evoJid(evoSelected);
    const phone = evoPhone(evoSelected);
    const needsPhoneOverride = jid.includes('@lid') || !jid.includes('@');
    const override = needsPhoneOverride ? phone : undefined;

    if (attachment) {
      const res = await withAuthRetry(() =>
        sendEvoMediaAction(jid, { ...attachment, caption: replyText.trim() }, override)
      );
      if (!res.success) { alert(res.error || 'Erro ao enviar arquivo.'); setSending(false); return; }
      setAttachment(null);
      setReplyText('');
      openEvoConversation(evoSelected);
    } else if (replyText.trim()) {
      const res = await withAuthRetry(() =>
        sendEvoLiveMessageAction(jid, replyText.trim(), override)
      );
      if (!res.success) { alert(res.error || 'Erro ao enviar mensagem.'); setSending(false); return; }
      setReplyText('');
      openEvoConversation(evoSelected);
    }
    setSending(false);
  };

  const officialWindowOpen = selected?.provider === 'official' && isWindowOpen(selected.last_customer_message_at);

  // Info panel helpers
  const activeConvKey = isEvoLive ? evoJid(evoSelected) : (selected?.id ?? '');
  const activeName = isEvoLive ? evoContactName(evoSelected) : (selected?.contact?.name || selected?.contact?.phone || '');
  const activePhone = isEvoLive ? evoPhone(evoSelected) : (selected?.contact?.phone || '');
  const activeTags = convTags[activeConvKey] ?? [];

  const toggleTag = (label: string) => {
    setConvTags(prev => {
      const cur = prev[activeConvKey] ?? [];
      const next = cur.includes(label) ? cur.filter(t => t !== label) : [...cur, label];
      return { ...prev, [activeConvKey]: next };
    });
  };

  const handleAddToCrm = async () => {
    if (!activePhone && !activeName) return;
    setAddingToCrm(true);
    const res = await addInboxContactToCrmAction({
      name: activeName || activePhone,
      phone: activePhone,
      type: isEvoLive ? 'comprador' : (selected?.provider === 'official' ? 'comprador' : 'comprador'),
      source: isEvoLive ? 'evolution_api' : 'whatsapp_oficial',
    });
    setAddingToCrm(false);
    if (res.success) {
      setCrmSuccess(true);
      setTimeout(() => setCrmSuccess(false), 3000);
    } else {
      alert(res.error || 'Erro ao adicionar ao CRM.');
    }
  };

  const handleSendTemplate = (text: string) => {
    setReplyText(text);
    setShowTemplates(false);
  };

  const hasActiveConv = isEvoLive ? !!evoSelected : !!selected;

  return (
    <div className="space-y-6 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight">Caixa de Entrada</h1>
        <p className="text-gray-500 font-medium mt-1">Inbox unificado do WhatsApp — API oficial (Meta) e Evolution API (não oficial).</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[78vh] min-h-[500px]">
        {/* Lista de conversas */}
        <div className="lg:col-span-3 bg-white rounded-[28px] border border-gray-100 shadow-sm flex flex-col overflow-hidden">
          <div className="p-3 border-b border-gray-50 flex items-center gap-1 flex-wrap">
            {(['todos', 'official', 'evolution'] as const).map(p => (
              <button key={p} onClick={() => setProviderFilter(p)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition-all ${providerFilter === p ? 'bg-green-700 text-white' : 'bg-gray-50 text-gray-500 hover:bg-gray-100'}`}>
                {p === 'todos' ? 'Todos' : p === 'official' ? 'Oficial' : 'Evo'}
              </button>
            ))}
            <button title="Adicionar canal (em breve)"
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-gray-50 text-gray-400 hover:bg-gray-100 border border-dashed border-gray-300 transition-all">
              + Canal
            </button>
            <button onClick={() => setShowDisparoInbox(true)}
              className="ml-auto px-2.5 py-1.5 rounded-xl text-[11px] font-black text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-all" title="Disparo em massa">
              Disparo
            </button>
            <button onClick={() => { loadConversations(); loadEvoConvs(); }} disabled={loading || loadingEvoConvs}
              className="p-1.5 rounded-xl text-gray-400 hover:bg-gray-50 hover:text-gray-700 transition-all disabled:opacity-40" title="Atualizar">
              <RefreshCw size={13} className={(loading || loadingEvoConvs) ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {(loading || loadingEvoConvs) && conversations.length === 0 && evoConvs.length === 0 ? (
              <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-green-700" /></div>
            ) : (
              <>
                {/* Evolution API conversations */}
                {showEvo && evoError && (
                  <div className="px-4 py-3 bg-red-50 border-b border-red-100">
                    <p className="text-xs text-red-500">{evoError}</p>
                    <button onClick={loadEvoConvs} className="text-[10px] text-red-700 font-black hover:underline">Tentar novamente</button>
                  </div>
                )}
                {showEvo && evoConvs.filter(c => {
                  const st = evoStatuses[evoJid(c)]?.status;
                  return st !== 'deleted' && st !== 'archived';
                }).map(c => {
                  const jid = evoJid(c);
                  const name = evoContactName(c);
                  const lastMsg = evoMsgText(c.lastMessage);
                  const isSel = evoJid(evoSelected) === jid && activeSource === 'evo';
                  return (
                    <button key={`evo-${jid}`} onClick={() => openEvoConversation(c)}
                      onContextMenu={e => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, conv: c, source: 'evo' }); }}
                      className={`w-full text-left px-4 py-3.5 border-b border-gray-50 hover:bg-gray-50 transition-colors ${isSel ? 'bg-orange-50' : ''}`}>
                      <div className="flex items-center justify-between mb-0.5">
                        <p className="font-black text-gray-900 text-sm truncate max-w-[75%]">{name}</p>
                        <Zap size={12} className="text-orange-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-gray-400 truncate">{lastMsg || evoPhone(c)}</p>
                      {c.unreadCount > 0 && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-orange-100 text-orange-600">{c.unreadCount} não lidas</span>
                      )}
                      {evoStatuses[jid]?.assignee && (
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-green-100 text-green-700">
                          <Users size={8} /> {evoStatuses[jid].assignee.split(',').length > 1 ? `${evoStatuses[jid].assignee.split(',').length} atendentes` : 'atribuído'}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Official / DB conversations */}
                {showDb && conversations.map(c => {
                  const isSel = selected?.id === c.id && activeSource === 'db';
                  return (
                    <button key={`db-${c.id}`} onClick={() => openConversation(c)}
                      onContextMenu={e => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, conv: c, source: 'db' }); }}
                      className={`w-full text-left px-4 py-3.5 border-b border-gray-50 hover:bg-gray-50 transition-colors ${isSel ? 'bg-blue-50' : ''}`}>
                      <div className="flex items-center justify-between mb-0.5">
                        <p className="font-black text-gray-900 text-sm truncate max-w-[75%]">{c.contact?.name || c.contact?.phone || '—'}</p>
                        <ShieldCheck size={12} className="text-blue-400 shrink-0" />
                      </div>
                      <p className="text-[11px] text-gray-400 truncate">{c.contact?.phone}</p>
                      {c.feedback_tag && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-gray-100 text-gray-500">{c.feedback_tag}</span>
                      )}
                      {convAssignees[c.id] && convAssignees[c.id].length > 0 && (
                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-blue-100 text-blue-700">
                          <Users size={8} /> {convAssignees[c.id].length > 1 ? `${convAssignees[c.id].length} atendentes` : 'atribuído'}
                        </span>
                      )}
                    </button>
                  );
                })}

                {showEvo && evoConvs.length === 0 && !loadingEvoConvs && !evoError && showDb && conversations.length === 0 && !loading && (
                  <p className="text-sm text-gray-400 text-center py-16 px-6">Nenhuma conversa encontrada.</p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Thread */}
        <div className="lg:col-span-9 bg-white rounded-[28px] border border-gray-100 shadow-sm flex flex-col overflow-hidden">
          {isEvoLive ? (
            /* Evolution API live thread */
            !evoSelected ? (
              <div className="flex-1 flex items-center justify-center text-gray-300">
                <div className="text-center">
                  <Zap size={40} className="mx-auto mb-3 opacity-30 text-orange-400" />
                  <p className="text-sm font-bold text-gray-400">Selecione uma conversa da Evolution API</p>
                </div>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
                  <div>
                    <p className="font-black text-gray-900">{evoContactName(evoSelected)}</p>
                    <p className="text-xs text-gray-400 font-medium flex items-center gap-1">
                      <Phone size={11} />{evoPhone(evoSelected)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-orange-100 text-orange-600 flex items-center gap-1">
                      <Zap size={10} /> Evolution API Live
                    </span>
                    <button
                      onClick={() => setShowInfoPanel(v => !v)}
                      title="Informações do contato"
                      className={`p-2 rounded-xl transition-all ${showInfoPanel ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                      <SlidersHorizontal size={15} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 relative overflow-hidden flex flex-col">
                {/* Floating info panel overlay */}
                {showInfoPanel && (
                  <div className="absolute inset-0 z-20 flex">
                    {/* backdrop — click fora fecha */}
                    <div className="flex-1" onClick={() => setShowInfoPanel(false)} />
                    {/* drawer deslizando da direita */}
                    <div className="w-72 bg-white border-l border-gray-100 shadow-2xl overflow-y-auto flex flex-col gap-3 p-4">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-black text-gray-500 uppercase tracking-widest">Contato</p>
                        <button onClick={() => setShowInfoPanel(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={14} /></button>
                      </div>

                      {/* Contact card */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="w-10 h-10 rounded-xl bg-green-700 flex items-center justify-center text-white font-black text-sm shrink-0">
                            {activeName ? activeName.slice(0, 2).toUpperCase() : '??'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-black text-gray-900 text-sm truncate">{activeName || '—'}</p>
                            <p className="text-xs text-gray-400 flex items-center gap-1"><Phone size={10} />{activePhone || '—'}</p>
                          </div>
                        </div>
                        <button onClick={handleAddToCrm} disabled={addingToCrm || crmSuccess}
                          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all mb-2 ${crmSuccess ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-[#125d30] text-white hover:bg-[#0f4d27]'} disabled:opacity-60`}>
                          {addingToCrm ? <Loader2 size={12} className="animate-spin" /> : crmSuccess ? <CheckCircle2 size={12} /> : <PlusCircle size={12} />}
                          {crmSuccess ? 'Adicionado!' : 'Adicionar ao CRM'}
                        </button>
                        {activePhone && (
                          <a href={`https://wa.me/${activePhone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-all">
                            <Zap size={12} /> Abrir no WhatsApp
                          </a>
                        )}
                      </div>

                      {/* Tags */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5"><Tag size={10} /> Tags</p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_TAGS.map(t => (
                            <button key={t.label} onClick={() => toggleTag(t.label)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black transition-all ${activeTags.includes(t.label) ? t.color + ' ring-2 ring-offset-1 ring-current' : 'bg-white text-gray-500 hover:bg-gray-100 border border-gray-200'}`}>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Quick Templates */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <button onClick={() => setShowTemplates(v => !v)}
                          className="w-full flex items-center justify-between text-[10px] font-black text-gray-400 uppercase tracking-widest">
                          <span className="flex items-center gap-1.5"><Sparkles size={10} /> Templates rápidos</span>
                          {showTemplates ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                        {showTemplates && (
                          <div className="mt-2.5 space-y-1.5">
                            {QUICK_TEMPLATES.map(t => (
                              <button key={t.label} onClick={() => { handleSendTemplate(t.text); setShowInfoPanel(false); }}
                                className="w-full text-left px-3 py-2 rounded-xl bg-white hover:bg-green-50 border border-transparent hover:border-green-200 transition-all">
                                <p className="text-xs font-bold text-gray-700">{t.label}</p>
                                <p className="text-[10px] text-gray-400 truncate mt-0.5">{t.text.slice(0, 48)}…</p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Atendimento */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5"><UserCircle size={10} /> Atendimento</p>
                        <div className="flex items-center gap-2 p-2 bg-white rounded-xl">
                          <div className="w-6 h-6 rounded-lg bg-[#125d30] flex items-center justify-center text-white text-[10px] font-black">EN</div>
                          <div>
                            <p className="text-xs font-bold text-gray-700">Enetto</p>
                            <p className="text-[10px] text-gray-400">Atribuído agora</p>
                          </div>
                        </div>
                      </div>

                      {/* Ações rápidas */}
                      <div className="flex flex-col gap-2 mt-1">
                        <button onClick={() => { setAgendarModal({ conv: evoSelected, source: 'evo' }); setShowInfoPanel(false); }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all">
                          <Calendar size={13} /> Agendar ocorrência
                        </button>
                        <button onClick={() => { setAcaoModal({ conv: evoSelected, source: 'evo' }); setShowInfoPanel(false); }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-purple-50 text-purple-700 hover:bg-purple-100 transition-all">
                          <ListTodo size={13} /> Adicionar ação
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-gray-50/30">
                  {loadingEvoMsgs ? (
                    <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-green-700" /></div>
                  ) : evoMessages.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-16">Nenhuma mensagem encontrada.</p>
                  ) : evoMessages.map((m, i) => {
                    const isOut = m.key?.fromMe ?? false;
                    const ts = m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000) : null;
                    return (
                      <div key={`${m.key?.id ?? 'msg'}-${i}`} className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[70%] px-4 py-2.5 rounded-2xl ${isOut ? 'bg-green-700 text-white' : 'bg-white border border-gray-100 text-gray-900'}`}>
                          <EvoMediaMessage m={m} isOut={isOut} />
                          {ts && (
                            <span className={`text-[10px] mt-1.5 block ${isOut ? 'text-white/60' : 'text-gray-400'}`}>
                              {ts.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {/* Attachment preview */}
                {attachment && (
                  <div className="px-4 pt-3 flex items-center gap-3 border-t border-gray-50 bg-gray-50/50">
                    {attachment.mimetype.startsWith('image/') ? (
                      <img src={attachment.previewUrl} alt="" className="w-14 h-14 rounded-xl object-cover border border-gray-200" />
                    ) : attachment.mimetype.startsWith('audio/') ? (
                      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2">
                        <Mic size={16} className="text-orange-500" />
                        <audio controls src={attachment.previewUrl} className="h-7 max-w-[180px]" />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2">
                        <FileText size={16} className="text-gray-500" />
                        <span className="text-xs font-medium text-gray-700 max-w-[160px] truncate">{attachment.filename}</span>
                      </div>
                    )}
                    <button onClick={() => setAttachment(null)} className="ml-auto p-1.5 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50">
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Input bar */}
                <div className="p-4 border-t border-gray-50 flex gap-2 items-center">
                  <input ref={fileInputRef} type="file" accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.zip" className="hidden" onChange={handleFileSelect} />

                  {/* Attachment button */}
                  <button onClick={() => fileInputRef.current?.click()} title="Anexar arquivo"
                    className="p-2.5 rounded-xl text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-all shrink-0">
                    <Paperclip size={17} />
                  </button>

                  {/* Audio record button */}
                  {!recording ? (
                    <button onClick={startRecording} title="Gravar áudio"
                      className="p-2.5 rounded-xl text-gray-400 hover:bg-orange-50 hover:text-orange-500 transition-all shrink-0">
                      <Mic size={17} />
                    </button>
                  ) : (
                    <button onClick={stopRecording} title="Parar gravação"
                      className="p-2.5 rounded-xl bg-red-50 text-red-500 animate-pulse transition-all shrink-0 flex items-center gap-1.5">
                      <Mic size={17} />
                      <span className="text-xs font-black">{recSeconds}s</span>
                    </button>
                  )}

                  <input
                    type="text"
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSendEvoWithAttachment()}
                    placeholder={recording ? 'Gravando áudio...' : attachment ? 'Legenda (opcional)...' : 'Digite uma mensagem...'}
                    disabled={recording}
                    className="flex-1 px-4 py-3 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-2xl outline-none text-sm font-medium transition-all disabled:opacity-50"
                  />
                  <button onClick={handleSendEvoWithAttachment} disabled={sending || recording || (!replyText.trim() && !attachment)}
                    className="px-4 py-3 bg-orange-500 text-white rounded-2xl font-bold hover:bg-orange-600 transition-all disabled:opacity-50 flex items-center gap-2 shrink-0">
                    {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                </div>{/* end flex-1 relative wrapper */}
              </>
            )
          ) : (
            /* DB-backed thread (Todos / Oficial) */
            !selected ? (
              <div className="flex-1 flex items-center justify-center text-gray-300">
                <div className="text-center">
                  <MessageCircle size={40} className="mx-auto mb-3 opacity-40" />
                  <p className="text-sm font-bold text-gray-400">Selecione uma conversa</p>
                </div>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
                  <div>
                    <p className="font-black text-gray-900">{selected.contact?.name || selected.contact?.phone}</p>
                    <p className="text-xs text-gray-400 font-medium flex items-center gap-1"><Phone size={11} />{selected.contact?.phone}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {selected.provider === 'official' && (
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${officialWindowOpen ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        {officialWindowOpen ? '24h aberta' : '24h fechada'}
                      </span>
                    )}
                    {selected.feedback_tag && (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-500">{selected.feedback_tag}</span>
                    )}
                    <button onClick={() => setShowInfoPanel(v => !v)} title="Informações do contato"
                      className={`p-2 rounded-xl transition-all ${showInfoPanel ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                      <SlidersHorizontal size={15} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 relative overflow-hidden flex flex-col">
                {/* Floating info panel overlay — DB */}
                {showInfoPanel && (
                  <div className="absolute inset-0 z-20 flex">
                    <div className="flex-1" onClick={() => setShowInfoPanel(false)} />
                    <div className="w-72 bg-white border-l border-gray-100 shadow-2xl overflow-y-auto flex flex-col gap-3 p-4">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-black text-gray-500 uppercase tracking-widest">Contato</p>
                        <button onClick={() => setShowInfoPanel(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={14} /></button>
                      </div>

                      {/* Contact card */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="w-10 h-10 rounded-xl bg-green-700 flex items-center justify-center text-white font-black text-sm shrink-0">
                            {activeName ? activeName.slice(0, 2).toUpperCase() : '??'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-black text-gray-900 text-sm truncate">{activeName || '—'}</p>
                            <p className="text-xs text-gray-400 flex items-center gap-1"><Phone size={10} />{activePhone || '—'}</p>
                          </div>
                        </div>
                        <button onClick={handleAddToCrm} disabled={addingToCrm || crmSuccess}
                          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all mb-2 ${crmSuccess ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-[#125d30] text-white hover:bg-[#0f4d27]'} disabled:opacity-60`}>
                          {addingToCrm ? <Loader2 size={12} className="animate-spin" /> : crmSuccess ? <CheckCircle2 size={12} /> : <PlusCircle size={12} />}
                          {crmSuccess ? 'Adicionado!' : 'Adicionar ao CRM'}
                        </button>
                        {activePhone && (
                          <a href={`https://wa.me/${activePhone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-all">
                            <Zap size={12} /> Abrir no WhatsApp
                          </a>
                        )}
                      </div>

                      {/* Tags */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5"><Tag size={10} /> Tags</p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_TAGS.map(t => (
                            <button key={t.label} onClick={() => toggleTag(t.label)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-black transition-all ${activeTags.includes(t.label) ? t.color + ' ring-2 ring-offset-1 ring-current' : 'bg-white text-gray-500 hover:bg-gray-100 border border-gray-200'}`}>
                              {t.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Classificar (DB only) */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2.5">Classificar</p>
                        <div className="flex gap-2">
                          {FEEDBACK_OPTIONS.map(opt => (
                            <button key={opt.tag} onClick={() => handleFeedbackTag(opt.tag)} title={opt.label}
                              className={`flex-1 py-2 rounded-xl text-xs font-black transition-all flex flex-col items-center gap-1 ${selected.feedback_tag === opt.tag ? opt.color : 'text-gray-400 bg-white hover:bg-gray-100'}`}>
                              <opt.icon size={13} />
                              <span className="text-[9px]">{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Quick Templates */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <button onClick={() => setShowTemplates(v => !v)}
                          className="w-full flex items-center justify-between text-[10px] font-black text-gray-400 uppercase tracking-widest">
                          <span className="flex items-center gap-1.5"><Sparkles size={10} /> Templates rápidos</span>
                          {showTemplates ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                        {showTemplates && (
                          <div className="mt-2.5 space-y-1.5">
                            {QUICK_TEMPLATES.map(t => (
                              <button key={t.label} onClick={() => { handleSendTemplate(t.text); setShowInfoPanel(false); }}
                                className="w-full text-left px-3 py-2 rounded-xl bg-white hover:bg-green-50 border border-transparent hover:border-green-200 transition-all">
                                <p className="text-xs font-bold text-gray-700">{t.label}</p>
                                <p className="text-[10px] text-gray-400 truncate mt-0.5">{t.text.slice(0, 48)}…</p>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Atendimento */}
                      <div className="bg-gray-50 rounded-2xl p-4">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5"><UserCircle size={10} /> Atendimento</p>
                        <div className="flex items-center gap-2 p-2 bg-white rounded-xl">
                          <div className="w-6 h-6 rounded-lg bg-[#125d30] flex items-center justify-center text-white text-[10px] font-black">EN</div>
                          <div>
                            <p className="text-xs font-bold text-gray-700">Enetto</p>
                            <p className="text-[10px] text-gray-400">Atribuído agora</p>
                          </div>
                        </div>
                      </div>

                      {/* Ações rápidas */}
                      <div className="flex flex-col gap-2">
                        <button onClick={() => { setAgendarModal({ conv: selected, source: 'db' }); setShowInfoPanel(false); }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-blue-50 text-blue-700 hover:bg-blue-100 transition-all">
                          <Calendar size={13} /> Agendar ocorrência
                        </button>
                        <button onClick={() => { setAcaoModal({ conv: selected, source: 'db' }); setShowInfoPanel(false); }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-purple-50 text-purple-700 hover:bg-purple-100 transition-all">
                          <ListTodo size={13} /> Adicionar ação
                        </button>
                        <button onClick={() => { if (window.confirm('Arquivar esta conversa?')) { updateConversationStatusAction(selected.id, 'resolved').then(() => loadConversations()); setShowInfoPanel(false); } }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-600 transition-all">
                          <Archive size={13} /> Arquivar conversa
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-gray-50/30">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-green-700" /></div>
                  ) : messages.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-16">Nenhuma mensagem nesta conversa.</p>
                  ) : messages.map(m => (
                    <div key={m.id} className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[70%] px-4 py-2.5 rounded-2xl text-sm ${m.direction === 'outbound' ? 'bg-green-700 text-white' : 'bg-white border border-gray-100 text-gray-900'}`}>
                        <p>{m.body}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`text-[10px] ${m.direction === 'outbound' ? 'text-white/60' : 'text-gray-400'}`}>
                            {new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {m.sentiment && (
                            <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full ${SENTIMENT_STYLE[m.sentiment] || ''}`}>{m.sentiment}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={threadEndRef} />
                </div>

                <div className="p-4 border-t border-gray-50 flex gap-3">
                  <input
                    type="text"
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSend()}
                    disabled={selected.provider === 'official' && !officialWindowOpen}
                    placeholder={selected.provider === 'official' && !officialWindowOpen ? 'Janela de 24h fechada — envie um template pela API oficial' : 'Digite uma mensagem...'}
                    className="flex-1 px-5 py-3 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-2xl outline-none text-sm font-medium transition-all disabled:opacity-50"
                  />
                  <button onClick={handleSend} disabled={sending || !replyText.trim() || (selected.provider === 'official' && !officialWindowOpen)}
                    className="px-5 py-3 bg-green-700 text-white rounded-2xl font-bold hover:bg-green-800 transition-all disabled:opacity-50 flex items-center gap-2">
                    {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                </div>{/* end flex-1 relative wrapper DB */}
              </>
            )
          )}
        </div>

      </div>

      {/* Context menu portal */}
      {ctxMenu && (
        <ConvContextMenu
          menu={ctxMenu}
          onClose={() => setCtxMenu(null)}
          onAction={handleCtxAction}
        />
      )}

      {/* Modal: Adicionar ao CRM */}
      {crmModal && (
        <CrmModal
          conv={crmModal.conv}
          source={crmModal.source}
          onClose={() => setCrmModal(null)}
          onSaved={() => setCrmModal(null)}
        />
      )}

      {/* Modal: Tags */}
      {tagModal && (
        <TagModal
          convKey={tagModal.source === 'evo' ? evoPhone(tagModal.conv) : (tagModal.conv?.id ?? '')}
          currentTags={convTags[tagModal.source === 'evo' ? evoPhone(tagModal.conv) : (tagModal.conv?.id ?? '')] ?? []}
          onClose={() => setTagModal(null)}
          onSave={(tags) => {
            const key = tagModal.source === 'evo' ? evoPhone(tagModal.conv) : (tagModal.conv?.id ?? '');
            setConvTags(prev => ({ ...prev, [key]: tags }));
          }}
        />
      )}

      {/* Modal: Agendar Ocorrência */}
      {agendarModal && (
        <AgendarModal
          conv={agendarModal.conv}
          source={agendarModal.source}
          onClose={() => setAgendarModal(null)}
        />
      )}

      {/* Modal: Adicionar Ação */}
      {acaoModal && (
        <AcaoModal
          conv={acaoModal.conv}
          source={acaoModal.source}
          onClose={() => setAcaoModal(null)}
        />
      )}

      {/* Modal: Atribuir Atendentes */}
      {atendentesModal && (
        <AtendentesModal
          conv={atendentesModal.conv}
          source={atendentesModal.source}
          currentIds={atendentesModal.currentIds}
          onClose={() => setAtendentesModal(null)}
          onSaved={(ids) => {
            const id = atendentesModal.source === 'evo' ? evoJid(atendentesModal.conv) : atendentesModal.conv.id;
            setConvAssignees(prev => ({ ...prev, [id]: ids }));
            if (atendentesModal.source === 'evo') {
              setEvoStatuses(prev => ({ ...prev, [id]: { ...(prev[id] ?? {}), assignee: ids.join(',') } }));
            }
          }}
        />
      )}

      {/* Modal: Disparo em massa */}
      {showDisparoInbox && (
        <DisparoInboxModal
          conversations={[...evoConvs, ...conversations]}
          evoConvs={evoConvs}
          onClose={() => setShowDisparoInbox(false)}
        />
      )}
    </div>
  );
}
