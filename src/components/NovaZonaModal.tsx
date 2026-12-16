'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  X, MapPin, Building2, Truck, Handshake, Hash, AlertCircle,
  KeyRound, Link2, CheckCircle2, XCircle, Loader2,
  Car, ShieldCheck, RefreshCcw, Info,
  Wallet, DollarSign, Percent, Edit2, Settings,
  HelpCircle,
} from 'lucide-react';
import type { DeliveryZone } from '@/lib/database';
import { syncDeliveryZoneAction, syncLogisticsConfigAction, fetchLogisticsConfigAction } from '@/actions/logistics_zone';
import { normalizeDistanceTiers, DEFAULT_DISTANCE_TIERS } from '@/lib/freight';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

// Mesmos ids usados em PLATFORM_META (src/app/admin/logistica/integracoes) —
// aqui só escolhemos QUAL parceiro atende esta cidade; as credenciais de
// cada parceiro (exceto "própria") continuam configuradas centralmente no
// Hub de Integrações Regionais, não repetidas por zona.
const PARCEIROS_ENTREGA = [
  { value: 'propria', label: 'Frota Própria (Webhook Customizado)' },
  { value: 'ifood', label: 'iFood Delivery' },
  { value: 'pickngo', label: 'PicknGo' },
  { value: 'rappi', label: 'Rappi Turbo' },
  { value: '99food', label: '99 Food' },
  { value: 'ubereats', label: 'Uber Eats' },
  { value: 'custom', label: 'API Autônoma (N8N)' },
];

const ESTADOS = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA',
  'MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN',
  'RS','RO','RR','SC','SP','SE','TO',
];

const TIPOS_FRETE = [
  { value: 'distancia', label: 'Por Distância', desc: 'Calculado por faixas de km' },
  { value: 'fixo',      label: 'Fixo',          desc: 'Taxa única para toda a cidade' },
  { value: 'retirada',  label: 'Retirada',       desc: 'Cliente retira na feira' },
  { value: 'consulta',  label: 'Sob Consulta',   desc: 'Valor definido após o pedido' },
];

interface Props {
  onClose: () => void;
  onCreated?: (zone: DeliveryZone) => void;
  initialData?: DeliveryZone;
}

