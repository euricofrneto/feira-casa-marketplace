'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Send, Trash2, Plus, AlarmClock, Users, MessageSquare, Loader2, X } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_TEXTAREA } from '@/components/admin/Modal';

interface Disparo {
  id: string;
  channel: 'email' | 'whatsapp';
  target: string;
  message: string;
  scheduled_at: string | null;
  status: 'agendado' | 'enviado' | 'cancelado';
  count: number;
  section: string;
}

interface Template { label: string; text: string; custom?: boolean; }

interface Props {
  section: string;
  segments: string[];
  title?: string;
}

const DEFAULT_TEMPLATES: Record<string, Template[]> = {
  feirantes: [
    { label: '🛒 Convite — Divulgue sua Loja', text: 'Oi {{nome}}! 🌿 Você sabia que divulgar sua loja da Feira.Casa para seus clientes pode aumentar muito suas vendas? 📲 Mande o link da sua loja para sua **lista de transmissão** hoje!' },
    { label: '📦 Revisão de Produtos da Loja', text: 'Oi {{nome}}! 👋 Passando para te lembrar de dar uma olhadinha na sua loja aqui na Feira.Casa 🛒 ✅ Confira se todos os seus produtos estão com fotos, preços e descrições atualizados!' },
    { label: '📣 Promoção de Fechamento', text: 'Olá {{nome}}! Temos uma oferta especial hoje para fechar o plano Premium! Posso te contar mais detalhes? 🌿' },
  ],
  restaurantes: [
    { label: '🍽️ Proposta B2B', text: 'Olá {{nome}}! Somos da Feira.Casa e trabalhamos com fornecedores locais de hortifrutis e produtos da roça. Podemos fornecer para seu estabelecimento com entrega programada e preços diretos do produtor. Posso te enviar nossa tabela?' },
    { label: '🤝 Follow-up', text: 'Oi {{nome}}, tudo bem? Passando para ver se tiveram dúvidas sobre nossa proposta de fornecimento. Estamos à disposição!' },
  ],
  franqueados: [
    { label: '🏪 Oportunidade de Franquia', text: 'Olá {{nome}}! Temos uma oportunidade exclusiva de franquia da Feira.Casa na sua região. Você teria interesse em conversar sobre o modelo de negócio?' },
    { label: '📋 Envio do Modelo', text: 'Olá {{nome}}, conforme conversamos, segue o resumo do nosso modelo de franquia. Qualquer dúvida, pode me chamar!' },
  ],
  delivery: [
    { label: '🚀 Parceria Delivery', text: 'Olá {{nome}}! Somos da Feira.Casa e estamos buscando parceiros de entrega na sua região. Trabalhamos com feiras orgânicas e produtos locais. Você teria disponibilidade?' },
  ],
  insiders: [
    { label: '⭐ Programa Insider', text: 'Olá {{nome}}! Você foi selecionado(a) para nosso programa Insider exclusivo. Vantagens especiais, acesso antecipado e muito mais. Posso te contar mais?' },
    { label: '🎯 Convite Exclusivo', text: 'Olá {{nome}}! Temos uma novidade incrível que vai chegar em breve e você está na nossa lista VIP de acesso antecipado. Fique ligado(a)!' },
  ],
  leads: [
    { label: '👋 Boas-vindas', text: 'Olá {{nome}}, seja bem-vindo à Feira.Casa! 🌿 Estou disponível para qualquer dúvida sobre como começar a usar a plataforma.' },
    { label: '🔄 Reengajamento', text: 'Olá {{nome}}, tudo bem? Notei que você se cadastrou há alguns dias mas ainda não finalizou seu perfil. Posso te ajudar?' },
    { label: '📣 Promoção de Fechamento', text: 'Olá {{nome}}! Temos uma oferta especial hoje para fechar o plano Premium! Posso te contar mais detalhes? 🌿' },
    { label: '📦 Revisão de Produtos da Loja', text: 'Oi {{nome}}! 👋 Passando para te lembrar de dar uma olhadinha na sua loja aqui na Feira.Casa. Confira se tudo está atualizado!' },
    { label: '🛒 Convite — Divulgue sua Loja', text: 'Oi {{nome}}! 🌿 Divulgue sua loja da Feira.Casa para seus clientes e aumente suas vendas. Mande o link hoje na sua lista de transmissão!' },
  ],
};

