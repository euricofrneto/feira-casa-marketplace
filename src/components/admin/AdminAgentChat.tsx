'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, Send, Loader2, Paperclip, FileText, FileSpreadsheet, AlertCircle } from 'lucide-react';
import { runAdminAgentChatAction, type ChatMessage, type PendingFile } from '@/actions/admin_agent';
import { getAdminSettingAction } from '@/actions/admin_settings';
import { type AIProviderConfig, isProviderConfigured, isProviderAvailableToday, sentTodayFor } from '@/lib/ai_providers';
import { BUSINESS_ACTION_LIBRARY, CARD_COMMAND_LIBRARY, ADMIN_ACTION_LIBRARY, type AgentLibraryAction } from '@/lib/agent_action_library';

type DisplayMessage = ChatMessage & { actionsSummary?: string[]; providerLabel?: string; attachments?: PendingFile[] };

const MAX_FILES = 20;
// 250MB de arquivo bruto ~ 333MB em base64, dentro do limite de 400mb do
// server action (next.config.ts) e do bucket de anexos (project_management.ts).
// Isso NÃO muda quanto texto a IA de fato lê por prompt — nenhum modelo lê
// centenas de MB de texto num prompt só (ver TEXT_EXCERPT_CHARS no
// admin_agent.ts); é só o teto de upload/anexo ao card.
const MAX_FILE_SIZE = 250 * 1024 * 1024;
const ACCEPT_ATTR = [
  'image/*',
  'application/pdf',
  '.pdf',
  '.docx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv',
  'text/csv',
  '.html',
  '.htm',
  'text/html',
  '.md',
  'text/markdown',
  '.sql',
  'application/sql',
  'text/x-sql',
].join(',');

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function classifyFile(file: File): PendingFile['kind'] | null {
  const name = file.name.toLowerCase();
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (file.type.includes('wordprocessingml') || name.endsWith('.docx')) return 'docx';
  if (file.type.includes('spreadsheetml') || name.endsWith('.xlsx')) return 'xlsx';
  if (file.type === 'text/csv' || file.type === 'application/vnd.ms-excel' || name.endsWith('.csv')) return 'csv';
  if (file.type === 'text/html' || name.endsWith('.html') || name.endsWith('.htm')) return 'html';
  if (file.type === 'text/markdown' || name.endsWith('.md')) return 'md';
  if (name.endsWith('.sql')) return 'sql';
  return null;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ kind }: { kind: PendingFile['kind'] }) {
  if (kind === 'xlsx' || kind === 'csv') return <FileSpreadsheet size={18} />;
  return <FileText size={18} />;
}

