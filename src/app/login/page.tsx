'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  ShieldCheck,
  User as UserIcon,
  ArrowRight,
  ArrowLeft,
  CheckCircle2
} from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';

export default function GeneralLoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [view, setView] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    confirmPassword: ''
  });

  useEffect(() => {
    if (searchParams.get('signup') === 'success') {
      setSuccess('Conta criada com sucesso! Faça login para continuar.');
    }
  }, [searchParams]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (authError) throw authError;
      
      if (data.user) {
        let { data: customer } = await supabase
          .from(getTableName('customers'))
          .select('*')
          .eq('id', data.user.id)
          .single();

        // Contingência: se cliente não existe, cria
        if (!customer) {
          const { data: newCustomer } = await supabase
            .from(getTableName('customers'))
            .upsert({
              id: data.user.id,
              email: data.user.email || formData.email,
              full_name: data.user.user_metadata?.full_name || '',
              phone: data.user.user_metadata?.phone || null,
            }, { onConflict: 'id' })
            .select()
            .single();
          customer = newCustomer;
        }

        if (customer) {
          localStorage.setItem('user_role', 'b2c');
          localStorage.setItem('user_name', customer.full_name || '');
        }
        router.push('/');
      }
    } catch (err: any) {
      setError('Credenciais inválidas ou erro de conexão.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('As senhas não coincidem.');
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
            user_type: 'b2c'
          }
        }
      });

      if (authError) throw authError;
      setSuccess('Conta criada! Redirecionando...');
      setTimeout(() => setView('login'), 2000);
    } catch (err: any) {
      setError(err.message || 'Erro ao criar conta.');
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
          className="w-full max-w-[1200px] bg-white rounded-[32px] overflow-hidden shadow-2xl border border-[#bfc9bd]/20 flex flex-col md:flex-row min-h-[750px]"
        >
          
          {/* LEFT SIDE: BRANDING */}
          <div className="hidden md:block w-full md:w-[40%] relative overflow-hidden shrink-0">
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent z-10" />
            <div className="absolute inset-0 bg-[#0e6b17]/40 z-10" />
            
            <img 
              src="https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1000&auto=format&fit=crop" 
              alt="Feira Livre" 
              className="absolute inset-0 w-full h-full object-cover"
            />
            
            <div style={{ position: 'absolute', top: '50px', left: '50px', right: '50px', zIndex: 20 }}>
              <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '36px', width: 'auto', marginBottom: '32px', filter: 'brightness(0) invert(1)' }} />
              <h1
                style={{ color: 'white', textShadow: '0 4px 12px rgba(0,0,0,0.5)', margin: 0 }}
                className="text-[40px] font-black leading-[1.1] mb-6 font-['Plus_Jakarta_Sans']"
              >
                O frescor da feira <br /> na sua mesa.
              </h1>
              <p 
                style={{ color: 'white', margin: 0 }}
                className="text-base leading-relaxed max-w-[340px] font-medium"
              >
                Conecte-se com produtores locais e receba produtos frescos direto na sua casa.
              </p>
            </div>
          </div>

          {/* RIGHT SIDE: FORM */}
          <div className="flex-1 p-6 sm:p-12 md:p-20 flex flex-col justify-center bg-white">
            <div className="max-w-[500px] mx-auto w-full">
              
              {view === 'login' ? (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                  <h2 className="text-[36px] font-extrabold text-[#0e6b17] mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">
                    Acesse sua conta
                  </h2>
                  <p className="text-[#707a6f] text-base mb-12 font-medium">
                    Que bom ver você por aqui novamente!
                  </p>

                  {error && <div className="mb-8 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100">{error}</div>}
                  {success && <div className="mb-8 p-4 bg-green-50 text-green-600 text-sm font-bold rounded-xl border border-green-100">{success}</div>}

                  <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ marginBottom: '28px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '12px', color: '#231a11', marginLeft: '4px' }}>E-mail ou CPF</label>
                      <input 
                        type="text" 
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="Digite seu e-mail ou CPF" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '24px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>

                    <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', color: '#231a11', marginLeft: '4px' }}>Senha</label>
                        <Link href="#" style={{ fontSize: '11px', fontWeight: 'bold', color: '#a63b00' }}>Esqueceu a senha?</Link>
                      </div>
                      <input 
                        type="password" 
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        placeholder="••••••••" 
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '24px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>

                    <button 
                      type="submit" 
                      disabled={loading}
                      style={{ 
                        width: '100%', 
                        backgroundColor: '#0e6b17', 
                        color: 'white', 
                        padding: '24px', 
                        borderRadius: '24px', 
                        fontWeight: 'bold', 
                        fontSize: '18px', 
                        border: 'none',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        boxShadow: '0 12px 30px rgba(14, 107, 23, 0.3)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px'
                      }}
                    >
                      {loading ? <Loader2 size={24} className="animate-spin" /> : 'Entrar na feira'}
                    </button>
                  </form>

                  <div style={{ marginTop: '48px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <p style={{ fontSize: '14px', fontWeight: '500', color: '#707a6f', margin: 0 }}>Novo por aqui?</p>
                    <button 
                      onClick={() => setView('signup')} 
                      style={{ 
                        backgroundColor: '#ff6b00', 
                        color: 'white', 
                        padding: '14px 36px', 
                        borderRadius: '100px', 
                        fontWeight: 'bold', 
                        fontSize: '14px', 
                        border: 'none',
                        cursor: 'pointer',
                        boxShadow: '0 8px 16px rgba(255, 107, 0, 0.25)'
                      }}
                    >
                      Crie sua conta agora
                    </button>
                  </div>
                </div>
              ) : (
                <div className="animate-in fade-in slide-in-from-left-4 duration-500">
                  <h2 className="text-[36px] font-extrabold text-[#0e6b17] mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">
                    Criar minha conta
                  </h2>
                  <p className="text-[#707a6f] text-base mb-10 font-medium">
                    Junte-se à nossa comunidade de clientes.
                  </p>

                  <form onSubmit={handleSignup} style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column' }}>
                      <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '8px', color: '#231a11', marginLeft: '4px' }}>Nome completo</label>
                      <input 
                        type="text" 
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                        required
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '8px', color: '#231a11', marginLeft: '4px' }}>E-mail</label>
                        <input 
                          type="email" 
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '8px', color: '#231a11', marginLeft: '4px' }}>WhatsApp</label>
                        <input 
                          type="tel" 
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '32px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '8px', color: '#231a11', marginLeft: '4px' }}>Senha</label>
                        <input 
                          type="password" 
                          name="password"
                          value={formData.password}
                          onChange={handleChange}
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '8px', color: '#231a11', marginLeft: '4px' }}>Confirmar</label>
                        <input 
                          type="password" 
                          name="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleChange}
                          style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                          required
                        />
                      </div>
                    </div>

                    <button 
                      type="submit" 
                      disabled={loading}
                      style={{ width: '100%', backgroundColor: '#0e6b17', color: 'white', padding: '20px', borderRadius: '20px', fontWeight: 'bold', fontSize: '18px', border: 'none', cursor: loading ? 'not-allowed' : 'pointer', boxShadow: '0 10px 25px rgba(14, 107, 23, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}
                    >
                      {loading ? <Loader2 size={22} className="animate-spin" /> : 'Criar minha conta'}
                    </button>
                  </form>

                  <div style={{ marginTop: '32px', textAlign: 'center' }}>
                    <p style={{ fontSize: '14px', fontWeight: '500', color: '#707a6f' }}>
                      Já tem conta? <button onClick={() => setView('login')} style={{ fontWeight: 'extrabold', color: '#0e6b17', border: 'none', background: 'none', cursor: 'pointer', marginLeft: '4px' }}>Faça login</button>
                    </p>
                  </div>
                </div>
              )}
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
