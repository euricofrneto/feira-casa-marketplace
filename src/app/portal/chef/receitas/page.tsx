'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Search, Edit2, Trash2, Eye, Star, Clock, Users, Leaf,
  Camera, Save, BookOpen, Heart, Loader2
} from 'lucide-react';
import Modal from '@/components/admin/Modal';
import { supabase, getTableName } from '@/lib/supabase';

type Difficulty = 'Fácil' | 'Médio' | 'Difícil';

interface Recipe {
  id: string;
  title: string;
  category: string;
  image_url: string | null;
  time_minutes: number;
  serves: number;
  difficulty: Difficulty;
  rating: number;
  views: number;
  likes: number;
  tags: string[];
  description: string;
  featured: boolean;
}

const CATEGORIES = ['Prato Principal', 'Entrada', 'Sobremesa', 'Bebida', 'Molho', 'Salada'];
const DIFFICULTIES: Difficulty[] = ['Fácil', 'Médio', 'Difícil'];
const TAGS_OPTIONS = ['Vegano', 'Vegetariano', 'Sem Glúten', 'Orgânico', 'Detox', 'Fitness'];

const difficultyColors: Record<Difficulty, string> = {
  'Fácil': 'bg-green-50 text-green-700',
  'Médio': 'bg-yellow-50 text-yellow-700',
  'Difícil': 'bg-red-50 text-red-600',
};

const emptyForm = {
  title: '',
  category: 'Prato Principal',
  time_minutes: '',
  serves: '',
  difficulty: 'Fácil' as Difficulty,
  description: '',
  tags: [] as string[],
  image_url: '',
  featured: false,
};