export default function AdminAgentChat({ visible }: { visible: boolean }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [activeMenu, setActiveMenu] = useState<'business' | 'card' | 'admin' | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<PendingFile | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return;
    getAdminSettingAction('ai_providers').then((res) => {
      const value = res.value as { providers?: AIProviderConfig[] } | null;
      setProviders(value?.providers ?? []);
    }).catch(() => {});
  }, [open]);

  if (!visible) return null;

  const addFiles = async (fileList: File[]) => {
    setAttachError(null);
    if (fileList.length === 0) return;

    const room = MAX_FILES - pendingFiles.length;
    if (room <= 0) {
      setAttachError(`Limite de ${MAX_FILES} arquivos por envio atingido.`);
      return;
    }
    const toProcess = fileList.slice(0, room);
    if (fileList.length > toProcess.length) {
      setAttachError(`Só cabem mais ${room} arquivo(s) neste envio — limite de ${MAX_FILES}.`);
    }

    const newFiles: PendingFile[] = [];
    for (const file of toProcess) {
      const kind = classifyFile(file);
      if (!kind) {
        setAttachError(`Tipo não suportado: ${file.name}. Aceito: imagens, PDF, DOCX, XLSX, CSV.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setAttachError(`Arquivo maior que 250MB: ${file.name}`);
        continue;
      }
      try {
        const base64 = await fileToBase64(file);
        newFiles.push({
          id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          base64,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
          kind,
        });
      } catch {
        setAttachError(`Falha ao ler o arquivo: ${file.name}`);
      }
    }
    if (newFiles.length) setPendingFiles((prev) => [...prev, ...newFiles]);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items || items.length === 0) return;

    const imageItems = Array.from(items).filter((it) => it.kind === 'file' && it.type.startsWith('image/'));
    if (imageItems.length === 0) return; // colar texto normal — não intercepta

    e.preventDefault();
    const files = imageItems.map((it) => it.getAsFile()).filter((f): f is File => !!f);
    if (files.length === 0) {
      setAttachError('Não foi possível ler a imagem da área de transferência.');
      return;
    }
    await addFiles(files);
  };

  const removeFile = (id: string) => setPendingFiles((prev) => prev.filter((f) => f.id !== id));

  const handleSend = async () => {
    const text = input.trim();
    if ((!text && pendingFiles.length === 0) || sending) return;
    setInput('');
    const files = pendingFiles;
    setPendingFiles([]);
    setAttachError(null);
    const nextHistory: ChatMessage[] = [...messages.map(({ role, content }) => ({ role, content })), { role: 'user', content: text }];
    setMessages((prev) => [...prev, { role: 'user', content: text || `(${files.length} arquivo(s) anexado(s))`, attachments: files }]);
    setSending(true);
    try {
      const res = await runAdminAgentChatAction(text, nextHistory.slice(0, -1), selectedProviderId || undefined, files);
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply, actionsSummary: res.actionsSummary, providerLabel: res.providerLabel, attachments: res.generatedFiles }]);
    } catch {
      setMessages((prev) => [...prev, { role: 'assistant', content: '❌ Erro inesperado ao falar com o agente.' }]);
    } finally {
      setSending(false);
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    if (/^#(\w*)$/.test(value)) setActiveMenu('business');
    else if (/^\/(\w*)$/.test(value)) setActiveMenu('card');
    else if (/^\*(\w*)$/.test(value)) setActiveMenu('admin');
    else setActiveMenu(null);
  };

  const selectMenuAction = (menu: 'business' | 'card' | 'admin', action: AgentLibraryAction) => {
    if (menu === 'business') setInput(`#${action.key} `);
    else if (menu === 'admin') setInput(`*${action.key} `);
    else setInput(`/agent ${action.key} `);
    setActiveMenu(null);
    inputRef.current?.focus();
  };

  const activeLibrary: AgentLibraryAction[] = activeMenu === 'business' ? BUSINESS_ACTION_LIBRARY
    : activeMenu === 'card' ? CARD_COMMAND_LIBRARY
    : activeMenu === 'admin' ? ADMIN_ACTION_LIBRARY
    : [];
  const menuFilter = input.slice(1).toLowerCase();
  const filteredMenuItems = activeLibrary.filter((a) => a.key.toLowerCase().startsWith(menuFilter));

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-[90] w-14 h-14 rounded-full bg-green-700 hover:bg-green-800 text-white shadow-xl shadow-green-900/30 flex items-center justify-center transition-all hover:scale-105"
        title="Assistente do Painel"
      >
        <Sparkles size={24} />
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="bg-white w-full h-full sm:h-[90vh] sm:w-[90vw] rounded-none sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-blue-50">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 leading-tight">Assistente do Painel</h3>
                  <p className="text-[11px] text-gray-500 font-medium">Peça em linguagem natural — por enquanto, sei criar e consultar cards em Gestão de Projeto</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  title="Provedor de IA a usar — Automático faz a rotação sozinho quando a cota gratuita de um provedor acaba"
                  className="text-xs font-bold text-gray-600 bg-white border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-purple-500/30 max-w-[220px]"
                >
                  <option value="">Automático (rotação por cota)</option>
                  {providers.map((p) => {
                    const configured = isProviderConfigured(p);
                    const available = isProviderAvailableToday(p);
                    const quota = p.dailyQuota > 0 ? ` ${sentTodayFor(p)}/${p.dailyQuota}` : '';
                    return (
                      <option key={p.id} value={p.id} disabled={!configured}>
                        {p.label}{quota}{!configured ? ' (sem chave)' : !available ? ' (cota esgotada hoje)' : ''}
                      </option>
                    );
                  })}
                </select>
                <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700 bg-white/70 hover:bg-white p-1.5 rounded-full transition-all">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-3 bg-gray-50">
              {messages.length === 0 && (
                <div style={{ height: '100%', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingLeft: 32, paddingRight: 32 }}>
                  <div style={{ textAlign: 'center', color: '#9ca3af', width: '100%', maxWidth: 576 }}>
                    <Sparkles size={32} className="opacity-40 mx-auto mb-2" />
                    <p className="text-sm font-bold mb-2">Descreva o que você precisa.</p>
                    <p style={{ fontSize: 12, lineHeight: 1.6, width: '100%' }}>
                      Ex: "crie um card urgente para revisar o RLS das tabelas expostas, com checklist de correção", "o card crítico de credencial já foi resolvido?", "salva isso como contexto permanente: ..." ou "cadastra/atualiza os feirantes deste arquivo" — o assistente cria/consulta cards, guarda regras de negócio na aba Harness, e cadastra ou atualiza feirantes de um arquivo anexado pelos mesmos formulários que o admin usaria (nunca mexe em saque/repasse). Anexe (ou cole com Ctrl+V) imagens, PDF, DOCX, XLSX, CSV, HTML, Markdown ou SQL — até 20 arquivos por envio. CSV/HTML/Markdown/SQL são lidos de verdade pelo agente; SQL ele só lê e explica, não executa.
                      <br /><br />
                      Digite <strong>#</strong> pra ações de negócio (produto, feirante), <strong>/</strong> pra comandos rápidos num card existente, ou <strong>*</strong> pra funções administrativas (como gerar um PRD).
                    </p>
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[min(80%,42rem)] rounded-2xl px-4 py-2.5 text-sm font-medium whitespace-pre-line ${
                    m.role === 'user' ? 'bg-green-700 text-white' : 'bg-white border border-gray-100 text-gray-800'
                  }`}>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {m.attachments.map((att) => att.kind === 'image' ? (
                          <img key={att.id} src={att.base64} alt={att.fileName} onClick={() => setPreviewAttachment(att)} className="max-w-[140px] max-h-[140px] rounded-xl object-cover cursor-pointer hover:opacity-90" />
                        ) : (
                          <button key={att.id} type="button" onClick={() => setPreviewAttachment(att)} className="flex items-center gap-1.5 bg-white/15 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:bg-white/25">
                            <FileIcon kind={att.kind} /> {att.fileName}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.content}
                    {m.role === 'assistant' && m.providerLabel && (
                      <p className="mt-1.5 text-[10px] text-gray-400 font-bold uppercase tracking-wide">via {m.providerLabel}</p>
                    )}
                    {m.actionsSummary && m.actionsSummary.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-gray-100 space-y-1">
                        {m.actionsSummary.map((s, j) => (
                          <p key={j} className="text-xs text-purple-700 font-bold">{s}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="bg-white border border-gray-100 rounded-2xl px-4 py-2.5 flex items-center gap-2 text-sm text-gray-400 font-medium">
                    <Loader2 size={14} className="animate-spin" /> Pensando...
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-gray-100 p-4">
              {pendingFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {pendingFiles.map((f) => (
                    <div key={f.id} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl p-2">
                      {f.kind === 'image' ? (
                        <img src={f.base64} alt={f.fileName} className="w-10 h-10 rounded-lg object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-gray-100 text-gray-500 flex items-center justify-center shrink-0">
                          <FileIcon kind={f.kind} />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-600 max-w-[140px] truncate">{f.fileName}</p>
                        <p className="text-[10px] text-gray-400">{formatSize(f.size)}</p>
                      </div>
                      <button onClick={() => removeFile(f.id)} className="text-gray-400 hover:text-red-500 p-1">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {attachError && (
                <p className="text-xs text-red-500 font-semibold mb-2 flex items-center gap-1.5">
                  <AlertCircle size={13} /> {attachError}
                </p>
              )}
              <div className="flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPT_ATTR}
                  multiple
                  className="hidden"
                  onChange={(e) => { if (e.target.files?.length) addFiles(Array.from(e.target.files)); e.target.value = ''; }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending}
                  title="Anexar arquivos (imagens, PDF, DOCX, XLSX, CSV — até 20)"
                  className="p-3 bg-gray-50 border border-gray-200 text-gray-500 rounded-xl hover:bg-gray-100 hover:text-gray-700 transition-all disabled:opacity-50"
                >
                  <Paperclip size={18} />
                </button>
                <div className="relative flex-1">
                  {activeMenu && filteredMenuItems.length > 0 && (
                    <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-gray-200 rounded-xl shadow-lg max-h-64 overflow-y-auto z-10">
                      {filteredMenuItems.map((a) => (
                        <button
                          key={a.key}
                          type="button"
                          onClick={() => selectMenuAction(activeMenu, a)}
                          className="w-full text-left px-4 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0"
                        >
                          <p className="text-sm font-bold text-gray-800">{a.label}</p>
                          <p className="text-xs text-gray-500">{a.description}</p>
                          <p className="text-[11px] text-gray-400 font-mono mt-0.5">{a.example}</p>
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                    onPaste={handlePaste}
                    disabled={sending}
                    placeholder="Escreva, use #, / ou *, ou cole (Ctrl+V) uma imagem..."
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30 bg-gray-50 disabled:opacity-60"
                  />
                </div>
                <button
                  onClick={handleSend}
                  disabled={sending || (!input.trim() && pendingFiles.length === 0)}
                  className="p-3 bg-green-700 text-white rounded-xl hover:bg-green-800 transition-all disabled:opacity-50"
                >
                  {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {previewAttachment && (
        <AttachmentPreviewModal attachment={previewAttachment} onClose={() => setPreviewAttachment(null)} />
      )}
    </>
  );
}

const TEXT_PREVIEW_KINDS = new Set<PendingFile['kind']>(['csv', 'html', 'md', 'sql']);

function decodeBase64ForPreview(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  try {
    return decodeURIComponent(escape(atob(b64)));
  } catch {
    return '(não foi possível decodificar o conteúdo)';
  }
}

function AttachmentPreviewModal({ attachment, onClose }: { attachment: PendingFile; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="bg-white w-full max-w-3xl h-[85vh] rounded-[24px] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <p className="text-sm font-bold text-gray-800 truncate pr-4">{attachment.fileName}</p>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 p-1.5 rounded-full hover:bg-gray-100 transition-all shrink-0">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-auto bg-gray-50 flex items-center justify-center">
          {attachment.kind === 'image' && (
            <img src={attachment.base64} alt={attachment.fileName} className="max-w-full max-h-full object-contain" />
          )}
          {attachment.kind === 'pdf' && (
            <iframe src={attachment.base64} title={attachment.fileName} className="w-full h-full" />
          )}
          {TEXT_PREVIEW_KINDS.has(attachment.kind) && (
            <pre className="w-full h-full overflow-auto p-5 text-xs font-mono whitespace-pre-wrap text-gray-800">
              {decodeBase64ForPreview(attachment.base64)}
            </pre>
          )}
          {(attachment.kind === 'docx' || attachment.kind === 'xlsx') && (
            <div className="text-center p-8">
              <p className="text-sm text-gray-500 mb-3">Pré-visualização não disponível para este tipo de arquivo.</p>
              <button
                onClick={() => window.open(attachment.base64)}
                className="text-xs font-bold text-green-700 bg-green-50 hover:bg-green-100 rounded-xl px-4 py-2 transition-all"
              >
                Abrir em nova aba
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
