'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Lock, Eye, EyeOff, Loader2, ShieldCheck, ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { clearMustChangePasswordAction } from '@/actions/admin_team';

export default function TrocarSenhaPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) { router.replace('/admin/login'); return; }
      setCheckingSession(false);
    });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('A senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As senhas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      const res = await clearMustChangePasswordAction();
      if (!res.success) throw new Error(res.error);

      router.push('/admin');
    } catch (err: any) {
      setError(err.message ?? 'Erro ao trocar a senha. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#faf9f4]">
        <Loader2 className="w-8 h-8 animate-spin text-[#0e6b17]" />
      </div>
    );
  }

  const content = (
    <div className="fixed inset-0 z-[9999] bg-[#faf9f4] flex items-center justify-center px-4 sm:px-6 font-['Plus_Jakarta_Sans'] text-[#1b1c19]">
      <div className="w-full max-w-[28rem] bg-white rounded-2xl sm:rounded-[32px] shadow-2xl border border-[#bfc9bd]/30 p-6 sm:p-10">
        <div className="mb-8">
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-green-50 text-[#0e6b17] text-[10px] font-black rounded-full mb-4 uppercase tracking-widest">
            <ShieldCheck size={13} /> Primeiro Acesso
          </span>
          <h1 className="text-[26px] font-extrabold tracking-tight mb-2">Defina sua senha</h1>
          <p className="text-[#40493c] text-sm font-medium">
            Você entrou com uma senha temporária. Defina uma senha definitiva para continuar.
          </p>
        </div>

        {error && <div className="mb-6 p-4 bg-red-50 text-red-600 text-[13px] font-bold rounded-xl border border-red-100 text-center">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Nova Senha</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                required
                className="w-full pl-12 pr-12 py-4 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-sm"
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

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-[0.2em] text-[#40493c] ml-1">Confirmar Senha</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-[#707a6b]" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                required
                className="w-full pl-12 pr-4 py-4 bg-white border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[#0e6b17] text-white font-black text-base rounded-xl shadow-lg shadow-[#0e6b17]/20 hover:bg-[#0a4f11] active:scale-[0.98] transition-all flex justify-center items-center gap-3 disabled:opacity-50"
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : (
              <>
                <span>Salvar e Entrar</span>
                <ArrowRight size={20} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : null;
}
