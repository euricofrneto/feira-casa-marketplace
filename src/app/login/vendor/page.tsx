'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  HelpCircle,
  Store,
  ArrowRight,
  ShieldCheck,
  Mail,
} from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import { requestPasswordResetAction } from '@/actions/auth';

export default function VendorLoginPage() {
  const router = useRouter();
  const [view, setView] = useState<'login' | 'forgot'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setLoading(true);
    setError('');
    const res = await requestPasswordResetAction(forgotEmail.trim(), 'https://feira.casa/cadastro/feirante?view=login');
    setLoading(false);
    if (!res.success) { setError(res.error || 'Erro ao enviar e-mail.'); } else { setForgotSent(true); }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (authError) throw authError;
      
      if (data.user) {
        const { data: profile } = await supabase
          .from(getTableName('profiles'))
          .select('*')
          .eq('id', data.user.id)
          .single();

        // O banco tem os dois valores para feirante: 'feirante' (profiles) e 'vendor' (partners).
        if (profile && ['vendor', 'feirante'].includes(profile.user_type)) {
          localStorage.setItem('user_role', 'feirante');
          localStorage.setItem('user_name', profile.full_name);
          document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';
          if (data.user.user_metadata?.must_change_password) {
            setShowChangePasswordModal(true);
          } else {
            router.push('/portal/feirante');
          }
        } else {
          setError('Acesso negado. Esta área é restrita a feirantes.');
          await supabase.auth.signOut();
        }
      }
    } catch (err: any) {
      setError('Credenciais inválidas ou erro de conexão.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      {/* Header */}
      <header className="w-full px-10 py-8 flex justify-between items-center bg-transparent">
        <div className="flex items-center gap-2">
          <Link href="/">
            <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
          </Link>
          <span className="px-2 py-0.5 bg-[#fef2e8] text-[#fc6c29] text-[10px] font-bold uppercase rounded tracking-widest border border-[#fc6c29]/20">Feirante</span>
        </div>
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
            <div className="absolute inset-0 bg-[#fc6c29]/30 z-10" />
            
            <img 
              src="https://images.unsplash.com/photo-1488459711612-da30d0752d92?q=80&w=1000&auto=format&fit=crop" 
              alt="Área do Feirante" 
              className="absolute inset-0 w-full h-full object-cover"
            />
            
            <div style={{ position: 'absolute', top: '50px', left: '50px', right: '50px', zIndex: 20 }}>
              <h1 
                style={{ color: 'white', textShadow: '0 4px 12px rgba(0,0,0,0.5)', margin: 0 }}
                className="text-[40px] font-black leading-[1.1] mb-6 font-['Plus_Jakarta_Sans']"
              >
                Do campo para <br /> o digital.
              </h1>
              <p 
                style={{ color: 'white', margin: 0 }}
                className="text-base leading-relaxed max-w-[340px] font-medium opacity-90"
              >
                Gerencie suas vendas, produtos e clientes em uma plataforma feita para quem valoriza a terra.
              </p>
            </div>
          </div>

          {/* RIGHT SIDE: FORM */}
          <div style={{ flex: '1' }} className="p-12 md:p-20 flex flex-col justify-center bg-white">
            <div className="max-w-[450px] mx-auto w-full">

              {view === 'forgot' ? (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                  <span style={{ display: 'inline-block', padding: '6px 12px', backgroundColor: '#fc6c2915', color: '#fc6c29', borderRadius: '100px', fontSize: '10px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Recuperar Acesso</span>
                  <h2 className="text-[36px] font-extrabold text-[#1b1c19] mt-4 mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">Recuperar senha</h2>
                  <p className="text-[#707a6f] text-base font-medium mb-8">Digite seu e-mail para receber o link de redefinição.</p>
                  {error && <div className="mb-6 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100 text-center">{error}</div>}
                  {forgotSent ? (
                    <div className="flex flex-col items-center text-center gap-4 py-6">
                      <div className="w-16 h-16 bg-orange-50 rounded-full flex items-center justify-center"><Mail size={28} className="text-[#fc6c29]" /></div>
                      <p className="font-black text-gray-800">E-mail enviado!</p>
                      <p className="text-sm text-gray-500 font-medium">Verifique sua caixa de entrada em <strong>{forgotEmail}</strong> e clique no link para criar uma nova senha.</p>
                      <button onClick={() => setView('login')} style={{ fontSize: '13px', fontWeight: 'bold', color: '#fc6c29', border: 'none', background: 'none', cursor: 'pointer', marginTop: '8px' }}>← Voltar ao login</button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotPassword} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>E-mail cadastrado</label>
                        <input type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="Digite seu e-mail" required style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }} />
                      </div>
                      <button type="submit" disabled={loading} style={{ width: '100%', backgroundColor: '#fc6c29', color: 'white', padding: '20px', borderRadius: '20px', fontWeight: 'bold', fontSize: '16px', border: 'none', cursor: loading ? 'not-allowed' : 'pointer', boxShadow: '0 10px 25px rgba(252,108,41,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                        {loading ? <Loader2 size={20} className="animate-spin" /> : 'Enviar link de recuperação'}
                      </button>
                      <button type="button" onClick={() => setView('login')} style={{ fontSize: '13px', fontWeight: 'bold', color: '#707a6f', border: 'none', background: 'none', cursor: 'pointer' }}>← Voltar ao login</button>
                    </form>
                  )}
                </div>
              ) : (
              <>
              <div style={{ marginBottom: '40px' }}>
                <span style={{ display: 'inline-block', padding: '6px 12px', backgroundColor: '#fc6c2915', color: '#fc6c29', borderRadius: '100px', fontSize: '10px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Painel do Feirante</span>
                <h2 className="text-[36px] font-extrabold text-[#1b1c19] mt-4 mb-2 font-['Plus_Jakarta_Sans'] tracking-tight">
                  Acesse sua banca
                </h2>
                <p className="text-[#707a6f] text-base font-medium">
                  Bem-vindo de volta! Gerencie seus produtos e pedidos.
                </p>
              </div>

              {error && <div className="mb-8 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100 text-center">{error}</div>}

              <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column' }}>
                
                <div style={{ marginBottom: '24px', display: 'flex', flexDirection: 'column' }}>
                  <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', marginBottom: '10px', color: '#231a11', marginLeft: '4px' }}>CNPJ ou E-mail</label>
                  <input 
                    type="text" 
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="00.000.000/0001-00 ou seu e-mail" 
                    style={{ width: '100%', backgroundColor: '#f6f6f2', borderRadius: '16px', padding: '20px', border: 'none', outline: 'none', fontSize: '14px' }}
                    required
                  />
                </div>

                <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.2em', color: '#231a11', marginLeft: '4px' }}>Senha</label>
                    <button type="button" onClick={() => { setError(''); setForgotSent(false); setForgotEmail(formData.email); setView('forgot'); }} style={{ fontSize: '11px', fontWeight: 'bold', color: '#fc6c29', border: 'none', background: 'none', cursor: 'pointer' }}>Esqueceu a senha?</button>
                  </div>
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

                <button 
                  type="submit" 
                  disabled={loading}
                  style={{ 
                    width: '100%', 
                    backgroundColor: '#fc6c29', 
                    color: 'white', 
                    padding: '20px', 
                    borderRadius: '20px', 
                    fontWeight: 'bold', 
                    fontSize: '18px', 
                    border: 'none',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 10px 25px rgba(252, 108, 41, 0.25)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px'
                  }}
                >
                  {loading ? <Loader2 size={22} className="animate-spin" /> : (
                    <>
                      <span>Entrar no Painel</span>
                      <ArrowRight size={20} />
                    </>
                  )}
                </button>
              </form>

              <div style={{ marginTop: '40px', textAlign: 'center' }}>
                <p style={{ fontSize: '14px', fontWeight: '500', color: '#707a6f' }}>
                  Ainda não vende com a gente? <Link href="/cadastro/feirante" style={{ fontWeight: 'extrabold', color: '#fc6c29', marginLeft: '4px' }}>Criar conta de feirante</Link>
                </p>
              </div>
              </>
              )}
            </div>
          </div>
        </div>
      </main>

      {showChangePasswordModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="relative bg-white rounded-3xl shadow-2xl p-8 animate-in fade-in duration-200" style={{ width: '100%', maxWidth: '460px', minWidth: '300px' }}>
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-14 h-14 bg-green-50 rounded-full flex items-center justify-center mb-3">
                <ShieldCheck size={28} className="text-[#0e6b17]" />
              </div>
              <h2 className="text-xl font-black text-gray-900">Troque sua senha temporária</h2>
              <p className="text-sm text-gray-500 font-medium mt-1">Por segurança, crie uma senha permanente antes de continuar.</p>
            </div>
            <form onSubmit={async (e) => {
              e.preventDefault();
              setChangePasswordError('');
              if (newPassword.length < 6) { setChangePasswordError('A senha deve ter pelo menos 6 caracteres.'); return; }
              if (newPassword !== confirmPassword) { setChangePasswordError('As senhas não coincidem.'); return; }
              setChangePasswordLoading(true);
              const { error: upErr } = await supabase.auth.updateUser({ password: newPassword, data: { must_change_password: false } });
              setChangePasswordLoading(false);
              if (upErr) { setChangePasswordError(upErr.message || 'Erro ao atualizar senha.'); return; }
              router.push('/portal/feirante');
            }} className="space-y-4">
              <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Nova senha (mín. 6 chars)" required className="w-full bg-gray-50 rounded-2xl px-5 py-4 border-2 border-transparent focus:border-green-600/20 outline-none font-bold text-sm" />
              <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirmar nova senha" required className="w-full bg-gray-50 rounded-2xl px-5 py-4 border-2 border-transparent focus:border-green-600/20 outline-none font-bold text-sm" />
              {changePasswordError && <p className="text-sm font-bold text-red-600 bg-red-50 rounded-2xl px-4 py-3">{changePasswordError}</p>}
              <button type="submit" disabled={changePasswordLoading} className="w-full bg-[#0e6b17] text-white rounded-2xl py-4 font-black text-sm hover:bg-[#125d30] transition-all disabled:opacity-50 flex items-center justify-center gap-2 mt-2">
                {changePasswordLoading ? <Loader2 size={18} className="animate-spin" /> : 'Salvar nova senha e entrar'}
              </button>
            </form>
          </div>
        </div>
      )}

      <footer className="w-full px-12 py-10 border-t border-[#bfc9bd]/20 flex flex-col md:flex-row justify-between items-center bg-[#fbfaf5]">
        <div className="flex flex-col items-center md:items-start gap-1">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
          <p className="text-[11px] font-bold text-[#bfc9bd]">© 2024 Feira Viva - Conectando o campo à sua mesa.</p>
        </div>
        <nav className="flex gap-8 text-[11px] font-black text-[#707a6f] uppercase tracking-widest">
          <Link href="#">Sobre nós</Link>
          <Link href="#">Suporte</Link>
          <Link href="#">Privacidade</Link>
        </nav>
      </footer>
    </div>
  );
}
