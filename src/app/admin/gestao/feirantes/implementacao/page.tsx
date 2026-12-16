'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { Store, Search, LogIn, Loader2, CheckCircle2, Star, MapPin } from 'lucide-react';
import { fetchFeirantesForImplementacaoAction } from '@/actions/feirante';
import { useRouter, useSearchParams } from 'next/navigation';

function ImplementacaoContent() {
  const [feirantes, setFeirantes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    fetchFeirantes();
  }, []);

  // Se o usuário acessar com um ID na URL (clicando no menu da outra tela), já pode perguntar ou implementar direto
  useEffect(() => {
    const idFromUrl = searchParams.get('id');
    if (idFromUrl && feirantes.length > 0) {
      const p = feirantes.find(f => f.id === idFromUrl);
      if (p) {
        handleImplement(p);
      }
    }
  }, [searchParams, feirantes]);

  const fetchFeirantes = async () => {
    setLoading(true);
    try {
      const result = await fetchFeirantesForImplementacaoAction();
      if (result.success && result.data) {
        setFeirantes(result.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleImplement = (partner: any) => {
    const nome = partner.business_name || partner.full_name || partner.email || 'Feirante Sem Nome';
    if (confirm(`Deseja entrar no Modo de Implementação para: ${nome}? Você terá acesso total ao painel deste feirante.`)) {
      // Simula o login injetando o ID do feirante no localStorage
      
      // Save actual admin context
      if (localStorage.getItem('is_impersonating') !== 'true') {
        localStorage.setItem('admin_real_id', localStorage.getItem('user_id') || '');
        localStorage.setItem('admin_real_name', localStorage.getItem('user_name') || '');
        localStorage.setItem('admin_real_role', localStorage.getItem('user_role') || '');
      }

      localStorage.setItem('user_id', partner.id);
      localStorage.setItem('user_name', nome);
      localStorage.setItem('user_role', 'feirante');
      localStorage.setItem('is_impersonating', 'true');
      
      document.cookie = `feira_role=feirante; path=/; max-age=86400`;
      
      router.push('/portal/feirante');
    } else {
      // Limpa a URL se o usuário cancelar
      if (searchParams.has('id')) {
        router.replace('/admin/gestao/feirantes/implementacao');
      }
    }
  };

  const filtered = feirantes.filter(f => {
    const term = search.toLowerCase();
    const nome = (f.business_name || f.full_name || '').toLowerCase();
    const email = (f.email || '').toLowerCase();
    return nome.includes(term) || email.includes(term);
  });

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      {/* Header */}
      <div className="max-w-3xl">
        <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Modo de Implementação</h1>
        <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
          Acesse o painel dos feirantes como se fosse eles. Você poderá gerenciar produtos, PDVs, banners e todas as configurações da conta com acesso total.
        </p>
      </div>

      {/* Search */}
      <div className="w-full relative max-w-full">
        <Search size={20} className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400" />
        <input 
          type="text" 
          placeholder="Buscar por nome ou e-mail..." 
          value={search} 
          onChange={(e) => setSearch(e.target.value)} 
          className="w-full pl-16 pr-6 py-4 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all" 
        />
      </div>

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
          <Loader2 className="animate-spin" size={24} />
          <span className="font-bold text-sm">Carregando feirantes...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400 bg-white rounded-[40px] border border-gray-100">
          <Store size={40} className="opacity-30" />
          <p className="font-bold text-sm">Nenhum feirante encontrado.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {filtered.map(feirante => {
            const avatar = feirante.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(feirante.business_name || feirante.full_name || 'F')}&background=random`;
            const name = feirante.business_name || feirante.full_name || 'Sem nome';
            const status = feirante.status === 'approved' ? 'Ativo' : feirante.status === 'pending' ? 'Pendente' : 'Suspenso';
            const typeLabel = feirante.user_type === 'atacadista' ? 'Atacadista' : feirante.user_type === 'chef' ? 'Chef' : 'Varejista';
            
            return (
              <div key={feirante.id} className="bg-white p-8 rounded-[40px] border border-gray-100 shadow-sm hover:shadow-xl transition-all group">
                <div className="flex justify-between items-start mb-8">
                  <div className="flex items-center gap-6">
                    <div className="w-20 h-20 rounded-[32px] overflow-hidden border-4 border-gray-50 group-hover:border-green-100 transition-all">
                      <img src={avatar} className="w-full h-full object-cover" alt={name} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-2xl font-black text-gray-900">{name}</h3>
                        {status === 'Ativo' && <CheckCircle2 size={18} className="text-green-600" />}
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${typeLabel === 'Atacadista' ? 'bg-orange-50 text-orange-600' : 'bg-blue-50 text-blue-600'}`}>{typeLabel}</span>
                        <span className="text-[11px] font-bold text-gray-400 flex items-center gap-1"><MapPin size={12} />—</span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="grid grid-cols-3 gap-4 mb-8">
                  <div className="p-4 bg-gray-50 rounded-3xl text-center">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">VENDAS</p>
                    <p className="text-lg font-black text-gray-900">—</p>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-3xl text-center">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">AVALIAÇÃO</p>
                    <div className="flex items-center justify-center gap-1">
                      <Star size={14} className="text-gray-300" />
                      <p className="text-lg font-black text-gray-900">—</p>
                    </div>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-3xl text-center">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">STATUS</p>
                    <p className={`text-[11px] font-black uppercase ${status === 'Ativo' ? 'text-green-700' : 'text-orange-600'}`}>{status}</p>
                  </div>
                </div>
                
                <button 
                  onClick={() => handleImplement(feirante)}
                  className="w-full py-4 bg-green-700 text-white rounded-[24px] font-black text-sm text-center hover:bg-green-800 transition-all flex items-center justify-center gap-2 group-hover:shadow-lg shadow-green-900/10"
                >
                  <LogIn size={18} /> Acessar Portal do Feirante
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ModoImplementacaoPage() {
  return (
    <Suspense fallback={<div className="p-10 flex justify-center"><Loader2 className="animate-spin text-green-700" size={32} /></div>}>
      <ImplementacaoContent />
    </Suspense>
  );
}
