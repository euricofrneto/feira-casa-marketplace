'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Mail, Save, Loader2, CheckCircle2, XCircle, Eye, EyeOff,
  Send, RefreshCw, Plus, Trash2, Zap, Users, BarChart2, Calendar,
} from 'lucide-react';
import {
  getBrevoConfigAction,
  saveBrevoConfigAction,
  testBrevoConnectionAction,
  getBrevoListsAction,
  getBrevoEmailCampaignsAction,
  createBrevoEmailCampaignAction,
  sendBrevoEmailCampaignNowAction,
  deleteBrevoEmailCampaignAction,
} from '@/actions/brevo';

// ─── Types ────────────────────────────────────────────────────────────────────

type BrevoList = { id: number; name: string; totalSubscribers: number };
type BrevoCampaign = {
  id: number;
  name: string;
  subject: string;
  status: string;
  scheduledAt: string | null;
  sentDate: string | null;
  statistics: { globalStats: { sent: number; opens: number; clicks: number } };
};

type TabId = 'credenciais' | 'campanhas';

const STATUS_BADGE: Record<string, string> = {
  draft:     'bg-gray-100 text-gray-500',
  queued:    'bg-blue-100 text-blue-700',
  sending:   'bg-yellow-100 text-yellow-700',
  sent:      'bg-green-100 text-green-700',
  scheduled: 'bg-purple-100 text-purple-700',
  suspended: 'bg-red-100 text-red-600',
  archive:   'bg-gray-100 text-gray-400',
};

