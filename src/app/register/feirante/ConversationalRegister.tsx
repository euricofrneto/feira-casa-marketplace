'use client';

import React from 'react';
import ConversationalFlow, { Step } from '@/components/ConversationalFlow';
import { validateCPF } from '@/lib/validations';
import { useRouter } from 'next/navigation';

const STEPS: Step[] = [
  {
    id: 'name',
    question: 'Olá! Sou o assistente da Feira.Casa. Para começarmos seu cadastro de feirante, qual o seu nome completo?',
    field: 'name',
    type: 'text',
    placeholder: 'Como no seu RG'
  },
  {
    id: 'cpf',
    question: 'Ótimo! Agora, por favor, me informe seu CPF:',
    field: 'cpf',
    type: 'text',
    placeholder: '000.000.000-00',
    validate: (val) => validateCPF(val) ? true : 'Ops, este CPF parece inválido. Poderia conferir os números?'
  },
  {
    id: 'email',
    question: 'E qual o seu melhor e-mail?',
    field: 'email',
    type: 'email',
    placeholder: 'seu@email.com'
  },
  {
    id: 'phone',
    question: 'Pode me informar seu WhatsApp para contato?',
    field: 'phone',
    type: 'tel',
    placeholder: '(11) 99999-9999'
  },
  {
    id: 'document',
    question: 'Agora preciso de uma foto do seu documento de identidade (RG ou CNH):',
    field: 'document',
    type: 'file'
  },
  {
    id: 'banca',
    question: 'Quase lá! Qual o nome da sua banca?',
    field: 'banca',
    type: 'text',
    placeholder: 'Ex: Banca do Zé'
  },
  {
    id: 'feira',
    question: 'Em qual feira você atua principalmente?',
    field: 'feira',
    type: 'select',
    options: ['Praça da Árvore', 'Vila Mariana', 'Atibaia', 'Outra']
  },
  {
    id: 'confirm',
    question: 'Você concorda com nossos termos de uso e política de privacidade?',
    field: 'terms',
    type: 'confirm'
  }
];

export default function ConversationalRegister() {
  const router = useRouter();

  const handleComplete = async (formData: any) => {
    console.log('Finalizing vendor registration:', formData);
    await new Promise(r => setTimeout(r, 2000));
    router.push('/login?register=success');
  };

  return (
    <ConversationalFlow
      steps={STEPS}
      onComplete={handleComplete}
      botName="Suporte ao Feirante"
    />
  );
}