export default function ChefReceitasPage() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [chefId, setChefId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editRecipe, setEditRecipe] = useState<Recipe | null>(null);
  const [deleteRecipe, setDeleteRecipe] = useState<Recipe | null>(null);
  const [viewRecipe, setViewRecipe] = useState<Recipe | null>(null);

  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState(emptyForm);

  const fetchRecipes = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from(getTableName('recipes'))
      .select('*')
      .eq('chef_id', uid)
      .order('created_at', { ascending: false });
    setRecipes((data as Recipe[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id;
      if (uid) {
        setChefId(uid);
        fetchRecipes(uid);
      } else {
        setLoading(false);
      }
    });
  }, [fetchRecipes]);

  const filtered = recipes.filter(r =>
    search === '' || r.title.toLowerCase().includes(search.toLowerCase())
  );

  const handleAdd = async () => {
    if (!chefId || !form.title.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from(getTableName('recipes'))
      .insert({
        chef_id: chefId,
        title: form.title.trim(),
        category: form.category,
        image_url: form.image_url.trim() || null,
        time_minutes: Number(form.time_minutes) || 30,
        serves: Number(form.serves) || 2,
        difficulty: form.difficulty,
        description: form.description.trim(),
        tags: form.tags,
        featured: form.featured,
      })
      .select()
      .single();
    setSaving(false);
    if (!error && data) {
      setRecipes(r => [data as Recipe, ...r]);
      setForm(emptyForm);
      setIsAddOpen(false);
    }
  };

  const handleEdit = async () => {
    if (!editRecipe) return;
    setSaving(true);
    const { data, error } = await supabase
      .from(getTableName('recipes'))
      .update({
        title: editForm.title.trim(),
        category: editForm.category,
        image_url: editForm.image_url.trim() || null,
        time_minutes: Number(editForm.time_minutes) || 30,
        serves: Number(editForm.serves) || 2,
        difficulty: editForm.difficulty,
        description: editForm.description.trim(),
        tags: editForm.tags,
        featured: editForm.featured,
      })
      .eq('id', editRecipe.id)
      .select()
      .single();
    setSaving(false);
    if (!error && data) {
      setRecipes(r => r.map(x => x.id === editRecipe.id ? data as Recipe : x));
      setEditRecipe(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteRecipe) return;
    await supabase.from(getTableName('recipes')).delete().eq('id', deleteRecipe.id);
    setRecipes(r => r.filter(x => x.id !== deleteRecipe.id));
    setDeleteRecipe(null);
  };

  const openEdit = (recipe: Recipe) => {
    setEditRecipe(recipe);
    setEditForm({
      title: recipe.title,
      category: recipe.category,
      time_minutes: String(recipe.time_minutes),
      serves: String(recipe.serves),
      difficulty: recipe.difficulty,
      description: recipe.description,
      tags: recipe.tags,
      image_url: recipe.image_url ?? '',
      featured: recipe.featured,
    });
  };

  return (
    <div className="min-h-screen bg-[#f8f9f8] p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
          <div>
            <h1 className="text-[40px] font-black text-gray-900 leading-tight tracking-tight mb-2">Minhas Receitas</h1>
            <p className="text-gray-500 font-medium">Gerencie suas receitas e acompanhe o engajamento.</p>
          </div>
          <button
            onClick={() => { setForm(emptyForm); setIsAddOpen(true); }}
            className="px-8 py-4 bg-[#125d30] text-white rounded-[24px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center gap-2"
          >
            <Plus size={20} />
            Nova Receita
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { label: 'Receitas Ativas', value: recipes.length, icon: BookOpen, color: 'text-green-700', bg: 'bg-green-50' },
            { label: 'Visualizações', value: recipes.reduce((a, r) => a + r.views, 0).toLocaleString(), icon: Eye, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Curtidas', value: recipes.reduce((a, r) => a + r.likes, 0).toLocaleString(), icon: Heart, color: 'text-pink-600', bg: 'bg-pink-50' },
            { label: 'Média de Rating', value: recipes.length ? (recipes.reduce((a, r) => a + r.rating, 0) / recipes.length).toFixed(1) + ' ★' : '—', icon: Star, color: 'text-yellow-600', bg: 'bg-yellow-50' },
          ].map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="bg-white rounded-[28px] border border-gray-100 p-6 shadow-sm flex items-center gap-4">
              <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center shrink-0`}>
                <Icon size={22} className={color} />
              </div>
              <div>
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{label}</p>
                <p className="text-2xl font-black text-gray-900">{loading ? '…' : value}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            type="text"
            placeholder="Buscar receita..."
            className="w-full pl-14 pr-6 py-5 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all"
          />
        </div>

        {loading && (
          <div className="flex justify-center py-16">
            <Loader2 size={32} className="animate-spin text-green-700" />
          </div>
        )}

        {!loading && (
          <>
            {/* Featured */}
            {filtered.filter(r => r.featured).length > 0 && (
              <div>
                <h2 className="text-lg font-black text-gray-900 mb-4 flex items-center gap-2">
                  <Star size={18} className="text-yellow-500" fill="currentColor" />
                  Receitas em Destaque
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {filtered.filter(r => r.featured).map(recipe => (
                    <div key={recipe.id} className="bg-white rounded-[32px] border border-gray-100 overflow-hidden shadow-sm hover:shadow-lg transition-all group flex">
                      <div className="w-48 shrink-0 relative overflow-hidden">
                        {recipe.image_url ? (
                          <img src={recipe.image_url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" alt={recipe.title} />
                        ) : (
                          <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-300">
                            <Camera size={32} />
                          </div>
                        )}
                        <div className="absolute top-3 left-3 bg-yellow-500 text-white text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg flex items-center gap-1">
                          <Star size={9} fill="white" /> Destaque
                        </div>
                      </div>
                      <div className="flex-1 p-6 flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-1">{recipe.category}</p>
                          <h3 className="font-black text-gray-900 leading-tight mb-2">{recipe.title}</h3>
                          <p className="text-xs text-gray-400 font-medium">{recipe.description}</p>
                        </div>
                        <div className="flex items-center justify-between mt-4">
                          <div className="flex items-center gap-4 text-xs text-gray-400 font-medium">
                            <span className="flex items-center gap-1"><Clock size={12} />{recipe.time_minutes}min</span>
                            <span className="flex items-center gap-1"><Users size={12} />{recipe.serves}</span>
                            <span className={`px-2 py-0.5 rounded-lg font-black text-[10px] ${difficultyColors[recipe.difficulty]}`}>{recipe.difficulty}</span>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => openEdit(recipe)} className="p-2 bg-gray-50 rounded-xl text-gray-400 hover:text-green-700 hover:bg-green-50 transition-all"><Edit2 size={14} /></button>
                            <button onClick={() => setDeleteRecipe(recipe)} className="p-2 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all"><Trash2 size={14} /></button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* All Recipes Grid */}
            <div>
              <h2 className="text-lg font-black text-gray-900 mb-4">Todas as Receitas ({filtered.length})</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filtered.map(recipe => (
                  <div key={recipe.id} className="bg-white rounded-[32px] border border-gray-100 overflow-hidden group shadow-sm hover:shadow-lg transition-all duration-300">
                    <div className="aspect-video relative overflow-hidden bg-gray-100">
                      {recipe.image_url ? (
                        <img src={recipe.image_url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" alt={recipe.title} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <Camera size={40} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <button onClick={() => setViewRecipe(recipe)} className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-gray-900 hover:bg-blue-600 hover:text-white transition-all">
                          <Eye size={16} />
                        </button>
                        <button onClick={() => openEdit(recipe)} className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-gray-900 hover:bg-green-700 hover:text-white transition-all">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => setDeleteRecipe(recipe)} className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-red-600 hover:bg-red-600 hover:text-white transition-all">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="p-6">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-[10px] font-black text-green-700 uppercase tracking-widest mb-1">{recipe.category}</p>
                          <h3 className="font-black text-gray-900 leading-tight">{recipe.title}</h3>
                        </div>
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black ${difficultyColors[recipe.difficulty]}`}>{recipe.difficulty}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-400 font-medium mb-4">
                        <span className="flex items-center gap-1"><Clock size={12} />{recipe.time_minutes}min</span>
                        <span className="flex items-center gap-1"><Users size={12} />{recipe.serves} porções</span>
                        <span className="flex items-center gap-1"><Star size={12} className="text-yellow-500" />{recipe.rating}</span>
                      </div>
                      <div className="flex items-center gap-3 pt-3 border-t border-gray-50">
                        <div className="flex-1">
                          <p className="text-[10px] text-gray-400 font-black">Views</p>
                          <p className="font-black text-gray-900 text-sm">{recipe.views.toLocaleString()}</p>
                        </div>
                        <div className="flex-1">
                          <p className="text-[10px] text-gray-400 font-black">Curtidas</p>
                          <p className="font-black text-gray-900 text-sm">{recipe.likes}</p>
                        </div>
                        <div className="flex gap-2">
                          {recipe.tags.slice(0, 1).map(t => (
                            <span key={t} className="px-2 py-1 bg-green-50 text-green-700 text-[10px] font-black rounded-lg">{t}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Add card */}
                <div onClick={() => { setForm(emptyForm); setIsAddOpen(true); }} className="bg-gray-50 rounded-[32px] border-2 border-dashed border-gray-200 flex flex-col items-center justify-center p-10 text-center group hover:border-green-600 cursor-pointer transition-all">
                  <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-gray-300 group-hover:text-green-700 shadow-sm mb-4 transition-all group-hover:scale-110">
                    <Plus size={32} />
                  </div>
                  <p className="font-black text-gray-900 mb-1">Nova Receita</p>
                  <p className="text-xs text-gray-400">Publique sua próxima criação</p>
                </div>
              </div>

              {filtered.length === 0 && !loading && (
                <div className="text-center py-16 text-gray-400">
                  <BookOpen size={48} className="mx-auto mb-4 opacity-30" />
                  <p className="font-bold text-lg">Nenhuma receita encontrada</p>
                  <p className="text-sm mt-1">Publique sua primeira receita clicando em "Nova Receita"</p>
                </div>
              )}
            </div>
          </>
        )}

        {/* MODAL: Nova Receita */}
        <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Nova Receita">
          <RecipeForm form={form} setForm={setForm} />
          <div className="flex gap-4 pt-2 mt-6">
            <button onClick={() => setIsAddOpen(false)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
            <button onClick={handleAdd} disabled={saving || !form.title.trim()} className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              Publicar Receita
            </button>
          </div>
        </Modal>

        {/* MODAL: Editar */}
        <Modal isOpen={!!editRecipe} onClose={() => setEditRecipe(null)} title="Editar Receita">
          {editRecipe && (
            <>
              <RecipeForm form={editForm} setForm={setEditForm} />
              <div className="flex gap-4 pt-2 mt-6">
                <button onClick={() => setEditRecipe(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button onClick={handleEdit} disabled={saving || !editForm.title.trim()} className="flex-1 py-4 bg-[#125d30] text-white rounded-[20px] font-bold shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                  {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                  Salvar
                </button>
              </div>
            </>
          )}
        </Modal>

        {/* MODAL: Ver Receita */}
        <Modal isOpen={!!viewRecipe} onClose={() => setViewRecipe(null)} title={viewRecipe?.title ?? ''}>
          {viewRecipe && (
            <div className="space-y-5">
              {viewRecipe.image_url ? (
                <img src={viewRecipe.image_url} className="w-full h-48 object-cover rounded-[24px]" alt={viewRecipe.title} />
              ) : (
                <div className="w-full h-48 bg-gray-100 rounded-[24px] flex items-center justify-center text-gray-300">
                  <Camera size={48} />
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Tempo', value: `${viewRecipe.time_minutes}min` },
                  { label: 'Porções', value: viewRecipe.serves },
                  { label: 'Rating', value: `${viewRecipe.rating} ★` },
                ].map(({ label, value }) => (
                  <div key={label} className="p-4 bg-gray-50 rounded-[20px] text-center">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                    <p className="font-black text-gray-900">{value}</p>
                  </div>
                ))}
              </div>
              <p className="text-gray-600 font-medium">{viewRecipe.description}</p>
              <div className="flex gap-2 flex-wrap">
                {viewRecipe.tags.map(t => <span key={t} className="px-3 py-1.5 bg-green-50 text-green-700 text-xs font-black rounded-xl">{t}</span>)}
              </div>
            </div>
          )}
        </Modal>

        {/* MODAL: Excluir */}
        <Modal isOpen={!!deleteRecipe} onClose={() => setDeleteRecipe(null)} title="Excluir Receita">
          {deleteRecipe && (
            <div className="space-y-6 text-center">
              <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto">
                <Trash2 size={36} className="text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900 mb-2">Tem certeza?</h3>
                <p className="text-gray-500 font-medium">Excluir <strong className="text-gray-900">"{deleteRecipe.title}"</strong>?</p>
              </div>
              <div className="flex gap-4">
                <button onClick={() => setDeleteRecipe(null)} className="flex-1 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-900">Cancelar</button>
                <button onClick={handleDelete} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Excluir</button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}

// Shared form used by both add and edit modals
interface RecipeFormProps {
  form: typeof emptyForm;
  setForm: React.Dispatch<React.SetStateAction<typeof emptyForm>>;
}

function RecipeForm({ form, setForm }: RecipeFormProps) {
  const toggleTag = (tag: string) =>
    setForm(f => ({ ...f, tags: f.tags.includes(tag) ? f.tags.filter(t => t !== tag) : [...f.tags, tag] }));

  return (
    <div className="space-y-5">
      {/* Image URL + preview */}
      <div className="space-y-2">
        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">URL da Foto</label>
        <input
          type="url"
          placeholder="https://..."
          value={form.image_url}
          onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))}
          className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all"
        />
        {form.image_url && (
          <img src={form.image_url} alt="Preview" className="w-full h-40 object-cover rounded-[20px] mt-1" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        )}
      </div>

      {/* Title */}
      <div className="space-y-2">
        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Título *</label>
        <input
          type="text"
          placeholder="Ex: Risoto de Cogumelos Frescos"
          value={form.title}
          onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
          className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Category */}
        <div className="space-y-2">
          <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Categoria</label>
          <select
            value={form.category}
            onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
            className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none"
          >
            {CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>

        {/* Difficulty */}
        <div className="space-y-2">
          <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Dificuldade</label>
          <select
            value={form.difficulty}
            onChange={e => setForm(f => ({ ...f, difficulty: e.target.value as Difficulty }))}
            className="w-full px-6 py-4 bg-gray-50 rounded-[20px] outline-none font-bold text-sm appearance-none"
          >
            {DIFFICULTIES.map(d => <option key={d}>{d}</option>)}
          </select>
        </div>

        {/* Time */}
        <div className="space-y-2">
          <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Tempo (min)</label>
          <input
            type="number"
            placeholder="30"
            min={1}
            value={form.time_minutes}
            onChange={e => setForm(f => ({ ...f, time_minutes: e.target.value }))}
            className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all"
          />
        </div>

        {/* Serves */}
        <div className="space-y-2">
          <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Porções</label>
          <input
            type="number"
            placeholder="4"
            min={1}
            value={form.serves}
            onChange={e => setForm(f => ({ ...f, serves: e.target.value }))}
            className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[20px] outline-none font-bold text-sm transition-all"
          />
        </div>
      </div>

      {/* Description */}
      <div className="space-y-2">
        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Descrição</label>
        <textarea
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="Descreva brevemente a receita..."
          className="w-full px-6 py-4 bg-gray-50 border border-transparent focus:border-green-600/30 focus:bg-white rounded-[24px] outline-none font-medium text-sm min-h-[100px] resize-none transition-all"
        />
      </div>

      {/* Tags */}
      <div className="space-y-2">
        <label className="text-[11px] font-black text-gray-400 uppercase tracking-widest ml-4">Tags</label>
        <div className="flex gap-2 flex-wrap">
          {TAGS_OPTIONS.map(tag => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`px-4 py-2 rounded-xl font-bold text-sm transition-all border ${
                form.tags.includes(tag)
                  ? 'bg-green-700 text-white border-green-700'
                  : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-green-600'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Featured toggle */}
      <label className="flex items-center gap-3 cursor-pointer ml-1">
        <div
          onClick={() => setForm(f => ({ ...f, featured: !f.featured }))}
          className={`w-12 h-6 rounded-full transition-colors flex items-center px-1 ${form.featured ? 'bg-yellow-500' : 'bg-gray-200'}`}
        >
          <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${form.featured ? 'translate-x-6' : ''}`} />
        </div>
        <span className="text-sm font-bold text-gray-700 flex items-center gap-1.5">
          <Star size={14} className="text-yellow-500" /> Marcar como Destaque
        </span>
      </label>
    </div>
  );
}