const STORAGE_KEY = (section: string) => `feiracasa_crm_templates_${section}`;

function loadCustomTemplates(section: string): Template[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY(section));
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function saveCustomTemplates(section: string, templates: Template[]) {
  try { localStorage.setItem(STORAGE_KEY(section), JSON.stringify(templates)); } catch {}
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function DisparosSectionPanel({ section, segments, title = 'Disparos' }: Props) {
  const [disparos, setDisparos] = useState<Disparo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [executing, setExecuting] = useState<string | null>(null);

  // Form state
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [target, setTarget] = useState(segments[0] ?? '');
  const [message, setMessage] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Template management
  const [customTemplates, setCustomTemplates] = useState<Template[]>([]);
  const [showAddTpl, setShowAddTpl] = useState(false);
  const [tplLabel, setTplLabel] = useState('');
  const [tplText, setTplText] = useState('');

  const defaultTemplates = DEFAULT_TEMPLATES[section] ?? [];
  const allTemplates = [...defaultTemplates, ...customTemplates];

  useEffect(() => {
    setCustomTemplates(loadCustomTemplates(section));
  }, [section]);

  const load = useCallback(async () => {
    setLoading(true);
    const { fetchDisparosAction } = await import('@/actions/crm_disparos');
    const res = await fetchDisparosAction(section);
    if (res.success) setDisparos(res.data as Disparo[]);
    setLoading(false);
  }, [section]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!message.trim()) return;
    setSaving(true);
    const { createDisparoAction } = await import('@/actions/crm_disparos');
    const res = await createDisparoAction({
      channel, target,
      message: message.trim(),
      scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      section,
    });
    setSaving(false);
    if (res.success) {
      setShowNew(false);
      setMessage('');
      setScheduledAt('');
      load();
    } else {
      alert('Erro ao criar disparo: ' + res.error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir este disparo?')) return;
    const { deleteDisparoAction } = await import('@/actions/crm_disparos');
    await deleteDisparoAction(id);
    load();
  };

  const handleExecute = async (id: string) => {
    if (!confirm('Iniciar envio agora? As mensagens serão enviadas uma a uma simulando digitação humana.')) return;
    setExecuting(id);
    try {
      const { executeDisparoAction } = await import('@/actions/crm_disparos');
      const res = await executeDisparoAction(id);
      if (res.success) alert(`✅ Disparo concluído! ${res.sent} mensagens enviadas.`);
      else alert('Erro: ' + res.error);
    } finally {
      setExecuting(null);
      load();
    }
  };

  const handleAddTemplate = () => {
    if (!tplLabel.trim() || !tplText.trim()) return;
    const tpl: Template = { label: tplLabel.trim(), text: tplText.trim(), custom: true };
    const updated = [...customTemplates, tpl];
    setCustomTemplates(updated);
    saveCustomTemplates(section, updated);
    setTplLabel('');
    setTplText('');
    setShowAddTpl(false);
  };

  const handleDeleteTemplate = (idx: number) => {
    const updated = customTemplates.filter((_, i) => i !== idx);
    setCustomTemplates(updated);
    saveCustomTemplates(section, updated);
  };

  const closeModal = () => {
    setShowNew(false);
    setMessage('');
    setScheduledAt('');
    setShowAddTpl(false);
    setTplLabel('');
    setTplText('');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-gray-900">{title}</h2>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-green-700 text-white rounded-xl font-bold text-sm hover:bg-green-800 transition-colors"
        >
          <Plus size={16} /> Novo Disparo
        </button>
      </div>

      {/* ── Modal Novo Disparo ─────────────────────────────────────── */}
      <Modal
        isOpen={showNew}
        onClose={closeModal}
        title="Novo Disparo"
        subtitle="Agende um envio em massa para o seu pipeline."
        size="lg"
        bodyClassName="flex-1 overflow-hidden"
      >
        <div className="flex flex-col md:flex-row h-full" style={{ minHeight: 480 }}>

          {/* ── Left: form ─────────────────────────────────────────── */}
          <div className="flex-1 px-6 py-6 md:px-10 md:py-8 space-y-5 overflow-y-auto custom-scrollbar border-b md:border-b-0 md:border-r border-gray-100">

            {/* Canal */}
            <div>
              <label className={MODAL_LABEL}>Canal</label>
              <div className="flex gap-3">
                {(['whatsapp', 'email'] as const).map(c => (
                  <button key={c} onClick={() => setChannel(c)}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-bold text-sm transition-all border-2 ${channel === c ? 'bg-green-700 text-white border-green-700 shadow-lg shadow-green-700/20' : 'bg-white text-gray-500 border-gray-200 hover:border-green-200'}`}>
                    {c === 'whatsapp' ? <><MessageSquare size={16} /> WhatsApp</> : <>✉️ E-mail</>}
                  </button>
                ))}
              </div>
            </div>

            {/* Segmento */}
            <div>
              <label className={MODAL_LABEL}>Segmento Alvo</label>
              <select value={target} onChange={e => setTarget(e.target.value)}
                className="w-full border border-gray-200 rounded-2xl px-5 py-3.5 text-sm font-bold text-gray-900 bg-gray-50 outline-none focus:border-green-700 appearance-none">
                {segments.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Mensagem */}
            <div>
              <label className={MODAL_LABEL}>Mensagem</label>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6}
                placeholder={`Use {{nome}}, {{cidade}}, {{categoria}} para personalizar...`}
                className={`${MODAL_TEXTAREA}`} />
              <p className="text-xs text-gray-400 mt-1.5">Variáveis: {'{{nome}}'} {'{{cidade}}'} {'{{categoria}}'}</p>
            </div>

            {/* Agendar */}
            <div>
              <label className={MODAL_LABEL}>Agendar Para</label>
              <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)}
                className={MODAL_INPUT} />
            </div>

            <button onClick={handleCreate} disabled={saving || !message.trim()}
              className="w-full flex items-center justify-center gap-2 py-4 bg-green-700 text-white rounded-[20px] font-bold text-sm hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-green-700/20">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {saving ? 'Salvando...' : 'Agendar Disparo'}
            </button>
          </div>

          {/* ── Right: templates ───────────────────────────────────── */}
          <div className="w-full md:w-72 px-5 py-6 md:py-8 flex flex-col overflow-y-auto custom-scrollbar bg-gray-50/50">
            <div className="flex items-center justify-between mb-3">
              <label className={MODAL_LABEL} style={{ marginBottom: 0 }}>Templates Rápidos</label>
              <button onClick={() => setShowAddTpl(v => !v)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-green-50 text-green-700 text-xs font-black hover:bg-green-100 transition-all">
                <Plus size={12} /> Novo modelo
              </button>
            </div>

            {/* Inline add-template form */}
            {showAddTpl && (
              <div className="mb-3 p-3 bg-white rounded-2xl border border-green-100 space-y-2 shadow-sm">
                <input value={tplLabel} onChange={e => setTplLabel(e.target.value)}
                  placeholder="Nome do modelo (ex: 🎯 Lançamento)"
                  className="w-full text-xs font-bold px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:border-green-500 text-gray-900 placeholder:font-normal" />
                <textarea value={tplText} onChange={e => setTplText(e.target.value)} rows={3}
                  placeholder="Texto da mensagem... Use {{nome}} para personalizar."
                  className="w-full text-xs px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 outline-none focus:border-green-500 text-gray-900 resize-none" />
                <div className="flex gap-2">
                  <button onClick={handleAddTemplate} disabled={!tplLabel.trim() || !tplText.trim()}
                    className="flex-1 py-2 bg-green-700 text-white rounded-xl text-xs font-black hover:bg-green-800 disabled:opacity-50 transition-all">
                    Salvar
                  </button>
                  <button onClick={() => setShowAddTpl(false)}
                    className="px-3 py-2 bg-gray-100 text-gray-500 rounded-xl text-xs font-black hover:bg-gray-200 transition-all">
                    <X size={12} />
                  </button>
                </div>
              </div>
            )}

            {/* Template list */}
            <div className="space-y-2 flex-1">
              {allTemplates.map((t, i) => {
                const isCustom = !!t.custom;
                const customIdx = isCustom ? customTemplates.findIndex(c => c.label === t.label && c.text === t.text) : -1;
                return (
                  <div key={i} className="relative group">
                    <button onClick={() => setMessage(t.text)}
                      className="w-full text-left px-3 py-3 rounded-xl border border-gray-100 bg-white hover:bg-green-50 hover:border-green-200 transition-all">
                      <p className="font-bold text-xs text-gray-900 mb-0.5 pr-4">{t.label}</p>
                      <p className="text-[11px] text-gray-400 line-clamp-2">{t.text.slice(0, 90)}…</p>
                    </button>
                    {isCustom && (
                      <button onClick={() => handleDeleteTemplate(customIdx)}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-red-50 text-red-400 opacity-0 group-hover:opacity-100 transition-all hover:bg-red-100">
                        <X size={10} />
                      </button>
                    )}
                  </div>
                );
              })}
              {allTemplates.length === 0 && (
                <p className="text-xs text-gray-300 text-center py-6">Nenhum template. Crie um acima.</p>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* ── Disparo list ────────────────────────────────────────────── */}
      {loading ? (
        <div className="bg-white rounded-[24px] border border-gray-100 p-12 text-center text-gray-400">
          <Loader2 size={28} className="animate-spin text-green-700 mx-auto mb-3" />
          <p className="text-sm font-medium">Carregando disparos...</p>
        </div>
      ) : disparos.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-gray-100 p-12 text-center text-gray-400">
          <MessageSquare size={40} className="mx-auto mb-3 text-gray-200" />
          <p className="font-black text-gray-500">Nenhum disparo para {title}.</p>
          <p className="text-sm font-medium mt-1">Crie o primeiro disparo usando o botão acima.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {disparos.map(d => (
            <div key={d.id} className="bg-white rounded-[20px] border border-gray-100 shadow-sm p-5 flex items-start gap-4">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${d.channel === 'whatsapp' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                <MessageSquare size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-1 flex-wrap">
                  <p className="font-black text-gray-900 text-sm">{d.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'} → {d.target}</p>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    d.status === 'agendado' ? 'bg-blue-100 text-blue-700' :
                    d.status === 'enviado' ? 'bg-green-100 text-green-700' :
                    'bg-red-100 text-red-600'
                  }`}>{d.status}</span>
                </div>
                <p className="text-xs font-medium text-gray-500 line-clamp-2 mb-2">{d.message}</p>
                <div className="flex items-center gap-4 text-xs font-bold text-gray-400">
                  <span className="flex items-center gap-1"><AlarmClock size={11} /> {fmtDate(d.scheduled_at)}</span>
                  <span className="flex items-center gap-1"><Users size={11} /> {d.count ?? 0} enviados</span>
                </div>
              </div>
              {d.status === 'agendado' && (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => handleExecute(d.id)}
                    disabled={executing === d.id}
                    className="px-3 py-2 rounded-xl bg-green-700 text-white text-xs font-bold hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-1.5"
                  >
                    {executing === d.id
                      ? <><span className="animate-pulse">●</span> Enviando...</>
                      : <><Send size={12} /> Enviar Agora</>
                    }
                  </button>
                  <button onClick={() => handleDelete(d.id)}
                    className="p-2 rounded-xl bg-red-50 text-red-400 hover:bg-red-100 transition-colors">
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
