'use client';

import React, { useState } from 'react';
import {
  HelpCircle, ChevronDown, ChevronUp, Package, ShoppingBag,
  MapPin, CreditCard, User, MessageCircle, Search, Heart,
  ArrowRight, Mail, AlertCircle, Info, Star, Zap,
} from 'lucide-react';

interface FAQ { q: string; a: string; }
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
        q: 'Como faço meu primeiro pedido na Feira.Casa?',
        a: 'Acesse o site, encontre produtos ou feirantes na sua região, adicione itens ao carrinho e finalize o pedido. Você pode pagar via PIX, cartão de crédito ou débito. O feirante confirmará o pedido em até 30 minutos.',
      },
      {
        q: 'Preciso criar uma conta para comprar?',
        a: 'Sim, é necessário criar uma conta gratuita para fazer pedidos. O cadastro leva menos de 2 minutos e você pode entrar com e-mail ou redes sociais.',
      },
      {
        q: 'Como encontro feirantes perto de mim?',
        a: 'Na busca do site, selecione sua cidade ou ative a localização. Os feirantes e feiras disponíveis na sua região aparecerão automaticamente, com indicação de distância.',
      },
      {
        q: 'Posso comprar de mais de um feirante no mesmo pedido?',
        a: 'Cada pedido é vinculado a um feirante. Se quiser produtos de diferentes feirantes, finalize pedidos separados para cada um.',
      },
    ],
  },
  {
    id: 'pedidos',
    label: 'Meus Pedidos',
    icon: ShoppingBag,
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    faqs: [
      {
        q: 'Como acompanho o status do meu pedido?',
        a: 'Acesse "Meus Pedidos" no seu painel. Cada pedido tem um status em tempo real: Aguardando Confirmação → Confirmado → Em Preparo → Pronto → Em Entrega → Entregue.',
      },
      {
        q: 'O feirante não confirmou meu pedido. O que faço?',
        a: 'Se o pedido ficar mais de 30 minutos sem confirmação, ele pode ser cancelado automaticamente e o valor estornado. Você também pode cancelar manualmente antes da confirmação pelo painel de pedidos.',
      },
      {
        q: 'Posso cancelar um pedido?',
        a: 'Sim, antes da confirmação pelo feirante. Após a confirmação do preparo, o cancelamento depende da aprovação do feirante. Acesse "Meus Pedidos" → clique no pedido → "Cancelar Pedido".',
      },
      {
        q: 'Posso repetir um pedido anterior?',
        a: 'Sim! Na tela inicial do seu painel, aparece o último pedido com a opção "Repetir Pedido". Você também pode repetir qualquer pedido anterior em "Meus Pedidos".',
      },
      {
        q: 'Como funciona a nota fiscal dos meus pedidos?',
        a: 'Cada feirante é responsável pela emissão da sua nota fiscal. Se precisar de nota, entre em contato diretamente com o feirante. O Feira.Casa não emite notas em nome dos feirantes.',
      },
    ],
  },
  {
    id: 'entrega',
    label: 'Entrega e Retirada',
    icon: Package,
    color: 'text-purple-600',
    bg: 'bg-purple-50',
    faqs: [
      {
        q: 'Como funciona a entrega?',
        a: 'O feirante pode oferecer entrega própria, entregador parceiro (Pick\'n\'Go) ou retirada na feira. As opções disponíveis aparecem na hora do pedido conforme a oferta do feirante.',
      },
      {
        q: 'Posso escolher horário de entrega ou retirada?',
        a: 'Sim, se o feirante oferecer agendamento. Na tela de finalização do pedido, você verá as janelas de horário disponíveis para escolher.',
      },
      {
        q: 'E se o entregador não aparecer?',
        a: 'Entre em contato com o suporte pelo WhatsApp ou e-mail. Registre o ocorrido informando o número do pedido para agilizar o atendimento.',
      },
      {
        q: 'Qual o prazo de entrega?',
        a: 'O prazo varia por feirante e modalidade. Produtos frescos geralmente têm entrega no mesmo dia ou agendada para o dia seguinte. Veja o prazo estimado antes de confirmar o pedido.',
      },
    ],
  },
  {
    id: 'pagamentos',
    label: 'Pagamentos',
    icon: CreditCard,
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    faqs: [
      {
        q: 'Quais formas de pagamento são aceitas?',
        a: 'PIX (desconto especial), cartão de crédito (até 12×), cartão de débito e, em alguns feirantes, pagamento na retirada. As opções disponíveis dependem de cada feirante.',
      },
      {
        q: 'Meu pagamento não foi processado. O que fazer?',
        a: 'Verifique os dados do cartão ou a chave PIX. Se o erro persistir, tente outra forma de pagamento ou entre em contato com o suporte informando o número do pedido.',
      },
      {
        q: 'Como funciona o reembolso em caso de cancelamento?',
        a: 'O reembolso é automático: PIX e débito em até 1 dia útil, cartão de crédito em até 2 faturas (conforme a operadora). Você receberá um e-mail de confirmação do estorno.',
      },
      {
        q: 'Posso parcelar meu pedido no cartão?',
        a: 'Sim, se o feirante habilitou parcelamento. O número de parcelas disponíveis aparece na tela de pagamento. Parcelas sem juros variam por feirante.',
      },
    ],
  },
  {
    id: 'favoritos',
    label: 'Favoritos e Listas',
    icon: Heart,
    color: 'text-pink-600',
    bg: 'bg-pink-50',
    faqs: [
      {
        q: 'Como salvo um feirante ou produto como favorito?',
        a: 'Clique no coração ao lado do feirante ou produto. Ele aparecerá em "Favoritos" no seu painel para acesso rápido.',
      },
      {
        q: 'O que é a Lista de Compras?',
        a: 'É uma lista personalizada onde você salva produtos que compra regularmente. Você pode adicionar itens à lista e fazer pedidos rapidamente sem precisar buscar novamente.',
      },
      {
        q: 'Posso compartilhar minha Lista de Compras?',
        a: 'Esta funcionalidade ainda está em desenvolvimento. Em breve você poderá compartilhar listas com familiares e amigos.',
      },
    ],
  },
  {
    id: 'conta',
    label: 'Minha Conta',
    icon: User,
    color: 'text-gray-600',
    bg: 'bg-gray-100',
    faqs: [
      {
        q: 'Como altero minha senha?',
        a: 'Acesse "Meu Perfil" → "Configurações" → "Segurança". Informe a senha atual e a nova senha. A alteração é imediata.',
      },
      {
        q: 'Como atualizo meu endereço de entrega?',
        a: 'Acesse "Meus Endereços" no painel. Você pode adicionar, editar ou excluir endereços e definir um como padrão para facilitar futuros pedidos.',
      },
      {
        q: 'Esqueci minha senha. Como recupero?',
        a: 'Na tela de login, clique em "Esqueci minha senha". Informe o e-mail cadastrado e você receberá um link de redefinição. Verifique também a caixa de spam.',
      },
      {
        q: 'Como encerro minha conta?',
        a: 'O encerramento é feito mediante solicitação pelo e-mail de suporte (mkt@feiracasa.com.br). Certifique-se de que não há pedidos pendentes antes de solicitar.',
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

export default function AjudaCompradorPage() {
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

  const displayTopics = activeTopic ? filtered.filter(t => t.id === activeTopic) : filtered;

  return (
    <div className="min-h-screen">
      {/* Hero */}
      <div className="w-full bg-gradient-to-br from-[#125d30] to-[#0e4a24] px-6 py-14 text-white rounded-3xl mb-8" style={{ textAlign: 'center' }}>
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/10 mb-5">
          <HelpCircle size={28} className="text-white" />
        </div>
        <h1 className="text-3xl font-black mb-2">Central de Ajuda</h1>
        <p style={{ color: '#bbf7d0', fontSize: 14, fontWeight: 500, maxWidth: 520, margin: '0 auto 32px', lineHeight: 1.7 }}>
          Tire suas dúvidas sobre pedidos, pagamentos, entregas e sua conta.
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

      {/* Quick contacts */}
      {!search && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <a
            href="https://wa.me/5561996119221?text=Olá,%20preciso%20de%20ajuda%20com%20meu%20pedido%20na%20Feira.Casa"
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
          <a
            href="mailto:ti@feiracasa.com.br"
            className="flex items-center gap-4 bg-white rounded-2xl px-5 py-4 border border-gray-100 hover:border-orange-200 hover:shadow-md transition-all group"
          >
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center shrink-0 group-hover:bg-orange-100 transition-colors">
              <Mail size={20} className="text-orange-600" />
            </div>
            <div>
              <p className="text-sm font-black text-[#1b1c19]">DPO / Privacidade</p>
              <p className="text-xs text-gray-500">ti@feiracasa.com.br</p>
            </div>
            <ArrowRight size={16} className="ml-auto text-gray-300 group-hover:text-orange-600 transition-colors" />
          </a>
        </div>
      )}

      {/* Topic filters */}
      {!search && (
        <div className="flex gap-2 flex-wrap mb-8">
          <button
            onClick={() => setActiveTopic(null)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              !activeTopic ? 'bg-[#125d30] text-white shadow-sm' : 'bg-white text-gray-500 border border-gray-100 hover:border-gray-200'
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
      <div className="mt-12 w-full bg-gradient-to-r from-[#125d30] to-[#0e4a24] rounded-3xl p-8 text-white" style={{ textAlign: 'center' }}>
        <Star size={28} className="mx-auto mb-3 text-yellow-300" />
        <h3 className="text-lg font-black mb-2">Não encontrou o que procurava?</h3>
        <p style={{ color: '#bbf7d0', fontSize: 14, maxWidth: 420, margin: '0 auto 24px', lineHeight: 1.7 }}>
          Nossa equipe está pronta para ajudar você pelo WhatsApp ou e-mail.
        </p>
        <div className="flex justify-center gap-3 flex-wrap">
          <a
            href="https://wa.me/5561996119221?text=Olá,%20preciso%20de%20ajuda%20com%20meu%20pedido%20na%20Feira.Casa"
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
  );
}
