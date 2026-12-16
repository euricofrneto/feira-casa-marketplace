"use client";

import React, { useRef, useState } from 'react';
import { Store, ShoppingBag, MapPin, TrendingUp, ChevronRight, X, Check, Loader2, AlertTriangle, Search, Camera } from 'lucide-react';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { uploadImageAction } from '@/actions/upload';
import { createFeiranteAction } from '@/actions/feirante';

type ModalType = 'atacadista' | 'varejista' | null;
type Step = 1 | 2;
type FairTab = 'lista' | 'cep';

interface CreateFeiranteModalProps {
  type: ModalType;
  allFairs: any[];
  onClose: () => void;
  onSuccess: (data: any) => void;
}

function StepBar({ labels }: { labels: string[] }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {labels.map((l, i) => (
        <div key={i} className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-green-600 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function CreateFeiranteModal({ type, allFairs, onClose, onSuccess }: CreateFeiranteModalProps) {
  const [step, setStep] = useState<Step>(1);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [credentials, setCredentials] = useState<{ email: string; tempPassword: string; feirante: any; warning?: string } | null>(null);

  // States
  const [atacadista, setAtacadista] = useState({ name: '', fantasyName: '', cnpj: '', email: '', phone: '', category: 'Frutas & Legumes', creditLimit: '', minOrder: '', billingTerms: 'À vista', image: '', fairIds: [] as string[] });
  const [varejista, setVarejista] = useState({ name: '', cpfCnpj: '', phone: '', email: '', category: 'Folhas & Temperos', image: '', bannerImage: '', fairIds: [] as string[] });

  // Pasta estável para os uploads desta sessão de cadastro (o feirante ainda não tem id no banco)
  const [uploadFolder] = useState(() => `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Fair linking states
  const [fairTab, setFairTab] = useState<FairTab>('lista');
  const [cepSearch, setCepSearch] = useState('');
  const [cepCity, setCepCity] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [fairSearch, setFairSearch] = useState('');

  if (!type) return null;

  async function lookupCep(cep: string) {
    const cleanCep = cep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      setLoadingCep(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        const data = await res.json();
        if (data.localidade) {
          setCepCity(data.localidade);
        } else {
          setCepCity('');
        }
      } catch (err) {
        setCepCity('');
      } finally {
        setLoadingCep(false);
      }
    } else {
      setCepCity('');
    }
  }

  async function uploadVarejistaImage(file: File, kind: 'avatar' | 'banner') {
    const setLoading = kind === 'avatar' ? setUploadingAvatar : setUploadingBanner;
    const field = kind === 'avatar' ? 'image' : 'bannerImage';
    const localUrl = URL.createObjectURL(file);
    setVarejista((v) => ({ ...v, [field]: localUrl }));
    setLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const ext = file.name.split('.').pop() ?? 'jpg';
      const fileName = `${kind}-${Date.now()}.${ext}`;
      const res = await uploadImageAction({ base64, fileName, folder: `vendor-assets/${uploadFolder}` });
      if (res.success && res.url) {
        setVarejista((v) => ({ ...v, [field]: res.url as string }));
      } else {
        throw new Error(res.error || 'Upload falhou');
      }
    } catch (e: any) {
      console.error('Upload falhou:', e);
      alert('Erro ao fazer upload da imagem: ' + (e.message || 'Erro desconhecido'));
      setVarejista((v) => ({ ...v, [field]: '' }));
    } finally {
      setLoading(false);
    }
  }

  async function submitAtacadista() {
    setSaving(true);
    setSaveError('');
    const fair = allFairs.find((f) => atacadista.fairIds[0] === f.id);
    const res = await createFeiranteAction({
      userType: 'atacadista',
      email: atacadista.email,
      fullName: atacadista.name,
      businessName: atacadista.fantasyName || atacadista.name,
      phone: atacadista.phone,
      cpfCnpj: atacadista.cnpj,
      specialty: atacadista.category,
      avatarUrl: atacadista.image,
      fairIds: atacadista.fairIds,
    });
    setSaving(false);
    if (!res.success) {
      setSaveError(res.error || 'Erro ao cadastrar feirante.');
      return;
    }
    const newFeirante = {
      id: res.id,
      name: atacadista.fantasyName || atacadista.name,
      type: 'Atacadista',
      category: atacadista.category,
      rating: 5.0,
      sales: '0',
      status: 'Pendente',
      location: fair ? `${fair.city}, ${fair.state}` : '—',
      image: atacadista.image || `https://i.pravatar.cc/150?u=${res.id}`,
      financial_status: 'adimplente',
      is_hidden: false,
      risk_level: 'low',
    };
    setCredentials({ email: res.email!, tempPassword: res.tempPassword!, feirante: newFeirante, warning: res.warning });
  }

  async function submitVarejista() {
    setSaving(true);
    setSaveError('');
    const fair = allFairs.find((f) => varejista.fairIds[0] === f.id);
    const res = await createFeiranteAction({
      userType: 'vendor',
      email: varejista.email,
      fullName: varejista.name,
      businessName: varejista.name,
      phone: varejista.phone,
      cpfCnpj: varejista.cpfCnpj,
      specialty: varejista.category,
      avatarUrl: varejista.image,
      bannerUrl: varejista.bannerImage,
      fairIds: varejista.fairIds,
    });
    setSaving(false);
    if (!res.success) {
      setSaveError(res.error || 'Erro ao cadastrar feirante.');
      return;
    }
    const newFeirante = {
      id: res.id,
      name: varejista.name,
      type: 'Varejista',
      category: varejista.category,
      rating: 5.0,
      sales: '0',
      status: 'Pendente',
      location: fair ? `${fair.city}, ${fair.state}` : '—',
      image: varejista.image || `https://i.pravatar.cc/150?u=${res.id}`,
      banner_url: varejista.bannerImage || null,
      financial_status: 'adimplente',
      is_hidden: false,
      risk_level: 'low',
    };
    setCredentials({ email: res.email!, tempPassword: res.tempPassword!, feirante: newFeirante, warning: res.warning });
  }

  function FairLinkingStep({ selectedIds, onChange }: { selectedIds: string[]; onChange: (ids: string[]) => void }) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <MapPin size={16} className="text-green-700" />
          <h3 className="text-sm font-black text-gray-800 uppercase tracking-widest">Vincular à Unidade (Feira)</h3>
        </div>

        <div className="flex gap-0 border-b border-gray-200">
          {(['lista', 'cep'] as FairTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setFairTab(t); setCepCity(''); setCepSearch(''); }}
              className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 -mb-px ${fairTab === t ? 'border-green-700 text-green-700' : 'border-transparent text-gray-400 hover:text-gray-700'}`}
            >
              {t === 'lista' ? 'Selecionar da Lista' : 'Vincular por CEP'}
            </button>
          ))}
        </div>

        {fairTab === 'cep' && (
          <div className="space-y-3">
            <label className={MODAL_LABEL}>CEP do Feirante</label>
            <div className="relative max-w-xs">
              <input
                type="text"
                value={cepSearch}
                onChange={(e) => { setCepSearch(e.target.value); lookupCep(e.target.value); }}
                placeholder="00000-000"
                maxLength={9}
                className={`${MODAL_INPUT} pr-10`}
              />
              {loadingCep && <Loader2 size={14} className="animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />}
            </div>
            {cepCity && (
              <p className="text-xs font-bold text-green-700 flex items-center gap-1">
                <Check size={12} /> Mostrando feiras em <span className="underline">{cepCity}</span>
              </p>
            )}
            {cepSearch.replace(/\D/g, '').length === 8 && !cepCity && !loadingCep && (
              <p className="text-xs font-bold text-gray-400 flex items-center gap-1">
                <AlertTriangle size={12} /> CEP não encontrado — mostrando todas as feiras
              </p>
            )}
          </div>
        )}

        <div className="relative">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={fairSearch}
            onChange={(e) => setFairSearch(e.target.value)}
            placeholder="Filtrar por nome ou cidade..."
            className={`${MODAL_INPUT} pl-11`}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-2 pb-4">
          {allFairs
            .filter(f => {
              const matchSearch = f.name.toLowerCase().includes(fairSearch.toLowerCase()) || (f.city || '').toLowerCase().includes(fairSearch.toLowerCase());
              if (fairTab === 'cep' && cepCity) {
                return matchSearch && (f.city || '').toLowerCase() === cepCity.toLowerCase();
              }
              return matchSearch;
            })
            .map(f => {
              const isSelected = selectedIds.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChange(isSelected ? selectedIds.filter(id => id !== f.id) : [...selectedIds, f.id])}
                  className={`text-left p-4 rounded-2xl border-2 transition-all flex flex-col gap-1 ${isSelected ? 'border-green-600 bg-green-50' : 'border-gray-100 hover:border-gray-300'}`}
                >
                  <div className="flex justify-between items-start">
                    <p className="font-bold text-gray-900 text-sm leading-tight">{f.name}</p>
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${isSelected ? 'bg-green-600 border-green-600 text-white' : 'border-gray-300 text-transparent'}`}>
                      <Check size={12} />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500">{f.city}, {f.state}</p>
                  <p className="text-[10px] text-gray-400 uppercase tracking-widest font-black mt-2">{f.operating_days?.length || 0} dias operacionais</p>
                </button>
              );
            })}
          {allFairs.length === 0 && <p className="text-sm text-gray-400 col-span-full">Nenhuma feira cadastrada.</p>}
        </div>
      </div>
    );
  }

  if (credentials) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
        <div className="bg-white w-full max-w-md rounded-[32px] shadow-2xl p-8 relative z-10 text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto text-green-600"><Check size={28} /></div>
          <div>
            <h2 className="text-xl font-black text-gray-900">Feirante cadastrado!</h2>
            <p className="text-sm text-gray-500 font-medium mt-1">Repasse o acesso abaixo para <span className="font-bold text-gray-700">{credentials.email}</span> fazer o primeiro login em /cadastro/feirante.</p>
          </div>
          <div className="bg-gray-50 border border-gray-100 rounded-2xl p-5 text-left space-y-4">
            <div>
              <p className={MODAL_LABEL}>E-mail</p>
              <p className="font-bold text-gray-900 text-sm">{credentials.email}</p>
            </div>
            <div>
              <p className={MODAL_LABEL}>Senha Temporária</p>
              <div className="flex items-center gap-2">
                <p className="font-mono font-black text-gray-900 text-sm flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2">{credentials.tempPassword}</p>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(credentials.tempPassword)}
                  className="text-xs font-black text-green-700 hover:underline shrink-0"
                >
                  Copiar
                </button>
              </div>
            </div>
          </div>
          {credentials.warning && (
            <div className="p-4 bg-orange-50 text-orange-700 text-sm font-bold rounded-2xl border border-orange-100 text-left flex items-start gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {credentials.warning}
            </div>
          )}
          <button
            type="button"
            onClick={() => { const f = credentials.feirante; setCredentials(null); onSuccess(f); }}
            className={`${MODAL_BTN_PRIMARY} w-full`}
          >
            Concluir
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {type === 'atacadista' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={onClose} />
          <div className="bg-white w-full h-full sm:h-[90vh] md:w-[90vw] max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 border border-gray-100 animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-300 flex flex-col">
            <div className="p-6 md:p-8 pb-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-none sm:rounded-t-[40px]">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-orange-100 text-orange-600 rounded-2xl"><Store size={24} /></div>
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-gray-900">Cadastrar Feirante Atacadista</h2>
                  <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mt-0.5">Perfil Especializado B2B</p>
                </div>
              </div>
              <button onClick={onClose} className="p-3 bg-white rounded-2xl text-gray-400 hover:text-gray-900 hover:rotate-90 transition-all border border-gray-100 shadow-sm"><X size={20} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
              <StepBar labels={['Dados da Empresa', 'Vincular Feiras']} />

              {step === 1 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-12">
                  <div className="space-y-5">
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><Store size={14} /> Informações da Empresa</h3>
                    <div><label className={MODAL_LABEL}>Nome do Empreendimento / Razão Social</label><input required type="text" placeholder="Ex: Sítio Sol Nascente Ltda" value={atacadista.name} onChange={(e) => setAtacadista({ ...atacadista, name: e.target.value })} className={MODAL_INPUT} /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><label className={MODAL_LABEL}>Nome Fantasia</label><input type="text" placeholder="Ex: Sítio Sol" value={atacadista.fantasyName} onChange={(e) => setAtacadista({ ...atacadista, fantasyName: e.target.value })} className={MODAL_INPUT} /></div>
                      <div><label className={MODAL_LABEL}>CNPJ</label><input type="text" placeholder="00.000.000/0001-00" value={atacadista.cnpj} onChange={(e) => setAtacadista({ ...atacadista, cnpj: e.target.value })} className={MODAL_INPUT} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><label className={MODAL_LABEL}>E-mail Comercial</label><input required type="email" placeholder="contato@sitio.com.br" value={atacadista.email} onChange={(e) => setAtacadista({ ...atacadista, email: e.target.value })} className={MODAL_INPUT} /></div>
                      <div><label className={MODAL_LABEL}>Telefone / WhatsApp</label><input type="text" placeholder="(11) 99999-9999" value={atacadista.phone} onChange={(e) => setAtacadista({ ...atacadista, phone: e.target.value })} className={MODAL_INPUT} /></div>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Categoria Master</label>
                      <div className="relative">
                        <select value={atacadista.category} onChange={(e) => setAtacadista({ ...atacadista, category: e.target.value })} className={MODAL_SELECT}>
                          {['Frutas & Legumes', 'Ovos & Aves', 'Folhas & Temperos', 'Grãos & Cereais', 'Empório B2B'].map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-5">
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><TrendingUp size={14} /> Operação e Faturamento B2B</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div><label className={MODAL_LABEL}>Limite de Crédito (R$)</label><input type="number" placeholder="Ex: 5000" value={atacadista.creditLimit} onChange={(e) => setAtacadista({ ...atacadista, creditLimit: e.target.value })} className={MODAL_INPUT} /></div>
                      <div><label className={MODAL_LABEL}>Pedido Mínimo (R$)</label><input type="number" placeholder="Ex: 350" value={atacadista.minOrder} onChange={(e) => setAtacadista({ ...atacadista, minOrder: e.target.value })} className={MODAL_INPUT} /></div>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Prazo de Faturamento Padrão</label>
                      <div className="relative">
                        <select value={atacadista.billingTerms} onChange={(e) => setAtacadista({ ...atacadista, billingTerms: e.target.value })} className={MODAL_SELECT}>
                          {['À vista', 'Faturamento 7 dias', 'Faturamento 15 dias', 'Faturamento 30 dias', 'Faturamento Quinzenal (15/30)'].map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                      </div>
                    </div>
                    <div><label className={MODAL_LABEL}>Foto do Empreendimento (URL)</label><input type="url" placeholder="https://..." value={atacadista.image} onChange={(e) => setAtacadista({ ...atacadista, image: e.target.value })} className={MODAL_INPUT} /></div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <FairLinkingStep selectedIds={atacadista.fairIds} onChange={(ids) => setAtacadista({ ...atacadista, fairIds: ids })} />
              )}

              {saveError && (
                <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100 flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" /> {saveError}
                </div>
              )}

              <div className="flex justify-between pt-6 border-t border-gray-100">
                {step === 1 ? (
                  <button type="button" onClick={onClose} className={MODAL_BTN_SECONDARY}>Cancelar</button>
                ) : (
                  <button type="button" onClick={() => setStep(1)} className="px-8 py-4 text-gray-500 font-bold hover:text-gray-800 transition-all">← Voltar</button>
                )}
                {step === 1 ? (
                  <button type="button" onClick={() => { if (!atacadista.name || !atacadista.email) { return; } setStep(2); }} disabled={!atacadista.name || !atacadista.email} className={MODAL_BTN_PRIMARY}>
                    Avançar — Vincular Feiras <ChevronRight size={18} />
                  </button>
                ) : (
                  <button type="button" onClick={submitAtacadista} disabled={saving || atacadista.fairIds.length === 0} className={MODAL_BTN_PRIMARY}>
                    {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                    {saving ? 'Cadastrando...' : `Cadastrar Feirante B2B (${atacadista.fairIds.length} feira${atacadista.fairIds.length !== 1 ? 's' : ''})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {type === 'varejista' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={onClose} />
          <div className="bg-white w-full h-full sm:h-[90vh] md:w-[90vw] max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 border border-gray-100 animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-300 flex flex-col">
            <div className="p-6 md:p-8 pb-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-none sm:rounded-t-[40px]">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-green-100 text-green-700 rounded-2xl"><ShoppingBag size={24} /></div>
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-gray-900">Cadastrar Feirante Varejista</h2>
                  <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mt-0.5">Perfil Local / Venda Direta (B2C)</p>
                </div>
              </div>
              <button onClick={onClose} className="p-3 bg-white rounded-2xl text-gray-400 hover:text-gray-900 hover:rotate-90 transition-all border border-gray-100 shadow-sm"><X size={20} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
              <StepBar labels={['Identificação', 'Vincular Feiras']} />

              {step === 1 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-12">
                  <div className="space-y-5">
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><ShoppingBag size={14} /> Identificação do Feirante</h3>
                    <div><label className={MODAL_LABEL}>Nome do Feirante / Nome da Barraca</label><input required type="text" placeholder="Ex: Horta da Dona Maria" value={varejista.name} onChange={(e) => setVarejista({ ...varejista, name: e.target.value })} className={MODAL_INPUT} /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><label className={MODAL_LABEL}>CPF ou CNPJ</label><input type="text" placeholder="000.000.000-00" value={varejista.cpfCnpj} onChange={(e) => setVarejista({ ...varejista, cpfCnpj: e.target.value })} className={MODAL_INPUT} /></div>
                      <div><label className={MODAL_LABEL}>Telefone / WhatsApp</label><input type="text" placeholder="(11) 98888-8888" value={varejista.phone} onChange={(e) => setVarejista({ ...varejista, phone: e.target.value })} className={MODAL_INPUT} /></div>
                    </div>
                    <div><label className={MODAL_LABEL}>E-mail</label><input required type="email" placeholder="user2@example.com" value={varejista.email} onChange={(e) => setVarejista({ ...varejista, email: e.target.value })} className={MODAL_INPUT} /></div>
                    <div>
                      <label className={MODAL_LABEL}>Categoria de Atuação</label>
                      <div className="relative">
                        <select value={varejista.category} onChange={(e) => setVarejista({ ...varejista, category: e.target.value })} className={MODAL_SELECT}>
                          {['Folhas & Temperos', 'Frutas & Legumes', 'Empório', 'Queijos & Laticínios', 'Doces & Geleias'].map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-5">
                    <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><Camera size={14} /> Fotos da Barraca</h3>

                    <div>
                      <label className={MODAL_LABEL}>Banner</label>
                      <div
                        className="relative h-32 rounded-3xl border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden cursor-pointer group"
                        onClick={() => bannerInputRef.current?.click()}
                      >
                        {varejista.bannerImage ? (
                          <img src={varejista.bannerImage} className="w-full h-full object-cover" alt="Banner da barraca" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <p className="text-xs font-bold text-gray-400">Clique para adicionar um banner</p>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                          <div className="bg-white/90 rounded-2xl px-4 py-2 flex items-center gap-2 text-xs font-black text-gray-800">
                            {uploadingBanner ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                            {uploadingBanner ? 'Enviando...' : 'Alterar Banner'}
                          </div>
                        </div>
                        <input
                          ref={bannerInputRef} type="file" accept="image/*" className="hidden"
                          onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadVarejistaImage(file, 'banner'); e.target.value = ''; }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div
                        className="relative w-20 h-20 rounded-full border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden cursor-pointer group shrink-0"
                        onClick={() => avatarInputRef.current?.click()}
                      >
                        <img
                          src={varejista.image || `https://ui-avatars.com/api/?name=${encodeURIComponent(varejista.name || 'F')}&background=random`}
                          className="w-full h-full object-cover" alt="Foto de perfil da barraca"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                          {uploadingAvatar ? <Loader2 size={14} className="animate-spin text-white" /> : <Camera size={14} className="text-white" />}
                        </div>
                        <input
                          ref={avatarInputRef} type="file" accept="image/*" className="hidden"
                          onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadVarejistaImage(file, 'avatar'); e.target.value = ''; }}
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-black text-gray-900 uppercase tracking-widest">Foto de Perfil</p>
                        <p className="text-[11px] text-gray-400 font-bold">Clique no círculo para enviar uma foto (opcional, gera avatar automático)</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <FairLinkingStep selectedIds={varejista.fairIds} onChange={(ids) => setVarejista({ ...varejista, fairIds: ids })} />
              )}

              {saveError && (
                <div className="p-4 bg-red-50 text-red-600 text-sm font-bold rounded-2xl border border-red-100 flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" /> {saveError}
                </div>
              )}

              <div className="flex justify-between pt-6 border-t border-gray-100">
                {step === 1 ? (
                  <button type="button" onClick={onClose} className={MODAL_BTN_SECONDARY}>Cancelar</button>
                ) : (
                  <button type="button" onClick={() => setStep(1)} className="px-8 py-4 text-gray-500 font-bold hover:text-gray-800 transition-all">← Voltar</button>
                )}
                {step === 1 ? (
                  <button type="button" onClick={() => { if (!varejista.name || !varejista.email) { return; } setStep(2); }} disabled={!varejista.name || !varejista.email} className={MODAL_BTN_PRIMARY}>
                    Avançar — Vincular Feiras <ChevronRight size={18} />
                  </button>
                ) : (
                  <button type="button" onClick={submitVarejista} disabled={saving || varejista.fairIds.length === 0} className={MODAL_BTN_PRIMARY}>
                    {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
                    {saving ? 'Cadastrando...' : `Cadastrar Feirante Varejo (${varejista.fairIds.length} feira${varejista.fairIds.length !== 1 ? 's' : ''})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
