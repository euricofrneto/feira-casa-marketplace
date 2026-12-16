'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  User, 
  Mail, 
  Lock, 
  ShieldCheck,
  ChevronDown,
  UserPlus,
  ArrowLeft,
  Building2,
  KeyRound
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { syncAdminRecordAction, syncUserProfileAction } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

export default function AdminSignupPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    dept: '',
    role: '',
    password: '',
    confirmPassword: ''
  });

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    if (formData.password !== formData.confirmPassword) {
      setMessage({ type: 'error', text: 'As senhas não coincidem.' });
      setLoading(false);
      return;
    }
    if (!acceptedTerms) {
      setMessage({ type: 'error', text: 'Você deve aceitar os Termos de Uso e a Política de Privacidade.' });
      setLoading(false);
      return;
    }

    try {
      const userRole = formData.dept === 'ti' ? 'super_admin' : 'admin';

      // 1. Criar usuário no Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.fullName,
            user_type: 'admin'
          }
        }
      });

      if (authError) throw authError;

      // 2. Sincronizar na tabela de Admins (Upsert)
      await syncAdminRecordAction({
        email: formData.email,
        full_name: formData.fullName,
        department: formData.dept,
        job_role: formData.role,
        access_level: userRole
      });

      // 3. Sincronizar no perfil geral (Upsert)
      if (authData.user) {
        await syncUserProfileAction({
          id: authData.user.id,
          email: formData.email,
          full_name: formData.fullName,
          user_type: 'admin'
        });
        await recordSignupAgreement(authData.user.id, 'admin', { department: formData.dept, role: formData.role });
      }

      setMessage({ type: 'success', text: 'Administrador cadastrado com sucesso!' });
      setTimeout(() => router.push('/admin/login'), 2000);
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Erro ao processar cadastro.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen bg-[#faf9f4] font-['Plus_Jakarta_Sans'] text-[#1b1c19]">
      
      {/* Coluna Esquerda: Imagem Aspiracional (Stitch EXACT Replica) */}
      <section className="relative hidden lg:flex lg:w-1/2 items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img 
            alt="Modern Marketplace Hub" 
            className="h-full w-full object-cover" 
            src="https://images.unsplash.com/photo-1466632311177-03857470acd5?q=80&w=1000&auto=format&fit=crop"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e6b17]/90 to-[#0e6b17]/20 mix-blend-multiply"></div>
        </div>
        
        <div className="relative z-10 p-16 max-w-xl">
          <div className="mb-8 flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#9ef892] flex items-center justify-center text-[#002202]">
              <ShieldCheck size={36} />
            </div>
            <div className="flex flex-col gap-1">
              <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
              <h1 className="text-[48px] font-extrabold text-white leading-tight tracking-tight">Gestão</h1>
            </div>
          </div>
          <p className="text-xl font-medium text-white/90 leading-relaxed max-w-md">
            Crie novos acessos para a equipe administrativa e fortaleça o ecossistema do produtor local.
          </p>
          <div className="mt-16 flex gap-3">
            <div className="h-1.5 w-12 bg-[#9ef892] rounded-full"></div>
            <div className="h-1.5 w-4 bg-[#9ef892]/40 rounded-full"></div>
            <div className="h-1.5 w-4 bg-[#9ef892]/40 rounded-full"></div>
          </div>
        </div>
      </section>

      {/* Coluna Direita: Formulário */}
      <section className="w-full lg:w-1/2 flex flex-col items-center justify-center p-8 lg:p-16 relative overflow-y-auto">
        
        {/* Logo Topo - 50px margin as implemented previously */}
        <div style={{ position: 'absolute', top: '50px', left: '50px', zIndex: 30 }} className="hidden lg:block">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </div>

        <div className="w-full max-w-md mt-12 lg:mt-0">
          <header className="mb-10">
            <h2 className="text-[32px] font-extrabold text-[#1b1c19] tracking-tight">Novo Administrador</h2>
            <p className="text-[#40493c] text-base font-medium mt-2">Preencha os dados abaixo para criar uma nova conta de acesso ao painel.</p>
          </header>

          {message.text && (
            <div className={`mb-8 p-4 rounded-xl text-sm font-bold border ${message.type === 'success' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-red-50 text-red-700 border-red-100'}`}>
              {message.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Campo Nome */}
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Nome Completo</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={20} />
                <input 
                  type="text" 
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  placeholder="Ex: João da Silva" 
                  className="w-full pl-12 pr-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all text-sm"
                  required
                />
              </div>
            </div>

            {/* Campo E-mail */}
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">E-mail Corporativo (@feira.casa)</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={20} />
                <input 
                  type="email" 
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="nome@feira.casa" 
                  className="w-full pl-12 pr-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all text-sm"
                  required
                />
              </div>
            </div>

            {/* Grid Departamento e Cargo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Departamento</label>
                <div className="relative">
                  <select 
                    name="dept"
                    value={formData.dept}
                    onChange={handleChange}
                    className="w-full px-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all appearance-none text-sm text-[#1b1c19] font-bold"
                    required
                  >
                    <option value="">Selecionar</option>
                    <option value="logistica">Logística</option>
                    <option value="curadoria">Curadoria</option>
                    <option value="suporte">Suporte</option>
                    <option value="financeiro">Financeiro</option>
                    <option value="ti">TI</option>
                  </select>
                  <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#707a6b] pointer-events-none" size={18} />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Cargo</label>
                <input 
                  type="text" 
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                  placeholder="Ex: Analista Sênior" 
                  className="w-full px-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all text-sm"
                  required
                />
              </div>
            </div>

            {/* Campos de Senha */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Senha</label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={20} />
                  <input 
                    type="password" 
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••" 
                    className="w-full pl-12 pr-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all text-sm"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Confirmar</label>
                <div className="relative">
                  <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={20} />
                  <input 
                    type="password" 
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="••••••••" 
                    className="w-full pl-12 pr-4 py-3.5 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] outline-none transition-all text-sm"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Aceite de Termos */}
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={e => setAcceptedTerms(e.target.checked)}
                required
                className="mt-1 w-4 h-4 accent-[#0e6b17] flex-shrink-0"
              />
              <span className="text-[13px] text-[#40493c] font-medium">
                Li e aceito os <Link href="/termos-de-uso" target="_blank" className="text-[#0e6b17] font-bold hover:underline">Termos de Uso</Link> e a{' '}
                <Link href="/politica-de-privacidade" target="_blank" className="text-[#0e6b17] font-bold hover:underline">Política de Privacidade</Link> da Feira.Casa.
              </span>
            </label>

            {/* Botão Principal */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0e6b17] text-white font-black text-lg py-4 rounded-xl shadow-lg shadow-[#0e6b17]/20 hover:bg-[#0a4f11] active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-4"
            >
              {loading ? <Loader2 className="animate-spin" /> : (
                <>
                  <span>Cadastrar Administrador</span>
                  <UserPlus size={22} />
                </>
              )}
            </button>

            {/* Link Login */}
            <div className="text-center pt-4">
              <p className="text-[#40493c] text-[13px] font-medium">
                Já tem uma conta? 
                <Link href="/admin/login" className="text-[#0e6b17] font-black hover:underline ml-2">Fazer login</Link>
              </p>
            </div>
          </form>

          <footer className="mt-16 text-center">
            <p className="text-[#707a6b] text-[10px] uppercase tracking-[0.3em] font-black">
              © 2024 feira.casa - Painel Administrativo Seguro
            </p>
          </footer>
        </div>
      </section>
    </main>
  );
}
