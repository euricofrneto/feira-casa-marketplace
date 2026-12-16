import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- Server Component (sem 'use client'), uso legítimo de fetchSiteSettings
import { fetchSiteSettings } from '@/lib/database';

export const revalidate = 60;

export default async function PoliticaDePrivacidade() {
  const settings = await fetchSiteSettings();
  const customHTML = settings['legal_privacy_policy'];

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      <Header />
      <main className="flex-grow max-w-4xl mx-auto px-6 py-16">
        <h1 className="text-4xl font-black text-[#0e6b17] mb-8 font-['Plus_Jakarta_Sans']">Política de Privacidade</h1>
        <div className="prose prose-green max-w-none text-[#707a6f]">
          {customHTML ? (
            <div dangerouslySetInnerHTML={{ __html: customHTML }} />
          ) : (
            <>
              <p>Última atualização: 08 de Junho de 2026</p>
              
              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Informações que Coletamos</h2>
              <p className="mb-4">
                No Feira.Casa, nós coletamos informações fornecidas por você durante o cadastro (como nome, e-mail, telefone, endereço), dados de transações de compra e venda, bem como informações coletadas automaticamente sobre a sua interação com a nossa plataforma, incluindo endereço de IP e cookies.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Como Usamos as Informações</h2>
              <p className="mb-4">
                As informações coletadas são utilizadas para:
              </p>
              <ul className="list-disc pl-6 mb-4">
                <li>Fornecer, operar e manter nossa plataforma;</li>
                <li>Processar transações e enviar avisos relacionados;</li>
                <li>Melhorar e personalizar a experiência do usuário;</li>
                <li>Comunicar promoções, atualizações e informações de marketing (mediante o seu consentimento);</li>
                <li>Prevenir fraudes e garantir a segurança do nosso ambiente.</li>
              </ul>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Compartilhamento de Dados</h2>
              <p className="mb-4">
                Não vendemos seus dados pessoais. Compartilhamos informações apenas quando necessário para a prestação do serviço (como repassar seu endereço de entrega e nome para o feirante ou parceiro logístico responsável), cumprimento de obrigações legais, ou com fornecedores de serviços terceirizados sob estritos acordos de confidencialidade.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Segurança de Dados</h2>
              <p className="mb-4">
                Adotamos medidas de segurança técnicas e administrativas, de acordo com as melhores práticas de mercado e a legislação vigente (LGPD), para proteger seus dados pessoais contra acesso, alteração, divulgação ou destruição não autorizados.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Seus Direitos</h2>
              <p className="mb-4">
                Como titular dos dados, você tem o direito de solicitar o acesso, a correção, a atualização e a exclusão dos seus dados pessoais. Você também pode gerenciar as suas preferências de recebimento de comunicações de marketing a qualquer momento através do seu painel de usuário.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Tratamento de Dados (DPO)</h2>
              <p className="mb-4">
                Para exercer seus direitos, relatar incidentes de segurança, ou para tirar quaisquer dúvidas específicas sobre o processamento e a proteção dos seus dados pessoais, você pode entrar em contato diretamente com o nosso Encarregado de Proteção de Dados (DPO) e CTO através do seguinte e-mail:
              </p>
              <p className="mb-4 font-bold text-[#0e6b17]">
                Email: ti@feiracasa.com.br
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Alterações na Política de Privacidade</h2>
              <p className="mb-4">
                Podemos atualizar esta Política de Privacidade periodicamente. Qualquer mudança será refletida nesta página, e em caso de mudanças materiais, enviaremos uma notificação para o endereço de e-mail cadastrado na sua conta.
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
