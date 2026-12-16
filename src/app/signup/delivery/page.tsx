'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  Truck,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { upsertDataAction } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

export default function DeliverySignupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    vehicle: 'motorcycle',
    password: '',
    confirmPassword: ''
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('As senhas não coincidem.');
      setLoading(false);
      return;
    }
    if (!acceptedTerms) {
      setError('Você deve aceitar os Termos de Uso e a Política de Privacidade.');
      setLoading(false);
      return;
    }

    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.name,
            phone: formData.phone,
            vehicle_type: formData.vehicle,
            user_type: 'delivery'
          }
        }
      });

      if (authError) throw authError;

      // Entregador entra como parceiro pendente de aprovação, no mesmo fluxo
      // de feirante/chef/lojista (mktplace_feira_partners).
      if (data.user) {
        await upsertDataAction('partners', {
          id: data.user.id,
          email: formData.email,
          full_name: formData.name,
          phone: formData.phone,
          specialty: formData.vehicle,
          user_type: 'delivery',
          status: 'pending'
        });
        await recordSignupAgreement(data.user.id, 'delivery', { name: formData.name, vehicle: formData.vehicle });
      }
      router.push('/login?signup=success');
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
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent z-10" />
            <div className="absolute inset-0 bg-[#0066cc]/40 z-10" />
            
            <img 
              src="https://images.unsplash.com/photo-1551825687-f9de1603ed8b?q=80&w=1000&auto=format&fit=crop" 
              alt="Feira Delivery" 
              className="absolute inset-0 w-full h-full object-cover"
            />
            
            <div style={{ position: 'absolute', top: '50px', left: '50px', right: '50px', zIndex: 20 }}>
              <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '36px', width: 'auto', marginBottom: '24px', filter: 'brightness(0) invert(1)' }} />
              <h1
                style={{ color: 'white', textShadow: '0 4px 12px rgba(0,0,0,0.5)', margin: 0 }}
                className="text-[40px] font-black leading-[1.1] mb-6 font-['Plus_Jakarta_Sans']"
              >
                Logística <br /> feira.casa
              </h1>
              <p 
                style={{ color: 'white', margin: 0 }}
                className="text-base leading-relaxed max-w-[340px] font-medium"
              >
                Faça parte da nossa rede de entregadores e leve o frescor do campo até a casa dos nossos clientes.
              </p>
            </div>
          </div>

          {/* RIGHT SIDE: FORM */}
          <div style={{ flex: '1' }} className="p-12 md:p-20 flex flex-col justify-center bg-white">
            <div className="max-w-[550px] mx-auto w-full">
              
              <h2 className="text-[36px] font-extrabold text-[#0066cc] mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">
                Seja um Entregador
              </h2>
              <p className="text-[#707a6f] text-base mb-12 font-medium">
                Cadastre-se e comece a realizar entregas hoje mesmo.
              </p>

              {error && <div className="mb-8 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100">{error}</div>}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column' }}>
                
                <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                  <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Nome Completo</label>
                  <input 
                    type="text" 
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Seu nome completo" 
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

                <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                  <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Tipo de Veículo</label>
                  <select 
                    name="vehicle" 
                    value={formData.vehicle}
                    onChange={handleChange}
                    style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px', appearance: 'none' }}
                    required
                  >
                    <option value="motorcycle">Moto</option>
                    <option value="car">Carro</option>
                    <option value="bicycle">Bicicleta</option>
                    <option value="van">Utilitário / Van</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '32px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Senha</label>
                    <input 
                      type="password" 
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="••••••••" 
                      style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                      required
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>Confirmar</label>
                    <input 
                      type="password" 
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      placeholder="••••••••" 
                      style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                      required
                    />
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '24px', cursor: 'pointer', fontSize: '13px', color: '#444' }}>
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={e => setAcceptedTerms(e.target.checked)}
                    required
                    style={{ marginTop: '3px', accentColor: '#0066cc', width: '16px', height: '16px', flexShrink: 0 }}
                  />
                  <span>
                    Li e aceito os <Link href="/termos-de-uso" target="_blank" style={{ color: '#0066cc', fontWeight: 700 }}>Termos de Uso</Link> e a{' '}
                    <Link href="/politica-de-privacidade" target="_blank" style={{ color: '#0066cc', fontWeight: 700 }}>Política de Privacidade</Link> da Feira.Casa.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%',
                    backgroundColor: '#0066cc',
                    color: 'white', 
                    padding: '20px', 
                    borderRadius: '20px', 
                    fontWeight: 'bold', 
                    fontSize: '18px', 
                    border: 'none',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 10px 25px rgba(0, 102, 204, 0.25)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px'
                  }}
                >
                  {loading ? <Loader2 size={22} className="animate-spin" /> : (
                    <>
                      <span>Criar minha conta</span>
                      <ArrowRight size={20} />
                    </>
                  )}
                </button>
              </form>

              <div style={{ marginTop: '40px', textAlign: 'center' }}>
                <p style={{ fontSize: '14px', fontWeight: '500', color: '#707a6f' }}>
                  Já tem conta? <Link href="/login" style={{ fontWeight: 'extrabold', color: '#0066cc', marginLeft: '4px' }}>Fazer login</Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full px-12 py-10 border-t border-[#bfc9bd]/20 flex flex-col md:flex-row justify-between items-center bg-[#fbfaf5]">
        <div className="flex flex-col items-center md:items-start gap-1">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
          <p className="text-[11px] font-bold text-[#bfc9bd]">© 2024 Feira Viva - Logística Digital.</p>
        </div>
        <nav className="flex gap-8 text-[11px] font-black text-[#707a6f] uppercase tracking-widest">
          <Link href="#">Segurança</Link>
          <Link href="#">Privacidade</Link>
          <Link href="#">Suporte</Link>
        </nav>
      </footer>
    </div>
  );
}
