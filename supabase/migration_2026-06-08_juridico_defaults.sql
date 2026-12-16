-- Migration: Inserção dos textos padrão (Termos de Uso e Política de Privacidade)
-- Executar no Supabase SQL Editor

-- ─────────────────────────────────────────────
-- JURÍDICO
-- ─────────────────────────────────────────────

INSERT INTO public.mktplace_feira_site_settings (key, value, label, group_name, input_type, sort_order) VALUES
  (
    'legal_terms_of_use', 
    '<p>Última atualização: 08 de Junho de 2026</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Aceitação dos Termos</h2>
<p class="mb-4">Ao acessar e utilizar a plataforma Feira.Casa, você concorda em cumprir e ficar vinculado aos seguintes termos e condições de uso. Se você não concordar com qualquer parte destes termos, não deverá utilizar nosso site ou serviços.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Descrição do Serviço</h2>
<p class="mb-4">O Feira.Casa é um marketplace que conecta feirantes, produtores locais e chefs de cozinha diretamente com os consumidores finais. Nossa plataforma facilita a compra e venda de produtos frescos, hortifruti, artesanais e refeições.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Cadastro e Segurança</h2>
<p class="mb-4">Para utilizar certas funcionalidades do Feira.Casa, você precisará se cadastrar e criar uma conta. Você é responsável por manter a confidencialidade de suas informações de login e por todas as atividades que ocorrerem em sua conta.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Obrigações dos Usuários</h2>
<p class="mb-4">Você concorda em usar a plataforma apenas para fins legais e de acordo com estes Termos. É estritamente proibido fornecer informações falsas, violar direitos de propriedade intelectual de terceiros ou utilizar o site de forma que possa danificar, desativar ou sobrecarregar nossos servidores.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Pagamentos e Reembolsos</h2>
<p class="mb-4">Os pagamentos são processados de forma segura através de nossos parceiros de pagamento. As políticas de reembolso e devolução variam de acordo com o produtor ou vendedor, devendo o consumidor verificar as regras específicas no momento da compra. O Feira.Casa não se responsabiliza diretamente por produtos perecíveis após a entrega.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Propriedade Intelectual</h2>
<p class="mb-4">Todo o conteúdo presente no Feira.Casa, incluindo textos, gráficos, logotipos, ícones, imagens e software, é de propriedade exclusiva da Feira.Casa ou de seus fornecedores de conteúdo, protegido pelas leis de direitos autorais e de propriedade intelectual aplicáveis.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Modificações dos Termos</h2>
<p class="mb-4">Reservamo-nos o direito de modificar estes termos a qualquer momento. Notificaremos os usuários sobre alterações significativas através de aviso no site ou por e-mail.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">8. Contato</h2>
<p class="mb-4">Se você tiver alguma dúvida sobre estes Termos de Uso, entre em contato conosco através do nosso formulário de suporte na plataforma.</p>',
    'Termos de Uso',
    'juridico',
    'textarea',
    1
  ),
  (
    'legal_privacy_policy',
    '<p>Última atualização: 08 de Junho de 2026</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">1. Informações que Coletamos</h2>
<p class="mb-4">No Feira.Casa, nós coletamos informações fornecidas por você durante o cadastro (como nome, e-mail, telefone, endereço), dados de transações de compra e venda, bem como informações coletadas automaticamente sobre a sua interação com a nossa plataforma, incluindo endereço de IP e cookies.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">2. Como Usamos as Informações</h2>
<p class="mb-4">As informações coletadas são utilizadas para:</p>
<ul class="list-disc pl-6 mb-4">
<li>Fornecer, operar e manter nossa plataforma;</li>
<li>Processar transações e enviar avisos relacionados;</li>
<li>Melhorar e personalizar a experiência do usuário;</li>
<li>Comunicar promoções, atualizações e informações de marketing (mediante o seu consentimento);</li>
<li>Prevenir fraudes e garantir a segurança do nosso ambiente.</li>
</ul>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">3. Compartilhamento de Dados</h2>
<p class="mb-4">Não vendemos seus dados pessoais. Compartilhamos informações apenas quando necessário para a prestação do serviço (como repassar seu endereço de entrega e nome para o feirante ou parceiro logístico responsável), cumprimento de obrigações legais, ou com fornecedores de serviços terceirizados sob estritos acordos de confidencialidade.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">4. Segurança de Dados</h2>
<p class="mb-4">Adotamos medidas de segurança técnicas e administrativas, de acordo com as melhores práticas de mercado e a legislação vigente (LGPD), para proteger seus dados pessoais contra acesso, alteração, divulgação ou destruição não autorizados.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">5. Seus Direitos</h2>
<p class="mb-4">Como titular dos dados, você tem o direito de solicitar o acesso, a correção, a atualização e a exclusão dos seus dados pessoais. Você também pode gerenciar as suas preferências de recebimento de comunicações de marketing a qualquer momento através do seu painel de usuário.</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">6. Tratamento de Dados (DPO)</h2>
<p class="mb-4">Para exercer seus direitos, relatar incidentes de segurança, ou para tirar quaisquer dúvidas específicas sobre o processamento e a proteção dos seus dados pessoais, você pode entrar em contato diretamente com o nosso Encarregado de Proteção de Dados (DPO) e CTO através do seguinte e-mail:</p>
<p class="mb-4 font-bold text-[#0e6b17]">Email: ti@feiracasa.com.br</p>
<h2 class="text-2xl font-bold text-[#1b1c19] mt-8 mb-4">7. Alterações na Política de Privacidade</h2>
<p class="mb-4">Podemos atualizar esta Política de Privacidade periodicamente. Qualquer mudança será refletida nesta página, e em caso de mudanças materiais, enviaremos uma notificação para o endereço de e-mail cadastrado na sua conta.</p>',
    'Política de Privacidade',
    'juridico',
    'textarea',
    2
  )
ON CONFLICT (key) DO UPDATE 
SET 
  value = EXCLUDED.value,
  label = EXCLUDED.label,
  group_name = EXCLUDED.group_name,
  input_type = EXCLUDED.input_type,
  updated_at = now();
