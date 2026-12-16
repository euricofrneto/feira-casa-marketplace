'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Mail, Server, Lock, Eye, EyeOff, Save, Loader2,
  CheckCircle2, XCircle, Send, RefreshCw, AlertTriangle,
  ShieldCheck, Zap, FileText, Bell, Clock, Plus, Trash2,
  ChevronDown, ChevronUp, Edit2, BarChart2,
} from 'lucide-react';
import { getAdminSettingAction, saveAdminSettingAction, fetchEmailLogsAction, fetchCommunicationMetricsAction } from '@/actions/admin_settings';
import {
  type EmailProviderConfig,
  type EmailEncryption,
  newEmailProvider,
  isProviderConfigured,
  isProviderAvailableToday,
  sentTodayFor,
  migrateLegacySmtpConfig,
  PROVIDER_PRESETS,
} from '@/lib/email_providers';

// ─── Types ────────────────────────────────────────────────────────────────────

type TabId = 'servidor' | 'templates' | 'notif_templates' | 'metricas' | 'logs';

interface EmailTemplate {
  key: string;
  label: string;
  description: string;
  subject: string;
  html: string;
  variables: string[];
  enabled: boolean;
  icon: React.ElementType;
  // 'live' = realmente enviado hoje e o toggle funciona de verdade.
  // 'locked' = enviado sempre (crítico de segurança), toggle não pode desligar.
  // 'planned' = não existe fluxo de envio ainda — toggle é só ilustrativo, e
  // o HTML editado aqui fica só guardado, sem nenhum lugar que o use ainda.
  status: 'live' | 'locked' | 'planned';
}

// Modelo de notificação in-app (o sino do portal do feirante/cliente,
// src/components/PortalTopbar.tsx). Diferente dos templates de e-mail acima
// (só liga/desliga), aqui o texto em si é editável — src/lib/notify.ts lê a
// mesma chave (notification_templates) e substitui {{variavel}} pelo valor
// real na hora de gravar a notificação.
interface NotificationTemplate {
  key: string;
  label: string;
  description: string;
  variables: string[];
  title: string;
  message: string;
  enabled: boolean;
  icon: React.ElementType;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SETTINGS_KEY = 'smtp_config';
const NOTIFICATION_TEMPLATES_KEY = 'notification_templates';

const NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    key: 'novo_pedido',
    label: 'Novo Pedido Recebido',
    description: 'Enviada ao feirante assim que um cliente finaliza a compra.',
    variables: ['numero', 'cliente'],
    title: 'Novo Pedido Recebido',
    message: 'Você recebeu um novo pedido (#{{numero}}) de {{cliente}}.',
    enabled: true,
    icon: Bell,
  },
  {
    key: 'pedido_confirmado',
    label: 'Pedido Confirmado',
    description: 'Enviada ao feirante quando o pagamento do pedido é aprovado.',
    variables: ['numero'],
    title: 'Pedido Confirmado',
    message: 'O pagamento do pedido #{{numero}} foi confirmado. Prepare-o para entrega.',
    enabled: true,
    icon: CheckCircle2,
  },
  {
    key: 'pedido_selado',
    label: 'Pedido Selado com Lacres',
    description: 'Enviada ao cliente quando o pedido é selado com lacres de segurança.',
    variables: ['numero', 'lacres'],
    title: 'Pedido selado com lacres de segurança',
    message: 'Seu pedido #{{numero}} foi selado com os lacres [{{lacres}}]. Confira se estão intactos ao receber.',
    enabled: true,
    icon: ShieldCheck,
  },
];

const PORT_PRESETS: { label: string; value: string; encryption: EmailEncryption }[] = [
  { label: '25 — SMTP padrão', value: '25', encryption: 'none' },
  { label: '465 — SSL', value: '465', encryption: 'SSL' },
  { label: '587 — TLS (recomendado)', value: '587', encryption: 'TLS' },
  { label: '2525 — Alternativo', value: '2525', encryption: 'TLS' },
];

// html = mesmo conteúdo (só o miolo, o cabeçalho/rodapé do e-mail é aplicado
// automaticamente por baseLayout() em src/lib/email.ts) que hoje está
// hardcoded no código — pré-carregado aqui pra edição não começar em branco.
const TEMPLATES: EmailTemplate[] = [
  {
    key: 'confirmacao_pedido', label: 'Confirmação de Pedido', description: 'Enviado após finalizar compra',
    subject: 'Pedido #{{numero_pedido}} recebido — Feira.Casa',
    html: `<h2>Pedido confirmado! 🛒</h2>\n<p>Seu pedido <strong>#{{numero_pedido}}</strong> foi recebido e está sendo preparado.</p>\n{{itens}}\n<div class="divider"></div>\n<p><strong>Total: {{total}}</strong></p>\n<p>Você pode acompanhar o status do seu pedido na plataforma.</p>`,
    variables: ['numero_pedido', 'total', 'itens'],
    enabled: true, icon: CheckCircle2, status: 'live',
  },
  {
    key: 'recuperacao_senha', label: 'Recuperação de Senha', description: 'Link para redefinir senha — crítico, sempre ativo por segurança',
    subject: 'Redefinir sua senha — Feira.Casa',
    html: `<h2>Redefinir sua senha</h2>\n<p>Recebemos um pedido para redefinir a senha da sua conta na Feira.Casa.</p>\n<a href="{{link}}" class="cta">Redefinir minha senha</a>\n<div class="divider"></div>\n<p>Se você não solicitou a redefinição de senha, ignore este e-mail — sua conta está segura.</p>\n<div class="warning">⏱ Este link é válido por apenas 1 hora.</div>`,
    variables: ['link'],
    enabled: true, icon: Lock, status: 'locked',
  },
  {
    key: 'boas_vindas', label: 'Boas-vindas', description: 'Enviado após novo cadastro',
    subject: 'Bem-vindo à Feira.Casa! 🌿',
    html: `<h2>Bem-vindo(a) à Feira.Casa! 🌿</h2>\n<p>Olá, <strong>{{nome}}</strong>! Estamos felizes em ter você com a gente.</p>\n<p>Na Feira.Casa você encontra produtos frescos direto de produtores locais, com entrega rápida e qualidade garantida.</p>\n<a href="{{link}}" class="cta">Explorar a feira</a>`,
    variables: ['nome', 'link'],
    enabled: false, icon: Mail, status: 'planned',
  },
  {
    key: 'status_entrega', label: 'Atualização de Entrega', description: 'Enviado a cada mudança de status',
    subject: 'Atualização do seu pedido #{{numero_pedido}}',
    html: `<h2>Atualização do seu pedido</h2>\n<p>O status do pedido <strong>#{{numero_pedido}}</strong> mudou para: <strong>{{status}}</strong>.</p>`,
    variables: ['numero_pedido', 'status'],
    enabled: false, icon: Zap, status: 'planned',
  },
  {
    key: 'novo_feirante', label: 'Aprovação de Feirante', description: 'Notifica o feirante quando aprovado',
    subject: 'Sua conta foi aprovada na Feira.Casa!',
    html: `<h2>Sua conta foi aprovada! 🎉</h2>\n<p>Olá, <strong>{{nome}}</strong>! Boas notícias: sua conta como feirante foi aprovada na Feira.Casa.</p>\n<p>Você já pode acessar seu portal, cadastrar seus produtos e começar a vender.</p>\n<a href="{{link}}" class="cta">Acessar meu portal</a>`,
    variables: ['nome', 'link'],
    enabled: false, icon: ShieldCheck, status: 'planned',
  },
  {
    key: 'resumo_semanal', label: 'Resumo Semanal (Admin)', description: 'Relatório de métricas enviado ao admin',
    subject: 'Resumo da semana — Feira.Casa Admin',
    html: `<h2>Resumo da semana</h2>\n<p>Faturamento: <strong>{{faturamento}}</strong></p>\n<p>Novos pedidos: <strong>{{pedidos}}</strong></p>`,
    variables: ['faturamento', 'pedidos'],
    enabled: false, icon: FileText, status: 'planned',
  },
];

