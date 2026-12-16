'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  HelpCircle,
  ShieldCheck,
  Store,
  MapPin,
  CheckCircle2,
  Mail
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { createProducerProfileAction, checkEmailForFeiranteRegistration, claimOrphanFeiranteAccountAction } from '@/actions/feirante';
import { recordSignupAgreement } from '@/lib/agreements';
import { requestPasswordResetAction } from '@/actions/auth';

type View = 'signup' | 'confirm' | 'login' | 'forgot';

export default function CadastroFeirantePage() {
  const router = useRouter();
  const [view, setView] = useState<View>('signup');

  // ?view=login abre direto em "Acessar Painel" (destino do "Sair" do painel do feirante).
  // Lido após montar para não divergir do HTML renderizado no servidor.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') === 'login') setView('login');
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Modal de troca de senha temporária
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState('');

  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    name: '',
    phone: '',
    bancaName: ''
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  // ─── Cadastro ──────────────────────────────────────────────────────────────
  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }
    if (formData.password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (!acceptedTerms) {
      setError('Você deve aceitar os termos de serviço e privacidade.');
      return;
    }

    setLoading(true);
    try {
      // 0. Verificar e-mail em mktplace_feira_partners antes de chamar signUp
      const emailCheck = await checkEmailForFeiranteRegistration(formData.email);
      if (emailCheck.existsAsFeirante) {
        throw new Error('Este e-mail já está cadastrado como feirante. Faça login.');
      }
      if (emailCheck.existsAsBuyer) {
        // É comprador — tenta login com as credenciais fornecidas para reutilizar conta
        const { data: loginAttempt, error: loginAttemptError } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (loginAttemptError || !loginAttempt.user) {
          throw new Error('Este e-mail já está cadastrado. Faça login com sua senha atual ou recupere-a abaixo.');
        }
        const existingUserId = loginAttempt.user.id;
        await createProducerProfileAction(existingUserId, formData);
        await recordSignupAgreement(existingUserId, 'feirante', { name: formData.name });
        localStorage.setItem('user_role', 'feirante');
        localStorage.setItem('user_name', formData.name);
        localStorage.setItem('user_id', existingUserId);
        document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';
        router.push('/portal/feirante');
        return;
      }
      if (emailCheck.existsAsOrphanAuthUser && emailCheck.userId) {
        // Conta órfã: existe em auth.users mas sem perfil (registro incompleto anterior)
        // Redefine a senha e cria o perfil de feirante
        const claimResult = await claimOrphanFeiranteAccountAction(emailCheck.userId, formData.password, formData);
        if (!claimResult.success) {
          throw new Error(claimResult.error || 'Erro ao recuperar conta. Tente novamente.');
        }
        // Login com a nova senha
        const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (loginErr || !loginData.user) {
          throw new Error('Conta recuperada. Faça login com a nova senha.');
        }
        await createProducerProfileAction(loginData.user.id, formData);
        await recordSignupAgreement(loginData.user.id, 'feirante', { name: formData.name });
        localStorage.setItem('user_role', 'feirante');
        localStorage.setItem('user_name', formData.name);
        localStorage.setItem('user_id', loginData.user.id);
        document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';
        router.push('/portal/feirante');
        return;
      }

      // 1. Criar usuário no Supabase Auth
      // user_type 'vendor' é reconhecido pelo trigger handle_new_user
      // que insere automaticamente em mktplace_feira_partners
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.name,
            phone: formData.phone,
            user_type: 'vendor',
            banca_name: formData.bancaName,
            business_name: formData.bancaName
          }
        }
      });

      if (authError) {
        if (authError.message.includes('already registered') || authError.message.includes('already been registered')) {
          // E-mail já existe — tenta login para verificar propriedade da conta
          const { data: loginAttempt, error: loginAttemptError } = await supabase.auth.signInWithPassword({
            email: formData.email,
            password: formData.password,
          });
          if (loginAttemptError || !loginAttempt.user) {
            throw new Error('Este e-mail já está cadastrado. Faça login com sua senha atual ou recupere-a abaixo.');
          }
          // Login válido — cria/atualiza perfil de feirante para esta conta existente
          const existingUserId = loginAttempt.user.id;
          await createProducerProfileAction(existingUserId, formData);
          await recordSignupAgreement(existingUserId, 'feirante', { name: formData.name });
          localStorage.setItem('user_role', 'feirante');
          localStorage.setItem('user_name', formData.name);
          localStorage.setItem('user_id', existingUserId);
          document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';
          router.push('/portal/feirante');
          return;
        }
        throw new Error(authError.message || 'Erro ao criar conta.');
      }

      // Inserir diretamente na tabela de feirantes (fallback para quando o trigger
      // do Supabase não está configurado ou o signUp retornou user sem session)
      if (authData.user) {
        const res = await createProducerProfileAction(authData.user.id, formData);
        if (!res.success) {
          // Se falhou provavelmente o trigger já inseriu — não é erro crítico
          console.warn('[Cadastro] upsert partners:', res.error);
        }

        // Registrar o aceite dos termos e o log
        await recordSignupAgreement(authData.user.id, 'feirante', { name: formData.name });
      }

      // Tentar login automático imediato (funciona se "Email Confirmations" estiver desabilitado no Supabase)
      const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (!loginError && loginData.session) {
        // Login automático funcionou — redireciona direto
        localStorage.setItem('user_role', 'feirante');
        localStorage.setItem('user_name', formData.name);
        localStorage.setItem('user_id', authData.user?.id || '');
        document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';
        router.push('/portal/feirante');
      } else {
        // Email confirmation está habilitado no Supabase — mostrar tela de confirmação
        setView('confirm');
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao criar conta. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Forgot Password ───────────────────────────────────────────────────────
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setLoading(true);
    setError('');
    const res = await requestPasswordResetAction(forgotEmail.trim());
    setLoading(false);
    if (!res.success) { setError(res.error || 'Erro ao enviar e-mail.'); } else { setForgotSent(true); }
  };

  // ─── Login ─────────────────────────────────────────────────────────────────
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: formData.email,
        password: formData.password,
      });

      if (authError) {
        const msg = authError.message || '';
        if (msg.includes('Email not confirmed') || msg.includes('email_not_confirmed')) {
          throw new Error('E-mail ainda não confirmado. Verifique sua caixa de entrada e clique no link de ativação.');
        }
        if (msg.includes('Invalid login credentials') || msg.includes('invalid_credentials')) {
          throw new Error('E-mail ou senha incorretos. Verifique os dados e tente novamente.');
        }
        if (msg.includes('Database error') || msg.includes('database_error')) {
          throw new Error('Erro interno de autenticação. Tente novamente em alguns instantes. Se o problema persistir, contate o suporte.');
        }
        if (msg.includes('fetch') || msg.includes('network') || msg.includes('timeout') || msg.includes('Failed to fetch')) {
          throw new Error('Sem conexão com o servidor. Verifique sua internet e tente novamente.');
        }
        throw new Error(`Erro ao fazer login: ${msg || 'Tente novamente.'}`);
      }

      if (!authData.user) throw new Error('Usuário não encontrado.');

      // Verificar se existe na tabela de feirantes (user_type 'vendor').
      // Usa o client anon (não supabaseAdmin) porque a sessão já foi
      // estabelecida pelo signInWithPassword acima e a policy RLS
      // "partners_authenticated_select" permite leitura para qualquer
      // usuário autenticado — não há necessidade da service-role key aqui,
      // e o filtro é sempre pelo próprio id retornado pelo login, nunca um
      // id vindo de input do cliente.
      const { data: partner } = await supabase
        .from('mktplace_feira_partners')
        .select('id, full_name, status, user_type')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (!partner) {
        await supabase.auth.signOut();
        throw new Error('Conta não encontrada como feirante. Verifique seu cadastro ou use o e-mail correto.');
      }

      localStorage.setItem('user_role', 'feirante');
      localStorage.setItem('user_name', partner?.full_name || authData.user.user_metadata?.full_name || '');
      localStorage.setItem('user_id', authData.user.id);
      // Define sb-access-token ANTES de navegar para que o servidor já o leia na
      // primeira requisição do portal (SupabaseSessionSync chega tarde demais).
      if (authData.session?.access_token) {
        document.cookie = `sb-access-token=${authData.session.access_token}; path=/; max-age=86400; SameSite=Lax`;
      }
      document.cookie = 'feira_role=feirante; path=/; max-age=86400; SameSite=Lax';

      if (authData.user.user_metadata?.must_change_password) {
        setShowChangePasswordModal(true);
      } else {
        router.push('/portal/feirante');
      }
    } catch (err: any) {
      setError(err.message || 'E-mail ou senha incorretos.');
    } finally {
      setLoading(false);
    }
  };

  // ─── Troca de senha temporária ────────────────────────────────────────────
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePasswordError('');
    if (newPassword.length < 6) {
      setChangePasswordError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangePasswordError('As senhas não coincidem.');
      return;
    }
    setChangePasswordLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
      data: { must_change_password: false },
    });
    setChangePasswordLoading(false);
    if (updateError) {
      setChangePasswordError(updateError.message || 'Erro ao atualizar senha.');
      return;
    }
    // Reatualiza sb-access-token após troca de senha (token muda com updateUser)
    const { data: refreshed } = await supabase.auth.getSession();
    if (refreshed.session?.access_token) {
      document.cookie = `sb-access-token=${refreshed.session.access_token}; path=/; max-age=86400; SameSite=Lax`;
    }
    router.push('/portal/feirante');
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#f8f9f8] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      {/* Header */}
      <header className="w-full px-10 py-8 flex justify-between items-center bg-transparent">
        <Link href="/">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>
        <div className="bg-white p-2 rounded-full cursor-pointer hover:bg-gray-100 transition-colors shadow-sm">
          <HelpCircle size={22} className="text-[#707a6f]" />
        </div>
      </header>

      {/* Main */}
      <main className="flex-grow flex items-center justify-center px-6 pb-12">
        <div
          style={{ display: 'flex', flexDirection: 'row', minHeight: '700px' }}
          className="w-full max-w-[1100px] bg-white rounded-[40px] overflow-hidden shadow-2xl border border-gray-100"
        >
          {/* Lado esquerdo: imagem */}
          <div className="hidden md:block" style={{ flex: '1', position: 'relative', overflow: 'hidden' }}>
            <div className="absolute inset-0 bg-gradient-to-t from-[#125d30]/95 via-[#125d30]/60 to-[#125d30]/30 z-10" />
            <img
              src="https://images.unsplash.com/photo-1488459716781-31db52582fe9?q=80&w=1000&auto=format&fit=crop"
              alt="Feira Livre"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 z-20 p-12 flex flex-col justify-between text-white">
              <div>
                <span className="bg-white/20 backdrop-blur-md text-white text-[10px] font-black px-4 py-2 rounded-full uppercase tracking-widest mb-6 inline-block">
                  Canal do Produtor
                </span>
                <h1 className="text-[48px] font-black leading-[1] mb-6 font-['Plus_Jakarta_Sans'] tracking-tight">
                  Sua banca <br /> agora é digital.
                </h1>
                <p className="text-lg opacity-90 max-w-[380px] font-medium leading-relaxed">
                  Aumente suas vendas conectando sua produção diretamente com milhares de famílias na sua região.
                </p>
              </div>
              <div className="space-y-6 bg-black/10 backdrop-blur-xl p-8 rounded-[32px] border border-white/10">
                {[
                  { icon: Store, color: 'bg-green-500', title: 'Gestão Simplificada', desc: 'Controle estoque e pedidos em um só lugar.' },
                  { icon: MapPin, color: 'bg-blue-500', title: 'Logística Integrada', desc: 'Nós cuidamos da entrega para você.' },
                  { icon: CheckCircle2, color: 'bg-orange-500', title: 'Pagamento Garantido', desc: 'Receba direto na sua conta, sem complicações.' },
                ].map(({ icon: Icon, color, title, desc }) => (
                  <div key={title} className="flex items-center gap-4">
                    <div className={`w-10 h-10 ${color} rounded-xl flex items-center justify-center text-white`}>
                      <Icon size={20} />
                    </div>
                    <div>
                      <p className="text-sm font-black">{title}</p>
                      <p className="text-xs opacity-70">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Lado direito: formulário */}
          <div style={{ flex: '1' }} className="p-10 md:p-16 flex flex-col justify-center bg-white">
            <div className="max-w-[420px] mx-auto w-full">

              {/* ── CADASTRO ── */}
              {view === 'signup' && (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                  <h2 className="text-[36px] font-black text-[#125d30] mb-2 font-['Plus_Jakarta_Sans'] tracking-tighter">
                    Comece a vender
                  </h2>
                  <p className="text-[#707a6f] text-sm mb-10 font-medium">
                    Cadastre sua banca e receba pedidos hoje mesmo.
                  </p>

                  {error && (
                    <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-xl border border-red-100">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleSignup} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Nome da Banca / Produtor</label>
                      <input
                        type="text" name="bancaName" value={formData.bancaName} onChange={handleChange}
                        placeholder="Ex: Sítio Sol Nascente"
                        className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Seu Nome Completo</label>
                      <input
                        type="text" name="name" value={formData.name} onChange={handleChange}
                        className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                        required
                      />
                    </div>

                    <div className="flex flex-col gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">E-mail</label>
                        <input
                          type="email" name="email" value={formData.email} onChange={handleChange}
                          className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">WhatsApp</label>
                        <input
                          type="tel" name="phone" value={formData.phone} onChange={handleChange}
                          className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Senha</label>
                        <input
                          type="password" name="password" value={formData.password} onChange={handleChange}
                          className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                          required minLength={6}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Confirmar</label>
                        <input
                          type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange}
                          className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                          required minLength={6}
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-3 mt-4">
                      <div className="flex items-center h-5">
                        <input
                          id="terms"
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="w-4 h-4 border border-gray-300 rounded bg-gray-50 focus:ring-3 focus:ring-green-300 accent-green-600"
                        />
                      </div>
                      <label htmlFor="terms" className="text-xs font-medium text-gray-500">
                        Eu li e aceito os <Link href="/termos" className="text-[#125d30] font-bold hover:underline">Termos de Serviço</Link>, a <Link href="/privacidade" className="text-[#125d30] font-bold hover:underline">Política de Privacidade</Link> e as condições para feirantes.
                      </label>
                    </div>

                    <button
                      type="submit" disabled={loading}
                      className="w-full bg-[#125d30] text-white py-5 rounded-[22px] font-black text-lg shadow-xl shadow-green-900/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 mt-4 disabled:opacity-60"
                    >
                      {loading ? <Loader2 size={24} className="animate-spin" /> : 'Criar minha banca digital'}
                    </button>
                  </form>

                  <div className="mt-8 text-center">
                    <p className="text-sm font-bold text-gray-400">
                      Já é parceiro?{' '}
                      <button onClick={() => setView('login')} className="text-[#125d30] font-black hover:underline ml-1">
                        Acesse sua conta
                      </button>
                    </p>
                  </div>
                </div>
              )}

              {/* ── CONFIRMAÇÃO DE E-MAIL ── */}
              {view === 'confirm' && (
                <div className="animate-in fade-in zoom-in-95 duration-500 text-center space-y-8">
                  <div className="w-20 h-20 bg-green-50 rounded-[28px] flex items-center justify-center mx-auto">
                    <Mail size={40} className="text-green-600" />
                  </div>
                  <div>
                    <h2 className="text-[32px] font-black text-gray-900 font-['Plus_Jakarta_Sans'] tracking-tighter mb-3">
                      Confirme seu e-mail
                    </h2>
                    <p className="text-gray-500 font-medium leading-relaxed">
                      Enviamos um link de ativação para<br />
                      <span className="font-black text-gray-900">{formData.email}</span>
                    </p>
                  </div>
                  <div className="p-6 bg-green-50 rounded-[24px] border border-green-100 text-left space-y-3">
                    <p className="text-sm font-black text-green-800">Como ativar sua conta:</p>
                    <ol className="space-y-2 text-sm text-green-700 font-medium">
                      <li>1. Abra o e-mail que enviamos para você</li>
                      <li>2. Clique no botão <b>"Confirmar cadastro"</b></li>
                      <li>3. Volte aqui e faça login</li>
                    </ol>
                  </div>
                  <button
                    onClick={() => setView('login')}
                    className="w-full bg-[#125d30] text-white py-5 rounded-[22px] font-black text-lg shadow-xl shadow-green-900/20 hover:scale-[1.02] active:scale-95 transition-all"
                  >
                    Já confirmei, fazer login
                  </button>
                  <p className="text-xs text-gray-400 font-medium">
                    Não recebeu o e-mail? Verifique a pasta de spam ou{' '}
                    <button onClick={handleSignup as any} className="text-[#125d30] font-black hover:underline">
                      tente novamente
                    </button>
                    .
                  </p>
                </div>
              )}

              {/* ── RECUPERAR SENHA ── */}
              {view === 'forgot' && (
                <div className="animate-in fade-in slide-in-from-right-4 duration-500">
                  <h2 className="text-[36px] font-black text-[#125d30] mb-2 font-['Plus_Jakarta_Sans'] tracking-tighter">
                    Recuperar senha
                  </h2>
                  <p className="text-[#707a6f] text-sm mb-10 font-medium">
                    Digite seu e-mail para receber o link de redefinição.
                  </p>

                  {error && (
                    <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-xl border border-red-100">
                      {error}
                    </div>
                  )}

                  {forgotSent ? (
                    <div className="flex flex-col items-center text-center gap-4 py-6">
                      <div className="w-16 h-16 bg-green-50 rounded-[20px] flex items-center justify-center">
                        <Mail size={28} className="text-[#125d30]" />
                      </div>
                      <p className="font-black text-gray-800">E-mail enviado!</p>
                      <p className="text-sm text-gray-500 font-medium">
                        Verifique sua caixa de entrada em <strong>{forgotEmail}</strong> e clique no link para criar uma nova senha.
                      </p>
                      <button onClick={() => setView('login')} className="text-sm font-black text-[#125d30] hover:underline mt-2">
                        ← Voltar ao login
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotPassword} className="space-y-5">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">E-mail cadastrado</label>
                        <input
                          type="email"
                          value={forgotEmail}
                          onChange={e => setForgotEmail(e.target.value)}
                          placeholder="Digite seu e-mail"
                          className="w-full bg-gray-50 rounded-[18px] px-6 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                          required
                        />
                      </div>
                      <button
                        type="submit" disabled={loading}
                        className="w-full bg-[#125d30] text-white py-5 rounded-[22px] font-black text-lg shadow-xl shadow-green-900/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-60"
                      >
                        {loading ? <Loader2 size={24} className="animate-spin" /> : 'Enviar link de recuperação'}
                      </button>
                      <button type="button" onClick={() => setView('login')} className="w-full text-sm font-bold text-gray-400 hover:underline">
                        ← Voltar ao login
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* ── LOGIN ── */}
              {view === 'login' && (
                <div className="animate-in fade-in slide-in-from-left-4 duration-500">
                  <h2 className="text-[36px] font-black text-[#125d30] mb-2 font-['Plus_Jakarta_Sans'] tracking-tighter">
                    Acessar Painel
                  </h2>
                  <p className="text-[#707a6f] text-sm mb-10 font-medium">
                    Gerencie seus produtos e pedidos.
                  </p>

                  {error && (
                    <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-xl border border-red-100">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">E-mail</label>
                      <input
                        type="email" name="email" value={formData.email} onChange={handleChange}
                        className="w-full bg-gray-50 rounded-[18px] px-6 py-5 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between items-center mb-1 pr-1">
                        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Senha</label>
                        <button type="button" onClick={() => { setError(''); setForgotSent(false); setForgotEmail(formData.email); setView('forgot'); }} className="text-[10px] font-black text-orange-600 uppercase tracking-widest hover:underline">
                          Esqueci a senha
                        </button>
                      </div>
                      <input
                        type="password" name="password" value={formData.password} onChange={handleChange}
                        className="w-full bg-gray-50 rounded-[18px] px-6 py-5 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                        required
                      />
                    </div>

                    <button
                      type="submit" disabled={loading}
                      className="w-full bg-[#125d30] text-white py-5 rounded-[22px] font-black text-lg shadow-xl shadow-green-900/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 mt-4 disabled:opacity-60"
                    >
                      {loading ? <Loader2 size={24} className="animate-spin" /> : 'Entrar no painel'}
                    </button>
                  </form>

                  <div className="mt-8 text-center">
                    <p className="text-sm font-bold text-gray-400">
                      Ainda não tem cadastro?{' '}
                      <button onClick={() => setView('signup')} className="text-[#125d30] font-black hover:underline ml-1">
                        Comece agora
                      </button>
                    </p>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      </main>

      {/* Modal: troca de senha temporária */}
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
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Nova senha</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  required
                  className="w-full bg-gray-50 rounded-2xl px-5 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Confirmar nova senha</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  required
                  className="w-full bg-gray-50 rounded-2xl px-5 py-4 border-2 border-transparent focus:border-green-600/20 focus:bg-white outline-none transition-all font-bold text-sm"
                />
              </div>
              {changePasswordError && (
                <p className="text-sm font-bold text-red-600 bg-red-50 rounded-2xl px-4 py-3">{changePasswordError}</p>
              )}
              <button
                type="submit"
                disabled={changePasswordLoading}
                className="w-full bg-[#0e6b17] text-white rounded-2xl py-4 font-black text-sm hover:bg-[#125d30] transition-all disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
              >
                {changePasswordLoading ? <Loader2 size={18} className="animate-spin" /> : 'Salvar nova senha e entrar'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="w-full px-12 py-10 border-t border-gray-100 flex flex-col md:flex-row justify-between items-center bg-white/50 backdrop-blur-md">
        <div className="flex flex-col items-center md:items-start gap-1">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
          <p className="text-[11px] font-bold text-gray-300 uppercase tracking-widest">© 2024 Canal do Produtor — Fortalecendo a economia local.</p>
        </div>
        <div className="flex items-center gap-10">
          <nav className="flex gap-8 text-[10px] font-black text-gray-400 uppercase tracking-widest">
            <Link href="#" className="hover:text-[#125d30] transition-colors">Vantagens</Link>
            <Link href="#" className="hover:text-[#125d30] transition-colors">Taxas</Link>
            <Link href="#" className="hover:text-[#125d30] transition-colors">Suporte</Link>
          </nav>
          <div className="text-gray-200">
            <ShieldCheck size={20} />
          </div>
        </div>
      </footer>
    </div>
  );
}

// touch
