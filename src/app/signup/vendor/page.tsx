'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  ShieldCheck,
  Store,
  User as UserIcon,
  ArrowRight,
  ArrowLeft,
  CheckCircle2
} from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import { syncUserProfileAction, upsertDataAction } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

export default function VendorSignupPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [formData, setFormData] = useState({
    businessName: '',
    category: '',
    cnpj: '',
    fullName: '',
    email: '',
    phone: '',
    password: ''
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) setStep(step + 1);
    else handleSubmit();
  };

  const handleSubmit = async () => {
    if (!acceptedTerms) {
      setError('Você deve aceitar os Termos de Uso e a Política de Privacidade.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.fullName,
            phone: formData.phone,
            user_type: 'vendor'
          }
        }
      });

      if (authError) throw authError;

      // Sincroniza o perfil usando a nova rotina de Upsert
      if (authData.user) {
        await syncUserProfileAction({
          id: authData.user.id,
          email: formData.email,
          full_name: formData.fullName,
          phone: formData.phone,
          user_type: 'vendor'
        });
      }

      if (authData.user) {
        const result = await upsertDataAction('producers', {
          user_id: authData.user.id,
          name: formData.businessName,
          category: formData.category,
          cnpj: formData.cnpj,
          status: 'pending'
        }, 'user_id');

        if (!result.success) throw new Error(result.error);
        await recordSignupAgreement(authData.user.id, 'vendor', { businessName: formData.businessName });
        router.push('/login?signup=success');
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao processar seu cadastro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      {/* Header */}
      <header className="w-full px-10 py-8 flex justify-between items-center bg-transparent">
        <Link href="/">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>
        <div className="bg-[#f0f0e8] p-2 rounded-full cursor-pointer hover:bg-[#e0e0d8] transition-colors">
          <HelpCircle size={22} className="text-[#707a6f]" />
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-grow flex items-center justify-center px-6 pb-12">
        <div 
          style={{ display: 'flex', flexDirection: 'row', minHeight: '750px' }}
          className="w-full max-w-[1200px] bg-white rounded-[32px] overflow-hidden shadow-2xl border border-[#bfc9bd]/20"
        >
          
          {/* LEFT SIDE: BRANDING */}
          <div className="hidden md:block" style={{ flex: '0 0 40%', position: 'relative', overflow: 'hidden' }}>
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent z-10" />
            <div className="absolute inset-0 bg-[#0e6b17]/40 z-10" />
            
            <img 
              src="https://images.unsplash.com/photo-1488459716781-31db52582fe9?q=80&w=1000&auto=format&fit=crop" 
              alt="Feira Livre" 
              className="absolute inset-0 w-full h-full object-cover"
            />
            
            <div style={{ position: 'absolute', top: '50px', left: '50px', right: '50px', zIndex: 20 }}>
              <h1 
                style={{ color: 'white', textShadow: '0 4px 12px rgba(0,0,0,0.5)', margin: 0 }}
                className="text-[40px] font-black leading-[1.1] mb-6 font-['Plus_Jakarta_Sans']"
              >
                Traga sua <br /> Banca.
              </h1>
              <p 
                style={{ color: 'white', margin: 0 }}
                className="text-base leading-relaxed max-w-[340px] font-medium"
              >
                Venda seus produtos direto do campo para milhares de clientes. Gestão simples e eficiente.
              </p>
            </div>
            
            <div className="absolute bottom-16 left-12 right-12 z-20">
              <div className="flex items-center gap-4">
                <div className="flex -space-x-3">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="w-10 h-10 rounded-full border-2 border-white bg-[#fbfaf5] overflow-hidden flex items-center justify-center">
                      <UserIcon size={20} className="text-[#0e6b17]" />
                    </div>
                  ))}
                </div>
                <span style={{ color: 'white' }} className="text-sm font-bold">+500 feirantes ativos</span>
              </div>
            </div>
          </div>

          {/* RIGHT SIDE: FORM */}
          <div style={{ flex: '1' }} className="p-12 md:p-20 flex flex-col justify-center bg-white">
            <div className="max-w-[500px] mx-auto w-full">
              
              {/* Stepper */}
              <div style={{ marginBottom: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ 
                    width: '32px', height: '32px', 
                    borderRadius: '50%', 
                    backgroundColor: step >= 1 ? '#0e6b17' : '#f0f0e8',
                    color: step >= 1 ? 'white' : '#707a6f',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 'bold', fontSize: '14px'
                  }}>1</div>
                  <span style={{ fontSize: '12px', fontWeight: 'bold', color: step >= 1 ? '#0e6b17' : '#707a6f' }}>Banca</span>
                </div>
                <div style={{ width: '40px', height: '2px', backgroundColor: '#f0f0e8' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ 
                    width: '32px', height: '32px', 
                    borderRadius: '50%', 
                    backgroundColor: step >= 2 ? '#0e6b17' : '#f0f0e8',
                    color: step >= 2 ? 'white' : '#707a6f',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 'bold', fontSize: '14px'
                  }}>2</div>
                  <span style={{ fontSize: '12px', fontWeight: 'bold', color: step >= 2 ? '#0e6b17' : '#707a6f' }}>Pessoal</span>
                </div>
              </div>

              <h2 className="text-[36px] font-extrabold text-[#0e6b17] mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">
                {step === 1 ? 'Sua Banca' : 'Seus Dados'}
              </h2>
              <p className="text-[#707a6f] text-base mb-12 font-medium">
                {step === 1 ? 'Conte-nos sobre o seu negócio na feira.' : 'Agora, precisamos de algumas informações para sua conta.'}
              </p>

              {error && <div className="mb-8 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100">{error}</div>}

              <form onSubmit={handleNext} style={{ display: 'flex', flexDirection: 'column' }}>
                {step === 1 ? (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Nome da Banca</label>
                      <input 
                        type="text" 
                        name="businessName"
                        value={formData.businessName}
                        onChange={handleChange}
                        placeholder="Ex: Barraca do Zé das Frutas" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>

                    <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Categoria</label>
                      <select 
                        name="category"
                        value={formData.category}
                        onChange={handleChange}
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px', appearance: 'none' }}
                        required
                      >
                        <option value="">Selecione...</option>
                        <option>Frutas</option>
                        <option>Legumes</option>
                        <option>Verduras</option>
                        <option>Pastéis e Salgados</option>
                        <option>Queijos e Laticínios</option>
                      </select>
                    </div>

                    <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>CNPJ (Opcional)</label>
                      <input 
                        type="text" 
                        name="cnpj"
                        value={formData.cnpj}
                        onChange={handleChange}
                        placeholder="00.000.000/0000-00" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Nome Completo</label>
                      <input 
                        type="text" 
                        name="fullName"
                        value={formData.fullName}
                        onChange={handleChange}
                        placeholder="Como deseja ser chamado" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>E-mail</label>
                        <input 
                          type="email" 
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          placeholder="seu@email.com" 
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>WhatsApp</label>
                        <input 
                          type="tel" 
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          placeholder="(00) 00000-0000" 
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                    </div>

                    <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Senha de Acesso</label>
                      <input 
                        type="password" 
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        placeholder="Mínimo 8 caracteres" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>

                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '24px', cursor: 'pointer', fontSize: '13px', color: '#444' }}>
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={e => setAcceptedTerms(e.target.checked)}
                        required
                        style={{ marginTop: '3px', accentColor: '#0e6b17', width: '16px', height: '16px', flexShrink: 0 }}
                      />
                      <span>
                        Li e aceito os <Link href="/termos-de-uso" target="_blank" style={{ color: '#0e6b17', fontWeight: 700 }}>Termos de Uso</Link> e a{' '}
                        <Link href="/politica-de-privacidade" target="_blank" style={{ color: '#0e6b17', fontWeight: 700 }}>Política de Privacidade</Link> da Feira.Casa.
                      </span>
                    </label>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <button
                    type="submit"
                    disabled={loading}
                    style={{ 
                      width: '100%', 
                      backgroundColor: '#0e6b17', 
                      color: 'white', 
                      padding: '20px', 
                      borderRadius: '20px', 
                      fontWeight: 'bold', 
                      fontSize: '16px', 
                      border: 'none',
                      cursor: loading ? 'not-allowed' : 'pointer',
                      boxShadow: '0 10px 25px rgba(14, 107, 23, 0.25)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px'
                    }}
                  >
                    {loading ? <Loader2 size={22} className="animate-spin" /> : (
                      <>
                        <span>{step === 1 ? 'Próximo Passo' : 'Finalizar Cadastro'}</span>
                        <ArrowRight size={20} />
                      </>
                    )}
                  </button>

                  {step === 2 && (
                    <button 
                      type="button" 
                      onClick={() => setStep(1)}
                      style={{ fontSize: '13px', fontWeight: 'bold', color: '#707a6f', border: 'none', background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <ArrowLeft size={16} /> Voltar para Banca
                    </button>
                  )}
                </div>
              </form>

              <div style={{ marginTop: '48px', textAlign: 'center' }}>
                <p style={{ fontSize: '14px', fontWeight: '500', color: '#707a6f' }}>
                  Já tem conta? <Link href="/login" style={{ fontWeight: 'extrabold', color: '#0e6b17', marginLeft: '4px' }}>Fazer Login</Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full px-12 py-10 border-t border-[#bfc9bd]/20 flex flex-col md:flex-row justify-between items-center bg-[#fbfaf5]">
        <div className="flex flex-col items-center md:items-start gap-1">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
          <p className="text-[11px] font-bold text-[#bfc9bd]">© 2024 Feira Viva - Conectando o campo à sua mesa.</p>
        </div>
        <nav className="flex gap-8 text-[11px] font-black text-[#707a6f] uppercase tracking-widest">
          <Link href="#">Termos de Uso</Link>
          <Link href="#">Privacidade</Link>
          <Link href="#">Suporte</Link>
        </nav>
      </footer>
    </div>
  );
}
