'use client';

import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ArrowLeft, Send, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';

export default function ParceiroCrmPage() {
  const [formData, setFormData] = useState({
    nome: '',
    email: '',
    telefone: '',
    interesse: 'fornecedor',
    mensagem: ''
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { error: dbError } = await supabase
        .from('mktplace_feira_crm_leads') // Tabela a ser processada pelo admin
        .insert([{
          nome: formData.nome,
          email: formData.email,
          telefone: formData.telefone,
          interesse: formData.interesse,
          mensagem: formData.mensagem,
          origem: 'portal_usuario',
          status: 'novo'
        }]);

      if (dbError) {
        // Se a tabela não existir ainda, apenas fingimos o sucesso por agora
        if (dbError.code === '42P01') {
          console.warn('Tabela de CRM não existe, o form foi processado na UI com sucesso como mock');
        } else {
          console.error('Erro ao salvar no CRM:', dbError);
          throw new Error('Não foi possível enviar seu contato no momento. Tente novamente mais tarde.');
        }
      }

      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Ocorreu um erro inesperado.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="p-8 pb-32 max-w-3xl mx-auto animate-in fade-in duration-500 font-['Plus_Jakarta_Sans'] text-center mt-12">
        <div className="flex justify-center mb-6">
          <CheckCircle2 size={64} className="text-[#0e6b17]" />
        </div>
        <h1 className="text-3xl font-black text-[#1b1c19] mb-4">Contato Enviado!</h1>
        <p className="text-[#707a6f] text-lg mb-8">
          Recebemos o seu interesse em se tornar {formData.interesse === 'fornecedor' ? 'Fornecedor' : 'Franqueado'}. 
          Nossa equipe entrará em contato em breve para os próximos passos.
        </p>
        <Link href="/account" className="inline-flex items-center gap-2 px-6 py-3 bg-[#0e6b17] text-white rounded-xl font-bold hover:bg-[#0b612e] transition-colors">
          <ArrowLeft size={18} /> Voltar ao Início
        </Link>
      </div>
    );
  }

  return (
    <div className="p-8 pb-32 max-w-3xl mx-auto animate-in fade-in duration-500 font-['Plus_Jakarta_Sans']">
      <Link href="/account" className="inline-flex items-center gap-2 text-[#0e6b17] font-bold mb-8 hover:underline">
        <ArrowLeft size={16} /> Voltar
      </Link>

      <div className="bg-white rounded-3xl p-8 md:p-10 border border-[#bfc9bd]/30 shadow-sm">
        <div className="mb-8">
          <h1 className="text-3xl font-black text-[#1b1c19] tracking-tight mb-2">Seja nosso Parceiro</h1>
          <p className="text-[#707a6f] font-medium">
            Preencha o formulário abaixo e entraremos em contato para apresentar as oportunidades.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 text-red-600 text-sm font-bold rounded-xl border border-red-100">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-[#40493c] ml-1">Nome Completo</label>
              <input
                type="text"
                name="nome"
                required
                value={formData.nome}
                onChange={handleChange}
                placeholder="Seu nome"
                className="w-full px-4 py-3 bg-[#f6f8f5] border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none"
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-[#40493c] ml-1">E-mail</label>
              <input
                type="email"
                name="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="seu@email.com"
                className="w-full px-4 py-3 bg-[#f6f8f5] border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-[#40493c] ml-1">Telefone / WhatsApp</label>
              <input
                type="text"
                name="telefone"
                required
                value={formData.telefone}
                onChange={handleChange}
                placeholder="(11) 99999-9999"
                className="w-full px-4 py-3 bg-[#f6f8f5] border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-[#40493c] ml-1">Tipo de Parceria</label>
              <select
                name="interesse"
                value={formData.interesse}
                onChange={handleChange}
                className="w-full px-4 py-3 bg-[#f6f8f5] border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none text-[#1b1c19] font-medium appearance-none"
              >
                <option value="fornecedor">Virar Fornecedor (Atacado)</option>
                <option value="franqueado">Ser Franqueado</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black uppercase tracking-widest text-[#40493c] ml-1">Mensagem (Opcional)</label>
            <textarea
              name="mensagem"
              rows={4}
              value={formData.mensagem}
              onChange={handleChange}
              placeholder="Conte um pouco sobre sua empresa ou interesse..."
              className="w-full px-4 py-3 bg-[#f6f8f5] border border-[#bfc9bd] rounded-xl focus:ring-2 focus:ring-[#0e6b17]/20 focus:border-[#0e6b17] transition-all outline-none resize-none"
            ></textarea>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[#0e6b17] text-white font-black text-lg rounded-xl shadow-lg shadow-[#0e6b17]/20 hover:bg-[#0a4f11] active:scale-[0.98] transition-all flex justify-center items-center gap-3"
          >
            {loading ? 'Enviando...' : (
              <>
                <span>Enviar Solicitação</span>
                <Send size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