const TABS = [
  { id: 'servidor' as TabId, label: 'Servidor SMTP', icon: Server },
  { id: 'templates' as TabId, label: 'Templates de E-mail', icon: FileText },
  { id: 'notif_templates' as TabId, label: 'Templates de Notificação', icon: Bell },
  { id: 'metricas' as TabId, label: 'Métricas', icon: BarChart2 },
  { id: 'logs' as TabId, label: 'Histórico de Envios', icon: Clock },
];

// Rótulos amigáveis pros template_key técnicos, na tela de Métricas.
const TEMPLATE_KEY_LABELS: Record<string, string> = {
  confirmacao_pedido: 'Confirmação de Pedido',
  recuperacao_senha: 'Recuperação de Senha',
  confirmacao_cadastro: 'Confirmação de Cadastro',
  otp: 'Código de Verificação (OTP)',
  manual_teste: 'Envio manual (botão Testar)',
  novo_pedido: 'Novo Pedido Recebido',
  pedido_confirmado: 'Pedido Confirmado',
  pedido_selado: 'Pedido Selado com Lacres',
};

const PROVIDER_LABELS: { id: EmailProviderConfig['provider']; label: string }[] = [
  { id: 'custom', label: 'SMTP Personalizado' },
  { id: 'sendgrid', label: 'SendGrid' },
  { id: 'sendpulse', label: 'SendPulse' },
  { id: 'resend', label: 'Resend' },
  { id: 'brevo', label: 'Brevo' },
];

// Preview no admin: substitui {{variavel}} por um valor de exemplo só pra
// visualização — o envio de verdade (src/lib/email.ts) usa o dado real do
// pedido/usuário na hora de mandar.
const SAMPLE_VALUES: Record<string, string> = {
  numero_pedido: 'ORD-20260908-0001',
  total: 'R$ 87,50',
  itens: '<p style="margin:4px 0"><strong>Tomate Salada</strong> × 2 — R$ 15,00</p><p style="margin:4px 0"><strong>Alface Americana</strong> × 1 — R$ 5,90</p>',
  link: 'https://feira.casa/reset-password?token=exemplo',
  nome: 'Maria Silva',
  status: 'Saiu para entrega',
  faturamento: 'R$ 12.480,00',
  pedidos: '87',
};

