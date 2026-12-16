'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Loader2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  HelpCircle,
  Briefcase
} from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import { requestPasswordResetAction } from '@/actions/auth';

export default function AdminLoginPage() {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [view, setView] = useState<'login' | 'forgot'>('login');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setLoading(true);
    setError('');
    const adminLoginUrl = `${window.location.origin}/admin/login`;
    const res = await requestPasswordResetAction(forgotEmail.trim(), adminLoginUrl);
    setLoading(false);
    if (!res.success) { setError(res.error || 'Erro ao enviar e-mail.'); } else { setForgotSent(true); }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (authError) throw authError;

      if (authData.user) {
        console.log('Login Auth OK, verificando permissões para:', authData.user.email);
        
        // Busca apenas na tabela específica de admins (usando ID ou E-mail como fallback)
        let query = supabase.from(getTableName('admins')).select('*');
        if (authData.user.email) {
          query = query.or(`id.eq.${authData.user.id},email.eq.${authData.user.email}`);
        } else {
          query = query.eq('id', authData.user.id);
        }
        let { data: adminRecord } = await query.limit(1).then(r => ({ data: r.data?.[0] }));

        if (!adminRecord) {
          // Fallback temporário para admins legados apenas no profiles
          const { data: profile } = await supabase
            .from(getTableName('profiles'))
            .select('*')
            .eq('id', authData.user.id)
            .single();

          if (profile?.user_type === 'admin') {
            const { data: newAdmin } = await supabase
              .from(getTableName('admins'))
              .upsert({
                id: authData.user.id,
                email: authData.user.email || '',
                full_name: profile.full_name || 'Admin Migrado',
                department: 'Administrativo',
                job_role: 'Admin',
                permissions: '[]',
                access_level: 'master'
              }, { onConflict: 'id' })
              .select()
              .single();
            adminRecord = newAdmin;
          }
        }

        if (adminRecord) {
          localStorage.setItem('user_role', 'admin');
          localStorage.setItem('user_name', adminRecord.full_name || 'Admin');
          // Sem isso, um admin que nunca logou como cliente neste navegador
          // não tem `user_id` no localStorage — telas da vitrine que checam
          // esse valor (ex: /checkout) acham que ele não está logado, mesmo
          // com sessão válida (Header/`/admin/*` não dependem de user_id).
          localStorage.setItem('user_id', authData.user.id);
          document.cookie = 'feira_role=admin; path=/; max-age=86400; SameSite=Lax';

          // Garante que os cookies de sessão do Supabase (gravados pelo
          // createBrowserClient) já foram de fato persistidos antes de
          // navegar. Sem isso, em conexões mais lentas (ex: VPS acessando o
          // Supabase Cloud) o proxy.ts pode rodar antes do cookie existir,
          // ver "sem sessão" e devolver pro login — parecendo que o clique
          // "não fez nada".
          await supabase.auth.getSession();

          const dest = adminRecord.must_change_password ? '/admin/trocar-senha' : '/admin/overview';
          // Navegação forçada (não router.push): o App Router pode ter em
          // cache do lado do cliente uma resposta de redirect-pra-login de
          // antes do usuário logar (ex.: prefetch de /admin enquanto ainda
          // deslogado). Um push soft às vezes reexibia essa página velha em
          // vez de bater no proxy.ts de novo — troca de página inteira força
          // uma requisição nova, já com os cookies recém-gravados.
          window.location.href = dest;
        } else {
          setError('Acesso negado. Esta área é restrita a administradores.');
          await supabase.auth.signOut();
        }
      }
    } catch (err: any) {
      console.log('Login error:', err.message);
      if (err.message === 'fetch failed' || err.message.includes('Failed to fetch')) {
        setError('Não foi possível conectar ao servidor. Verifique sua internet ou se o banco de dados (Supabase) está online/ativo.');
      } else {
        setError('Credenciais inválidas ou erro de permissão. Verifique se o e-mail e senha estão corretos.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf9f4] flex flex-col font-['Plus_Jakarta_Sans'] text-[#1b1c19]">
      
      {/* Top Navigation Bar - Stitch Style */}
      <nav className="fixed top-0 left-0 w-full z-50 flex justify-between items-center px-10 py-6 bg-white/80 backdrop-blur-md border-b border-stone-100">
        <Link href="/" className="text-2xl font-extrabold tracking-tighter text-[#0e6b17]">
            <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>
        <div className="flex items-center gap-6 text-[#707a6b]">
          <HelpCircle size={22} className="cursor-pointer hover:text-[#0e6b17] transition-colors" />
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#0e6b17]" />
            <span className="text-[11px] font-black uppercase tracking-[0.2em]">Admin Access</span>
          </div>
        </div>
      </nav>

      {/* Main Content Canvas */}
      <main className="flex-grow flex items-center justify-center pt-24 pb-16 px-6">
        <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 gap-0 overflow-hidden bg-white rounded-[32px] shadow-2xl border border-[#bfc9bd]/30">
          
          {/* Left Side: Visual/Branding (Replicating Stitch EXACTLY) */}
          <div className="hidden md:block relative overflow-hidden">
            <img 
              alt="Fresh Market Admin Control" 
              className="absolute inset-0 w-full h-full object-cover" 
              src="https://images.unsplash.com/photo-1460925895917-afdab827c52f?q=80&w=1000&auto=format&fit=crop"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0e6b17]/90 via-[#0e6b17]/40 to-transparent"></div>
            
            <div className="absolute inset-x-8 top-10 lg:inset-x-12 lg:top-12 z-20">
              <h2 className="text-3xl lg:text-4xl xl:text-[42px] font-extrabold leading-[1.2] mb-5 text-white tracking-tight break-words">
                Painel de <br />Controle
              </h2>
              <p className="text-base font-medium text-white/90 max-w-[340px] leading-relaxed">
                Gestão centralizada e segura para o campo e a cidade. Acesse as ferramentas administrativas do ecossistema feira.casa.
              </p>
            </div>
          </div>

          {/* Right Side: Login Form */}
          <div className="p-8 sm:p-12 lg:p-16 flex flex-col justify-center bg-white">
            <div className="max-w-[420px] mx-auto w-full">
              
              <div className="mb-10">
                <span className="inline-block px-3.5 py-1.5 bg-[#ffdad6] text-[#93000d] text-[10px] font-black rounded-full mb-4 uppercase tracking-widest leading-normal">
                  Acesso Administrativo
                </span>
                <h1 className="text-2xl sm:text-[30px] font-extrabold text-[#1b1c19] mb-2 tracking-tight leading-[1.25]">Login do Administrador</h1>
                <p className="text-[#40493c] text-sm font-medium">Bem-vindo de volta. Acesse o sistema administrativo.</p>
              </div>



              {view === 'forgot' ? (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500 space-y-6">
                  <div>
                    <span className="inline-block px-3 py-1 bg-green-50 text-[#0e6b17] text-[10px] font-black rounded-full mb-4 uppercase tracking-widest">Recuperar Acesso</span>
                    <h1 className="text-[28px] font-extrabold text-[#1b1c19] mb-2 tracking-tight">Recuperar senha</h1>
                    <p className="text-[#40493c] text-sm font-medium">Informe seu e-mail corporativo para receber uma senha temporária.</p>
                  </div>
                  {error && <div className="p-4 bg-red-50 text-red-600 text-[13px] font-bold rounded-xl border border-red-100 text-center">{error}</div>}
                  {forgotSent ? (
                    <div className="flex flex-col items-center text-center gap-4 py-4">
                      <div className="w-14 h-14 bg-green-50 rounded-full flex items-center justify-center"><Mail size={24} className="text-[#0e6b17]" /></div>
                      <p className="font-black text-gray-800">E-mail enviado!</p>
                      <p className="text-sm text-gray-500 font-medium">Verifique <strong>{forgotEmail}</strong> — enviamos uma senha temporária. Use-a para entrar e defina uma senha permanente.</p>
                      <button onClick={() => setView('login')} className="text-sm font-black text-[#0e6b17] hover:underline mt-2" style={{ border: 'none', background: 'none', cursor: 'pointer' }}>← Voltar ao login</button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotPassword} className="space-y-5">
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">E-mail Corporativo</label>
                        <div className="relative">
                          <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={18} />
                          <input type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="admin@feira.casa" required className="w-full pl-12 pr-4 py-4 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-sm" />
                        </div>
                      </div>
                      <button type="submit" disabled={loading} className="w-full py-4 bg-[#0e6b17] text-white font-black text-base rounded-xl shadow-lg shadow-[#0e6b17]/20 hover:bg-[#0a4f11] transition-all flex justify-center items-center gap-3 disabled:opacity-50">
                        {loading ? <Loader2 size={18} className="animate-spin" /> : 'Enviar senha temporária'}
                      </button>
                      <button type="button" onClick={() => setView('login')} className="w-full text-sm font-bold text-[#707a6b] hover:text-[#1b1c19] transition-colors" style={{ border: 'none', background: 'none', cursor: 'pointer' }}>← Voltar ao login</button>
                    </form>
                  )}
                </div>
              ) : (
              <>
              {error && <div className="mb-6 p-4 bg-red-50 text-red-600 text-[13px] font-bold rounded-xl border border-red-100 text-center">{error}</div>}

              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">E-mail Corporativo</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={18} />
                    <input 
                      type="email" 
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="admin@feira.casa" 
                      className="w-full pl-12 pr-4 py-4 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-sm"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center px-1">
                    <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c]">Senha de Acesso</label>
                    <button type="button" onClick={() => { setError(''); setForgotSent(false); setForgotEmail(formData.email); setView('forgot'); }} className="text-[11px] font-black text-[#0e6b17] hover:underline uppercase tracking-widest" style={{ border: 'none', background: 'none', cursor: 'pointer' }}>Esqueci a senha</button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={18} />
                    <input 
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      placeholder="••••••••" 
                      className="w-full pl-12 pr-12 py-4 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-sm"
                      required
                    />
                    <button 
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#707a6b] hover:text-[#1b1c19]"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <div className="pt-4">
                  <button 
                    type="submit" 
                    disabled={loading}
                    className="w-full py-4 bg-[#0e6b17] text-white font-black text-lg rounded-xl shadow-lg shadow-[#0e6b17]/20 hover:bg-[#0a4f11] active:scale-[0.98] transition-all flex justify-center items-center gap-3"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : (
                      <>
                        <span>Entrar no Painel</span>
                        <ArrowRight size={20} />
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-start gap-4 p-5 bg-[#ffdad6]/10 rounded-2xl border border-[#ffdad6]/30">
                  <ShieldCheck className="text-[#bb0014] shrink-0" size={24} />
                  <div>
                    <h3 className="text-xs font-black text-[#93000d] uppercase tracking-widest">Ambiente Restrito</h3>
                    <p className="text-[11px] text-[#93000d] font-medium leading-relaxed mt-1">Todas as tentativas de acesso são monitoradas e registradas para sua segurança.</p>
                  </div>
                </div>
              </form>
              </>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full py-10 px-10 border-t border-[#bfc9bd]/20 flex flex-col md:flex-row justify-between items-center gap-6 bg-white">
        <div className="flex flex-col items-center md:items-start gap-1">
          <Link href="/" className="font-black text-[#0e6b17] text-xl font-['Plus_Jakarta_Sans']"><img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} /></Link>
          <p className="text-xs text-[#707a6b] font-medium">© 2024 Feira Viva - Conectando o campo à sua mesa.</p>
        </div>
        <nav className="flex flex-wrap justify-center gap-8 text-[11px] font-black text-[#707a6b] uppercase tracking-widest">
          <Link href="#" className="hover:text-[#0e6b17] transition-all">Termos de Uso</Link>
          <Link href="#" className="hover:text-[#0e6b17] transition-all">Privacidade</Link>
          <Link href="#" className="hover:text-[#0e6b17] transition-all">Suporte</Link>
          <div className="flex items-center gap-2 text-[#0e6b17]">
            <ShieldCheck size={14} />
            <span>Área do Admin</span>
          </div>
        </nav>
      </footer>
    </div>
  );
}

// touch
