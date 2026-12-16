'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronRight, ChevronLeft, Send, Megaphone, Loader2 } from 'lucide-react';
import {
  PlatformId,
  PACKAGES,
  StepIndicator,
  SpecsBox,
  MobilePreview,
  WebPreview,
} from '../shared';
import { CheckCircle2, Monitor, BarChart2 } from 'lucide-react';
import { createAdAction } from '@/actions/feirante_pages';
import { uploadImageAction } from '@/actions/upload';

export default function CriarAnuncioPage() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState(1);
  const [platform, setPlatform] = useState<PlatformId | null>(null);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);

  useEffect(() => {
    const platformParam = searchParams.get('platform') as PlatformId | null;
    const packageParam = searchParams.get('package');
    if (platformParam && packageParam && PACKAGES.some(p => p.id === packageParam)) {
      setPlatform(platformParam);
      setSelectedPackage(packageParam);
      setStep(3);
    }
  }, [searchParams]);
  const [form, setForm] = useState({
    title: '',
    subtitle: '',
    cta: '',
    linkType: 'loja',
    url: '',
    imageUrlWeb: '',
    imageUrlMobile: ''
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [uploadingWeb, setUploadingWeb] = useState(false);
  const [uploadingMobile, setUploadingMobile] = useState(false);

  const platformOptions: { id: PlatformId; icon: string; label: string; desc: string; badge: string }[] = [
    { id: 'web', icon: '🖥', label: 'Web (Site Desktop)', desc: 'Banner visível no site Feira.Casa para todos os visitantes desktop', badge: '1.200×400px (hero)' },
    { id: 'mobile', icon: '📱', label: 'Mobile (App)', desc: 'Card no feed do app para usuários em smartphones', badge: '375×200px (feed)' },
    { id: 'ambos', icon: '🌐', label: 'Ambos', desc: 'Aparece tanto no site quanto no app. Máximo alcance', badge: '2× formatos' },
  ];

  const availablePackages = PACKAGES.filter(p => {
    if (platform === 'web') return p.platform === 'web';
    if (platform === 'mobile') return p.platform === 'mobile';
    return true;
  });

  const dimHint = platform === 'mobile' ? '375×200px' : platform === 'ambos' ? '1200×400px ou 375×200px' : '1200×400px';

  function handleFormChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>, type: 'web' | 'mobile') {
    const file = e.target.files?.[0];
    if (!file) return;

    const setUploading = type === 'web' ? setUploadingWeb : setUploadingMobile;
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await uploadImageAction({ base64, fileName: file.name, folder: 'vendors', bucket: 'banners' });
      if (res.success && res.url) {
        setForm(prev => type === 'web' ? { ...prev, imageUrlWeb: res.url! } : { ...prev, imageUrlMobile: res.url! });
      } else {
        setSubmitError(res.error || 'Erro ao enviar imagem.');
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit() {
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await createAdAction({
        title: form.title,
        subtitle: form.subtitle,
        cta: form.cta,
        linkType: form.linkType as 'loja' | 'url',
        url: form.url,
        imageUrlWeb: form.imageUrlWeb,
        imageUrlMobile: form.imageUrlMobile,
        platform: platform || 'web',
        packageId: selectedPackage,
      });
      if (res.success) {
        setSubmitted(true);
      } else {
        setSubmitError(res.error || 'Erro ao enviar anúncio.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    // Layout em bloco simples (sem flex-col items-center) de propósito: com
    // align-items:center, o eixo transversal de um flex item usa a fórmula
    // fit-content, e nesta página isso estava colapsando a coluna de texto
    // pra pouco mais que a largura da palavra mais longa (uma palavra por
    // linha). mx-auto/text-center em blocos normais não tem essa ambiguidade.
    return (
      <div className="text-center py-16">
        <div className="relative w-24 h-24 mx-auto">
          <div className="w-24 h-24 rounded-full bg-green-50 flex items-center justify-center">
            <CheckCircle2 size={48} className="text-[#125d30]" />
          </div>
          {[...Array(8)].map((_, i) => (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full bg-[#125d30]"
              style={{
                top: '50%',
                left: '50%',
                transform: `rotate(${i * 45}deg) translateY(-52px) translateX(-4px)`,
                opacity: 0.6 + (i % 3) * 0.13,
              }}
            />
          ))}
        </div>
        <div className="w-[90%] max-w-sm mx-auto mt-6">
          <h3 className="text-2xl font-black text-gray-900">Solicitação enviada!</h3>
          <p className="text-gray-500 font-medium mt-2">
            Nossa equipe revisará seu banner em até 24h. Você será notificado por e-mail.
          </p>
        </div>
        <button
          onClick={() => { setSubmitted(false); setStep(1); setPlatform(null); setSelectedPackage(null); setForm({ title: '', subtitle: '', cta: '', linkType: 'loja', url: '', imageUrlWeb: '', imageUrlMobile: '' }); }}
          className="bg-[#125d30] text-white rounded-[20px] font-bold px-6 py-3 inline-flex items-center gap-2 hover:bg-[#0e4a26] transition-colors mt-6"
        >
          <Megaphone size={18} />
          Criar outro anúncio
        </button>
      </div>
    );
  }

  return (
    <div>
      <StepIndicator step={step} total={3} />

      {step === 1 && (
        <div>
          <h2 className="text-xl font-black text-gray-900 mb-1">Onde você quer anunciar?</h2>
          <p className="text-gray-500 font-medium text-sm mb-6">Escolha a plataforma onde seu banner será exibido.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {platformOptions.map(opt => (
              <button
                key={opt.id}
                onClick={() => setPlatform(opt.id)}
                className={`text-left p-5 rounded-[20px] border-2 transition-all flex flex-col gap-2 hover:border-[#125d30]/40
                  ${platform === opt.id ? 'border-[#125d30] bg-[#125d30]/5 shadow-sm' : 'border-gray-100 bg-white'}`}
              >
                <span className="text-3xl">{opt.icon}</span>
                <p className={`font-black text-sm ${platform === opt.id ? 'text-[#125d30]' : 'text-gray-900'}`}>{opt.label}</p>
                <p className="text-xs text-gray-500 font-medium leading-relaxed">{opt.desc}</p>
                <span className={`inline-block mt-1 text-[11px] font-bold px-2.5 py-1 rounded-full
                  ${platform === opt.id ? 'bg-[#125d30] text-white' : 'bg-gray-100 text-gray-500'}`}>
                  {opt.badge}
                </span>
              </button>
            ))}
          </div>
          <SpecsBox platform={platform} />
          <div className="flex justify-end mt-8">
            <button
              disabled={!platform}
              onClick={() => setStep(2)}
              className="bg-[#125d30] text-white rounded-[20px] font-bold px-6 py-3 flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#0e4a26] transition-colors"
            >
              Próximo <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <h2 className="text-xl font-black text-gray-900 mb-1">Escolha um pacote</h2>
          <p className="text-gray-500 font-medium text-sm mb-6">Selecione o pacote que melhor se encaixa na sua estratégia.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {availablePackages.map(pkg => (
              <button
                key={pkg.id}
                onClick={() => setSelectedPackage(pkg.id)}
                className={`text-left p-5 rounded-[20px] border-2 transition-all relative overflow-hidden
                  ${selectedPackage === pkg.id ? 'border-[#125d30] bg-[#125d30]/5' : pkg.highlighted ? 'border-[#125d30]/40 bg-white' : 'border-gray-100 bg-white'}
                  hover:border-[#125d30]/40`}
              >
                {pkg.badge && (
                  <span className={`absolute top-3 right-3 text-[10px] font-black px-2.5 py-1 rounded-full
                    ${pkg.highlighted ? 'bg-[#125d30] text-white' : 'bg-yellow-100 text-yellow-700'}`}>
                    {pkg.badge}
                  </span>
                )}
                <div className="flex items-start justify-between pr-16">
                  <div>
                    <p className="font-black text-gray-900 text-base">{pkg.name}</p>
                    {pkg.label && <p className="text-xs font-medium text-gray-400 mt-0.5">{pkg.label}</p>}
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-black text-[#125d30]">R$ {pkg.price}</span>
                  <span className="text-gray-400 text-sm font-medium">/ {pkg.duration} dias</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <BarChart2 size={11} /> {pkg.impressoes} impressões
                  </span>
                  <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <Monitor size={11} /> {pkg.placement}
                  </span>
                </div>
                {selectedPackage === pkg.id && (
                  <div className="absolute top-3 left-3 w-5 h-5 rounded-full bg-[#125d30] flex items-center justify-center">
                    <CheckCircle2 size={13} className="text-white" />
                  </div>
                )}
              </button>
            ))}
          </div>
          <div className="mt-4 text-xs text-gray-400 font-medium flex items-center gap-1.5 bg-gray-50 px-4 py-3 rounded-[14px]">
            <CheckCircle2 size={13} className="text-[#125d30] shrink-0" />
            Todos os pacotes incluem relatório de desempenho ao final da vigência.
          </div>
          <div className="flex justify-between mt-8">
            <button
              onClick={() => setStep(1)}
              className="border border-gray-200 text-gray-600 rounded-[20px] font-bold px-6 py-3 flex items-center gap-2 hover:bg-gray-50 transition-colors"
            >
              <ChevronLeft size={18} /> Voltar
            </button>
            <button
              disabled={!selectedPackage}
              onClick={() => setStep(3)}
              className="bg-[#125d30] text-white rounded-[20px] font-bold px-6 py-3 flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#0e4a26] transition-colors"
            >
              Próximo <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div>
          <h2 className="text-xl font-black text-gray-900 mb-1">Crie o conteúdo do seu banner</h2>
          <p className="text-gray-500 font-medium text-sm mb-6">Preencha as informações que aparecerão no seu anúncio.</p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                  <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">T</span>
                  Título do anúncio
                  <span className="ml-auto normal-case tracking-normal font-medium text-gray-400">{form.title.length}/60</span>
                </label>
                <input
                  type="text"
                  name="title"
                  value={form.title}
                  maxLength={60}
                  onChange={handleFormChange}
                  placeholder="Ex: Orgânicos frescos toda semana"
                  className="w-full bg-gray-50 rounded-[16px] px-4 py-3 border border-transparent focus:border-green-600/30 outline-none font-bold text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                  <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">S</span>
                  Subtítulo
                  <span className="ml-auto normal-case tracking-normal font-medium text-gray-400">{form.subtitle.length}/120</span>
                </label>
                <input
                  type="text"
                  name="subtitle"
                  value={form.subtitle}
                  maxLength={120}
                  onChange={handleFormChange}
                  placeholder="Ex: Direto do produtor para a sua mesa"
                  className="w-full bg-gray-50 rounded-[16px] px-4 py-3 border border-transparent focus:border-green-600/30 outline-none font-bold text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                  <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">C</span>
                  Texto do botão (CTA)
                </label>
                <input
                  type="text"
                  name="cta"
                  value={form.cta}
                  onChange={handleFormChange}
                  placeholder="Ver Minha Banca"
                  className="w-full bg-gray-50 rounded-[16px] px-4 py-3 border border-transparent focus:border-green-600/30 outline-none font-bold text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                  <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">A</span>
                  Ação ao Clicar
                </label>
                <div className="flex gap-4 mb-2">
                  <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                    <input type="radio" name="linkType" value="loja" checked={form.linkType === 'loja'} onChange={handleFormChange} className="w-4 h-4 text-[#125d30] border-gray-300 focus:ring-[#125d30]" />
                    Ir para minha Loja
                  </label>
                  <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                    <input type="radio" name="linkType" value="url" checked={form.linkType === 'url'} onChange={handleFormChange} className="w-4 h-4 text-[#125d30] border-gray-300 focus:ring-[#125d30]" />
                    Outro Link (URL Livre)
                  </label>
                </div>
              </div>
              
              {form.linkType === 'url' && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                    <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">L</span>
                    URL de destino
                  </label>
                  <input
                    type="text"
                    name="url"
                    value={form.url}
                    onChange={handleFormChange}
                    placeholder="https://..."
                    className="w-full bg-gray-50 rounded-[16px] px-4 py-3 border border-transparent focus:border-green-600/30 outline-none font-bold text-sm"
                  />
                </div>
              )}
              {(platform === 'web' || platform === 'ambos') && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                    <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">W</span>
                    Imagem para Web (Desktop)
                    <span className="ml-auto normal-case tracking-normal font-medium text-[#125d30]">1200×400px</span>
                  </label>
                  <div className="flex items-center gap-4">
                    <label className="flex-1 cursor-pointer bg-gray-50 hover:bg-gray-100 rounded-[16px] px-4 py-3 border border-dashed border-gray-300 text-center transition-colors">
                      <span className="text-sm font-bold text-gray-600">{uploadingWeb ? 'Enviando...' : 'Upload Arquivo (Web)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingWeb}
                        onChange={(e) => handleFileChange(e, 'web')}
                      />
                    </label>
                  </div>
                </div>
              )}
              
              {(platform === 'mobile' || platform === 'ambos') && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black uppercase tracking-widest text-gray-400 ml-1 flex items-center gap-1.5">
                    <span className="w-3 h-3 flex items-center justify-center bg-gray-200 rounded-sm font-black text-[8px] text-gray-600">M</span>
                    Imagem para Mobile (App)
                    <span className="ml-auto normal-case tracking-normal font-medium text-[#125d30]">375×200px</span>
                  </label>
                  <div className="flex items-center gap-4">
                    <label className="flex-1 cursor-pointer bg-gray-50 hover:bg-gray-100 rounded-[16px] px-4 py-3 border border-dashed border-gray-300 text-center transition-colors">
                      <span className="text-sm font-bold text-gray-600">{uploadingMobile ? 'Enviando...' : 'Upload Arquivo (Mobile)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingMobile}
                        onChange={(e) => handleFileChange(e, 'mobile')}
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] font-black uppercase tracking-widest text-gray-400 mb-3">Pré-visualização</p>
              {platform === 'mobile' ? (
                <MobilePreview title={form.title} subtitle={form.subtitle} imageUrl={form.imageUrlMobile} />
              ) : (
                <WebPreview title={form.title} subtitle={form.subtitle} imageUrl={form.imageUrlWeb} />
              )}
              {platform === 'ambos' && (
                <div className="mt-6">
                  <p className="text-[11px] font-black uppercase tracking-widest text-gray-400 mb-3">Preview Mobile</p>
                  <MobilePreview title={form.title} subtitle={form.subtitle} imageUrl={form.imageUrlMobile} />
                </div>
              )}
            </div>
          </div>

          {submitError && (
            <div className="mt-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-[16px] border border-red-100">{submitError}</div>
          )}

          <div className="flex justify-between mt-8">
            <button
              onClick={() => setStep(2)}
              className="border border-gray-200 text-gray-600 rounded-[20px] font-bold px-6 py-3 flex items-center gap-2 hover:bg-gray-50 transition-colors"
            >
              <ChevronLeft size={18} /> Voltar
            </button>
            <button
              disabled={(!form.imageUrlWeb && !form.imageUrlMobile) || (form.linkType === 'url' && !form.url.trim()) || submitting}
              onClick={handleSubmit}
              className="bg-[#125d30] text-white rounded-[20px] font-bold px-6 py-3 flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#0e4a26] transition-colors"
            >
              {submitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              {submitting ? 'Enviando...' : 'Enviar para Aprovação'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