function fillPreviewVars(html: string, variables: string[]): string {
  let out = html;
  for (const v of variables) {
    out = out.replace(new RegExp(`\\{\\{${v}\\}\\}`, 'g'), SAMPLE_VALUES[v] ?? `[${v}]`);
  }
  return out;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function TabEmailSmtp() {
  const [activeTab, setActiveTab] = useState<TabId>('servidor');
  const [providers, setProviders] = useState<EmailProviderConfig[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [templates, setTemplates] = useState<EmailTemplate[]>(TEMPLATES);
  const [editingEmailKey, setEditingEmailKey] = useState<string | null>(null);
  const [editingNotifKey, setEditingNotifKey] = useState<string | null>(null);
  const [notifTemplates, setNotifTemplates] = useState<NotificationTemplate[]>(NOTIFICATION_TEMPLATES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showPasswordFor, setShowPasswordFor] = useState<Record<string, boolean>>({});
  const [testEmailFor, setTestEmailFor] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResultFor, setTestResultFor] = useState<Record<string, 'idle' | 'ok' | 'err'>>({});
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [emailLogs, setEmailLogs] = useState<{ id: string; to_email: string; subject: string | null; status: string; sent_at: string; provider_response?: string | null }[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [emailMetrics, setEmailMetrics] = useState<{ template_key: string; sent: number; failed: number }[]>([]);
  const [notifMetrics, setNotifMetrics] = useState<{ template_key: string; count: number }[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [metricsError, setMetricsError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    setMetricsError(null);
    const res = await fetchCommunicationMetricsAction();
    if (res.success) {
      setEmailMetrics(res.emailByTemplate || []);
      setNotifMetrics(res.notificationsByTemplate || []);
    } else {
      setMetricsError(res.error || 'Erro ao carregar métricas.');
    }
    setLoadingMetrics(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'metricas') loadMetrics();
  }, [activeTab, loadMetrics]);

  const loadEmailLogs = useCallback(async () => {
    setLoadingLogs(true);
    const res = await fetchEmailLogsAction(100);
    if (res.success && res.data) setEmailLogs(res.data as any);
    setLoadingLogs(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'logs') loadEmailLogs();
  }, [activeTab, loadEmailLogs]);

  const hasUsableProvider = providers.some(p => p.active && isProviderConfigured(p));

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    const res = await getAdminSettingAction(SETTINGS_KEY);

    if (!res.success) {
      console.error('[SMTP load error]', res.error);
      setLoadError(`Erro ao carregar configurações: ${res.error}`);
      setLoading(false);
      return;
    }

    if (res.value) {
      const saved = res.value as {
        providers?: EmailProviderConfig[]; smtp?: Record<string, any>;
        templates?: Record<string, boolean>;
        templateContent?: Record<string, { subject?: string; html?: string }>;
      };
      if (saved.providers?.length) {
        setProviders(saved.providers);
      } else if (saved.smtp) {
        setProviders([migrateLegacySmtpConfig(saved.smtp)]);
      }
      if (saved.templates || saved.templateContent) {
        setTemplates(t => t.map(tmpl => ({
          ...tmpl,
          enabled: tmpl.status === 'locked' ? true : (saved.templates?.[tmpl.key] ?? tmpl.enabled),
          subject: saved.templateContent?.[tmpl.key]?.subject || tmpl.subject,
          html: saved.templateContent?.[tmpl.key]?.html || tmpl.html,
        })));
      }
    }

    const notifRes = await getAdminSettingAction(NOTIFICATION_TEMPLATES_KEY);
    if (notifRes.success && notifRes.value) {
      const savedNotif = notifRes.value as Record<string, { enabled?: boolean; title?: string; message?: string }>;
      setNotifTemplates(t => t.map(tmpl => ({
        ...tmpl,
        enabled: savedNotif[tmpl.key]?.enabled ?? tmpl.enabled,
        title: savedNotif[tmpl.key]?.title || tmpl.title,
        message: savedNotif[tmpl.key]?.message || tmpl.message,
      })));
    }

    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async (): Promise<boolean> => {
    setSaving(true);
    const templateMap = Object.fromEntries(templates.map(t => [t.key, t.enabled]));
    const templateContentMap = Object.fromEntries(
      templates.map(t => [t.key, { subject: t.subject, html: t.html }])
    );
    const notifTemplateMap = Object.fromEntries(
      notifTemplates.map(t => [t.key, { enabled: t.enabled, title: t.title, message: t.message }])
    );
    const [res, notifRes] = await Promise.all([
      saveAdminSettingAction(SETTINGS_KEY, { providers, templates: templateMap, templateContent: templateContentMap }),
      saveAdminSettingAction(NOTIFICATION_TEMPLATES_KEY, notifTemplateMap),
    ]);
    setSaving(false);
    if (!res.success || !notifRes.success) {
      console.error('[SMTP save error]', res.error || notifRes.error);
      showToast(`Erro ao salvar: ${res.error || notifRes.error}`, 'err');
      return false;
    }
    showToast('Configurações SMTP salvas com sucesso!');
    return true;
  };

  const updateProvider = (id: string, patch: Partial<EmailProviderConfig>) => {
    setProviders(prev => prev.map(p => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addProvider = () => {
    const p = newEmailProvider();
    setProviders(prev => [...prev, p]);
    setExpandedId(p.id);
  };

  const removeProvider = (id: string) => {
    if (!confirm('Remover este provedor de e-mail da rotação?')) return;
    setProviders(prev => prev.filter(p => p.id !== id));
  };

  const moveProvider = (id: string, dir: -1 | 1) => {
    setProviders(prev => {
      const idx = prev.findIndex(p => p.id === id);
      const swapWith = idx + dir;
      if (idx < 0 || swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  };

  const applyProviderPreset = (id: string, type: EmailProviderConfig['provider']) => {
    if (type === 'custom') {
      updateProvider(id, { provider: type });
      return;
    }
    const preset = PROVIDER_PRESETS[type];
    updateProvider(id, {
      provider: type,
      host: preset.host,
      port: preset.port,
      user: preset.user ?? '',
      dailyQuota: preset.defaultQuota,
    });
  };

  const handleTestProvider = async (provider: EmailProviderConfig) => {
    const to = (testEmailFor[provider.id] || '').trim();
    if (!to) return;
    setTestingId(provider.id);
    setTestResultFor(r => ({ ...r, [provider.id]: 'idle' }));

    // Salva a config atual (inclusive esse provedor) antes de testar, senão
    // o teste bateria contra o que já estava salvo, não o que está na tela.
    const saved = await handleSave();
    if (!saved) { setTestingId(null); return; }

    const res = await fetch('/api/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        providerId: provider.id,
        subject: `✅ Teste de SMTP — ${provider.label}`,
        html: `<p style="font-family:sans-serif;font-size:16px;color:#1b1c19">
          Parabéns! 🎉 Este provedor está configurado corretamente.<br/><br/>
          <strong>Provedor:</strong> ${provider.label}<br/>
          <strong>Servidor:</strong> ${provider.host}:${provider.port} (${provider.encryption})<br/>
          <strong>Remetente:</strong> ${provider.from_name} &lt;${provider.from_email}&gt;
        </p>`,
      }),
    });

    const json = await res.json();
    const ok = res.ok && json.ok;
    setTestResultFor(r => ({ ...r, [provider.id]: ok ? 'ok' : 'err' }));
    setTestingId(null);
    showToast(
      ok ? `E-mail de teste enviado para ${to} via ${provider.label}` : `Falha: ${json.error || 'Erro desconhecido'}`,
      ok ? 'ok' : 'err'
    );
    if (ok) await load(); // recarrega pra refletir o contador de cota atualizado
  };

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
      <div className="max-w-4xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-2xl font-black text-gray-900 leading-none">E-mail & SMTP</h2>
              <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-widest ${
                hasUsableProvider
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-gray-100 text-gray-400 border border-gray-200'
              }`}>
                {hasUsableProvider
                  ? <><CheckCircle2 size={12} /> Configurado</>
                  : <><XCircle size={12} /> Não configurado</>
                }
              </span>
            </div>
            <p className="text-gray-500 font-medium">Configure os servidores de e-mail (com rotação por cota) e os templates transacionais.</p>
          </div>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-2 px-6 py-3 bg-[#0e6b17] text-white rounded-[20px] font-bold shadow hover:bg-green-800 transition-all disabled:opacity-50"
          >
            {saving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
            Salvar configurações
          </button>
        </div>

        {/* Supabase Hook Banner */}
        <div className="bg-gradient-to-r from-[#0e6b17]/10 to-blue-50 border border-[#0e6b17]/20 rounded-[24px] p-6 flex gap-4 items-start">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm shrink-0">
            <Zap size={18} className="text-[#0e6b17]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-black text-gray-900 mb-1">Para OTP, recuperação de senha e e-mails de confirmação:</p>
            <p className="text-sm text-gray-600 font-medium mb-3">
              Configure o <strong>Auth Hook "Send Email"</strong> no painel do Supabase para que todos os e-mails de autenticação usem o(s) servidor(es) SMTP abaixo.
            </p>
            <div className="bg-white rounded-[14px] border border-gray-100 p-4 space-y-2 text-xs font-mono text-gray-700">
              <p className="font-black text-[10px] text-gray-400 uppercase tracking-widest mb-2">Passos no Supabase Dashboard:</p>
              <p>1. Acesse <strong>Authentication → Hooks</strong></p>
              <p>2. Clique em <strong>"Add Hook"</strong> → tipo <strong>"Send Email"</strong></p>
              <p>3. URL: <code className="bg-gray-100 px-2 py-0.5 rounded-lg">{typeof window !== 'undefined' ? window.location.origin : 'https://seu-dominio.com'}/api/auth/email-hook</code></p>
              <p>4. Método: <strong>POST</strong> — Salve e ative o hook</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-white border border-gray-100 rounded-[20px] p-1.5 shadow-sm w-fit">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-[14px] text-sm font-bold transition-all ${
                  active ? 'bg-[#0e6b17] text-white shadow' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {loadError && (
          <div className="flex items-start gap-3 p-5 bg-red-50 border border-red-200 rounded-[20px]">
            <XCircle size={20} className="text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-red-700 mb-1">Erro ao conectar com o banco de dados</p>
              <p className="text-sm text-red-600 font-medium">{loadError}</p>
              <p className="text-xs text-red-500 mt-2">Verifique se a migration <code className="bg-red-100 px-1 rounded">migration_admin_settings.sql</code> foi executada no Supabase.</p>
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 size={32} className="animate-spin text-green-700" />
          </div>
        ) : (
          <>
            {/* ── TAB: Servidor ── */}
            {activeTab === 'servidor' && (
              <div className="space-y-6">
                <div className="bg-[#f6f8f5] border border-[#bfc9bd]/30 rounded-[20px] p-5 flex items-start gap-3">
                  <RefreshCw size={16} className="text-[#0e6b17] shrink-0 mt-0.5" />
                  <p className="text-sm text-gray-600 font-medium">
                    <strong>Rotação por cota:</strong> cadastre uma conta por provedor (ex: SendGrid, Resend, SendPulse) e defina a cota diária gratuita de cada uma.
                    Os envios saem sempre pela primeira conta ATIVA da lista que ainda tiver cota disponível hoje; quando ela esgota, o próximo passa a ser usado
                    automaticamente — sem precisar trocar nada manualmente. A ordem da lista é a ordem de prioridade (use as flechas pra reordenar).
                  </p>
                </div>

                {providers.length === 0 && (
                  <div className="p-10 border-2 border-dashed border-gray-200 rounded-[24px] text-center text-gray-400">
                    Nenhum provedor de e-mail cadastrado ainda.
                  </div>
                )}

                {providers.map((provider, idx) => {
                  const configured = isProviderConfigured(provider);
                  const availableToday = isProviderAvailableToday(provider);
                  const usedToday = sentTodayFor(provider);
                  const expanded = expandedId === provider.id;
                  const testResult = testResultFor[provider.id] ?? 'idle';

                  return (
                    <div key={provider.id} className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
                      {/* Card header */}
                      <div className="flex items-center gap-3 p-5">
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            onClick={() => moveProvider(provider.id, -1)}
                            disabled={idx === 0}
                            className="text-gray-300 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                            title="Subir prioridade"
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            onClick={() => moveProvider(provider.id, 1)}
                            disabled={idx === providers.length - 1}
                            className="text-gray-300 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed"
                            title="Baixar prioridade"
                          >
                            <ChevronDown size={14} />
                          </button>
                        </div>

                        <span className="w-7 h-7 shrink-0 rounded-full bg-gray-100 text-gray-500 text-xs font-black flex items-center justify-center">
                          {idx + 1}
                        </span>

                        <button
                          onClick={() => setExpandedId(expanded ? null : provider.id)}
                          className="flex-1 min-w-0 text-left flex items-center gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-black text-gray-900 truncate">{provider.label || 'Provedor sem nome'}</p>
                            <p className="text-xs text-gray-400 font-medium truncate">
                              {configured ? `${provider.host}:${provider.port}` : 'Credenciais incompletas'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {!provider.active ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-gray-100 text-gray-400">Inativo</span>
                          ) : !configured ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-yellow-100 text-yellow-700">Incompleto</span>
                          ) : !availableToday ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-100 text-red-600">Cota esgotada</span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-green-100 text-green-700">Disponível</span>
                          )}
                          <span className="text-[11px] text-gray-400 font-bold whitespace-nowrap">
                            {provider.dailyQuota > 0 ? `Hoje: ${usedToday}/${provider.dailyQuota}` : `Hoje: ${usedToday} (sem limite)`}
                          </span>
                          <button
                            onClick={() => setExpandedId(expanded ? null : provider.id)}
                            className="p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
                          >
                            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                          <button
                            onClick={() => removeProvider(provider.id)}
                            className="p-2 text-gray-300 hover:text-red-500 rounded-xl hover:bg-red-50 transition-colors"
                            title="Remover provedor"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Card body (expanded) */}
                      {expanded && (
                        <div className="border-t border-gray-100 p-6 space-y-6 bg-[#fbfaf5]">
                          <div className="space-y-2">
                            <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Nome (só pra você identificar)</label>
                            <input
                              type="text"
                              placeholder="Ex: SendGrid — Conta 1"
                              value={provider.label}
                              onChange={e => updateProvider(provider.id, { label: e.target.value })}
                              className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-4">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={provider.active}
                                onChange={e => updateProvider(provider.id, { active: e.target.checked })}
                                className="w-4 h-4 accent-green-700"
                              />
                              <span className="text-sm font-bold text-gray-700">Ativo na rotação</span>
                            </label>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div className="md:col-span-2 space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Provedor</label>
                              <div className="flex flex-wrap gap-2">
                                {PROVIDER_LABELS.map(p => (
                                  <button
                                    key={p.id}
                                    onClick={() => applyProviderPreset(provider.id, p.id)}
                                    className={`px-4 py-2.5 rounded-xl text-sm font-black transition-all border ${
                                      provider.provider === p.id
                                        ? 'bg-[#0e6b17] text-white border-[#0e6b17]'
                                        : 'bg-white text-gray-500 border-gray-200 hover:border-green-600'
                                    }`}
                                  >
                                    {p.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="md:col-span-2 space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Servidor SMTP (Host)</label>
                              <input
                                type="text"
                                placeholder="smtp.exemplo.com"
                                value={provider.host}
                                onChange={e => updateProvider(provider.id, { host: e.target.value })}
                                className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Porta</label>
                              <div className="flex gap-2 items-center flex-wrap">
                                <input
                                  type="number"
                                  value={provider.port}
                                  onChange={e => updateProvider(provider.id, { port: e.target.value })}
                                  className="w-24 px-4 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                                />
                                <div className="flex flex-wrap gap-1.5">
                                  {PORT_PRESETS.map(p => (
                                    <button
                                      key={p.value}
                                      onClick={() => updateProvider(provider.id, { port: p.value, encryption: p.encryption })}
                                      title={p.label}
                                      className={`px-3 py-2 rounded-xl text-xs font-black transition-all border ${
                                        provider.port === p.value
                                          ? 'bg-[#0e6b17] text-white border-[#0e6b17]'
                                          : 'bg-white text-gray-500 border-gray-200 hover:border-green-600'
                                      }`}
                                    >
                                      {p.value}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Criptografia</label>
                              <select
                                value={provider.encryption}
                                onChange={e => updateProvider(provider.id, { encryption: e.target.value as EmailEncryption })}
                                className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all appearance-none"
                              >
                                <option value="TLS">TLS (recomendado)</option>
                                <option value="SSL">SSL</option>
                                <option value="none">Sem criptografia</option>
                              </select>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Usuário SMTP</label>
                              <input
                                type="text"
                                placeholder="usuario@exemplo.com"
                                value={provider.user}
                                onChange={e => updateProvider(provider.id, { user: e.target.value })}
                                className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">
                                {provider.provider === 'sendgrid' ? 'API Key (Senha)' : provider.provider === 'brevo' ? 'SMTP Key (Senha)' : 'Senha'}
                              </label>
                              <div className="relative">
                                <input
                                  type={showPasswordFor[provider.id] ? 'text' : 'password'}
                                  placeholder={provider.provider === 'sendgrid' ? 'SG.xxxxxxxxxxxx' : provider.provider === 'brevo' ? 'xsmtpsib-xxxxxxxx...' : '••••••••••••'}
                                  value={provider.password}
                                  onChange={e => updateProvider(provider.id, { password: e.target.value })}
                                  className="w-full px-5 py-4 pr-12 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPasswordFor(s => ({ ...s, [provider.id]: !s[provider.id] }))}
                                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
                                >
                                  {showPasswordFor[provider.id] ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">Nome do Remetente</label>
                              <input
                                type="text"
                                placeholder="Feira.Casa"
                                value={provider.from_name}
                                onChange={e => updateProvider(provider.id, { from_name: e.target.value })}
                                className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">E-mail Remetente (From)</label>
                              <input
                                type="email"
                                placeholder="noreply@feira.casa"
                                value={provider.from_email}
                                onChange={e => updateProvider(provider.id, { from_email: e.target.value })}
                                className="w-full px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                              />
                            </div>

                            <div className="md:col-span-2 space-y-2">
                              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-1">
                                Cota diária gratuita (0 = sem limite rastreado)
                              </label>
                              <input
                                type="number"
                                min={0}
                                placeholder="Ex: 100"
                                value={provider.dailyQuota}
                                onChange={e => updateProvider(provider.id, { dailyQuota: parseInt(e.target.value) || 0 })}
                                className="w-full md:w-56 px-5 py-4 bg-white border border-gray-200 focus:border-green-600/30 rounded-[18px] outline-none font-bold text-sm transition-all"
                              />
                              <p className="text-xs text-gray-400 font-medium ml-1">
                                Quando esse número de envios for atingido no dia, o sistema passa a usar automaticamente o próximo provedor da lista.
                              </p>
                            </div>
                          </div>

                          {/* Testar este provedor */}
                          <div className="bg-white rounded-[20px] border border-gray-200 p-5 space-y-3">
                            <p className="text-xs font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                              <Send size={14} className="text-[#0e6b17]" /> Testar este provedor
                            </p>
                            <div className="flex gap-3 items-end flex-wrap">
                              <div className="flex-1 min-w-[220px] space-y-1">
                                <input
                                  type="email"
                                  placeholder="seu@email.com"
                                  value={testEmailFor[provider.id] || ''}
                                  onChange={e => setTestEmailFor(t => ({ ...t, [provider.id]: e.target.value }))}
                                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 focus:border-green-600/30 rounded-[14px] outline-none font-bold text-sm transition-all"
                                />
                              </div>
                              <button
                                onClick={() => handleTestProvider(provider)}
                                disabled={testingId === provider.id || !(testEmailFor[provider.id] || '').trim()}
                                className="flex items-center gap-2 px-5 py-3 bg-gray-900 text-white rounded-[14px] font-bold text-sm hover:bg-gray-700 transition-all disabled:opacity-40 shrink-0"
                              >
                                {testingId === provider.id ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                                {testingId === provider.id ? 'Enviando…' : 'Enviar Teste'}
                              </button>
                            </div>
                            {testResult !== 'idle' && (
                              <div className={`flex items-center gap-2 p-3 rounded-[12px] text-sm font-bold ${
                                testResult === 'ok' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                              }`}>
                                {testResult === 'ok' ? <CheckCircle2 size={16} className="shrink-0" /> : <XCircle size={16} className="shrink-0" />}
                                {testResult === 'ok' ? 'Teste enviado com sucesso.' : 'Falha no teste — veja o toast para detalhes.'}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                <button
                  onClick={addProvider}
                  className="w-full py-4 border-2 border-dashed border-gray-200 rounded-[20px] text-gray-400 hover:text-green-700 hover:border-green-600 transition-all flex items-center justify-center gap-2 font-black text-sm"
                >
                  <Plus size={18} /> Adicionar Provedor
                </button>
              </div>
            )}

            {/* ── TAB: Templates ── */}
            {activeTab === 'templates' && (
              <div className="space-y-4">
                <p className="text-sm text-gray-500 font-medium">Ative ou desative o envio automático de cada tipo de e-mail transacional.</p>

                {templates.map((tmpl, idx) => {
                  const Icon = tmpl.icon;
                  const isPlanned = tmpl.status === 'planned';
                  const isLocked = tmpl.status === 'locked';
                  return (
                    <div key={tmpl.key} className={`bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 flex items-center gap-5 ${isPlanned ? 'opacity-90' : ''}`}>
                      <div className="w-11 h-11 bg-[#f0f7f0] rounded-2xl flex items-center justify-center shrink-0">
                        <Icon size={18} className="text-[#0e6b17]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-black text-gray-900">{tmpl.label}</p>
                          {isPlanned && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 text-[10px] font-black uppercase tracking-widest">
                              <Clock size={10} /> Em breve
                            </span>
                          )}
                          {isLocked && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-black uppercase tracking-widest">
                              <ShieldCheck size={10} /> Sempre ativo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 font-medium mt-0.5">{tmpl.description}</p>
                        <p className="text-xs text-gray-500 font-mono mt-1 truncate">Assunto: {tmpl.subject}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => setEditingEmailKey(tmpl.key)}
                          className="flex items-center gap-1.5 px-4 py-2 bg-gray-50 hover:bg-gray-100 rounded-xl text-xs font-bold text-gray-600 transition-all"
                        >
                          <Edit2 size={13} /> Editar
                        </button>
                        <button
                          disabled={isPlanned || isLocked}
                          onClick={() => setTemplates(t => t.map((x, i) => i === idx ? { ...x, enabled: !x.enabled } : x))}
                          title={isPlanned ? 'Ainda não existe envio automático para este tipo de e-mail' : isLocked ? 'E-mail de segurança — não pode ser desativado' : undefined}
                          className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 shrink-0 ${
                            isPlanned ? 'bg-gray-200 cursor-not-allowed' : isLocked ? 'bg-blue-600 cursor-not-allowed' : tmpl.enabled ? 'bg-[#0e6b17]' : 'bg-gray-200'
                          }`}
                        >
                          <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${(tmpl.enabled || isLocked) ? 'translate-x-6' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="bg-[#f6f8f5] border border-[#bfc9bd]/30 rounded-[20px] p-5 flex items-start gap-3">
                  <AlertTriangle size={16} className="text-yellow-600 shrink-0 mt-0.5" />
                  <p className="text-sm text-gray-600 font-medium">
                    Os templates são enviados via rotação dos provedores configurados. Certifique-se de que ao menos um esteja ativo antes de habilitar os envios automáticos.
                    Itens marcados "Em breve" ainda não têm um fluxo de envio real implementado — o toggle é só um preview.
                  </p>
                </div>
              </div>
            )}

            {/* ── TAB: Templates de Notificação ── */}
            {activeTab === 'notif_templates' && (
              <div className="space-y-4">
                <p className="text-sm text-gray-500 font-medium">
                  Edite o texto das notificações que aparecem no sino do portal do feirante/cliente. Use <code className="bg-gray-100 px-1.5 py-0.5 rounded font-mono text-xs">{'{{variavel}}'}</code> pra inserir dados do pedido.
                </p>

                {notifTemplates.map((tmpl, idx) => {
                  const Icon = tmpl.icon;
                  return (
                    <div key={tmpl.key} className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6 flex items-center gap-5">
                      <div className="w-11 h-11 bg-[#f0f7f0] rounded-2xl flex items-center justify-center shrink-0">
                        <Icon size={18} className="text-[#0e6b17]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-gray-900">{tmpl.label}</p>
                        <p className="text-xs text-gray-400 font-medium mt-0.5">{tmpl.description}</p>
                        <p className="text-xs text-gray-500 mt-1 truncate">{tmpl.title} — <span className="text-gray-400">{tmpl.message}</span></p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          onClick={() => setEditingNotifKey(tmpl.key)}
                          className="flex items-center gap-1.5 px-4 py-2 bg-gray-50 hover:bg-gray-100 rounded-xl text-xs font-bold text-gray-600 transition-all"
                        >
                          <Edit2 size={13} /> Editar
                        </button>
                        <button
                          onClick={() => setNotifTemplates(t => t.map((x, i) => i === idx ? { ...x, enabled: !x.enabled } : x))}
                          title={tmpl.enabled ? 'Desativar esta notificação' : 'Ativar esta notificação'}
                          className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 shrink-0 ${tmpl.enabled ? 'bg-[#0e6b17]' : 'bg-gray-200'}`}
                        >
                          <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${tmpl.enabled ? 'translate-x-6' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── TAB: Métricas ── */}
            {/* Dado real disponível hoje: volume/sucesso de envio por
                template (mktplace_feira_email_logs.template_key) e volume
                de notificações in-app geradas por tipo
                (mktplace_feira_notifications.template_key). Sem taxa de
                abertura/clique — isso exigiria pixel de rastreio e
                redirecionamento de link, que não existem ainda. */}
            {activeTab === 'metricas' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500 font-medium max-w-2xl">
                    Volume de envio por template e taxa de sucesso/falha. Não inclui taxa de abertura/clique — a plataforma ainda não tem pixel de rastreio nem redirecionamento de link.
                  </p>
                  <button onClick={loadMetrics} disabled={loadingMetrics}
                    className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-50 shrink-0 ml-4">
                    <RefreshCw size={13} className={loadingMetrics ? 'animate-spin' : ''} /> Atualizar
                  </button>
                </div>

                {loadingMetrics ? (
                  <div className="flex items-center justify-center py-16 text-gray-400 gap-3">
                    <Loader2 size={24} className="animate-spin" /> <span className="text-sm font-bold">Carregando…</span>
                  </div>
                ) : metricsError ? (
                  <div className="p-5 bg-red-50 border border-red-100 rounded-2xl text-sm font-bold text-red-700">{metricsError}</div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
                      <div className="px-6 py-4 border-b border-gray-50">
                        <h3 className="font-black text-gray-900 flex items-center gap-2"><Mail size={16} className="text-[#0e6b17]" /> E-mails por Template</h3>
                      </div>
                      {emailMetrics.length === 0 ? (
                        <p className="text-sm text-gray-400 font-medium px-6 py-10 text-center">Nenhum e-mail registrado ainda.</p>
                      ) : (
                        <div className="divide-y divide-gray-50">
                          {emailMetrics.map(m => {
                            const total = m.sent + m.failed;
                            const successPct = total > 0 ? Math.round((m.sent / total) * 100) : 0;
                            return (
                              <div key={m.template_key} className="px-6 py-4">
                                <div className="flex items-center justify-between mb-1.5">
                                  <p className="font-bold text-gray-800 text-sm">{TEMPLATE_KEY_LABELS[m.template_key] || m.template_key}</p>
                                  <p className="text-xs font-black text-gray-400">{total} envio{total !== 1 ? 's' : ''}</p>
                                </div>
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                    <div className="h-full bg-[#0e6b17] rounded-full" style={{ width: `${successPct}%` }} />
                                  </div>
                                  <p className="text-[11px] font-bold text-gray-500 shrink-0 w-32 text-right">
                                    {m.sent} ok · {m.failed} falha{m.failed !== 1 ? 's' : ''}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
                      <div className="px-6 py-4 border-b border-gray-50">
                        <h3 className="font-black text-gray-900 flex items-center gap-2"><Bell size={16} className="text-[#0e6b17]" /> Notificações por Tipo</h3>
                      </div>
                      {notifMetrics.length === 0 ? (
                        <p className="text-sm text-gray-400 font-medium px-6 py-10 text-center">Nenhuma notificação registrada ainda.</p>
                      ) : (
                        <div className="divide-y divide-gray-50">
                          {notifMetrics.map(m => (
                            <div key={m.template_key} className="px-6 py-4 flex items-center justify-between">
                              <p className="font-bold text-gray-800 text-sm">{TEMPLATE_KEY_LABELS[m.template_key] || m.template_key}</p>
                              <p className="text-xs font-black text-gray-900 bg-gray-100 px-2.5 py-1 rounded-full">{m.count}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB: Logs ── */}
            {activeTab === 'logs' && (
              <div className="space-y-4">
                <div className="bg-white rounded-[28px] border border-gray-100 shadow-sm overflow-hidden">
                  <div className="px-8 py-5 border-b border-gray-50 flex justify-between items-center">
                    <h2 className="font-black text-gray-900">Histórico de Envios</h2>
                    <button
                      onClick={loadEmailLogs}
                      disabled={loadingLogs}
                      className="flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-gray-700 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw size={13} className={loadingLogs ? 'animate-spin' : ''} /> Atualizar
                    </button>
                  </div>

                  {loadingLogs ? (
                    <div className="flex justify-center py-16">
                      <Loader2 size={28} className="animate-spin text-gray-300" />
                    </div>
                  ) : emailLogs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <div className="w-16 h-16 bg-gray-50 rounded-[20px] flex items-center justify-center mb-4">
                        <Mail size={28} className="text-gray-300" />
                      </div>
                      <p className="font-black text-gray-400 text-lg">Nenhum envio registrado</p>
                      <p className="text-sm text-gray-400 mt-1 font-medium">Os logs de e-mails enviados aparecerão aqui.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-50">
                      {emailLogs.map((log) => (
                        <div key={log.id} className="px-8 py-4 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 text-sm truncate">{log.subject || '(sem assunto)'}</p>
                            <p className="text-xs text-gray-400 font-medium truncate">
                              {log.to_email}
                              {log.provider_response && <span className="text-gray-300"> · {log.provider_response}</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-[11px] text-gray-400 font-medium">{new Date(log.sent_at).toLocaleString('pt-BR')}</span>
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              log.status === 'sent' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'
                            }`}>
                              {log.status === 'sent' ? 'Enviado' : 'Falhou'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-8 right-8 z-50 flex items-center gap-3 px-6 py-4 rounded-[20px] shadow-2xl text-white font-bold text-sm transition-all animate-in slide-in-from-bottom-4 duration-200 ${
          toast.type === 'ok' ? 'bg-[#0e6b17]' : 'bg-red-600'
        }`}>
          {toast.type === 'ok' ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
          {toast.msg}
        </div>
      )}

      {/* MODAL: Editar Template de E-mail — createPortal + 90vw, mesmo
          padrão já usado em outros modais nesta sessão (um ancestral com
          animate-in vira containing block de position:fixed e espreme
          modais renderizados in-place). */}
      {editingEmailKey && typeof document !== 'undefined' && createPortal(
        (() => {
          const idx = templates.findIndex(t => t.key === editingEmailKey);
          const tmpl = templates[idx];
          if (!tmpl) return null;
          const isPlanned = tmpl.status === 'planned';
          return (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setEditingEmailKey(null)}>
              <div onClick={e => e.stopPropagation()} className="bg-white rounded-[28px] shadow-2xl p-8 w-[90vw] max-h-[90vh] overflow-y-auto relative">
                <button onClick={() => setEditingEmailKey(null)} className="absolute top-6 right-6 w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200 transition-colors">
                  <XCircle size={18} />
                </button>
                <h3 className="text-xl font-black text-gray-900 mb-1">{tmpl.label}</h3>
                <p className="text-xs text-gray-400 font-medium mb-6">{tmpl.description}</p>

                {isPlanned && (
                  <p className="text-[11px] text-gray-500 font-medium bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 mb-4">
                    Este e-mail ainda não tem envio automático implementado — o conteúdo fica salvo, pronto pra quando o fluxo existir.
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Assunto</label>
                      <input
                        type="text"
                        value={tmpl.subject}
                        onChange={e => setTemplates(t => t.map((x, i) => i === idx ? { ...x, subject: e.target.value } : x))}
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold text-sm focus:border-[#0e6b17]/40 transition-all"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">HTML do corpo</label>
                      <textarea
                        value={tmpl.html}
                        onChange={e => setTemplates(t => t.map((x, i) => i === idx ? { ...x, html: e.target.value } : x))}
                        rows={16}
                        className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none font-mono text-xs focus:border-[#0e6b17]/40 transition-all resize-y"
                        spellCheck={false}
                      />
                    </div>
                    <p className="text-[11px] text-gray-400 font-medium">
                      Variáveis disponíveis: {tmpl.variables.map(v => (
                        <code key={v} className="bg-gray-100 px-1.5 py-0.5 rounded font-mono text-[10px] mr-1">{`{{${v}}}`}</code>
                      ))}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Preview</label>
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 h-[560px] overflow-y-auto overflow-x-hidden text-sm"
                      style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
                      <style>{`
                        .fc-email-preview h2 { color: #1b1c19; font-size: 20px; font-weight: 900; margin: 0 0 10px; }
                        .fc-email-preview p { color: #404940; font-size: 13px; line-height: 1.6; margin: 0 0 12px; }
                        .fc-email-preview .cta { display: inline-block; background: #0e6b17; color: #fff; text-decoration: none; padding: 10px 20px; border-radius: 10px; font-weight: 800; font-size: 13px; margin: 12px 0; }
                        .fc-email-preview .divider { height: 1px; background: #efeee9; margin: 16px 0; }
                        .fc-email-preview .warning { background: #fff8f0; border-left: 3px solid #ff8c00; border-radius: 6px; padding: 10px 14px; font-size: 12px; color: #7a4800; }
                        .fc-email-preview .code { background: #f0f7f0; border: 2px dashed #0e6b17; border-radius: 10px; padding: 14px; text-align: center; font-size: 24px; font-weight: 900; letter-spacing: 6px; color: #0e6b17; margin: 12px 0; }
                        /* O HTML colado pode trazer largura fixa própria (ex:
                           .wrapper{max-width:600px} de um layout completo) —
                           força tudo a caber na largura do preview em vez de
                           cortar ou depender de scroll horizontal. */
                        .fc-email-preview, .fc-email-preview * { max-width: 100% !important; box-sizing: border-box; }
                        .fc-email-preview img { height: auto; }
                      `}</style>
                      <div
                        className="fc-email-preview"
                        dangerouslySetInnerHTML={{ __html: fillPreviewVars(tmpl.html, tmpl.variables) }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-3 mt-6">
                  <button onClick={() => setEditingEmailKey(null)} className="px-5 py-3 bg-gray-100 text-gray-700 rounded-2xl font-bold hover:bg-gray-200 transition-colors">
                    Cancelar
                  </button>
                  <button
                    onClick={async () => {
                      await handleSave();
                      setEditingEmailKey(null);
                    }}
                    disabled={saving}
                    className="px-6 py-3 bg-[#0e6b17] text-white rounded-2xl font-black hover:bg-[#0b5412] transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Salvando...' : 'Salvar Template'}
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* MODAL: Editar Template de Notificação */}
      {editingNotifKey && typeof document !== 'undefined' && createPortal(
        (() => {
          const idx = notifTemplates.findIndex(t => t.key === editingNotifKey);
          const tmpl = notifTemplates[idx];
          if (!tmpl) return null;
          return (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setEditingNotifKey(null)}>
              <div onClick={e => e.stopPropagation()} className="bg-white rounded-[28px] shadow-2xl p-8 w-[90vw] max-w-3xl relative">
                <button onClick={() => setEditingNotifKey(null)} className="absolute top-6 right-6 w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 hover:bg-gray-200 transition-colors">
                  <XCircle size={18} />
                </button>
                <h3 className="text-xl font-black text-gray-900 mb-1">{tmpl.label}</h3>
                <p className="text-xs text-gray-400 font-medium mb-6">{tmpl.description}</p>

                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Título</label>
                    <input
                      type="text"
                      value={tmpl.title}
                      onChange={e => setNotifTemplates(t => t.map((x, i) => i === idx ? { ...x, title: e.target.value } : x))}
                      className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold text-sm focus:border-[#0e6b17]/40 transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-1.5">Mensagem</label>
                    <textarea
                      value={tmpl.message}
                      onChange={e => setNotifTemplates(t => t.map((x, i) => i === idx ? { ...x, message: e.target.value } : x))}
                      rows={3}
                      className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none font-medium text-sm focus:border-[#0e6b17]/40 transition-all resize-none"
                    />
                  </div>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Variáveis disponíveis: {tmpl.variables.map(v => (
                      <code key={v} className="bg-gray-100 px-1.5 py-0.5 rounded font-mono text-[10px] mr-1">{`{{${v}}}`}</code>
                    ))}
                  </p>
                </div>

                <div className="flex justify-end gap-3 mt-6">
                  <button onClick={() => setEditingNotifKey(null)} className="px-5 py-3 bg-gray-100 text-gray-700 rounded-2xl font-bold hover:bg-gray-200 transition-colors">
                    Cancelar
                  </button>
                  <button
                    onClick={async () => {
                      await handleSave();
                      setEditingNotifKey(null);
                    }}
                    disabled={saving}
                    className="px-6 py-3 bg-[#0e6b17] text-white rounded-2xl font-black hover:bg-[#0b5412] transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Salvando...' : 'Salvar Template'}
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}
    </div>
  );
}