export function NovaZonaModal({ onClose, onCreated, initialData }: Props) {
  const [mounted, setMounted] = React.useState(false);
  const [configStep, setConfigStep] = React.useState<1 | 2 | 3>(1);
  const [loadingConfig, setLoadingConfig] = React.useState(!!initialData?.id);
  // false = a cidade ainda não tem tabela de preços gravada (o que aparece são valores de exemplo).
  const [hasSavedConfig, setHasSavedConfig] = React.useState(true);

  const [form, setForm] = React.useState({
    cidade: initialData?.cidade || '',
    cep:    initialData?.cep    || '',
    estado: initialData?.estado || '',
    tiposFrete: (initialData?.tipos_frete || []) as string[],
    parceiro:   initialData?.parceiro || 'propria',
    distanceTiers: DEFAULT_DISTANCE_TIERS.map((t) => ({ ...t })),
    fixedFreightValue: 15.00,
    freeAbove: 0,
    minOrderAtacado: 0,
    adminFee: 0,
    rainActive: false,
    weekendTaxEnabled: false,
    weekendTax: 0,
    rainTax: 0,
    vehicles: [
      { type: 'Bicicleta', active: false },
      { type: 'Moto', active: true },
      { type: 'Carro', active: true },
      { type: 'Fiorino/Van', active: false }
    ],
  });

  // n8n webhook config (only used when parceiro === 'propria')
  const [webhook, setWebhook] = React.useState({
    url:         '',
    authType:    'none' as 'none' | 'basic' | 'header' | 'bearer',
    username:    '',   // Basic Auth: username
    secret:      '',   // Basic Auth: password / Bearer: token / Header: value
    headerName:  'x-api-key',  // custom header name
  });
  const [webhookStatus, setWebhookStatus] = React.useState<'idle' | 'testing' | 'ok' | 'fail'>('idle');

  const [saving, setSaving] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMounted(true);
    
    async function loadConfig() {
      if (!initialData?.id) return;
      try {
        // Leitura no servidor (admin): o cliente anônimo do navegador cai no RLS e
        // devolve vazio, e o modal reabria com os valores padrão mesmo após salvar.
        const res = await fetchLogisticsConfigAction(initialData.cidade, initialData.estado);
        if (!res.success) throw new Error(res.error);
        const data = res.data;
        setHasSavedConfig(!!data && normalizeDistanceTiers(data.distance_tiers).length > 0);
        
        let loadedTiers = [...form.distanceTiers];
        let loadedFixed = 15;
        let loadedFree = 0;
        let loadedMinOrder = 0;
        let loadedAdminFee = 0;
        let loadedRainActive = false;
        let loadedVehicles = [...form.vehicles];
        let loadedWeekendTax = 0;
        let loadedRainTax = 0;

        if (data) {
          loadedWeekendTax = data.weekend_tax || 0;
          loadedRainTax = data.rain_tax || 0;

          // distance_tiers e fleet são colunas de topo (é onde syncLogisticsConfig
          // realmente grava) — freight_config só guarda fixedFreightValue/freeAbove/
          // minOrderAtacado. Ler distanceTiers/vehicles de dentro de freight_config
          // nunca encontrava nada, e a tabela voltava sempre pro valor com que o
          // modal abriu, mesmo depois de salvar com sucesso.
          // Normaliza: linhas antigas só têm { min, max, value, fee }.
          const savedTiers = normalizeDistanceTiers(data.distance_tiers);
          if (savedTiers.length > 0) loadedTiers = savedTiers as typeof loadedTiers;
          if (data.fleet && data.fleet.length > 0) loadedVehicles = data.fleet;

          if (data.freight_config) {
            const fc = data.freight_config;
            if (fc.fixedFreightValue !== undefined) loadedFixed = fc.fixedFreightValue;
            if (fc.freeAbove !== undefined) loadedFree = fc.freeAbove;
            if (fc.minOrderAtacado !== undefined) loadedMinOrder = fc.minOrderAtacado;
            if (fc.adminFee !== undefined) loadedAdminFee = Number(fc.adminFee) || 0;
            loadedRainActive = !!fc.rainActive;
          }
        }

        setForm(prev => ({
          ...prev,
          distanceTiers: loadedTiers,
          fixedFreightValue: loadedFixed,
          freeAbove: loadedFree,
          minOrderAtacado: loadedMinOrder,
          adminFee: loadedAdminFee,
          rainActive: loadedRainActive,
          vehicles: loadedVehicles,
          weekendTax: loadedWeekendTax,
          weekendTaxEnabled: loadedWeekendTax > 0,
          rainTax: loadedRainTax,
        }));
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingConfig(false);
      }
    }
    loadConfig();

    if (initialData?.cidade && initialData?.parceiro === 'propria') {
      try {
        const configs = JSON.parse(localStorage.getItem('fc_webhook_configs') || '{}');
        const saved = configs[initialData.cidade];
        if (saved) setWebhook(saved);
      } catch {}
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => { setMounted(false); document.removeEventListener('keydown', onKey); };
  }, [initialData, onClose]);

  if (!mounted) return null;

  const set = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(p => ({ ...p, [field]: e.target.value }));

  const formatCep = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  };

  async function handleCepChange(raw: string) {
    const formatted = formatCep(raw);
    setForm(p => ({ ...p, cep: formatted }));
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          setForm(p => ({
            ...p,
            cidade: p.cidade || data.localidade,
            estado: p.estado || data.uf,
          }));
        }
      } catch {}
    }
  }

  const toggleFrete = (v: string) =>
    setForm(p => ({
      ...p,
      tiposFrete: p.tiposFrete.includes(v)
        ? p.tiposFrete.filter(x => x !== v)
        : [...p.tiposFrete, v],
    }));

  const buildAuthHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (webhook.authType === 'basic' && webhook.username) {
      const encoded = btoa(`${webhook.username}:${webhook.secret}`);
      h['Authorization'] = `Basic ${encoded}`;
    } else if (webhook.authType === 'bearer' && webhook.secret) {
      h['Authorization'] = `Bearer ${webhook.secret}`;
    } else if (webhook.authType === 'header' && webhook.headerName && webhook.secret) {
      h[webhook.headerName] = webhook.secret;
    }
    return h;
  };

  const testWebhook = async () => {
    if (!webhook.url) return;
    setWebhookStatus('testing');
    try {
      const res = await fetch(webhook.url, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({ test: true, source: 'feira.casa', cidade: form.cidade }),
      });
      setWebhookStatus(res.ok ? 'ok' : 'fail');
    } catch {
      setWebhookStatus('fail');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErro(null);

    // Persist webhook config to localStorage so it survives page reloads
    // (webhook_* columns don't exist in DB — stored client-side keyed by cidade)
    if (form.parceiro === 'propria' && webhook.url) {
      try {
        const existing = JSON.parse(localStorage.getItem('fc_webhook_configs') || '{}');
        existing[form.cidade.trim()] = {
          url:        webhook.url,
          authType:   webhook.authType,
          username:   webhook.username,
          secret:     webhook.secret,
          headerName: webhook.headerName,
        };
        localStorage.setItem('fc_webhook_configs', JSON.stringify(existing));
      } catch {}
    }

    const result = await syncDeliveryZoneAction({
      id:          initialData?.id,
      cidade:      form.cidade.trim(),
      estado:      form.estado,
      cep:         form.cep,
      tipos_frete: form.tiposFrete,
      parceiro:    form.parceiro || 'propria',
      status:      (initialData as any)?.status || 'Ativo',
    });

    if (!result.success) {
      setSaving(false);
      setErro(result.error ?? 'Erro ao salvar a zona. Tente novamente.');
      return;
    }

    const configResult = await syncLogisticsConfigAction({
      delivery_zone_id: result.data!.id,
      city: form.cidade.trim(),
      uf: form.estado,
      tiposFrete: form.tiposFrete,
      distanceTiers: form.distanceTiers,
      fixedFreightValue: form.fixedFreightValue,
      freeAbove: form.freeAbove,
      minOrderAtacado: form.minOrderAtacado,
      adminFee: form.adminFee,
      rainActive: form.rainActive,
      vehicles: form.vehicles,
      freeShippingMinAmount: form.freeAbove,
      fleetRules: [],
      rainTax: form.rainTax,
      weekendTax: form.weekendTaxEnabled ? form.weekendTax : 0,
    });

    setSaving(false);

    if (!configResult.success) {
      setErro(configResult.error ?? 'Zona salva, mas houve erro ao salvar a tabela de preços. Tente de novo.');
      return;
    }

    onCreated?.(result.data!);
    onClose();
  };

  const isValid =
    form.cidade.trim() &&
    form.cep.length >= 9 &&
    form.estado &&
    form.tiposFrete.length > 0;

  return createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-0 sm:p-4 md:p-6">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />

      {/* Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="zona-modal-title"
        className="bg-white w-full h-full sm:h-[90vh] sm:w-[90vw] sm:max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 flex flex-col overflow-hidden"
      >
        
        {/* ── Header ── */}
        <div className="flex items-start justify-between px-6 py-5 md:px-10 md:py-7 border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center text-green-700 shrink-0">
              <MapPin size={22} />
            </div>
            <div>
              <h2 id="zona-modal-title" className="text-xl font-black text-gray-900 leading-tight">
                {initialData ? 'Editar Zona de Entrega' : 'Nova Zona de Entrega'}
              </h2>
              <p className="text-xs text-gray-400 font-medium mt-0.5">
                {initialData
                  ? `Editando configurações de ${initialData.cidade}`
                  : 'Configure a cidade, frete e parceiro logístico'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white border border-gray-100 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* ── Tabs ── */}
        <nav className="flex px-8 border-b border-gray-50 bg-white shrink-0">
          {[
            { step: 1, label: 'Dados da Cidade', icon: MapPin },
            { step: 2, label: 'Tabela de Preços', icon: Wallet },
            { step: 3, label: 'Frota de Entrega', icon: Car }
          ].map((item) => (
            <button
               key={item.step}
               onClick={() => setConfigStep(item.step as any)}
               className={`flex-1 flex items-center justify-center gap-3 py-4 text-[10px] font-black uppercase tracking-widest border-b-4 transition-all relative ${
                  configStep === item.step 
                  ? 'border-green-600 text-green-700 bg-green-50/20' 
                  : 'border-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-50'
               }`}
            >
               <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] ${configStep === item.step ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                  {item.step}
               </div>
               {item.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 md:p-10">
           {loadingConfig ? (
              <div className="flex flex-col items-center justify-center py-20 text-green-600 gap-4">
                 <Loader2 size={32} className="animate-spin" />
                 <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Carregando configurações...</p>
              </div>
           ) : (
             <>
               {configStep === 1 && (
                  <div className="space-y-10 animate-in fade-in slide-in-from-left-4 duration-300">

                     <div className="space-y-4">
                        <label className={MODAL_LABEL}>1. Localização da Cidade</label>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                           <div className="space-y-2">
                              <label className={`${MODAL_LABEL} flex items-center gap-1.5`}><Building2 size={11} /> Cidade</label>
                              <input
                                 type="text"
                                 placeholder="Ex: São Paulo"
                                 value={form.cidade}
                                 onChange={set('cidade')}
                                 className={MODAL_INPUT}
                              />
                           </div>
                           <div className="space-y-2">
                              <label className={`${MODAL_LABEL} flex items-center gap-1.5`}><MapPin size={11} /> Estado (UF)</label>
                              <select value={form.estado} onChange={set('estado')} className={MODAL_SELECT}>
                                 <option value="">Selecione...</option>
                                 {ESTADOS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                              </select>
                           </div>
                           <div className="space-y-2">
                              <label className={`${MODAL_LABEL} flex items-center gap-1.5`}><Hash size={11} /> CEP Base da Cidade</label>
                              <input
                                 type="text"
                                 placeholder="00000-000"
                                 value={form.cep}
                                 onChange={e => handleCepChange(e.target.value)}
                                 className={MODAL_INPUT}
                                 maxLength={9}
                              />
                           </div>
                        </div>
                     </div>

                     <div className="space-y-4">
                        <label className={MODAL_LABEL}>2. Tipos de Frete Ativos</label>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                           {TIPOS_FRETE.map(t => (
                           <button
                              key={t.value}
                              type="button"
                              onClick={() => toggleFrete(t.value)}
                              className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden ${
                                 form.tiposFrete.includes(t.value)
                                 ? 'border-green-600 bg-green-50/30 ring-2 ring-green-600/20'
                                 : 'border-gray-100 hover:border-gray-200 bg-white'
                              }`}
                           >
                              <div className="flex items-center justify-between mb-1">
                                 <h4 className={`text-xs font-black uppercase tracking-tight ${form.tiposFrete.includes(t.value) ? 'text-green-700' : 'text-gray-700'}`}>{t.label}</h4>
                                 {form.tiposFrete.includes(t.value) && <CheckCircle2 size={16} className="text-green-600" />}
                              </div>
                              <p className="text-[10px] font-medium text-gray-400 leading-tight">{t.desc}</p>
                           </button>
                           ))}
                        </div>
                     </div>

                     <div className="space-y-4">
                        <label className={MODAL_LABEL}>3. Parceiro de Entrega</label>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="space-y-2">
                              <label className={`${MODAL_LABEL} flex items-center gap-1.5`}><Handshake size={11} /> Quem entrega nesta cidade</label>
                              <select value={form.parceiro} onChange={set('parceiro')} className={MODAL_SELECT}>
                                 {PARCEIROS_ENTREGA.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                              </select>
                           </div>
                        </div>

                        {form.parceiro === 'propria' ? (
                           <div className="bg-gray-50/50 p-6 rounded-3xl border border-gray-100 space-y-5">
                              <div className="flex items-center gap-2">
                                 <Link2 size={16} className="text-gray-500" />
                                 <span className="text-[11px] font-black text-gray-600 uppercase tracking-widest">Webhook de Envio de Pedidos</span>
                              </div>
                              <p className="text-[11px] text-gray-400 font-medium leading-relaxed -mt-3">
                                 Quando um pedido desta cidade for pago, a plataforma envia um POST com os dados do pedido para esta URL (seu sistema próprio de entregadores).
                              </p>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                 <div className="space-y-2 md:col-span-2">
                                    <label className={MODAL_LABEL}>URL do Webhook</label>
                                    <input
                                       type="text"
                                       placeholder="https://seusistema.com.br/webhook/pedidos"
                                       value={webhook.url}
                                       onChange={e => { setWebhook(w => ({ ...w, url: e.target.value })); setWebhookStatus('idle'); }}
                                       className={MODAL_INPUT}
                                    />
                                 </div>
                                 <div className="space-y-2">
                                    <label className={MODAL_LABEL}>Autenticação</label>
                                    <select
                                       value={webhook.authType}
                                       onChange={e => setWebhook(w => ({ ...w, authType: e.target.value as typeof webhook.authType }))}
                                       className={MODAL_SELECT}
                                    >
                                       <option value="none">Sem autenticação</option>
                                       <option value="bearer">Bearer Token</option>
                                       <option value="header">Header Customizado</option>
                                       <option value="basic">Basic Auth</option>
                                    </select>
                                 </div>
                                 {webhook.authType === 'header' && (
                                    <div className="space-y-2">
                                       <label className={MODAL_LABEL}>Nome do Header</label>
                                       <input
                                          type="text"
                                          placeholder="x-api-key"
                                          value={webhook.headerName}
                                          onChange={e => setWebhook(w => ({ ...w, headerName: e.target.value }))}
                                          className={MODAL_INPUT}
                                       />
                                    </div>
                                 )}
                                 {webhook.authType === 'basic' && (
                                    <div className="space-y-2">
                                       <label className={MODAL_LABEL}>Usuário</label>
                                       <input
                                          type="text"
                                          value={webhook.username}
                                          onChange={e => setWebhook(w => ({ ...w, username: e.target.value }))}
                                          className={MODAL_INPUT}
                                       />
                                    </div>
                                 )}
                                 {webhook.authType !== 'none' && (
                                    <div className="space-y-2">
                                       <label className={MODAL_LABEL}>
                                          <KeyRound size={11} className="inline mr-1" />
                                          {webhook.authType === 'basic' ? 'Senha' : webhook.authType === 'header' ? 'Valor do Header' : 'Token'}
                                       </label>
                                       <input
                                          type="password"
                                          value={webhook.secret}
                                          onChange={e => setWebhook(w => ({ ...w, secret: e.target.value }))}
                                          className={MODAL_INPUT}
                                       />
                                    </div>
                                 )}
                              </div>
                              <div className="flex items-center gap-3">
                                 <button
                                    type="button"
                                    onClick={testWebhook}
                                    disabled={!webhook.url || webhookStatus === 'testing'}
                                    className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl font-bold text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50 flex items-center gap-2 transition-all"
                                 >
                                    {webhookStatus === 'testing' ? <RefreshCcw size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                                    Testar Webhook
                                 </button>
                                 {webhookStatus === 'ok' && (
                                    <span className="text-xs font-black text-green-600 flex items-center gap-1"><CheckCircle2 size={14} /> Respondeu OK</span>
                                 )}
                                 {webhookStatus === 'fail' && (
                                    <span className="text-xs font-black text-red-500 flex items-center gap-1"><XCircle size={14} /> Falhou ao conectar</span>
                                 )}
                              </div>
                           </div>
                        ) : (
                           <div className="bg-blue-50/50 p-5 rounded-2xl border border-blue-100 flex gap-4 items-start">
                              <Info size={20} className="text-blue-500 shrink-0 mt-0.5" />
                              <div>
                                 <h4 className="text-sm font-bold text-blue-900">
                                    {PARCEIROS_ENTREGA.find(p => p.value === form.parceiro)?.label} atende esta cidade
                                 </h4>
                                 <p className="text-xs text-blue-700 mt-1 leading-relaxed">
                                    As credenciais e o endpoint deste parceiro são configurados uma única vez para toda a plataforma no{' '}
                                    <Link href="/admin/logistica/integracoes" target="_blank" className="font-bold underline">Hub de Integrações Regionais</Link>, não por cidade.
                                 </p>
                              </div>
                           </div>
                        )}
                     </div>
                  </div>
               )}

               {configStep === 2 && (
                  <div className="space-y-10 animate-in fade-in slide-in-from-left-4 duration-300">
                     {initialData?.id && !loadingConfig && !hasSavedConfig && (
                        <div role="status" className="bg-amber-50 p-5 rounded-2xl border border-amber-200 mb-8 flex gap-4 items-start">
                           <Info size={20} className="text-amber-600 shrink-0 mt-0.5" />
                           <div>
                              <h4 className="text-sm font-bold text-amber-900">Esta cidade ainda não tem tabela de preços salva</h4>
                              <p className="text-xs text-amber-800 font-medium mt-1">
                                 Abaixo está a tabela padrão (a mesma de Rio Verde). Ajuste se precisar e clique em &quot;Salvar Configurações&quot; para gravar. Enquanto não salvar, o checkout usa o frete padrão de R$ 15,00.
                              </p>
                           </div>
                        </div>
                     )}
                     <div className="bg-sky-50/50 p-5 rounded-2xl border border-sky-100 mb-8 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex-1 basis-[280px] min-w-0">
                           <h4 className="text-sm font-bold text-gray-900">Adicional de dias de chuva</h4>
                           <p className="text-[11px] text-gray-500 font-medium mt-1 leading-relaxed">Percentual somado ao frete quando a chave &quot;Chuva ativa agora&quot; está ligada. O sistema não consulta o clima: você liga e desliga aqui.</p>
                        </div>
                        <div className="flex items-center gap-4 shrink-0">
                           <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                              <input type="checkbox" checked={form.rainActive} onChange={e => setForm(f => ({ ...f, rainActive: e.target.checked }))} className="w-4 h-4 accent-sky-600" />
                              Chuva ativa agora
                           </label>
                           <div className="relative">
                              <input type="number" min="0" step="0.1" style={{ width: '100px' }} className={`${MODAL_INPUT} pr-8 text-right`} value={form.rainTax} onChange={e => setForm(f => ({ ...f, rainTax: Math.max(0, parseFloat(e.target.value) || 0) }))} />
                              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">%</span>
                           </div>
                        </div>
                     </div>
                     <div className="bg-gray-50/50 p-5 rounded-2xl border border-gray-100 mb-8 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex-1 basis-[280px] min-w-0">
                           <h4 className="text-sm font-bold text-gray-900">Taxa administrativa por entrega</h4>
                           <p className="text-[11px] text-gray-500 font-medium mt-1 leading-relaxed">Opcional: some aqui só se a taxa NÃO estiver dentro do Base Cost da tabela. As cidades por distância já têm os R$ 1,90 no Base Cost; deixe 0 para não cobrar em dobro.</p>
                        </div>
                        <div className="relative shrink-0">
                           <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R$</span>
                           <input type="number" min="0" step="0.01" style={{ width: '130px' }} className={`${MODAL_INPUT} pl-10 text-right`} value={form.adminFee} onChange={e => setForm(f => ({ ...f, adminFee: Math.max(0, parseFloat(e.target.value) || 0) }))} />
                        </div>
                     </div>
                     <div className="bg-blue-50/50 p-5 rounded-2xl border border-blue-100 mb-8 flex gap-4 items-start">
                        <Info size={20} className="text-blue-500 shrink-0 mt-0.5" />
                        <div>
                           <h4 className="text-sm font-bold text-blue-900">Configure os valores cobrados</h4>
                           <p className="text-xs text-blue-700 mt-1 leading-relaxed">
                              Configure abaixo as tabelas de preço de acordo com as modalidades que você ativou na "Etapa 1: Dados da Cidade". 
                              Apenas os fretes ativados aparecerão no checkout.
                           </p>
                        </div>
                     </div>

                     <div className="space-y-6">
                        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                           <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center text-purple-600"><Percent size={20} /></div>
                              <div>
                                 <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Taxa Dinâmica de Fim de Semana</h3>
                                 <p className="text-[11px] text-gray-400 font-medium">Cobra um adicional aos sábados e domingos. Desativada, o valor do frete é o mesmo todos os dias.</p>
                              </div>
                           </div>
                           <button
                              type="button"
                              onClick={() => setForm(f => ({ ...f, weekendTaxEnabled: !f.weekendTaxEnabled }))}
                              className={`w-14 h-8 rounded-full flex items-center px-1 transition-all shrink-0 ${form.weekendTaxEnabled ? 'bg-purple-600 justify-end' : 'bg-gray-200 justify-start'}`}
                           >
                              <div className="w-6 h-6 bg-white rounded-full shadow-sm" />
                           </button>
                        </div>
                        {form.weekendTaxEnabled && (
                           <div className="flex items-center justify-between gap-4">
                              <label className={`${MODAL_LABEL} !mb-0`}>Adicional de Fim de Semana</label>
                              <div className="relative shrink-0">
                                 <input
                                    type="number"
                                    step="0.1"
                                    style={{ width: '100px' }}
                                    className={`${MODAL_INPUT} pr-8 text-right`}
                                    value={form.weekendTax}
                                    onChange={e => setForm(f => ({ ...f, weekendTax: parseFloat(e.target.value) || 0 }))}
                                 />
                                 <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">%</span>
                              </div>
                           </div>
                        )}
                     </div>

                     {form.tiposFrete.includes('distancia') && (
                        <div className="space-y-6">
                           <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600"><Truck size={20} /></div>
                              <div>
                                 <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Tabela de Preços por KM</h3>
                                 <p className="text-[11px] text-gray-400 font-medium">Defina o valor cobrado para cada faixa de distância</p>
                              </div>
                           </div>
                           <div className="bg-blue-50/50 rounded-3xl border border-blue-100 overflow-hidden">
                              <div className="overflow-x-auto">
                                 <table className="w-full text-left border-collapse min-w-[1100px]">
                                    <thead>
                                       <tr className="bg-blue-50">
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Condition</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Min</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Max</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Base Cost</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Cost Per Distance / Minute</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Unit</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest text-center">Multiply by Qty</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Handling Fee</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest text-center">Break</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest text-center">Abort</th>
                                          <th className="px-3 py-3 text-[9px] font-black text-blue-500 uppercase tracking-widest">Ações</th>
                                       </tr>
                                    </thead>
                                    <tbody className="divide-y divide-blue-50 bg-white">
                                       {form.distanceTiers.map((tier: any, idx) => {
                                          const update = (patch: any) => {
                                             const t = [...form.distanceTiers];
                                             t[idx] = { ...t[idx], ...patch };
                                             setForm(p => ({ ...p, distanceTiers: t }));
                                          };
                                          return (
                                          <tr key={idx} className="hover:bg-blue-50/30">
                                             <td className="px-3 py-2">
                                                <select value={tier.condition ?? 'Distance'} onChange={(e) => update({ condition: e.target.value })} className="px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-[11px] font-bold outline-none">
                                                   {['Distance', 'Weight', 'Total', 'Item Count'].map(c => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                             </td>
                                             <td className="px-3 py-2">
                                                <input type="number" value={tier.min} onChange={(e) => update({ min: Number(e.target.value) })} className="w-16 px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-center font-black text-[11px] outline-none" />
                                             </td>
                                             <td className="px-3 py-2">
                                                <input type="number" value={tier.max} onChange={(e) => update({ max: Number(e.target.value) })} className="w-16 px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-center font-black text-[11px] outline-none" />
                                             </td>
                                             <td className="px-3 py-2">
                                                <div className="flex items-center gap-1">
                                                   <span className="text-gray-400 font-medium text-[10px]">R$</span>
                                                   <input type="number" step="0.01" value={tier.baseCost ?? tier.value ?? 0} onChange={(e) => update({ baseCost: Number(e.target.value) })} className="w-20 px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg font-bold outline-none text-[11px]" />
                                                </div>
                                             </td>
                                             <td className="px-3 py-2">
                                                <div className="flex items-center gap-1">
                                                   <span className="text-gray-400 font-medium text-[10px]">R$</span>
                                                   <input type="number" step="0.01" value={tier.costPerDistance ?? 0} onChange={(e) => update({ costPerDistance: Number(e.target.value) })} className="w-20 px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg font-bold outline-none text-[11px]" />
                                                </div>
                                             </td>
                                             <td className="px-3 py-2">
                                                <select value={tier.unit ?? 'Distance'} onChange={(e) => update({ unit: e.target.value })} className="px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-[11px] font-bold outline-none">
                                                   {['Distance', 'Time'].map(u => <option key={u} value={u}>{u}</option>)}
                                                </select>
                                             </td>
                                             <td className="px-3 py-2 text-center">
                                                <input type="checkbox" checked={!!tier.multiplyQty} onChange={(e) => update({ multiplyQty: e.target.checked })} className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300" />
                                             </td>
                                             <td className="px-3 py-2">
                                                <div className="flex items-center gap-1">
                                                   <span className="text-gray-400 font-medium text-[10px]">R$</span>
                                                   <input type="number" step="0.01" value={tier.handlingFee ?? 0} onChange={(e) => update({ handlingFee: Number(e.target.value) })} className="w-20 px-2 py-1.5 bg-gray-50 border border-gray-100 rounded-lg font-bold outline-none text-[11px]" />
                                                </div>
                                             </td>
                                             <td className="px-3 py-2 text-center">
                                                <input type="checkbox" checked={!!tier.breakAfter} onChange={(e) => update({ breakAfter: e.target.checked })} className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300" />
                                             </td>
                                             <td className="px-3 py-2 text-center">
                                                <input type="checkbox" checked={!!tier.abort} onChange={(e) => update({ abort: e.target.checked })} className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300" />
                                             </td>
                                             <td className="px-3 py-2">
                                                <button type="button" onClick={() => setForm(p => ({ ...p, distanceTiers: p.distanceTiers.filter((_, i) => i !== idx) }))} className="text-gray-300 hover:text-red-500">
                                                   <X size={16} />
                                                </button>
                                             </td>
                                          </tr>
                                          );
                                       })}
                                    </tbody>
                                 </table>
                              </div>
                              <button
                                 type="button"
                                 onClick={() => setForm(prev => {
                                    const t = prev.distanceTiers;
                                    const last: any = t[t.length - 1];
                                    return {
                                       ...prev,
                                       distanceTiers: [...t, {
                                          condition: 'Distance',
                                          min: last ? last.max : 0,
                                          max: last ? last.max + 5 : 5,
                                          baseCost: 15.00,
                                          costPerDistance: 0,
                                          unit: 'Distance',
                                          multiplyQty: false,
                                          handlingFee: 2.50,
                                          breakAfter: false,
                                          abort: false,
                                       }]
                                    };
                                 })}
                                 className="w-full py-3 bg-blue-50/30 hover:bg-blue-100 text-[9px] font-black text-blue-500 uppercase transition-all"
                              >
                                 + Nova Faixa
                              </button>
                           </div>
                        </div>
                     )}

                     {form.tiposFrete.includes('fixo') && (
                        <div className="space-y-6">
                           <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                              <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center text-green-700"><DollarSign size={20} /></div>
                              <div>
                                 <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Frete Fixo na Cidade</h3>
                                 <p className="text-[11px] text-gray-400 font-medium">Valor único e padrão aplicado a qualquer CEP desta zona</p>
                              </div>
                           </div>
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-gray-50/30 p-6 rounded-3xl border border-gray-100/50">
                              <div className="space-y-2">
                                 <label className={MODAL_LABEL}>Valor Fixo (R$)</label>
                                 <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R$</span>
                                    <input type="number" step="0.01" className={`${MODAL_INPUT} pl-10`} value={form.fixedFreightValue} onChange={e => setForm(f => ({ ...f, fixedFreightValue: parseFloat(e.target.value) }))} />
                                 </div>
                              </div>
                              <div className="space-y-2">
                                 <label className={MODAL_LABEL}>Frete Grátis Acima de (R$)</label>
                                 <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">R$</span>
                                    <input type="number" step="0.01" className={`${MODAL_INPUT} pl-10`} placeholder="0 para desativar" value={form.freeAbove} onChange={e => setForm(f => ({ ...f, freeAbove: parseFloat(e.target.value) }))} />
                                 </div>
                                 <p className="text-[10px] text-gray-400 mt-1 font-medium italic">Deixe 0 para não aplicar frete grátis.</p>
                              </div>
                           </div>
                        </div>
                     )}

                     

                     {form.tiposFrete.includes('consulta') && (
                        <div className="space-y-6">
                           <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                              <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center text-orange-600"><HelpCircle size={20} /></div>
                              <div>
                                 <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Sob Consulta (Atacado Especial)</h3>
                                 <p className="text-[11px] text-gray-400 font-medium">Para pedidos grandes que exigem orçamento manual de frete</p>
                              </div>
                           </div>
                           <div className="bg-orange-50/20 p-6 rounded-3xl border border-orange-100 space-y-4">
                              <div className="space-y-2 max-w-sm">
                                 <label className={MODAL_LABEL}>Aplicar "Sob Consulta" em Pedidos Acima de (R$)</label>
                                 <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-orange-400 font-bold">R$</span>
                                    <input type="number" step="0.01" className={`${MODAL_INPUT} pl-10 border-orange-200 focus:border-orange-500/30`} value={form.minOrderAtacado} onChange={e => setForm(f => ({ ...f, minOrderAtacado: parseFloat(e.target.value) }))} />
                                 </div>
                                 <p className="text-[10px] text-gray-500 font-medium leading-tight">
                                    Pedidos com valor em produtos superior a este montante terão o cálculo automático ignorado. O cliente fechará o pedido sem pagar frete agora, e um consultor entrará em contato para negociar a entrega.
                                 </p>
                              </div>
                           </div>
                        </div>
                     )}
                  </div>
               )}

               {configStep === 3 && (
                  <div className="space-y-10 animate-in fade-in slide-in-from-left-4 duration-300">
                     <div className="space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                           <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600"><Car size={20} /></div>
                           <div>
                              <h3 className="text-sm font-black text-gray-900 uppercase tracking-widest">Tipos de Veículos Permitidos</h3>
                              <p className="text-[11px] text-gray-400 font-medium">Ative os modais que poderão realizar entregas nesta cidade</p>
                           </div>
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                           {form.vehicles.map((veh, i) => (
                           <button
                              key={i}
                              type="button"
                              onClick={() => {
                                 const v = [...form.vehicles];
                                 v[i].active = !v[i].active;
                                 setForm(p => ({ ...p, vehicles: v }));
                              }}
                              className={`p-4 rounded-[20px] text-left transition-all border flex flex-col items-center justify-center gap-3 ${
                                 veh.active 
                                 ? 'border-blue-600 bg-blue-50/20 shadow-sm' 
                                 : 'border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50/50'
                              }`}
                           >
                              <div className={`w-12 h-12 rounded-full flex items-center justify-center ${veh.active ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                 <Truck size={20} />
                              </div>
                              <div className="text-center">
                                 <p className={`text-xs font-black uppercase tracking-tight ${veh.active ? 'text-blue-900' : 'text-gray-500'}`}>{veh.type}</p>
                                 <p className="text-[10px] text-gray-400 font-bold uppercase mt-1">{veh.active ? 'Ativado' : 'Inativo'}</p>
                              </div>
                           </button>
                           ))}
                        </div>
                     </div>
                  </div>
               )}
             </>
           )}
        </div>

        {erro && (
          <div className="px-6 md:px-8 py-3 bg-red-50 border-t border-red-100 flex items-center gap-2 shrink-0">
            <AlertCircle size={16} className="text-red-500 shrink-0" />
            <p className="text-xs font-bold text-red-700">{erro}</p>
          </div>
        )}

        {/* ── Footer ── */}
        <div className="p-6 md:p-8 border-t border-gray-100 bg-gray-50/30 flex justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className={MODAL_BTN_SECONDARY}
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={!isValid || saving || loadingConfig}
            className={`${MODAL_BTN_PRIMARY} ${
              isValid && !saving && !loadingConfig
                ? 'bg-[#125d30] hover:bg-green-800 shadow-lg shadow-green-900/20 text-white' 
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            {saving ? <Loader2 className="animate-spin" size={18} /> : <CheckCircle2 size={18} />}
            {saving ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
