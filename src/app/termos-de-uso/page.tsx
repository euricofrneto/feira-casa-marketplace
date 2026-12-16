import React from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- Server Component (sem 'use client'), uso legítimo de fetchSiteSettings
import { fetchSiteSettings } from '@/lib/database';

export const revalidate = 60; // Revalidate every 60 seconds

export default async function TermosDeUso() {
  const settings = await fetchSiteSettings();
  const customHTML = settings['legal_terms_of_use'];

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      <Header />
      <main className="flex-grow max-w-4xl mx-auto px-6 py-16">
        <h1 className="text-4xl font-black text-[#0e6b17] mb-8 font-['Plus_Jakarta_Sans']">Termos de Uso</h1>
        <div className="prose prose-green max-w-none text-[#707a6f]">
          {customHTML ? (
            <div dangerouslySetInnerHTML={{ __html: customHTML }} />
          ) : (
            <>
              <p>Última atualização: 08 de Junho de 2026</p>
              
              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Aceitação dos Termos</h2>
              <p className="mb-4">
                Ao acessar e utilizar a plataforma Feira.Casa, você concorda em cumprir e ficar vinculado aos seguintes termos e condições de uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nosso site ou serviços.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Descrição do Serviço</h2>
              <p className="mb-4">
                O Feira.Casa é um marketplace que conecta feirantes, produtores locais e chefs de cozinha diretamente com os consumidores finais. Nossa plataforma facilita a compra e venda de produtos frescos, hortifruti, artesanais e refeições.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Cadastro e Segurança</h2>
              <p className="mb-4">
                Para utilizar certas funcionalidades do Feira.Casa, você precisará se cadastrar e criar uma conta. Você é responsável por manter a confidencialidade de suas informações de login e por todas as atividades que ocorrerem em sua conta.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Obrigações dos Usuários</h2>
              <p className="mb-4">
                Você concorda em usar a plataforma apenas para fins legais e de acordo com estes Termos. É estritamente proibido fornecer informações falsas, violar direitos de propriedade intelectual de terceiros ou utilizar o site de forma que possa danificar, desativar ou sobrecarregar nossos servidores.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Pagamentos e Reembolsos</h2>
              <p className="mb-4">
                Os pagamentos são processados de forma segura através de nossos parceiros de pagamento. As políticas de reembolso e devolução variam de acordo com o produtor ou vendedor, devendo o consumidor verificar as regras específicas no momento da compra. O Feira.Casa não se responsabiliza diretamente por produtos perecíveis após a entrega.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Propriedade Intelectual</h2>
              <p className="mb-4">
                Todo o conteúdo presente no Feira.Casa, incluindo textos, gráficos, logotipos, ícones, imagens e software, é de propriedade exclusiva da Feira.Casa ou de seus fornecedores de conteúdo, protegido pelas leis de direitos autorais e de propriedade intelectual aplicáveis.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Modificações dos Termos</h2>
              <p className="mb-4">
                Reservamo-nos o direito de modificar estes termos a qualquer momento. Notificaremos os usuários sobre alterações significativas através de aviso no site ou por e-mail.
              </p>

              <h2 className="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">8. Contato</h2>
              <p className="mb-4">
                Se você tiver alguma dúvida sobre estes Termos de Uso, entre em contato conosco através do nosso formulário de suporte na plataforma.
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
