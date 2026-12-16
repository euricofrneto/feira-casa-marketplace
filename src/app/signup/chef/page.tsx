'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  ShieldCheck,
  ChefHat,
  Send,
  ArrowLeft,
  CheckCircle2
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { syncUserProfileAction as syncUserProfile } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

import ConversationalFlow, { Step } from '@/components/ConversationalFlow';
const STEPS: Step[] = [
  { id: 'name', question: 'Olá, Chef! Para começarmos sua candidatura, qual o seu nome completo?', field: 'name', type: 'text', placeholder: 'Seu nome' },
  { id: 'specialty', question: 'Prazer! Qual a sua principal especialidade na cozinha?', field: 'specialty', type: 'text', placeholder: 'Ex: Cozinha Vegana, Italiana...' },
  { id: 'portfolio', question: 'Legal. Compartilhe um link para seu portfólio ou perfil no Instagram:', field: 'portfolio', type: 'text', placeholder: 'instagram.com/seuusuario' },
  { id: 'email', question: 'Qual o seu e-mail profissional?', field: 'email', type: 'email', placeholder: 'chef@exemplo.com' },
  { id: 'phone', question: 'E o seu WhatsApp para contato direto?', field: 'phone', type: 'tel', placeholder: '(00) 00000-0000' },
  { id: 'password', question: 'Crie uma senha para acessar seu painel de parceiro:', field: 'password', type: 'password', placeholder: 'Sua senha' },
  { id: 'confirm', question: 'Confirme sua senha, por favor:', field: 'confirmPassword', type: 'password', placeholder: 'Confirme a senha' },
  { id: 'terms', question: 'Você li e aceita os Termos de Uso e a Política de Privacidade da Feira.Casa?', field: 'termsAccepted', type: 'confirm' },
];

export default function ChefSignupPage() {
  const router = useRouter();
  const [error, setError] = useState('');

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
          specialty: formData.specialty,
          portfolio: formData.portfolio,
          user_type: 'chef'
        }
      }
    });

    if (authError) throw authError;

    if (data.user) {
      await syncUserProfile({
        id: data.user.id,
        email: formData.email,
        full_name: formData.name,
        phone: formData.phone,
        user_type: 'chef'
      });
      await recordSignupAgreement(data.user.id, 'chef', { name: formData.name, specialty: formData.specialty });
    }
    router.push('/login?signup=success');
  };

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940] py-12">
      <header className="w-full px-10 mb-8 flex justify-center">
        <Link href="/">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>
      </header>

      <main className="flex-grow flex flex-col items-center justify-center px-6">
        <div className="text-center mb-8 max-w-[550px]">
          <h1 className="text-4xl font-black text-[#fc6c29] mb-3 font-['Plus_Jakarta_Sans'] tracking-tight">Seja um Chef Parceiro</h1>
          <p className="text-[#707a6f] font-medium">Insumos de alta qualidade direto do produtor. Complete sua candidatura conversando com nosso assistente.</p>
        </div>

        {error && <div className="mb-6 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100 w-full max-w-[600px]">{error}</div>}

        <ConversationalFlow 
          steps={STEPS}
          initialMessage="Olá! Que bom ter um Chef interessado em nossa plataforma. Vamos processar sua candidatura?"
          onComplete={handleComplete}
          botName="Assistente Gourmet"
        />

        <div className="mt-10 text-center">
          <p className="text-sm font-medium text-[#707a6f]">
            Já possui conta? <Link href="/login" className="font-extrabold text-[#fc6c29] ml-1">Fazer login</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
