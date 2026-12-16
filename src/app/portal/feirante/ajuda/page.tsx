'use client';

import React, { useState } from 'react';
import {
  HelpCircle, ChevronDown, ChevronUp, Package, ShoppingBag,
  DollarSign, Store, User, MessageCircle, Search, BookOpen,
  Zap, ArrowRight, Phone, Mail, ExternalLink, CheckCircle2,
  AlertCircle, Info, Star, TrendingUp
} from 'lucide-react';

interface FAQ {
  q: string;
  a: string;
}

interface Topic {
  id: string;
  label: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  faqs: FAQ[];
}

const TOPICS: Topic[] = [
  {
    id: 'primeiros-passos',
    label: 'Primeiros Passos',
    icon: Zap,
    color: 'text-orange-600',
    bg: 'bg-orange-50',
    faqs: [
      {
        q: 'Como faço para começar a vender na Feira.Casa?',
        a: 'Após o cadastro, complete seu perfil em "Meu Perfil" com nome da banca, foto e chave PIX. Em seguida, cadastre seus produtos em "Meus Produtos" e aguarde a aprovação. Assim que aprovado, sua loja aparece no marketplace.',
      },
      {
        q: 'Quanto tempo leva para minha conta ser aprovada?',
        a: 'A aprovação inicial é feita pela equipe da Feira.Casa e costuma levar até 2 dias úteis. Você receberá um e-mail quando sua conta estiver ativa. Se precisar de urgência, entre em contato pelo WhatsApp de suporte.',
      },
      {
        q: 'Preciso pagar algo para começar?',
        a: 'Você pode testar a plataforma no plano gratuito com até 5 produtos. Para mais produtos e recursos avançados, consulte os planos disponíveis em "Assinatura".',
      },
      {
        q: 'Como configuro minha chave PIX para receber pagamentos?',
        a: 'Acesse "Meu Perfil" → aba "Financeiro" e informe sua chave PIX (CPF, CNPJ, e-mail, telefone ou chave aleatória). Essa chave é usada para os repasses automáticos da plataforma.',
      },
    ],
  },
  {
    id: 'produtos',
    label: 'Produtos',
    icon: Package,
    color: 'text-green-700',
    bg: 'bg-green-50',
    faqs: [
      {
        q: 'Como cadastro um novo produto?',
        a: 'Vá em "Meus Produtos" → clique em "Novo Produto". Preencha nome, descrição, preço, unidade (kg, unidade, dúzia etc.) e adicione fotos. Quanto mais detalhado, maior a chance de venda.',
      },
      {
        q: 'Posso cadastrar produtos por quilo ou por unidade?',
        a: 'Sim. No campo "Unidade de Medida" você escolhe kg, g, unidade, dúzia, maço, caixa, litro, entre outros. O preço é definido por essa unidade.',
      },
      {
        q: 'Como pausar um produto temporariamente?',
        a: 'Na lista de "Meus Produtos", clique no produto e altere o status para "Inativo" ou "Esgotado". Ele sai do marketplace imediatamente, mas pode ser reativado a qualquer momento.',
      },
      {
        q: 'Posso marcar produtos como orgânicos?',
        a: 'Sim. No formulário do produto existe o campo "Produto Orgânico". Produtos marcados como orgânicos recebem um selo especial na vitrine, o que atrai mais clientes.',
      },
      {
        q: 'Como adiciono fotos de boa qualidade?',
        a: 'Use imagens com boa iluminação natural, fundo neutro (branco ou madeira) e resolução mínima de 800×800 px. Fotos reais do seu produto vendem muito mais do que imagens genéricas.',
      },
    ],
  },
  {
    id: 'pedidos',
    label: 'Pedidos',
    icon: ShoppingBag,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    faqs: [
      {
        q: 'Como sei quando recebi um pedido?',
        a: 'Você recebe uma notificação no portal (sino no topo) e um alerta sonoro se estiver com o portal aberto. Recomendamos deixar o portal aberto em uma aba durante os horários de atendimento.',
      },
      {
        q: 'Qual o prazo para confirmar um pedido?',
        a: 'O prazo padrão é de 30 minutos após o pedido entrar. Se não houver resposta, o sistema pode cancelar automaticamente e notificar o cliente. Configure esse prazo em Configurações.',
      },
      {
        q: 'Como confirmar, preparar e marcar pedido como pronto?',
        a: 'Em "Meus Pedidos", clique no pedido → use os botões de status: "Confirmar" → "Em Preparo" → "Pronto para Retirada/Entrega". O cliente acompanha cada etapa em tempo real.',
      },
      {
        q: 'O cliente pode cancelar um pedido já confirmado?',
        a: 'O cliente pode solicitar cancelamento antes do início do preparo. Após confirmação do preparo, o cancelamento depende da sua aprovação. Devolução de valores segue a política da plataforma.',
      },
      {
        q: 'Como funciona a entrega? Eu preciso entregar?',
        a: 'A Feira.Casa pode acionar entregadores parceiros (Pick\'n\'Go e outros). Você também pode oferecer retirada na feira. Configure o método de entrega nas preferências da sua loja.',
      },
    ],
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    icon: DollarSign,
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    faqs: [
      {
        q: 'Quando recebo pelos pedidos?',
        a: 'Os repasses são feitos semanalmente, toda sexta-feira, referentes às vendas confirmadas e entregues até quarta-feira. O valor cai direto na sua chave PIX cadastrada.',
      },
      {
        q: 'Qual a comissão da Feira.Casa sobre minhas vendas?',
        a: 'A comissão varia conforme o seu plano de assinatura. No plano básico é de 8% sobre o valor de cada venda. Planos maiores têm comissão reduzida. Veja detalhes em "Assinatura".',
      },
      {
        q: 'Onde vejo meu saldo e histórico de pagamentos?',
        a: 'Acesse "Financeiro e Saques" no menu lateral. Lá você vê o saldo disponível, vendas do período, histórico de repasses e pode solicitar antecipação quando disponível.',
      },
      {
        q: 'Como funciona o processo de devolução financeira?',
        a: 'Se um pedido for cancelado após pagamento, o valor é retido e devolvido ao cliente automaticamente. Se já foi repassado a você, o valor é descontado do próximo repasse.',
      },
      {
        q: 'Posso emitir nota fiscal pelas vendas?',
        a: 'A Feira.Casa não emite nota fiscal em seu nome, mas você pode usar um contador ou o sistema da NFE.io integrado à plataforma. Consulte o suporte para orientações fiscais.',
      },
    ],
  },
  {
    id: 'feiras',
    label: 'Feiras e PDV',
    icon: Store,
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    faqs: [
      {
        q: 'Como me vinculo a uma feira da plataforma?',
        a: 'Acesse "Pontos de Venda" → clique em "Solicitar Vaga" na feira desejada. A Feira.Casa ou o organizador da feira avaliará o pedido. Você será notificado sobre a aprovação.',
      },
      {
        q: 'Posso vender em mais de uma feira ao mesmo tempo?',
        a: 'Sim. Você pode se vincular a múltiplas feiras. Cada Ponto de Venda (PDV) tem seu próprio painel de pedidos e configurações, permitindo gestão independente.',
      },
      {
        q: 'O que é o PDV presencial?',
        a: 'O PDV (Ponto de Venda) é uma ferramenta para registrar vendas presenciais na feira, sem que o cliente precise usar o aplicativo. Acesse em "Pontos de Venda" → "PDV".',
      },
      {
        q: 'Como saber os dias e horários de cada feira?',
        a: 'As informações de cada feira aparecem na sua tela de "Pontos de Venda". Dias de funcionamento, horários e endereço completo ficam na aba de detalhes de cada PDV.',
      },
    ],
  },
  {
    id: 'conta',
    label: 'Conta e Perfil',
    icon: User,
    color: 'text-gray-600',
    bg: 'bg-gray-100',
    faqs: [
      {
        q: 'Como altero minha senha?',
        a: 'Acesse "Meu Perfil" → aba "Segurança". Informe a senha atual e a nova senha (mínimo 8 caracteres com letras e números). A alteração é imediata.',
      },
      {
        q: 'Como atualizo a foto do meu perfil?',
        a: 'Em "Meu Perfil" → aba "Pessoal", clique no ícone de câmera na foto atual. Faça upload de uma imagem (JPG ou PNG, máx. 2 MB). Recomendamos uma foto da sua banca ou logo.',
      },
      {
        q: 'Esqueci minha senha. O que faço?',
        a: 'Na tela de login, clique em "Esqueci minha senha". Informe o e-mail cadastrado e você receberá um link de redefinição. Verifique também a caixa de spam.',
      },
      {
        q: 'Como encerro minha conta?',
        a: 'O encerramento de conta é feito mediante solicitação pelo WhatsApp ou e-mail de suporte. Antes do encerramento, todos os repasses pendentes são processados.',
      },
    ],
  },
];

