'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, Plus, Users, Loader2, Edit2, Trash2, MapPin, ShoppingBag, Cake } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import { fetchPersonasAction, savePersonaAction, deletePersonaAction } from '@/actions/bim';
import { withAuthRetry } from '@/lib/clientRetry';

const BLANK = { nome: '', descricao: '', regiao_atendida: '', perfil_compradores: '', faixa_etaria: '' };

export default function PublicoPage() {
  const [personas, setPersonas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState(BLANK);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await withAuthRetry(fetchPersonasAction);
    if (res.success) setPersonas(res.data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(BLANK); setEditing(null); setModalOpen(true); };
  const openEdit = (p: any) => { setForm(p); setEditing(p); setModalOpen(true); };

  const handleSave = async () => {
    if (!form.nome.trim()) return;
    setSaving(true);
    await savePersonaAction(editing ? { ...form, id: editing.id } : form);
    setSaving(false);
    setModalOpen(false);
    load();
  };

  const handleDelete = async (id: string) => {
    await deletePersonaAction(id);
    setDeleteTarget(null);
    load();
  };

  return (
    <div className="space-y-8 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
            <Link href="/admin/bim" className="hover:text-[#125d30] transition-colors flex items-center">
              <ChevronLeft className="w-4 h-4 mr-1" /> BIM
            </Link>
            <span>/</span>
            <span className="text-gray-900 font-medium">Público</span>
          </div>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-2">
            <Users size={30} className="text-[#125d30]" />
            Público
          </h1>
          <p className="text-gray-500 font-medium mt-1">Personas, região atendida, perfil de compradores e faixa etária.</p>
        </div>
        <button onClick={openNew} className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all shadow-lg shadow-[#125d30]/20 whitespace-nowrap">
          <Plus size={18} /> Nova Persona
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>
      ) : personas.length === 0 ? (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-16 text-center text-gray-400">
          <Users size={40} className="mx-auto mb-3 opacity-30" />
          <p className="font-bold">Nenhuma persona cadastrada ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {personas.map(p => (
            <div key={p.id} className="bg-white rounded-[28px] border border-gray-100 shadow-sm p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between">
                <p className="text-lg font-black text-gray-900">{p.nome}</p>
                <div className="flex gap-1">
                  <button onClick={() => openEdit(p)} className="p-2 text-gray-400 hover:text-[#125d30] hover:bg-[#125d30]/5 rounded-xl transition-colors"><Edit2 size={15} /></button>
                  <button onClick={() => setDeleteTarget(p.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"><Trash2 size={15} /></button>
                </div>
              </div>
              {p.descricao && <p className="text-sm text-gray-600">{p.descricao}</p>}
              <div className="space-y-2 mt-auto pt-3 border-t border-gray-50">
                {p.regiao_atendida && (
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <MapPin size={13} className="text-[#125d30] shrink-0" /> {p.regiao_atendida}
                  </div>
                )}
                {p.perfil_compradores && (
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <ShoppingBag size={13} className="text-[#fc6c29] shrink-0" /> {p.perfil_compradores}
                  </div>
                )}
                {p.faixa_etaria && (
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                    <Cake size={13} className="text-[#2563eb] shrink-0" /> {p.faixa_etaria}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Persona' : 'Nova Persona'}>
        <div className="space-y-4">
          <div>
            <label className={MODAL_LABEL}>Nome da Persona</label>
            <input value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Dona de casa engajada" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Descrição</label>
            <textarea value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} rows={3} placeholder="Um resumo de quem é essa persona..." className={MODAL_TEXTAREA} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Região Atendida</label>
            <input value={form.regiao_atendida} onChange={e => setForm(f => ({ ...f, regiao_atendida: e.target.value }))} placeholder="Ex: Zona Sul de São Paulo" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Perfil de Compradores</label>
            <input value={form.perfil_compradores} onChange={e => setForm(f => ({ ...f, perfil_compradores: e.target.value }))} placeholder="Ex: Famílias que valorizam produtos orgânicos" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Faixa Etária</label>
            <input value={form.faixa_etaria} onChange={e => setForm(f => ({ ...f, faixa_etaria: e.target.value }))} placeholder="Ex: 28-45 anos" className={MODAL_INPUT} />
          </div>
          <button onClick={handleSave} disabled={saving || !form.nome.trim()} className={`w-full ${MODAL_BTN_PRIMARY}`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            {editing ? 'Salvar Alterações' : 'Criar Persona'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Excluir Persona">
        <div className="space-y-5">
          <p className="text-sm text-gray-600">Tem certeza que deseja excluir esta persona? Esta ação não pode ser desfeita.</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteTarget(null)} className={`flex-1 ${MODAL_BTN_SECONDARY}`}>Cancelar</button>
            <button onClick={() => deleteTarget && handleDelete(deleteTarget)} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Excluir</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
