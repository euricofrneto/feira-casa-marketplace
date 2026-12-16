'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Truck, Eye, EyeOff, ArrowRight, MapPin, Phone, Shield } from 'lucide-react';

export default function LoginDeliveryPage() {
  const [showPass, setShowPass] = useState(false);
  const [form, setForm] = useState({ phone: '', password: '' });

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length <= 11) {
      v = v.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d{4})$/, '$1-$2');
    }
    setForm(f => ({ ...f, phone: v }));
  };

  return (
    <div className="min-h-screen bg-[#f8f9f8] flex">

      {/* Left Panel */}
      <div className="hidden lg:flex flex-col w-[480px] bg-[#125d30] text-white p-12 shrink-0 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <img
            src="https://images.unsplash.com/photo-1558618666-fcd25c85cd64?q=80&w=800&auto=format&fit=crop"
            className="w-full h-full object-cover"
            alt=""
          />
        </div>
        <div className="relative z-10 flex-1 flex flex-col">
          <Link href="/" className="mb-auto"><img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} /></Link>

          <div className="space-y-8">
            <div className="w-20 h-20 bg-white/20 rounded-3xl flex items-center justify-center">
              <Truck size={40} />
            </div>
            <div>
              <h1 className="text-[40px] font-black leading-tight tracking-tight mb-4">
                Bem-vindo,<br />Entregador!
              </h1>
              <p className="text-white/70 text-lg font-medium leading-relaxed">
                Acesse seu painel, veja as rotas do dia e comece a fazer entregas fresquinhas para os clientes.
              </p>
            </div>

            <div className="space-y-4">
              {[
                { icon: MapPin, text: 'Rotas otimizadas em tempo real' },
                { icon: Phone, text: 'Contato direto com o cliente' },
                { icon: Shield, text: 'Suporte dedicado 7 dias por semana' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                    <Icon size={16} />
                  </div>
                  <p className="font-medium text-white/80">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">

          {/* Mobile brand */}
          <div className="lg:hidden mb-10 text-center">
            <div className="w-16 h-16 bg-[#125d30] rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Truck size={32} className="text-white" />
            </div>
            <div className="flex items-center justify-center gap-2"><img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} /><span className="text-2xl font-black text-gray-900">Delivery</span></div>
          </div>

          <div className="mb-10">
            <h2 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight mb-2">Entrar na conta</h2>
            <p className="text-gray-500 font-medium">Use seu celular cadastrado para acessar.</p>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Número de Celular</label>
              <div className="relative">
                <Phone size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="tel"
                  value={form.phone}
                  onChange={handlePhoneChange}
                  placeholder="(11) 9 0000-0000"
                  className="w-full pl-14 pr-6 py-5 bg-white border border-gray-200 rounded-[24px] outline-none font-bold text-sm focus:border-green-600/50 focus:shadow-lg focus:shadow-green-900/5 transition-all"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Senha</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full px-6 py-5 bg-white border border-gray-200 rounded-[24px] outline-none font-bold text-sm focus:border-green-600/50 focus:shadow-lg focus:shadow-green-900/5 transition-all pr-14"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(v => !v)}
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 transition-colors"
                >
                  {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <Link href="#" className="text-sm font-bold text-green-700 hover:text-green-800 transition-colors">
                Esqueceu a senha?
              </Link>
            </div>

            <Link href="/portal/delivery">
              <button className="w-full py-5 bg-[#125d30] text-white rounded-[24px] font-black text-base shadow-xl shadow-green-900/20 hover:bg-green-800 transition-all active:scale-[0.98] flex items-center justify-center gap-3 mt-2">
                Entrar no Painel
                <ArrowRight size={20} />
              </button>
            </Link>
          </div>

          {/* Status Badge */}
          <div className="mt-8 p-5 bg-green-50 border border-green-100 rounded-[24px] flex items-center gap-4">
            <div className="w-10 h-10 bg-green-700 rounded-xl flex items-center justify-center shrink-0">
              <Truck size={20} className="text-white" />
            </div>
            <div>
              <p className="font-black text-green-800 text-sm">Precisa se cadastrar?</p>
              <p className="text-xs text-green-600 font-medium">Fale com seu gestor de logística.</p>
            </div>
          </div>

          <p className="mt-8 text-center text-sm text-gray-400 font-medium">
            Outros tipos de acesso?{' '}
            <Link href="/login" className="text-green-700 font-black hover:text-green-800 transition-colors">
              Escolher perfil
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
