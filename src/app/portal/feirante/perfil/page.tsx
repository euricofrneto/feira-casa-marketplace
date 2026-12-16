'use client';

import React, { useState, useEffect } from 'react';
import { fetchCep, formatCep } from '@/lib/cep';
import { supabase } from '@/lib/supabase';
import { fetchOwnFeiranteProfileAction, updateOwnFeiranteProfileAction } from '@/actions/feirante_pages';
import { Loader2, User, Store, Image as ImageIcon, Save, CheckCircle2, MapPin, Wallet, Shield, Key } from 'lucide-react';

export default function FeirantePerfil() {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'pessoal' | 'endereco' | 'financeiro' | 'seguranca'>('pessoal');
  
  const [formData, setFormData] = useState({
    // Pessoal & Identidade Visual
    full_name: '',
    cpf_cnpj: '',
    phone: '',
    avatar_url: '',
    banner_url: '',
    // Endereço
    zipcode: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    // Financeiro
    pix_type: 'cpf',
    pix_key: '',
    // Segurança
    email: '',
    current_password: '',
    new_password: '',
    // Contador
    accountant_email: '',
    accountant_phone: '',
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    setLoading(true);
    try {
      const res = await fetchOwnFeiranteProfileAction();
      if (res.success && res.profile) {
        const p: any = res.profile;
        setFormData(prev => ({
          ...prev,
          full_name: p.full_name || p.business_name || localStorage.getItem('user_name') || '',
          cpf_cnpj: p.cpf_cnpj || '',
          phone: p.phone || '',
          avatar_url: p.avatar_url || '',
          banner_url: p.banner_url || '',
          email: p.email || '',
          zipcode: p.zipcode || '',
          street: p.street || '',
          number: p.number || '',
          complement: p.complement || '',
          neighborhood: p.neighborhood || '',
          city: p.city || '',
          state: p.state || '',
          pix_type: p.pix_type || 'cpf',
          pix_key: p.pix_key || '',
          accountant_email: p.accountant_email || '',
          accountant_phone: p.accountant_phone || '',
        }));
      }
    } catch (error) {
      console.error('Erro ao buscar perfil', error);
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = (field: 'avatar_url' | 'banner_url', file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormData(prev => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  async function handleZipcodeChange(raw: string) {
    const formatted = formatCep(raw);
    setFormData(prev => ({ ...prev, zipcode: formatted }));
    const data = await fetchCep(formatted);
    if (data) {
      setFormData(prev => ({
        ...prev,
        street: data.logradouro || prev.street,
        neighborhood: data.bairro || prev.neighborhood,
        city: data.localidade,
        state: data.uf,
      }));
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);

    try {
      if (activeTab === 'seguranca') {
        if (formData.new_password) {
          if (formData.new_password.length < 6) {
            throw new Error('A nova senha deve ter pelo menos 6 caracteres.');
          }
          const { error: passError } = await supabase.auth.updateUser({ password: formData.new_password });
          if (passError) throw new Error(passError.message);
        }
        if (formData.email) {
          const { data: authData } = await supabase.auth.getUser();
          if (formData.email !== authData.user?.email) {
            const { error: emailError } = await supabase.auth.updateUser({ email: formData.email });
            if (emailError) throw new Error(emailError.message);
          }
        }
        setFormData(prev => ({ ...prev, current_password: '', new_password: '' }));
      } else {
        const res = await updateOwnFeiranteProfileAction(formData);
        if (!res.success) throw new Error(res.error);
      }

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error: any) {
      alert(error.message || 'Erro ao salvar perfil');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-80px)]">
        <Loader2 className="animate-spin text-[#125d30]" size={40} />
      </div>
    );
  }

  const tabs = [
    { id: 'pessoal', label: 'Pessoal', icon: User },
    { id: 'endereco', label: 'Endereço de Cobrança', icon: MapPin },
    { id: 'financeiro', label: 'Financeiro (PIX)', icon: Wallet },
    { id: 'seguranca', label: 'Senha e Acesso', icon: Shield },
  ];

  return (
    <div className="p-4 sm:p-10 font-['Be_Vietnam_Pro'] max-w-6xl mx-auto">
      <div className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl font-black text-[#1b1c19] font-['Plus_Jakarta_Sans'] tracking-tight">
          Configurações da Conta
        </h1>
        <p className="text-[#707a6f] mt-1 font-medium text-sm sm:text-base">
          Gerencie os dados da sua banca, endereço, pagamentos e segurança.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Menu Lateral de Abas */}
        <div className="w-full lg:w-72 shrink-0">
          <div className="bg-white rounded-3xl shadow-sm border border-[#efeee9] p-3 sm:p-4 flex flex-col gap-2">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`w-full flex items-center gap-3 px-4 py-3.5 sm:py-4 rounded-2xl font-bold text-sm transition-all ${
                  activeTab === tab.id 
                    ? 'bg-[#125d30] text-white shadow-md' 
                    : 'text-[#707a6f] hover:bg-[#fbfaf5] hover:text-[#1b1c19]'
                }`}
              >
                <tab.icon size={20} className={activeTab === tab.id ? 'text-white' : 'text-[#707a6f]'} />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Área de Formulário */}
        <div className="flex-1 bg-white rounded-3xl shadow-sm border border-[#efeee9] overflow-hidden">
          
          {/* Aba: Pessoal */}
          {activeTab === 'pessoal' && (
            <form onSubmit={handleSubmit} className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-6">
                <h2 className="text-xl font-black text-[#1b1c19] flex items-center gap-2">
                  <User className="text-[#125d30]" size={24} />
                  Dados do Feirante
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Nome Completo</label>
                    <input type="text" name="full_name" value={formData.full_name} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="Seu nome completo" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">CPF ou CNPJ</label>
                    <input type="text" name="cpf_cnpj" value={formData.cpf_cnpj} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="000.000.000-00" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Telefone / WhatsApp</label>
                    <input type="text" name="phone" value={formData.phone} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="(11) 99999-9999" />
                  </div>
                </div>

                {/* Identidade Visual da Banca (Logo Redonda + Banner Grande) */}
                <div className="pt-6 border-t border-[#efeee9] space-y-6">
                  <h3 className="text-lg font-black text-[#1b1c19] flex items-center gap-2">
                    <ImageIcon className="text-[#125d30]" size={22} />
                    Identidade Visual da Banca
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Logo Redonda */}
                    <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9] space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-black uppercase tracking-widest text-[#1b1c19]">Logo Redonda (Avatar)</p>
                          <p className="text-[11px] text-[#707a6f] font-medium">Tamanho recomendado: 400 × 400 px (1:1)</p>
                        </div>
                        {formData.avatar_url && (
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, avatar_url: '' }))}
                            className="text-xs font-bold text-red-600 hover:text-red-700 underline"
                          >
                            Remover imagem
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 rounded-full bg-white border border-[#efeee9] overflow-hidden flex items-center justify-center shrink-0">
                          {formData.avatar_url ? (
                            <img src={formData.avatar_url} alt="Logo" className="w-full h-full object-cover" />
                          ) : (
                            <Store size={28} className="text-gray-300" />
                          )}
                        </div>
                        <div className="flex-1 space-y-2">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageUpload('avatar_url', e.target.files?.[0])}
                            className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#125d30]/10 file:text-[#125d30] hover:file:bg-[#125d30]/20"
                          />
                          <input
                            type="url"
                            name="avatar_url"
                            value={formData.avatar_url}
                            onChange={handleChange}
                            placeholder="Ou cole a URL da imagem..."
                            className="w-full bg-white rounded-xl px-3 py-2 border border-[#efeee9] outline-none font-medium text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Banner da Banca */}
                    <div className="bg-[#fbfaf5] rounded-2xl p-5 border border-[#efeee9] space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-black uppercase tracking-widest text-[#1b1c19]">Banner de Capa da Banca</p>
                          <p className="text-[11px] text-[#707a6f] font-medium">Tamanho recomendado: 1200 × 400 px (3:1)</p>
                        </div>
                        {formData.banner_url && (
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, banner_url: '' }))}
                            className="text-xs font-bold text-red-600 hover:text-red-700 underline"
                          >
                            Remover imagem
                          </button>
                        )}
                      </div>
                      <div className="w-full h-24 rounded-xl bg-white border border-[#efeee9] overflow-hidden flex items-center justify-center">
                        {formData.banner_url ? (
                          <img src={formData.banner_url} alt="Banner" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs text-gray-400 font-medium">Sem banner cadastrado</span>
                        )}
                      </div>
                      <div className="space-y-2">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload('banner_url', e.target.files?.[0])}
                          className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#125d30]/10 file:text-[#125d30] hover:file:bg-[#125d30]/20"
                        />
                        <input
                          type="url"
                          name="banner_url"
                          value={formData.banner_url}
                          onChange={handleChange}
                          placeholder="Ou cole a URL do banner..."
                          className="w-full bg-white rounded-xl px-3 py-2 border border-[#efeee9] outline-none font-medium text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <FormFooter success={success} saving={saving} />
            </form>
          )}

          {/* Aba: Endereço */}
          {activeTab === 'endereco' && (
            <form onSubmit={handleSubmit} className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-6">
                <h2 className="text-xl font-black text-[#1b1c19] flex items-center gap-2">
                  <MapPin className="text-[#125d30]" size={24} />
                  Endereço de Cobrança
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-2 md:col-span-1">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">CEP</label>
                    <input type="text" name="zipcode" value={formData.zipcode} onChange={e => handleZipcodeChange(e.target.value)} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="00000-000" maxLength={9} />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Rua / Avenida</label>
                    <input type="text" name="street" value={formData.street} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="Ex: Rua das Flores" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Número</label>
                    <input type="text" name="number" value={formData.number} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="Ex: 123" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Complemento</label>
                    <input type="text" name="complement" value={formData.complement} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="Ex: Casa 2, Apto 40" />
                  </div>
                  <div className="space-y-2 md:col-span-1">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Bairro</label>
                    <input type="text" name="neighborhood" value={formData.neighborhood} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" />
                  </div>
                  <div className="space-y-2 md:col-span-1">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Cidade</label>
                    <input type="text" name="city" value={formData.city} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" />
                  </div>
                  <div className="space-y-2 md:col-span-1">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Estado (UF)</label>
                    <input type="text" name="state" value={formData.state} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="SP" />
                  </div>
                </div>
              </div>
              <FormFooter success={success} saving={saving} />
            </form>
          )}

          {/* Aba: Financeiro */}
          {activeTab === 'financeiro' && (
            <form onSubmit={handleSubmit} className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-6">
                <h2 className="text-xl font-black text-[#1b1c19] flex items-center gap-2">
                  <Wallet className="text-[#125d30]" size={24} />
                  Dados de Recebimento (PIX)
                </h2>
                <p className="text-sm font-medium text-[#707a6f]">Essa chave será usada para repassar as suas vendas feitas no cartão e pix pelo aplicativo.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Tipo de Chave PIX</label>
                    <select name="pix_type" value={formData.pix_type} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm appearance-none">
                      <option value="cpf">CPF / CNPJ</option>
                      <option value="email">E-mail</option>
                      <option value="celular">Celular</option>
                      <option value="aleatoria">Chave Aleatória</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Sua Chave PIX</label>
                    <input type="text" name="pix_key" value={formData.pix_key} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="Digite sua chave..." />
                  </div>
                </div>

                <hr className="border-[#efeee9] my-6" />

                <div className="space-y-6">
                  <div>
                    <h3 className="text-lg font-black text-[#1b1c19] flex items-center gap-2">
                      Contato do Contador
                    </h3>
                    <p className="text-sm font-medium text-[#707a6f] mt-1">Estes dados serão usados para enviar os relatórios de ganhos (exportados em CSV) automaticamente para o seu contador.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">E-mail do Contador</label>
                      <input type="email" name="accountant_email" value={formData.accountant_email} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="contador@escritorio.com" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">WhatsApp do Contador</label>
                      <input type="text" name="accountant_phone" value={formData.accountant_phone} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="(11) 99999-9999" />
                    </div>
                  </div>
                </div>

              </div>
              <FormFooter success={success} saving={saving} />
            </form>
          )}

          {/* Aba: Segurança */}
          {activeTab === 'seguranca' && (
            <form onSubmit={handleSubmit} className="p-5 sm:p-8 md:p-10 space-y-6 sm:space-y-8">
              <div className="space-y-6">
                <h2 className="text-xl font-black text-[#1b1c19] flex items-center gap-2">
                  <Shield className="text-[#125d30]" size={24} />
                  Acesso e Senha
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">E-mail de Login</label>
                    <input type="email" name="email" value={formData.email} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="seu@email.com" />
                  </div>
                  
                  <hr className="border-[#efeee9] my-2 md:col-span-2" />

                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Senha Atual</label>
                    <input type="password" name="current_password" value={formData.current_password} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="********" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Nova Senha</label>
                    <input type="password" name="new_password" value={formData.new_password} onChange={handleChange} className="w-full bg-[#fbfaf5] rounded-[16px] px-5 py-4 border border-[#efeee9] outline-none font-bold text-sm" placeholder="********" />
                  </div>
                </div>
              </div>
              <FormFooter success={success} saving={saving} />
            </form>
          )}

        </div>
      </div>
    </div>
  );
}

// Componente utilitário para o botão de salvar repetido nas abas
function FormFooter({ success, saving }: { success: boolean, saving: boolean }) {
  return (
    <div className="pt-6 border-t border-[#efeee9] flex items-center justify-between">
      {success ? (
        <div className="flex items-center gap-2 text-green-600 font-bold bg-green-50 px-4 py-2 rounded-xl">
          <CheckCircle2 size={20} />
          Salvo com sucesso!
        </div>
      ) : (
        <div /> 
      )}
      <button
        type="submit"
        disabled={saving}
        className="bg-[#125d30] hover:bg-[#0e4a26] text-white px-8 py-4 rounded-2xl font-black text-sm flex items-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed shadow-lg shadow-green-900/10"
      >
        {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
        {saving ? 'Salvando...' : 'Salvar Alterações'}
      </button>
    </div>
  );
}
