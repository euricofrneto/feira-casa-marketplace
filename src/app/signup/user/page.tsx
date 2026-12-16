'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  User as UserIcon,
  ArrowRight,
  ArrowLeft,
  CheckCircle2
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { syncUserProfileAction } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

import ConversationalFlow, { Step } from '@/components/ConversationalFlow';

const STEPS: Step[] = [
  { id: 'name', question: 'Para começar, qual o seu nome completo?', field: 'name', type: 'text', placeholder: 'Seu nome' },
  { id: 'email', question: (data: any) => `Prazer, ${data.name.split(' ')[0]}! Qual o seu melhor e-mail?`, field: 'email', type: 'email', placeholder: 'seu@email.com' },
  { id: 'phone', question: 'Legal. Informe também seu WhatsApp para contato:', field: 'phone', type: 'tel', placeholder: '(00) 00000-0000' },
  { id: 'password', question: 'Agora, crie uma senha segura para sua conta:', field: 'password', type: 'password', placeholder: 'Sua senha' },
  { id: 'confirm', question: 'Confirme sua senha, por favor:', field: 'confirmPassword', type: 'password', placeholder: 'Confirme a senha' },
  { id: 'terms', question: 'Você li e aceita os Termos de Uso e a Política de Privacidade da Feira.Casa?', field: 'termsAccepted', type: 'confirm' },
];

export default function UserSignupPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleComplete = async (formData: any) => {
    setError('');
    
    if (formData.password !== formData.confirmPassword) {
      throw new Error('As senhas não coincidem.');
    }
    if (formData.termsAccepted !== 'Sim!') {
      throw new Error('É necessário aceitar os Termos de Uso e a Política de Privacidade.');
    }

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

    if (data.user) {
      await syncUserProfileAction({
        id: data.user.id,
        email: formData.email,
        full_name: formData.name,
        phone: formData.phone,
        user_type: 'b2c'
      });
      await recordSignupAgreement(data.user.id, 'b2c', { name: formData.name });
    }

    setSuccess('Conta criada com sucesso! Redirecionando...');
    setTimeout(() => router.push('/logincliente'), 2000);
  };

  return (
    <div className="min-height-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940] py-12">
      <header className="w-full px-10 mb-8 flex justify-center">
        <Link href="/">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>
      </header>

      <main className="flex-grow flex flex-col items-center justify-center px-6">
        <div className="text-center mb-8 max-w-[500px]">
          <h1 className="text-4xl font-black text-[#0e6b17] mb-3 font-['Plus_Jakarta_Sans']">Bem-vindo(a)!</h1>
          <p className="text-[#707a6f] font-medium">Complete seu cadastro conversando com nosso assistente para aproveitar o melhor da feira livre.</p>
        </div>

        {error && <div className="mb-6 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100 w-full max-w-[600px]">{error}</div>}
        {success && <div className="mb-6 p-4 bg-green-50 text-green-600 text-sm font-bold rounded-xl border border-green-100 w-full max-w-[600px]">{success}</div>}

        <ConversationalFlow 
          steps={STEPS}
          initialMessage="Olá! Sou o assistente da Feira.Casa. Vamos criar sua conta de cliente?"
          onComplete={handleComplete}
        />

        <div className="mt-10 text-center">
          <p className="text-sm font-medium text-[#707a6f]">
            Já tem conta? <Link href="/login" className="font-extrabold text-[#0e6b17] ml-1">Fazer Login</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
