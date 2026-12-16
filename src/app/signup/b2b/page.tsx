'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Loader2, 
  HelpCircle,
  ShieldCheck,
  Building2,
  ArrowRight,
  ArrowLeft,
  Briefcase
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { syncUserProfileAction } from '@/actions/public_signup';
import { recordSignupAgreement } from '@/lib/agreements';

import ConversationalFlow, { Step } from '@/components/ConversationalFlow';

import { validateCNPJ } from '@/lib/validations';

const STEPS: Step[] = [
  { id: 'companyName', question: 'Bem-vindo ao canal corporativo! Para começarmos, qual a Razão Social da sua empresa?', field: 'companyName', type: 'text', placeholder: 'Nome da empresa' },
  {
    id: 'cnpj',
    question: 'Certo. Poderia informar o CNPJ da empresa?',
    field: 'cnpj',
    type: 'text',
    placeholder: '00.000.000/0000-00',
    validate: (val) => validateCNPJ(val) ? true : 'Este CNPJ não parece válido. Poderia conferir os números?'
  },
  { id: 'contactPerson', question: 'Quem será a pessoa de contato principal?', field: 'contactPerson', type: 'text', placeholder: 'Seu nome completo' },
  { id: 'email', question: 'Qual o e-mail corporativo para contato e faturamento?', field: 'email', type: 'email', placeholder: 'compras@empresa.com' },
  { id: 'phone', question: 'E um número de WhatsApp ou telefone comercial?', field: 'phone', type: 'tel', placeholder: '(00) 00000-0000' },
  { id: 'password', question: 'Crie uma senha para acessar o portal B2B:', field: 'password', type: 'password', placeholder: 'Sua senha' },
  { id: 'confirm', question: 'Confirme sua senha, por favor:', field: 'confirmPassword', type: 'password', placeholder: 'Confirme a senha' },
  { id: 'terms', question: 'Você li e aceita os Termos de Uso e a Política de Privacidade da Feira.Casa?', field: 'termsAccepted', type: 'confirm' },
];

export default function B2BSignupPage() {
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
          full_name: formData.contactPerson,
          company_name: formData.companyName,
          cnpj: formData.cnpj,
          phone: formData.phone,
          user_type: 'b2b'
        }
      }
    });

    if (authError) throw authError;

    if (data.user) {
      await syncUserProfileAction({
        id: data.user.id,
        email: formData.email,
        full_name: formData.contactPerson,
        phone: formData.phone,
        user_type: 'b2b'
      });
      await recordSignupAgreement(data.user.id, 'b2b', { companyName: formData.companyName });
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
          <h1 className="text-4xl font-black text-[#30852f] mb-3 font-['Plus_Jakarta_Sans'] tracking-tight">Soluções Corporativas</h1>
          <p className="text-[#707a6f] font-medium">Abasteça seu negócio com o melhor do campo. Complete seu cadastro conversando com nosso consultor virtual.</p>
        </div>

        {error && <div className="mb-6 p-4 bg-red-50 text-red-500 text-sm font-bold rounded-xl border border-red-100 w-full max-w-[600px]">{error}</div>}

        <ConversationalFlow 
          steps={STEPS}
          initialMessage="Olá! Sou o consultor virtual da Feira.Casa para negócios. Vamos agilizar seu cadastro B2B?"
          onComplete={handleComplete}
          botName="Consultor B2B"
        />

        <div className="mt-10 text-center">
          <p className="text-sm font-medium text-[#707a6f]">
            Já possui conta? <Link href="/login" className="font-extrabold text-[#30852f] ml-1">Fazer login</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
