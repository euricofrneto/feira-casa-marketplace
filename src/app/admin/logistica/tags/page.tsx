'use client';

import React, { useState, useEffect } from 'react';
import { 
  Tags, 
  Layers, 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  ChevronRight, 
  Grid, 
  List,
  FolderOpen,
  Tag as TagIcon,
  Palette,
  Check,
  Zap,
  Leaf,
  Clock,
  ShieldCheck,
  Smartphone,
  AlertCircle
} from 'lucide-react';
import Link from 'next/link';
import { fetchLogisticsTagsAction, syncLogisticsTagAction, deleteLogisticsTagAction } from '@/actions/logistics_zone';
import type { LogisticsTag } from '@/lib/database';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

export default function AdminLogisticaTagsPage() {
  const [activeTab, setActiveTab] = useState<'tipo_feira' | 'modalidade' | 'periodicidade'>('tipo_feira');
  const [tags, setTags] = useState<LogisticsTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<LogisticsTag | null>(null);
  const [tagName, setTagName] = useState('');
  const [tagGroup, setTagGroup] = useState<'tipo_feira' | 'modalidade' | 'periodicidade'>('tipo_feira');
  const [tagColor, setTagColor] = useState('#125d30');
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedDdl, setCopiedDdl] = useState(false);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleCopyDdl = async () => {
    const ddl = `CREATE TABLE IF NOT EXISTS public.mktplace_feira_logistics_tags (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  group_type TEXT NOT NULL,
  color TEXT DEFAULT '#125d30',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT mktplace_feira_logistics_tags_name_group_unique UNIQUE (name, group_type)
);`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(ddl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = ddl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedDdl(true);
      showSuccess('DDL SQL da tabela mktplace_feira_logistics_tags copiado para a área de transferência!');
      setTimeout(() => setCopiedDdl(false), 3000);
    } catch {
      setDbError('Não foi possível copiar automaticamente para a área de transferência.');
    }
  };

  const loadTags = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const data = await fetchLogisticsTagsAction();
      setTags(data ?? []);
    } catch (error: any) {
      setDbError(error?.message || 'Erro ao carregar tags do banco de dados.');
      setTags([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTags();
  }, []);

  const handleOpenAddModal = () => {
    setEditingTag(null);
    setDbError(null);
    setTagName('');
    setTagGroup(activeTab);
    setTagColor('#125d30');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (tag: LogisticsTag) => {
    setEditingTag(tag);
    setDbError(null);
    setTagName(tag.name);
    setTagGroup(tag.group_type);
    setTagColor(tag.color || '#125d30');
    setIsModalOpen(true);
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = tagName.trim();
    if (!trimmedName) return;

    // Validação amigável no cliente para as 3 abas (criação e edição)
    const duplicate = tags.find(
      (t) =>
        t.group_type === tagGroup &&
        t.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
        t.id !== editingTag?.id
    );
    if (duplicate) {
      setDbError(`Já existe uma tag com o nome "${duplicate.name}" neste grupo.`);
      return;
    }

    setIsSaving(true);
    setDbError(null);

    const tagData: LogisticsTag = {
      id: editingTag?.id,
      name: trimmedName,
      group_type: tagGroup,
      color: tagColor
    };

    const result = await syncLogisticsTagAction(tagData);

    if (result.success) {
      setIsModalOpen(false);
      await loadTags();
      showSuccess(editingTag ? `Tag "${trimmedName}" atualizada com sucesso!` : `Tag "${trimmedName}" criada com sucesso!`);
    } else {
      setDbError(result.error || 'Erro ao salvar a tag no banco de dados.');
    }
    setIsSaving(false);
  };

  const handleDelete = async (tag: LogisticsTag) => {
    if (!tag.id) return;
    if (!confirm(`Deseja realmente excluir a tag "${tag.name}"?`)) return;

    const result = await deleteLogisticsTagAction(tag.id);
    if (result.success) {
      loadTags();
    } else {
      setDbError(result.error || 'Erro ao excluir a tag do banco de dados.');
    }
  };

  // Filter tags based on current tab and search term
  const filteredTags = tags.filter(tag => {
    const matchesTab = tag.group_type === activeTab;
    const matchesSearch = tag.name.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const getTabLabel = (tab: typeof activeTab) => {
    switch (tab) {
      case 'tipo_feira': return 'Tipos de Feira';
      case 'modalidade': return 'Modalidades de Venda';
      case 'periodicidade': return 'Periodicidades';
    }
  };

  const getTabDescription = (tab: typeof activeTab) => {
    switch (tab) {
      case 'tipo_feira': return 'Tags para diferenciar os tipos de feira (Ex: Orgânicos, Convencional, Mercado)';
      case 'modalidade': return 'Modos em que a feira comercializa (Ex: Varejo, Atacado, Misto)';
      case 'periodicidade': return 'Frequência com que a feira ocorre fisicamente (Ex: Diária, Semanal, Mensal)';
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-20">
      
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/logistica" className="hover:text-green-700 transition-colors">Logística</Link>
        <ChevronRight size={14} />
        <Link href="/admin/logistica/rotas" className="hover:text-green-700 transition-colors">Gestão de Rotas</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Tags e Categorias</span>
      </div>

      {/* Page Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
        <div className="max-w-3xl">
          <h1 className="text-[48px] font-black text-gray-900 leading-tight tracking-tight mb-2">Classificação de Feiras</h1>
          <p className="text-[16px] text-gray-500 font-medium leading-relaxed">
            Gerencie os tipos de feira, modalidades de venda e periodicidades que estarão disponíveis no cadastro de feiras.
          </p>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={handleOpenAddModal}
            className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg shadow-green-900/10 hover:bg-green-800 transition-all active:scale-95 flex items-center gap-2"
          >
            <Plus size={20} />
            Nova Tag / Filtro
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-8 border-b border-gray-100 dark:border-gray-800">
        {(['tipo_feira', 'modalidade', 'periodicidade'] as const).map((tab) => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-4 text-sm font-black transition-all relative ${activeTab === tab ? 'text-green-700' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <div className="flex items-center gap-2">
              {tab === 'tipo_feira' && <Layers size={18} />}
              {tab === 'modalidade' && <Zap size={18} />}
              {tab === 'periodicidade' && <Clock size={18} />}
              {getTabLabel(tab)}
            </div>
            {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-1 bg-green-700 rounded-t-full"></div>}
          </button>
        ))}
      </div>

      {/* Tab Header Info */}
      <div className="p-6 bg-gray-50 rounded-3xl">
        <p className="text-sm font-semibold text-gray-600">{getTabDescription(activeTab)}</p>
      </div>

      {successMsg && (
        <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-sm font-bold text-emerald-700 flex items-center gap-2">
          <Check size={18} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {dbError && !isModalOpen && (
        <div className="p-5 bg-red-50 border border-red-100 rounded-2xl text-sm font-semibold text-red-600 flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>{dbError}</span>
        </div>
      )}

      {/* Search Filter */}
      <div className="flex flex-col md:flex-row gap-4 items-center">
        <div className="flex-1 relative w-full">
          <Search size={20} className="absolute left-6 top-1/2 -translate-y-1/2 text-gray-400" />
          <input 
            type="text" 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Buscar tags de ${getTabLabel(activeTab).toLowerCase()}...`} 
            className="w-full pl-16 pr-6 py-5 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-[24px] outline-none font-bold text-sm shadow-sm transition-all focus:border-green-600/30"
          />
        </div>
      </div>

      {/* Tags Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {filteredTags.length === 0 && !loading && (
          <div className="col-span-full bg-white border border-gray-100 rounded-[40px] p-12 text-center text-gray-400">
            Nenhuma tag encontrada para este filtro. Clique em "Nova Tag" para criar a primeira!
          </div>
        )}
        
        {loading && (
          <div className="col-span-full bg-white border border-gray-100 rounded-[40px] p-12 text-center text-gray-400">
            Carregando tags...
          </div>
        )}

        {filteredTags.map((tag, idx) => (
          <div 
            key={tag.id || idx} 
            className="bg-white dark:bg-gray-900 p-8 rounded-[40px] border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-xl transition-all group relative overflow-hidden"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="p-4 rounded-3xl" style={{ backgroundColor: `${tag.color || '#125d30'}15`, color: tag.color || '#125d30' }}>
                <TagIcon size={24} />
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => handleOpenEditModal(tag)}
                  className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 transition-all hover:bg-gray-100"
                >
                  <Edit2 size={16} />
                </button>
                <button 
                  onClick={() => handleDelete(tag)}
                  className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 transition-all hover:bg-red-50"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{getTabLabel(tag.group_type)}</p>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-6">{tag.name}</h3>
            
            <div className="mt-8 pt-8 border-t border-gray-50 dark:border-gray-800">
              <p className="text-[10px] font-black text-gray-300 uppercase tracking-widest mb-4">Visualização do Selo</p>
              <div className="px-4 py-2 rounded-xl flex items-center gap-3 w-fit text-white shadow-lg" style={{ backgroundColor: tag.color || '#125d30' }}>
                <TagIcon size={14} strokeWidth={3} />
                <span className="text-[11px] font-black uppercase tracking-widest">{tag.name}</span>
              </div>
            </div>
          </div>
        ))}
        
        {/* Add New Tag Card */}
        <div 
          onClick={handleOpenAddModal}
          className="bg-gray-50 dark:bg-gray-800/50 rounded-[40px] border-2 border-dashed border-gray-200 dark:border-gray-700 flex flex-col items-center justify-center p-12 text-center group hover:border-green-600 transition-all cursor-pointer"
        >
          <div className="w-16 h-16 bg-white dark:bg-gray-800 rounded-2xl flex items-center justify-center text-gray-300 group-hover:text-green-700 shadow-sm mb-4 transition-all group-hover:scale-110">
            <Plus size={32} />
          </div>
          <h4 className="text-lg font-black text-gray-900">Nova Tag / Filtro</h4>
          <p className="text-xs text-gray-400 font-medium mt-1">Crie opções customizadas de classificação.</p>
        </div>
      </div>

      {/* Persistência no Banco de Dados */}
      <div className="bg-[#1b1c19] text-white rounded-[40px] p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-black uppercase tracking-widest">
            <ShieldCheck size={16} />
            <span>Persistência no Banco de Dados</span>
          </div>
          <h3 className="text-xl font-black">Tabela mktplace_feira_logistics_tags</h3>
          <p className="text-sm text-gray-400 font-medium">
            Esquema sincronizado com a migração <code className="text-emerald-300">supabase/migration_logistics_tags.sql</code> para Tipos de Feira, Modalidades de Venda e Periodicidades.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyDdl}
          className="px-6 py-3.5 bg-white/10 hover:bg-white/20 text-white rounded-2xl font-bold text-sm transition-all flex items-center gap-2 shrink-0"
        >
          {copiedDdl ? <Check size={16} className="text-emerald-400" /> : <Layers size={16} />}
          {copiedDdl ? 'DDL SQL Copiado!' : 'Copiar DDL SQL'}
        </button>
      </div>

      {/* Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-md flex items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 cursor-pointer" onClick={() => setIsModalOpen(false)} />
          <div className="relative w-full h-full sm:h-auto sm:max-h-[85vh] max-w-[500px] bg-white rounded-none sm:rounded-[40px] shadow-2xl flex flex-col border border-gray-100 overflow-hidden animate-in fade-in zoom-in-95 duration-300">
            <header className="px-10 py-6 bg-gray-50/50 border-b border-gray-100 flex justify-between items-center">
              <h3 className="text-lg font-black text-gray-900 tracking-tight">
                {editingTag ? 'Editar Tag / Filtro' : 'Nova Tag / Filtro'}
              </h3>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="w-8 h-8 rounded-full bg-white border border-gray-100 flex items-center justify-center text-gray-400 hover:text-red-500 transition-all"
              >
                <Plus size={20} className="rotate-45" />
              </button>
            </header>

            <form onSubmit={handleSaveTag} className="p-10 space-y-6">
              {dbError && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-2xl text-xs font-semibold text-red-600 flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{dbError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className={MODAL_LABEL}>Grupo da Tag</label>
                <select
                  value={tagGroup}
                  onChange={(e) => setTagGroup(e.target.value as any)}
                  className={MODAL_SELECT}
                >
                  <option value="tipo_feira">Tipo de Feira</option>
                  <option value="modalidade">Modalidade de Venda</option>
                  <option value="periodicidade">Periodicidade</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className={MODAL_LABEL}>Nome da Tag</label>
                <input
                  type="text"
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                  placeholder="Ex: Orgânica, Semanal, Atacado..."
                  required
                  className={MODAL_INPUT}
                />
              </div>

              <div className="space-y-2">
                <label className={MODAL_LABEL}>Cor Visual (Hex)</label>
                <div className="flex gap-4 items-center">
                  <input
                    type="color"
                    value={tagColor}
                    onChange={(e) => setTagColor(e.target.value)}
                    className="w-12 h-12 rounded-xl cursor-pointer border-none overflow-hidden"
                  />
                  <input
                    type="text"
                    value={tagColor}
                    onChange={(e) => setTagColor(e.target.value)}
                    placeholder="#125d30"
                    pattern="^#[0-9A-Fa-f]{6}$"
                    required
                    className={`${MODAL_INPUT} flex-1`}
                  />
                </div>
              </div>

              <footer className="pt-6 flex justify-end gap-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className={MODAL_BTN_SECONDARY}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className={MODAL_BTN_PRIMARY}
                >
                  {isSaving ? 'Salvando...' : 'Confirmar e Salvar'}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