function FAQItem({ faq }: { faq: FAQ }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`border border-gray-100 rounded-2xl transition-all duration-200 ${open ? 'bg-white shadow-sm' : 'bg-white hover:border-gray-200'}`}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
      >
        <span className="text-sm font-bold text-[#1b1c19] leading-snug">{faq.q}</span>
        <span className="shrink-0 text-[#0e6b17]">
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>
      {open && (
        <div className="px-5 pb-5">
          <p className="text-sm text-gray-600 leading-relaxed">{faq.a}</p>
        </div>
      )}
    </div>
  );
}

export default function AjudaPage() {
  const [search, setSearch] = useState('');
  const [activeTopic, setActiveTopic] = useState<string | null>(null);

  const filtered = TOPICS.map(topic => ({
    ...topic,
    faqs: topic.faqs.filter(
      f =>
        !search ||
        f.q.toLowerCase().includes(search.toLowerCase()) ||
        f.a.toLowerCase().includes(search.toLowerCase())
    ),
  })).filter(t => !search || t.faqs.length > 0);

  const displayTopics = activeTopic
    ? filtered.filter(t => t.id === activeTopic)
    : filtered;

  return (
    <div className="min-h-screen bg-[#f8f9f8]">
      {/* Hero */}
      <div className="bg-gradient-to-br from-[#125d30] to-[#0e4a24] px-6 py-14 text-white" style={{ textAlign: 'center' }}>
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/10 mb-5">
          <HelpCircle size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-black mb-2">Central de Ajuda</h1>
        <p style={{ color: '#bbf7d0', fontSize: 14, fontWeight: 500, maxWidth: 520, margin: '0 auto 32px', lineHeight: 1.7 }}>
          Respostas rápidas para as dúvidas mais comuns dos feirantes
        </p>

        {/* Search */}
        <div style={{ width: '100%', maxWidth: 520, margin: '0 auto', position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Buscar por palavra-chave..."
            value={search}
            onChange={e => { setSearch(e.target.value); setActiveTopic(null); }}
            style={{ width: '100%', boxSizing: 'border-box', paddingLeft: 44, paddingRight: 16, paddingTop: 14, paddingBottom: 14, borderRadius: 16, background: 'white', color: '#1b1c19', fontSize: 14, fontWeight: 500, outline: 'none', boxShadow: '0 10px 40px rgba(0,0,0,0.15)', border: 'none' }}
          />
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-10">
        {/* Quick actions */}
        {!search && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-10">
            <a
              href="https://wa.me/5561996119221?text=Olá,%20preciso%20de%20ajuda%20com%20minha%20conta%20na%20Feira.Casa"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 bg-white rounded-2xl px-5 py-4 border border-gray-100 hover:border-green-200 hover:shadow-md transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center shrink-0 group-hover:bg-green-100 transition-colors">
                <MessageCircle size={20} className="text-green-700" />
              </div>
              <div>
                <p className="text-sm font-black text-[#1b1c19]">WhatsApp</p>
                <p className="text-xs text-gray-500">Falar com suporte</p>
              </div>
              <ArrowRight size={16} className="ml-auto text-gray-300 group-hover:text-green-600 transition-colors" />
            </a>
            <a
              href="mailto:mkt@feiracasa.com.br"
              className="flex items-center gap-4 bg-white rounded-2xl px-5 py-4 border border-gray-100 hover:border-blue-200 hover:shadow-md transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
                <Mail size={20} className="text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-black text-[#1b1c19]">E-mail</p>
                <p className="text-xs text-gray-500">mkt@feiracasa.com.br</p>
              </div>
              <ArrowRight size={16} className="ml-auto text-gray-300 group-hover:text-blue-600 transition-colors" />
            </a>
            <div className="flex items-center gap-4 bg-white rounded-2xl px-5 py-4 border border-gray-100">
              <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center shrink-0">
                <Phone size={20} className="text-orange-600" />
              </div>
              <div>
                <p className="text-sm font-black text-[#1b1c19]">Horário</p>
                <p className="text-xs text-gray-500">Seg–Sex, 8h às 18h</p>
              </div>
            </div>
          </div>
        )}

        {/* Topic filters */}
        {!search && (
          <div className="flex gap-2 flex-wrap mb-8">
            <button
              onClick={() => setActiveTopic(null)}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                !activeTopic
                  ? 'bg-[#125d30] text-white shadow-sm'
                  : 'bg-white text-gray-500 border border-gray-100 hover:border-gray-200'
              }`}
            >
              Todos
            </button>
            {TOPICS.map(t => (
              <button
                key={t.id}
                onClick={() => setActiveTopic(activeTopic === t.id ? null : t.id)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition-all ${
                  activeTopic === t.id
                    ? 'bg-[#125d30] text-white shadow-sm'
                    : 'bg-white text-gray-500 border border-gray-100 hover:border-gray-200'
                }`}
              >
                <t.icon size={13} />
                {t.label}
              </button>
            ))}
          </div>
        )}

        {/* Search results info */}
        {search && (
          <div className="flex items-center gap-2 mb-6 text-sm text-gray-500">
            <Info size={15} />
            <span>
              {filtered.reduce((acc, t) => acc + t.faqs.length, 0)} resultado(s) para{' '}
              <span className="font-bold text-[#1b1c19]">"{search}"</span>
            </span>
          </div>
        )}

        {/* FAQ sections */}
        {displayTopics.length === 0 ? (
          <div className="text-center py-16">
            <AlertCircle size={40} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-400 font-medium">Nenhum resultado encontrado.</p>
            <p className="text-xs text-gray-400 mt-1">Tente palavras diferentes ou fale com o suporte.</p>
          </div>
        ) : (
          displayTopics.map(topic => (
            <div key={topic.id} className="mb-10">
              <div className="flex items-center gap-3 mb-4">
                <div className={`w-9 h-9 rounded-xl ${topic.bg} flex items-center justify-center`}>
                  <topic.icon size={18} className={topic.color} />
                </div>
                <h2 className="text-base font-black text-[#1b1c19]">{topic.label}</h2>
                <span className="text-xs text-gray-400 font-medium">{topic.faqs.length} perguntas</span>
              </div>
              <div className="flex flex-col gap-2">
                {topic.faqs.map((faq, i) => (
                  <FAQItem key={i} faq={faq} />
                ))}
              </div>
            </div>
          ))
        )}

        {/* Bottom CTA */}
        <div className="mt-12 bg-gradient-to-r from-[#125d30] to-[#0e4a24] rounded-3xl p-8 text-white" style={{ textAlign: 'center' }}>
          <Star size={28} className="mx-auto mb-3 text-yellow-300" />
          <h3 className="text-lg font-black mb-2">Não encontrou o que procurava?</h3>
          <p style={{ color: '#bbf7d0', fontSize: 14, maxWidth: 420, margin: '0 auto 24px', lineHeight: 1.7 }}>
            Nossa equipe de suporte está pronta para ajudar você pelo WhatsApp ou e-mail.
          </p>
          <div className="flex justify-center gap-3 flex-wrap">
            <a
              href="https://wa.me/5561996119221?text=Olá,%20preciso%20de%20ajuda%20com%20minha%20conta%20na%20Feira.Casa"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-white text-[#125d30] px-6 py-3 rounded-xl font-black text-sm hover:bg-green-50 transition-colors"
            >
              <MessageCircle size={16} /> Falar no WhatsApp
            </a>
            <a
              href="mailto:mkt@feiracasa.com.br"
              className="inline-flex items-center gap-2 bg-white/10 text-white border border-white/20 px-6 py-3 rounded-xl font-black text-sm hover:bg-white/20 transition-colors"
            >
              <Mail size={16} /> Enviar E-mail
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
