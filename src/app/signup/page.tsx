'use client';

import React from 'react';
import Link from 'next/link';
import { 
  User, 
  Store, 
  Utensils, 
  Building2, 
  ChevronRight,
  ArrowLeft,
  HelpCircle,
  Truck,
  Map
} from 'lucide-react';

export default function SignupSelectionPage() {
  const profiles = [
    {
      id: 'user',
      title: 'Chef da Casa',
      description: 'Dona de casa ou apaixonado por culinária. Compras para o dia a dia.',
      icon: User,
      color: '#0e6b17',
      href: '/signup/user'
    },
    {
      id: 'chef',
      title: 'Chef Gourmet',
      description: 'Restaurantes, bares e cozinhas profissionais. Qualidade e frescor.',
      icon: Utensils,
      color: '#a63b00',
      href: '/cadastro/chef'
    },
    {
      id: 'b2b',
      title: 'Comprador Atacadista',
      description: 'Mercados, hotéis e grandes volumes com faturamento.',
      icon: Building2,
      color: '#30852f',
      href: '/signup/b2b'
    },
    {
      id: 'vendor',
      title: 'Feirante / Produtor',
      description: 'Venda seus produtos direto do campo para nossos clientes.',
      icon: Store,
      color: '#fc6c29',
      href: '/cadastro/feirante'
    },
    {
      id: 'delivery',
      title: 'Feira Delivery',
      description: 'Entregador parceiro. Leve o frescor do campo até a mesa dos clientes.',
      icon: Truck,
      color: '#0066cc',
      href: '/signup/delivery'
    },
    {
      id: 'franchise',
      title: 'Franqueado',
      description: 'Gerencie sua própria região e conecte produtores e clientes locais.',
      icon: Map,
      color: '#8b5cf6',
      href: '/signup/franchise'
    }
  ];

  return (
    <div className="min-h-screen bg-[#fbfaf5] flex flex-col font-['Be_Vietnam_Pro'] text-[#404940]">
      {/* Header */}
      <header className="w-full px-10 py-8 flex justify-between items-center bg-transparent">
        <Link href="/login" className="flex items-center gap-2 text-[#707a6f] font-bold text-xs uppercase tracking-widest hover:text-[#0e6b17] transition-colors">
          <ArrowLeft size={18} /> Voltar para o Login
        </Link>
        <div className="text-2xl font-bold text-[#0e6b17] font-['Plus_Jakarta_Sans']">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </div>
        <div className="bg-[#f0f0e8] p-2 rounded-full cursor-pointer hover:bg-[#e0e0d8] transition-colors">
          <HelpCircle size={22} className="text-[#707a6f]" />
        </div>
      </header>

      <main className="flex-grow flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl text-center mb-12 animate-in fade-in slide-in-from-top-4 duration-700">
          <h1 className="text-[40px] md:text-[56px] font-black text-[#1b1c19] mb-4 leading-tight font-['Plus_Jakarta_Sans']">
            Como você quer <br/>
            <span style={{ color: '#0e6b17' }}>começar hoje?</span>
          </h1>
          <p className="text-base text-[#707a6f] max-w-2xl mx-auto font-medium">
            Selecione o perfil que melhor descreve você para personalizarmos sua experiência na plataforma feira.casa.
          </p>
        </div>

        <div className="w-full max-w-[1100px] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in zoom-in-95 duration-1000">
          {profiles.map(profile => {
            const Icon = profile.icon;
            return (
              <Link 
                key={profile.id} 
                href={profile.href} 
                className="group relative bg-white p-8 rounded-[32px] shadow-sm hover:shadow-2xl transition-all border border-[#bfc9bd]/20 flex flex-col items-start gap-4 active:scale-[0.98]"
              >
                <div 
                  className="flex-shrink-0 w-14 h-14 rounded-[18px] flex items-center justify-center transition-transform group-hover:scale-110" 
                  style={{ backgroundColor: `${profile.color}15`, color: profile.color }}
                >
                  <Icon size={28} />
                </div>
                <div className="flex-grow">
                  <h3 className="text-lg font-extrabold text-[#1b1c19] group-hover:text-[#0e6b17] transition-colors mb-2 font-['Plus_Jakarta_Sans']">
                    {profile.title}
                  </h3>
                  <p className="text-sm text-[#707a6f] font-medium leading-relaxed">
                    {profile.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#bfc9bd] group-hover:text-[#0e6b17] transition-colors">
                  <span>Selecionar perfil</span>
                  <ChevronRight size={14} />
                </div>
              </Link>
            );
          })}
        </div>
      </main>

      <footer className="w-full px-12 py-10 flex flex-col items-center gap-4 bg-[#fbfaf5]">
        <div className="w-12 h-[2px] bg-[#bfc9bd]/30" />
        <p className="text-[11px] font-bold text-[#707a6f] uppercase tracking-widest">
          © 2024 Feira Viva - O frescor do campo na sua porta.
        </p>
      </footer>
    </div>
  );
}
