'use client';

import React, { useState, useEffect, useTransition } from 'react';
import {
  Zap,
  Settings,
  Play,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  ShoppingCart,
  TrendingUp,
  Calendar,
  Send,
  Save,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import {
  getEvolutionConfigAction,
  saveEvolutionConfigAction,
  testEvolutionConnectionAction,
  sendTestMessageAction,
  getMarketingAutomationsAction,
  saveMarketingAutomationAction,
  triggerCarrinhoAbandonadoAction,
  triggerRecomendacoesAction,
  triggerLembreteFeirasAction,
} from '@/actions/automacoes_whatsapp';

// ─── Types ────────────────────────────────────────────────────────────────────

type AutoRule = {
  id?: string;
  trigger_type: 'carrinho_abandonado' | 'recomendacoes_consumo' | 'lembrete_feira';
  trigger_config: Record<string, any>;
  action_config: { message: string };
  is_active: boolean;
  last_run_at?: string;
  last_run_result?: { sent: number; skipped: number };
};

type Toast = { type: 'success' | 'error' | 'info'; message: string } | null;

// ─── Default configs ──────────────────────────────────────────────────────────

const DEFAULTS: Record<string, AutoRule> = {
  carrinho_abandonado: {
    trigger_type: 'carrinho_abandonado',
    trigger_config: { hours: 2 },
    action_config: {
      message:
        'Oi {{nome}}! 👋 Você deixou alguns produtos no seu carrinho na Feira.Casa. Que tal finalizar o pedido e receber produtos fresquinhos direto dos feirantes? 🥕🍅\n\nAcesse: https://feira.casa/carrinho',
    },
    is_active: false,
  },
  recomendacoes_consumo: {
    trigger_type: 'recomendacoes_consumo',
    trigger_config: { days_since_last: 30, top_n: 3 },
    action_config: {
      message:
        'Oi {{nome}}! 🌿 Com base nos seus pedidos anteriores ({{produtos_passados}}), separamos algumas sugestões que você vai adorar:\n\n{{sugestoes}}\n\nConfira na Feira.Casa: https://feira.casa',
    },
    is_active: false,
  },
  lembrete_feira: {
    trigger_type: 'lembrete_feira',
    trigger_config: { days_ahead: 2 },
    action_config: {
      message:
        'Oi {{nome}}! 📅 Lembrete: a feira está chegando!\n\n{{feiras}}\n\nData: {{data}}\n\nAproveite para fazer seu pedido com antecedência: https://feira.casa',
    },
    is_active: false,
  },
};

// ─── Toast ────────────────────────────────────────────────────────────────────

function ToastBanner({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [toast, onClose]);
  if (!toast) return null;
  const colors =
    toast.type === 'success'
      ? 'bg-green-700 text-white'
      : toast.type === 'error'
      ? 'bg-red-600 text-white'
      : 'bg-blue-600 text-white';
  return (
    <div
      className={`fixed bottom-6 right-6 z-[200] flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-bold animate-in slide-in-from-bottom-4 duration-300 max-w-sm ${colors}`}
    >
      {toast.type === 'success' ? <CheckCircle2 size={18} /> : toast.type === 'error' ? <XCircle size={18} /> : <AlertCircle size={18} />}
      <span>{toast.message}</span>
      <button onClick={onClose} className="ml-2 opacity-70 hover:opacity-100">✕</button>
    </div>
  );
}

// ─── Config Section ───────────────────────────────────────────────────────────

function ConfigSection({ onToast }: { onToast: (t: Toast) => void }) {
  const [cfg, setCfg] = useState({ api_url: '', instance_token: '', instance_name: '' });
  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState('Olá! Mensagem de teste da Feira.Casa. ✅');
  const [connState, setConnState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const [sendingTest, startSendTest] = useTransition();

  useEffect(() => {
    getEvolutionConfigAction().then((r) => {
      if (r.config) setCfg({ api_url: r.config.api_url ?? '', instance_token: r.config.instance_token ?? '', instance_name: r.config.instance_name ?? '' });
      setLoading(false);
    });
  }, []);

  const handleSave = () =>
    startSave(async () => {
      try {
        await saveEvolutionConfigAction(cfg);
        onToast({ type: 'success', message: 'Configuração salva com sucesso!' });
      } catch (e: any) {
        onToast({ type: 'error', message: e.message });
      }
    });

  const handleTest = () =>
    startTest(async () => {
      const r = await testEvolutionConnectionAction();
      if (r.success) {
        setConnState(r.state ?? 'open');
        onToast({ type: 'success', message: `Conectado! Estado: ${r.state}` });
      } else {
        setConnState('error');
        onToast({ type: 'error', message: r.error ?? 'Falha na conexão.' });
      }
    });

  const handleSendTest = () =>
    startSendTest(async () => {
      if (!testPhone) return onToast({ type: 'error', message: 'Informe um número para o teste.' });
      const r = await sendTestMessageAction(testPhone, testMsg);
      if (r.success) onToast({ type: 'success', message: 'Mensagem de teste enviada!' });
      else onToast({ type: 'error', message: r.error ?? 'Erro ao enviar.' });
    });

  if (loading) return <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-green-700" /></div>;

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-5">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-green-50 rounded-2xl flex items-center justify-center text-green-700">
          <Settings size={20} />
        </div>
        <div>
          <h2 className="font-black text-gray-900">Configuração da Evolution API</h2>
          <p className="text-xs text-gray-400 font-medium">Conecte sua instância do WhatsApp para enviar mensagens automáticas</p>
        </div>
        {connState && (
          <span className={`ml-auto flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${connState === 'open' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
            <span className={`w-2 h-2 rounded-full ${connState === 'open' ? 'bg-green-500' : 'bg-red-500'}`} />
            {connState === 'open' ? 'Conectado' : `Estado: ${connState}`}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">URL da API</label>
          <input
            value={cfg.api_url}
            onChange={(e) => setCfg((c) => ({ ...c, api_url: e.target.value }))}
            placeholder="https://sua-evolution-api.com"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">Nome da Instância</label>
          <input
            value={cfg.instance_name}
            onChange={(e) => setCfg((c) => ({ ...c, instance_name: e.target.value }))}
            placeholder="minha-instancia"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1.5">API Key (Token)</label>
          <input
            value={cfg.instance_token}
            onChange={(e) => setCfg((c) => ({ ...c, instance_token: e.target.value }))}
            placeholder="sua-api-key"
            type="password"
            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white rounded-xl text-sm font-bold hover:bg-green-800 transition-colors disabled:opacity-60"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Salvar configuração
        </button>
        <button
          onClick={handleTest}
          disabled={testing}
          className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors disabled:opacity-60"
        >
          {testing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          Testar conexão
        </button>
      </div>

      {/* Envio de teste */}
      <div className="border-t border-gray-50 pt-5">
        <p className="text-xs font-black text-gray-500 uppercase tracking-widest mb-3">Enviar mensagem de teste</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
            placeholder="55119XXXXXXXX"
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors"
          />
          <input
            value={testMsg}
            onChange={(e) => setTestMsg(e.target.value)}
            className="flex-[2] px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors"
          />
          <button
            onClick={handleSendTest}
            disabled={sendingTest}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-60 shrink-0"
          >
            {sendingTest ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            Enviar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Automation Card ──────────────────────────────────────────────────────────

const AUTO_META = {
  carrinho_abandonado: {
    icon: ShoppingCart,
    label: 'Abandono de Carrinho',
    color: 'text-orange-600',
    bg: 'bg-orange-50',
    border: 'border-orange-100',
    desc: 'Dispara para clientes com itens no carrinho sem finalizar pedido após X horas.',
    vars: ['{{nome}}'],
    configFields: [
      { key: 'hours', label: 'Horas sem finalizar', type: 'number', default: 2, min: 1, max: 72 },
    ],
  },
  recomendacoes_consumo: {
    icon: TrendingUp,
    label: 'Indicações por Consumo',
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
    desc: 'Analisa histórico de compras e envia sugestões personalizadas de produtos.',
    vars: ['{{nome}}', '{{produtos_passados}}', '{{sugestoes}}'],
    configFields: [
      { key: 'days_since_last', label: 'Dias desde última compra', type: 'number', default: 30, min: 7, max: 180 },
      { key: 'top_n', label: 'Nº de sugestões', type: 'number', default: 3, min: 1, max: 10 },
    ],
  },
  lembrete_feira: {
    icon: Calendar,
    label: 'Lembrete de Feira',
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    border: 'border-purple-100',
    desc: 'Avisa clientes sobre feiras que acontecerão em breve na cidade deles.',
    vars: ['{{nome}}', '{{feiras}}', '{{data}}'],
    configFields: [
      { key: 'days_ahead', label: 'Dias de antecedência', type: 'number', default: 2, min: 1, max: 14 },
    ],
  },
};

function AutomationCard({
  type,
  initialRule,
  onToast,
}: {
  type: keyof typeof AUTO_META;
  initialRule: AutoRule | null;
  onToast: (t: Toast) => void;
}) {
  const meta = AUTO_META[type];
  const Icon = meta.icon;
  const def = DEFAULTS[type];

  const [rule, setRule] = useState<AutoRule>(initialRule ?? def);
  const [saving, startSave] = useTransition();
  const [running, startRun] = useTransition();
  const [runResult, setRunResult] = useState<{ sent: number; skipped: number } | null>(
    initialRule?.last_run_result ?? null
  );

  const setField = (field: string, value: any) =>
    setRule((r) => ({ ...r, [field]: value }));
  const setTrigger = (key: string, value: any) =>
    setRule((r) => ({ ...r, trigger_config: { ...r.trigger_config, [key]: value } }));
  const setMessage = (value: string) =>
    setRule((r) => ({ ...r, action_config: { message: value } }));

  const handleSave = () =>
    startSave(async () => {
      try {
        await saveMarketingAutomationAction(rule);
        onToast({ type: 'success', message: `"${meta.label}" salva!` });
      } catch (e: any) {
        onToast({ type: 'error', message: e.message });
      }
    });

  const handleRun = () =>
    startRun(async () => {
      try {
        let r: any;
        if (type === 'carrinho_abandonado') r = await triggerCarrinhoAbandonadoAction(rule);
        else if (type === 'recomendacoes_consumo') r = await triggerRecomendacoesAction(rule);
        else r = await triggerLembreteFeirasAction(rule);
        setRunResult({ sent: r.sent, skipped: r.skipped });
        onToast({ type: 'success', message: `Enviados: ${r.sent} | Ignorados: ${r.skipped}` });
      } catch (e: any) {
        onToast({ type: 'error', message: e.message });
      }
    });

  return (
    <div className={`bg-white rounded-3xl border shadow-sm overflow-hidden ${rule.is_active ? meta.border : 'border-gray-100'}`}>
      {/* Header */}
      <div className={`flex items-center gap-4 px-6 py-5 ${rule.is_active ? meta.bg : 'bg-gray-50/60'} border-b border-gray-100`}>
        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${rule.is_active ? 'bg-white shadow-sm' : 'bg-white'} ${meta.color}`}>
          <Icon size={22} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-black text-gray-900 leading-tight">{meta.label}</h3>
          <p className="text-xs text-gray-500 font-medium mt-0.5 leading-snug">{meta.desc}</p>
        </div>
        <button
          onClick={() => setField('is_active', !rule.is_active)}
          className={`shrink-0 transition-colors ${rule.is_active ? meta.color : 'text-gray-300'}`}
          title={rule.is_active ? 'Desativar' : 'Ativar'}
        >
          {rule.is_active ? <ToggleRight size={36} /> : <ToggleLeft size={36} />}
        </button>
      </div>

      <div className="p-6 space-y-5">
        {/* Trigger Config */}
        <div>
          <p className="text-xs font-black text-gray-400 uppercase tracking-widest mb-3">Configuração do Gatilho</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {meta.configFields.map((cf) => (
              <div key={cf.key}>
                <label className="block text-xs font-bold text-gray-500 mb-1">{cf.label}</label>
                <input
                  type={cf.type}
                  min={cf.min}
                  max={cf.max}
                  value={rule.trigger_config[cf.key] ?? cf.default}
                  onChange={(e) => setTrigger(cf.key, Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold focus:outline-none focus:border-green-500 transition-colors"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Message Template */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-black text-gray-400 uppercase tracking-widest">Mensagem</p>
            <div className="flex gap-1.5">
              {meta.vars.map((v) => (
                <span key={v} className="text-[10px] font-black bg-gray-100 text-gray-500 px-2 py-0.5 rounded-md font-mono">
                  {v}
                </span>
              ))}
            </div>
          </div>
          <textarea
            rows={5}
            value={rule.action_config.message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-green-500 transition-colors resize-none leading-relaxed"
          />
        </div>

        {/* Last run */}
        {runResult && (
          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="flex items-center gap-1.5 bg-green-50 text-green-700 px-3 py-1.5 rounded-lg">
              <CheckCircle2 size={13} /> {runResult.sent} enviados
            </span>
            <span className="flex items-center gap-1.5 bg-gray-100 text-gray-500 px-3 py-1.5 rounded-lg">
              <XCircle size={13} /> {runResult.skipped} ignorados
            </span>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2.5 bg-green-700 text-white rounded-xl text-sm font-bold hover:bg-green-800 transition-colors disabled:opacity-60"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Salvar
          </button>
          <button
            onClick={handleRun}
            disabled={running}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            Disparar agora
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AutomacoesWhatsAppPage() {
  const [toast, setToast] = useState<Toast>(null);
  const [rules, setRules] = useState<AutoRule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMarketingAutomationsAction().then((r) => {
      setRules(r.rules);
      setLoading(false);
    });
  }, []);

  const ruleFor = (type: string) => rules.find((r) => r.trigger_type === type) ?? null;

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-green-700 rounded-2xl flex items-center justify-center text-white shrink-0">
            <Zap size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-gray-900">Automações de Marketing — WhatsApp</h1>
            <p className="text-sm text-gray-400 font-medium">Abandono de carrinho, indicações por consumo e lembretes de feira via Evolution API</p>
          </div>
        </div>
      </div>

      {/* Config */}
      <ConfigSection onToast={setToast} />

      {/* Automation Cards */}
      <div>
        <p className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Automações</p>
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 size={28} className="animate-spin text-green-700" />
          </div>
        ) : (
          <div className="space-y-5">
            {(['carrinho_abandonado', 'recomendacoes_consumo', 'lembrete_feira'] as const).map((type) => (
              <AutomationCard
                key={type}
                type={type}
                initialRule={ruleFor(type) as AutoRule | null}
                onToast={setToast}
              />
            ))}
          </div>
        )}
      </div>

      <ToastBanner toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
