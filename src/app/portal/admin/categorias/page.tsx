'use client';

import React, { useState, useEffect } from 'react';
import PortalSidebar from '@/components/PortalSidebar';
import { Package, Scale, Plus, Trash2, Loader2, Edit2 } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';

export default function AdminCategoriesPage() {
  const [activeTab, setActiveTab] = useState<'categories' | 'units'>('categories');
  
  // States - Units
  const [units, setUnits] = useState<any[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(true);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitAbbr, setNewUnitAbbr] = useState('');
  const [isAddingUnit, setIsAddingUnit] = useState(false);

  // States - Categories
  const [categories, setCategories] = useState<any[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  useEffect(() => {
    fetchUnits();
    fetchCategories();
  }, []);

  const fetchUnits = async () => {
    setLoadingUnits(true);
    try {
      const { data } = await supabase.from('mktplace_feira_measurement_units').select('*').order('name');
      if (data) setUnits(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingUnits(false);
    }
  };

  const fetchCategories = async () => {
    setLoadingCategories(true);
    try {
      const { data } = await supabase.from(getTableName('categories')).select('*').order('name');
      if (data) setCategories(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingCategories(false);
    }
  };

  const handleAddUnit = async () => {
    if (!newUnitName || !newUnitAbbr) return;
    setIsAddingUnit(true);
    try {
      const { data, error } = await supabase
        .from('mktplace_feira_measurement_units')
        .insert({ name: newUnitName, abbreviation: newUnitAbbr })
        .select()
        .single();
        
      if (error) throw error;
      setUnits([...units, data]);
      setNewUnitName('');
      setNewUnitAbbr('');
    } catch (e: any) {
      alert(e.message || 'Erro ao adicionar unidade');
    } finally {
      setIsAddingUnit(false);
    }
  };

  const handleDeleteUnit = async (id: string, name: string) => {
    if (!confirm(`Deseja remover a unidade ${name}? Produtos existentes continuarão com a unidade em texto, mas ela não aparecerá mais para novos cadastros.`)) return;
    try {
      const { error } = await supabase.from('mktplace_feira_measurement_units').delete().eq('id', id);
      if (error) throw error;
      setUnits(units.filter(u => u.id !== id));
    } catch (e: any) {
      alert(e.message || 'Erro ao deletar');
    }
  };

  return (
    <div className="admin-portal font-['Be_Vietnam_Pro']">
      <PortalSidebar role="admin" />
      
      <main className="admin-content">
        <header className="content-header">
          <div>
            <h1 className="font-black text-[28px] text-[#1b1c19] font-['Plus_Jakarta_Sans']">Categorias e Unidades</h1>
            <p className="text-[#707a6f] font-medium">Gerencie a taxonomia global e unidades de medida da plataforma.</p>
          </div>
        </header>

        <div className="bg-white rounded-[24px] border border-[#efeee9] overflow-hidden mb-8 shadow-sm">
          <div className="flex border-b border-[#efeee9]">
            <button 
              className={`flex-1 py-5 text-sm font-bold flex justify-center items-center gap-2 transition-colors ${activeTab === 'categories' ? 'text-[#fc6c29] border-b-2 border-[#fc6c29] bg-orange-50/30' : 'text-[#707a6f] hover:bg-gray-50'}`}
              onClick={() => setActiveTab('categories')}
            >
              <Package size={18} /> Categorias de Produto
            </button>
            <button 
              className={`flex-1 py-5 text-sm font-bold flex justify-center items-center gap-2 transition-colors ${activeTab === 'units' ? 'text-[#fc6c29] border-b-2 border-[#fc6c29] bg-orange-50/30' : 'text-[#707a6f] hover:bg-gray-50'}`}
              onClick={() => setActiveTab('units')}
            >
              <Scale size={18} /> Unidades Base (Medidas)
            </button>
          </div>

          <div className="p-8">
            {activeTab === 'categories' && (
              <div className="animate-in fade-in">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold text-[#1b1c19]">Categorias Globais</h2>
                  <button className="bg-[#fc6c29] text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-[#e0561b] transition-colors flex items-center gap-2 shadow-sm">
                    <Plus size={16} /> Nova Categoria
                  </button>
                </div>
                
                {loadingCategories ? (
                  <div className="flex justify-center p-10"><Loader2 className="animate-spin text-orange-500" /></div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {categories.map(c => (
                      <div key={c.id} className="border border-[#efeee9] rounded-2xl p-5 flex items-center gap-4 hover:border-orange-200 transition-colors">
                        <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center text-xl shadow-sm border border-gray-100">
                          {c.icon || '📦'}
                        </div>
                        <div className="flex-1">
                          <h4 className="font-bold text-[#1b1c19]">{c.name}</h4>
                          <p className="text-xs text-[#707a6f] truncate">{c.slug}</p>
                        </div>
                        <button className="text-gray-400 hover:text-orange-500"><Edit2 size={16} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'units' && (
              <div className="animate-in fade-in max-w-4xl">
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-[#1b1c19]">Unidades de Medida</h2>
                  <p className="text-sm text-[#707a6f] mt-1">Essas unidades aparecerão para os feirantes na hora de cadastrar os produtos.</p>
                </div>
                
                <div className="bg-[#fbfaf5] p-6 rounded-[20px] border border-[#efeee9] flex items-end gap-4 mb-8">
                  <div className="flex-1 space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Nome da Unidade</label>
                    <input 
                      type="text" 
                      value={newUnitName}
                      onChange={e => setNewUnitName(e.target.value)}
                      placeholder="Ex: Caixa"
                      className="w-full bg-white rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29] outline-none font-bold text-sm"
                    />
                  </div>
                  <div className="w-48 space-y-2">
                    <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">Abreviação</label>
                    <input 
                      type="text" 
                      value={newUnitAbbr}
                      onChange={e => setNewUnitAbbr(e.target.value)}
                      placeholder="Ex: cx"
                      className="w-full bg-white rounded-[16px] px-4 py-3 border border-[#efeee9] focus:border-[#fc6c29] outline-none font-bold text-sm"
                    />
                  </div>
                  <button 
                    onClick={handleAddUnit}
                    disabled={isAddingUnit || !newUnitName || !newUnitAbbr}
                    className="bg-[#1b1c19] text-white px-6 py-3 rounded-[16px] font-bold text-sm hover:bg-black transition-colors disabled:opacity-50 flex items-center gap-2 h-[46px]"
                  >
                    {isAddingUnit ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                    Adicionar
                  </button>
                </div>
                
                {loadingUnits ? (
                  <div className="flex justify-center p-10"><Loader2 className="animate-spin text-orange-500" /></div>
                ) : (
                  <div className="bg-white border border-[#efeee9] rounded-[20px] overflow-hidden">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-gray-50 border-b border-[#efeee9]">
                          <th className="p-4 text-xs font-black uppercase text-[#707a6f] tracking-wider">Nome da Unidade</th>
                          <th className="p-4 text-xs font-black uppercase text-[#707a6f] tracking-wider">Abreviação</th>
                          <th className="p-4 text-xs font-black uppercase text-[#707a6f] tracking-wider text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {units.map(u => (
                          <tr key={u.id} className="border-b border-[#efeee9] last:border-0 hover:bg-gray-50/50 transition-colors">
                            <td className="p-4 font-bold text-[#1b1c19]">{u.name}</td>
                            <td className="p-4"><span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-lg text-xs font-bold">{u.abbreviation}</span></td>
                            <td className="p-4 text-right">
                              <button 
                                onClick={() => handleDeleteUnit(u.id, u.name)}
                                className="text-gray-400 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 transition-colors inline-flex"
                              >
                                <Trash2 size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <style jsx>{`
        .admin-portal { display: grid; grid-template-columns: 280px 1fr; min-height: 100vh; background: #fdfdfd; }
        .admin-content { padding: 40px; }
        .content-header { margin-bottom: 40px; }
      `}</style>
    </div>
  );
}