const STATUS_LABEL: Record<string, string> = {
  draft: 'Rascunho', queued: 'Na fila', sending: 'Enviando',
  sent: 'Enviado', scheduled: 'Agendada', suspended: 'Suspensa', archive: 'Arquivada',
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function TabBrevo() {
  const [activeTab, setActiveTab] = useState<TabId>('credenciais');

  // Credenciais
  const [apiKey, setApiKey] = useState('');
  const [apiKeyHint, setApiKeyHint] = useState('');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isConfigured, setIsConfigured] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Listas
  const [lists, setLists] = useState<BrevoList[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);

  // Campanhas
  const [campaigns, setCampaigns] = useState<BrevoCampaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);

  // Criar campanha
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    subject: '',
    htmlContent: '',
    listIds: [] as number[],
    scheduledAt: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadConfig = useCallback(async () => {
    const res = await getBrevoConfigAction();
    setApiKeyHint(res.api_key_hint);
    setSenderName(res.sender_name);
    setSenderEmail(res.sender_email);
    setIsConfigured(res.is_configured);
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  const loadLists = useCallback(async () => {
    setLoadingLists(true);
    const res = await getBrevoListsAction();
    if (res.success) setLists(res.lists);
    setLoadingLists(false);
  }, []);

  const loadCampaigns = useCallback(async () => {
    setLoadingCampaigns(true);
    const res = await getBrevoEmailCampaignsAction();
    if (res.success) setCampaigns(res.campaigns);
    setLoadingCampaigns(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'campanhas' && isConfigured) {
      loadLists();
      loadCampaigns();
    }
  }, [activeTab, isConfigured, loadLists, loadCampaigns]);

  async function handleSaveConfig() {
    setSavingCfg(true);
    const keyToSave = apiKey.trim();
    if (!keyToSave && !isConfigured) { showToast('Informe a API Key.', 'err'); setSavingCfg(false); return; }
    const res = await saveBrevoConfigAction({
      api_key: keyToSave,   // vazio = servidor mantém a chave existente
      sender_name: senderName,
      sender_email: senderEmail,
    });
    setSavingCfg(false);
    if (res.success) {
      showToast('Credenciais salvas com sucesso.');
      setApiKey('');
      await loadConfig();
    } else {
      showToast(res.error, 'err');
    }
  }

  async function handleTestConnection() {
    setTestingConn(true);
    setConnResult(null);
    const res = await testBrevoConnectionAction();
    setTestingConn(false);
    if (res.success) {
      setConnResult({ ok: true, msg: `Conectado como ${res.email} (plano: ${res.plan})` });
    } else {
      setConnResult({ ok: false, msg: res.error });
    }
  }

  async function handleCreateCampaign() {
    setSubmitting(true);
    const res = await createBrevoEmailCampaignAction({
      name: form.name,
      subject: form.subject,
      htmlContent: form.htmlContent,
      listIds: form.listIds,
      scheduledAt: form.scheduledAt || null,
    });
    setSubmitting(false);
    if (res.success) {
      showToast(`Campanha criada (ID: ${res.campaignId})`);
      setShowForm(false);
      setForm({ name: '', subject: '', htmlContent: '', listIds: [], scheduledAt: '' });
      await loadCampaigns();
    } else {
      showToast(res.error, 'err');
    }
  }

  async function handleSendNow(campaignId: number, name: string) {
    if (!confirm(`Enviar a campanha "${name}" agora para todos os destinatários?`)) return;
    const res = await sendBrevoEmailCampaignNowAction(campaignId);
    if (res.success) {
      showToast('Campanha disparada com sucesso!');
      await loadCampaigns();
    } else {
      showToast(res.error, 'err');
    }
  }

  async function handleDelete(campaignId: number, name: string) {
    if (!confirm(`Excluir a campanha "${name}"? Esta ação não pode ser desfeita.`)) return;
    const res = await deleteBrevoEmailCampaignAction(campaignId);
    if (res.success) {
      showToast('Campanha excluída.');
      setCampaigns(prev => prev.filter(c => c.id !== campaignId));
    } else {
      showToast(res.error, 'err');
    }
  }

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'credenciais', label: 'Credenciais & API', icon: <Zap size={15} /> },
    { id: 'campanhas', label: 'Campanhas de E-mail', icon: <Mail size={15} /> },
  ];

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
      <div className="max-w-4xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-[#0a3cff] rounded-2xl flex items-center justify-center shrink-0">
            <Mail size={22} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h2 className="text-2xl font-black text-gray-900">Brevo (Sendinblue)</h2>
              <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                isConfigured ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-100 text-gray-400 border border-gray-200'
              }`}>
                {isConfigured ? <><CheckCircle2 size={11} /> Conectado</> : <><XCircle size={11} /> Não configurado</>}
              </span>
            </div>
            <p className="text-sm text-gray-500 font-medium">
              Gerencie campanhas de e-mail marketing via API da Brevo. Para e-mails transacionais use a aba <strong>E-mail & SMTP</strong> com o preset "Brevo".
            </p>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex gap-1 bg-white border border-gray-100 rounded-[20px] p-1.5 shadow-sm w-fit">
          {tabs.map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-[14px] text-sm font-bold transition-all ${
                  active ? 'bg-[#0a3cff] text-white shadow' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── TAB: Credenciais ── */}
        {activeTab === 'credenciais' && (
          <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-8 space-y-6">
            <div className="bg-blue-50 border border-blue-100 rounded-[18px] p-5 text-sm text-blue-800 font-medium space-y-1">
              <p className="font-black">Como obter a API Key da Brevo:</p>
              <p>1. Acesse <strong>app.brevo.com</strong> → SMTP & API → API Keys</p>
              <p>2. Crie uma nova chave com permissão de <strong>Campaigns</strong></p>
              <p>3. Para e-mail transacional via SMTP, vá em "SMTP Keys" e use o preset "Brevo" na aba E-mail & SMTP</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2 space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">API Key</label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    placeholder={isConfigured ? apiKeyHint || 'Salva — cole uma nova para atualizar' : 'xkeysib-xxxxxxxxxxxxxxxx...'}
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    className="w-full px-5 py-4 pr-12 bg-gray-50 border border-gray-200 focus:border-blue-400 rounded-[18px] outline-none font-mono text-sm transition-all"
                  />
                  <button type="button" onClick={() => setShowKey(v => !v)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
                    {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {isConfigured && !apiKey && (
                  <p className="text-xs text-gray-400 font-medium ml-1">Chave já salva. Deixe em branco para não alterar.</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Nome do Remetente</label>
                <input
                  type="text"
                  placeholder="Feira.Casa"
                  value={senderName}
                  onChange={e => setSenderName(e.target.value)}
                  className="w-full px-5 py-4 bg-gray-50 border border-gray-200 focus:border-blue-400 rounded-[18px] outline-none font-bold text-sm transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">E-mail Remetente (From)</label>
                <input
                  type="email"
                  placeholder="noreply@feira.casa"
                  value={senderEmail}
                  onChange={e => setSenderEmail(e.target.value)}
                  className="w-full px-5 py-4 bg-gray-50 border border-gray-200 focus:border-blue-400 rounded-[18px] outline-none font-bold text-sm transition-all"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleSaveConfig}
                disabled={savingCfg}
                className="flex items-center gap-2 px-6 py-3 bg-[#0a3cff] text-white rounded-[18px] font-bold text-sm hover:bg-blue-700 transition-all disabled:opacity-50"
              >
                {savingCfg ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                Salvar credenciais
              </button>

              <button
                onClick={handleTestConnection}
                disabled={testingConn || !isConfigured}
                className="flex items-center gap-2 px-6 py-3 bg-white border border-gray-200 text-gray-700 rounded-[18px] font-bold text-sm hover:bg-gray-50 transition-all disabled:opacity-50"
              >
                {testingConn ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />}
                Testar conexão
              </button>
            </div>

            {connResult && (
              <div className={`flex items-center gap-3 px-5 py-4 rounded-[16px] text-sm font-bold border ${
                connResult.ok ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'
              }`}>
                {connResult.ok ? <CheckCircle2 size={18} className="shrink-0" /> : <XCircle size={18} className="shrink-0" />}
                {connResult.msg}
              </div>
            )}
          </div>
        )}

        {/* ── TAB: Campanhas ── */}
        {activeTab === 'campanhas' && (
          <div className="space-y-6">
            {!isConfigured ? (
              <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-12 flex flex-col items-center gap-4">
                <div className="w-16 h-16 bg-blue-50 rounded-[20px] flex items-center justify-center">
                  <Mail size={28} className="text-blue-400" />
                </div>
                <p className="font-black text-gray-700 text-lg">Configure as credenciais Brevo primeiro</p>
                <p className="text-sm text-gray-400 font-medium">Acesse a aba "Credenciais & API" para conectar sua conta Brevo.</p>
                <button
                  onClick={() => setActiveTab('credenciais')}
                  className="px-6 py-3 bg-[#0a3cff] text-white rounded-[16px] font-bold text-sm hover:bg-blue-700 transition-all"
                >
                  Ir para Credenciais
                </button>
              </div>
            ) : (
              <>
                {/* Ações */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={loadCampaigns}
                      disabled={loadingCampaigns}
                      className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw size={13} className={loadingCampaigns ? 'animate-spin' : ''} /> Atualizar
                    </button>
                    <span className="text-gray-200">|</span>
                    <button
                      onClick={loadLists}
                      disabled={loadingLists}
                      className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-50"
                    >
                      <Users size={13} className={loadingLists ? 'animate-spin' : ''} />
                      {loadingLists ? 'Carregando listas…' : `${lists.length} lista${lists.length !== 1 ? 's' : ''} de contatos`}
                    </button>
                  </div>
                  <button
                    onClick={() => setShowForm(v => !v)}
                    className="flex items-center gap-2 px-5 py-3 bg-[#0a3cff] text-white rounded-[16px] font-bold text-sm hover:bg-blue-700 transition-all"
                  >
                    <Plus size={16} /> Nova campanha
                  </button>
                </div>

                {/* Formulário nova campanha */}
                {showForm && (
                  <div className="bg-white rounded-[28px] border border-blue-100 shadow-sm p-8 space-y-5">
                    <h3 className="font-black text-gray-900 text-lg flex items-center gap-2">
                      <Mail size={20} className="text-[#0a3cff]" /> Nova Campanha de E-mail
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-2">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Nome da Campanha (interno)</label>
                        <input
                          type="text"
                          placeholder="Ex: Newsletter outubro"
                          value={form.name}
                          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] outline-none font-bold text-sm focus:border-blue-400 transition-all"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Assunto</label>
                        <input
                          type="text"
                          placeholder="Ex: 🌿 Novidades da Feira.Casa"
                          value={form.subject}
                          onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] outline-none font-bold text-sm focus:border-blue-400 transition-all"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Conteúdo HTML</label>
                        <textarea
                          rows={8}
                          placeholder="<h1>Olá!</h1><p>Conteúdo do e-mail...</p>"
                          value={form.htmlContent}
                          onChange={e => setForm(f => ({ ...f, htmlContent: e.target.value }))}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] outline-none font-mono text-xs focus:border-blue-400 transition-all resize-y"
                          spellCheck={false}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">
                          Listas de destinatários
                        </label>
                        {lists.length === 0 ? (
                          <p className="text-xs text-gray-400 font-medium py-3">
                            {loadingLists ? 'Carregando…' : 'Nenhuma lista encontrada na conta Brevo.'}
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                            {lists.map(list => (
                              <label key={list.id} className="flex items-center gap-3 cursor-pointer group">
                                <input
                                  type="checkbox"
                                  checked={form.listIds.includes(list.id)}
                                  onChange={e => setForm(f => ({
                                    ...f,
                                    listIds: e.target.checked
                                      ? [...f.listIds, list.id]
                                      : f.listIds.filter(id => id !== list.id),
                                  }))}
                                  className="w-4 h-4 accent-[#0a3cff]"
                                />
                                <span className="text-sm font-bold text-gray-700 group-hover:text-[#0a3cff] transition-colors">
                                  {list.name}
                                  <span className="text-xs text-gray-400 font-medium ml-2">{list.totalSubscribers} contatos</span>
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Agendar envio (opcional)</label>
                        <input
                          type="datetime-local"
                          value={form.scheduledAt}
                          onChange={e => setForm(f => ({ ...f, scheduledAt: e.target.value }))}
                          className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-[14px] outline-none font-bold text-sm focus:border-blue-400 transition-all"
                        />
                        <p className="text-xs text-gray-400 font-medium ml-1">Deixe em branco para criar como rascunho e disparar manualmente.</p>
                      </div>
                    </div>

                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={handleCreateCampaign}
                        disabled={submitting}
                        className="flex items-center gap-2 px-6 py-3 bg-[#0a3cff] text-white rounded-[16px] font-bold text-sm hover:bg-blue-700 transition-all disabled:opacity-50"
                      >
                        {submitting ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        Criar campanha
                      </button>
                      <button
                        onClick={() => setShowForm(false)}
                        className="px-6 py-3 bg-gray-100 text-gray-700 rounded-[16px] font-bold text-sm hover:bg-gray-200 transition-all"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Lista de campanhas */}
                <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
                  <div className="px-8 py-5 border-b border-gray-50 flex items-center justify-between">
                    <h3 className="font-black text-gray-900">Campanhas ({campaigns.length})</h3>
                    <BarChart2 size={18} className="text-gray-300" />
                  </div>

                  {loadingCampaigns ? (
                    <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
                      <Loader2 size={24} className="animate-spin" />
                      <span className="text-sm font-bold">Carregando campanhas…</span>
                    </div>
                  ) : campaigns.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 py-16">
                      <div className="w-14 h-14 bg-gray-50 rounded-[18px] flex items-center justify-center">
                        <Mail size={24} className="text-gray-300" />
                      </div>
                      <p className="text-sm font-bold text-gray-400">Nenhuma campanha encontrada na conta Brevo.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-50">
                      {campaigns.map(c => (
                        <div key={c.id} className="px-8 py-5 hover:bg-gray-50/50 transition-colors">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <p className="font-black text-gray-900 text-sm truncate">{c.name}</p>
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest ${STATUS_BADGE[c.status] || 'bg-gray-100 text-gray-400'}`}>
                                  {STATUS_LABEL[c.status] || c.status}
                                </span>
                              </div>
                              <p className="text-xs text-gray-500 font-medium truncate mb-2">Assunto: {c.subject}</p>
                              <div className="flex items-center gap-5 text-[11px] text-gray-400 font-bold flex-wrap">
                                {c.sentDate && (
                                  <span className="flex items-center gap-1">
                                    <Calendar size={11} /> {new Date(c.sentDate).toLocaleDateString('pt-BR')}
                                  </span>
                                )}
                                {c.scheduledAt && !c.sentDate && (
                                  <span className="flex items-center gap-1 text-purple-600">
                                    <Calendar size={11} /> Agendada: {new Date(c.scheduledAt).toLocaleString('pt-BR')}
                                  </span>
                                )}
                                <span className="flex items-center gap-1">
                                  <Send size={11} /> {c.statistics.globalStats.sent} enviados
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {(c.status === 'draft' || c.status === 'queued') && (
                                <button
                                  onClick={() => handleSendNow(c.id, c.name)}
                                  title="Enviar agora"
                                  className="flex items-center gap-1.5 px-3 py-2 bg-[#0a3cff] text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all"
                                >
                                  <Send size={13} /> Enviar
                                </button>
                              )}
                              <button
                                onClick={() => handleDelete(c.id, c.name)}
                                title="Excluir campanha"
                                className="p-2 text-gray-300 hover:text-red-500 rounded-xl hover:bg-red-50 transition-colors"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-8 right-8 z-50 flex items-center gap-3 px-6 py-4 rounded-[20px] shadow-2xl text-white font-bold text-sm animate-in slide-in-from-bottom-4 duration-200 ${
          toast.type === 'ok' ? 'bg-[#0a3cff]' : 'bg-red-600'
        }`}>
          {toast.type === 'ok' ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
          {toast.msg}
        </div>
      )}
    </div>
  );
}
