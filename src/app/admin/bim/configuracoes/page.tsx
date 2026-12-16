'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, Loader2, Save, BarChart3, Eye, EyeOff, ShieldCheck, MousePointerClick, Tag } from 'lucide-react';
import { MODAL_LABEL, MODAL_INPUT } from '@/components/admin/Modal';
import { fetchTrackingConfigAction, saveTrackingConfigAction, TrackingConfig } from '@/actions/tracking_config';
import { withAuthRetry } from '@/lib/clientRetry';

const DEFAULTS: TrackingConfig = {
  gtm_id: '',
  gtm_active: false,
  ga4_measurement_id: '',
  ga4_active: false,
  ga4_property_id: '',
  meta_pixel_id: '',
  meta_pixel_active: false,
  meta_access_token: '',
  hotjar_site_id: '',
  hotjar_active: false,
};

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl cursor-pointer">
      <span className="text-sm font-bold text-gray-700">{label}</span>
      <div onClick={() => onChange(!checked)} className={`w-11 h-6 rounded-full transition-colors relative ${checked ? 'bg-green-600' : 'bg-gray-300'}`}>
        <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </div>
    </label>
  );
}

export default function BimTrackingConfigPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<TrackingConfig>(DEFAULTS);
  const [showMetaToken, setShowMetaToken] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await withAuthRetry(fetchTrackingConfigAction);
      if (res.success) setConfig(res.data);
      setLoading(false);
    })();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const res = await withAuthRetry(() => saveTrackingConfigAction(config));
    setSaving(false);
    if (res.success) showToast('Configuração de tracking salva!');
    else alert('Erro ao salvar: ' + res.error);
  };

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>;
  }

  return (
    <div className="space-y-8 pb-16 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-3xl">
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <Link href="/admin/bim" className="hover:text-[#125d30] transition-colors flex items-center">
            <ChevronLeft className="w-4 h-4 mr-1" /> BIM
          </Link>
          <span>/</span>
          <span className="text-gray-900 font-medium">Configurações de Tracking</span>
        </div>
        <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-2">
          <BarChart3 size={30} className="text-[#125d30]" />
          Configurações de Tracking
        </h1>
        <p className="text-gray-500 font-medium mt-1">
          GA4, Meta Pixel e Hotjar — os IDs abaixo já saem disparando nas páginas do site assim que ativados.
        </p>
      </div>

      {/* GTM */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-green-50 text-green-700 rounded-2xl flex items-center justify-center"><Tag size={18} /></div>
          <div>
            <h2 className="text-lg font-black text-gray-900">Google Tag Manager</h2>
            <p className="text-xs text-gray-400 font-medium">Carrega antes de tudo — dispara view_item, add_to_cart e purchase automaticamente.</p>
          </div>
        </div>

        <Toggle checked={config.gtm_active} onChange={v => setConfig(c => ({ ...c, gtm_active: v }))} label="Ativar GTM" />

        <div>
          <label className={MODAL_LABEL}>Container ID</label>
          <input value={config.gtm_id} onChange={e => setConfig(c => ({ ...c, gtm_id: e.target.value }))}
            placeholder="GTM-XXXXXXX" className={MODAL_INPUT} />
          <p className="text-xs text-gray-400 font-medium mt-1.5">
            Encontrado em <strong>tagmanager.google.com</strong> → Conta → Container. Formato: GTM-XXXXXXX
          </p>
        </div>
      </section>

      {/* GA4 */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-blue-50 text-blue-700 rounded-2xl flex items-center justify-center"><BarChart3 size={18} /></div>
          <h2 className="text-lg font-black text-gray-900">Google Analytics 4</h2>
        </div>

        <Toggle checked={config.ga4_active} onChange={v => setConfig(c => ({ ...c, ga4_active: v }))} label="Ativar rastreamento GA4" />

        <div>
          <label className={MODAL_LABEL}>Measurement ID</label>
          <input value={config.ga4_measurement_id} onChange={e => setConfig(c => ({ ...c, ga4_measurement_id: e.target.value }))}
            placeholder="G-XXXXXXXXXX" className={MODAL_INPUT} />
        </div>

        <div>
          <label className={MODAL_LABEL}>Property ID (numérico)</label>
          <input value={config.ga4_property_id} onChange={e => setConfig(c => ({ ...c, ga4_property_id: e.target.value }))}
            placeholder="123456789" className={MODAL_INPUT} />
          <p className="text-xs text-gray-400 font-medium mt-1.5">
            Reservado para relatórios via GA4 Data API no futuro (sessões, engajamento) — ainda não utilizado.
          </p>
        </div>
      </section>

      {/* Meta Pixel */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-indigo-50 text-indigo-700 rounded-2xl flex items-center justify-center"><ShieldCheck size={18} /></div>
          <h2 className="text-lg font-black text-gray-900">Meta Pixel</h2>
        </div>

        <Toggle checked={config.meta_pixel_active} onChange={v => setConfig(c => ({ ...c, meta_pixel_active: v }))} label="Ativar Meta Pixel" />

        <div>
          <label className={MODAL_LABEL}>Pixel ID</label>
          <input value={config.meta_pixel_id} onChange={e => setConfig(c => ({ ...c, meta_pixel_id: e.target.value }))}
            placeholder="123456789012345" className={MODAL_INPUT} />
        </div>

        <div>
          <label className={MODAL_LABEL}>Access Token (Marketing API)</label>
          <div className="relative">
            <input
              type={showMetaToken ? 'text' : 'password'}
              value={config.meta_access_token}
              onChange={e => setConfig(c => ({ ...c, meta_access_token: e.target.value }))}
              className={`${MODAL_INPUT} pr-12`}
            />
            <button type="button" onClick={() => setShowMetaToken(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700">
              {showMetaToken ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <p className="text-xs text-gray-400 font-medium mt-1.5">
            Reservado para leitura de insights via Meta Marketing API no futuro — ainda não utilizado.
          </p>
        </div>
      </section>

      {/* Hotjar */}
      <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-orange-50 text-orange-700 rounded-2xl flex items-center justify-center"><MousePointerClick size={18} /></div>
          <h2 className="text-lg font-black text-gray-900">Hotjar</h2>
        </div>

        <Toggle checked={config.hotjar_active} onChange={v => setConfig(c => ({ ...c, hotjar_active: v }))} label="Ativar Hotjar" />

        <div>
          <label className={MODAL_LABEL}>Site ID</label>
          <input value={config.hotjar_site_id} onChange={e => setConfig(c => ({ ...c, hotjar_site_id: e.target.value }))}
            placeholder="1234567" className={MODAL_INPUT} />
        </div>
      </section>

      <button onClick={handleSave} disabled={saving}
        className="px-8 py-4 bg-[#125d30] text-white rounded-[20px] font-black text-sm shadow-lg shadow-green-900/20 flex items-center gap-2 hover:bg-[#0e4d27] transition-all disabled:opacity-60">
        {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
        {saving ? 'Salvando...' : 'Salvar Configurações'}
      </button>

      {toast && (
        <div className="fixed bottom-6 right-6 z-[200] px-5 py-4 rounded-2xl shadow-2xl text-sm font-bold text-white bg-green-700 animate-in fade-in slide-in-from-bottom-4 duration-300">
          {toast}
        </div>
      )}
    </div>
  );
}
