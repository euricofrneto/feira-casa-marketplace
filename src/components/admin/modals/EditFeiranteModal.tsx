"use client";

import React, { useState } from 'react';
import { Edit, ChevronRight, X, Check, Loader2 } from 'lucide-react';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

interface EditFeiranteModalProps {
  feirante: any;
  onClose: () => void;
  onSuccess: (updated: any) => void;
}

export default function EditFeiranteModal({ feirante, onClose, onSuccess }: EditFeiranteModalProps) {
  const [editingFeirante, setEditingFeirante] = useState(feirante);
  const [saving, setSaving] = useState(false);

  async function saveFeiranteEdit() {
    if (!editingFeirante) return;
    setSaving(true);
    // API call should be implemented here or handled by the parent
    setTimeout(() => {
      setSaving(false);
      onSuccess(editingFeirante);
    }, 500);
  }

  if (!editingFeirante) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={onClose} />
      <div className="bg-white w-full h-full sm:h-[90vh] md:w-[90vw] max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 border border-gray-100 animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-300 flex flex-col">
        <div className="p-6 md:p-8 pb-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-none sm:rounded-t-[40px]">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-100 text-blue-700 rounded-2xl"><Edit size={24} /></div>
            <div>
              <h2 className="text-xl md:text-2xl font-black text-gray-900">Editar Perfil do Feirante</h2>
              <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mt-0.5">Edição Completa (Admin)</p>
            </div>
          </div>
          <button onClick={onClose} className="p-3 bg-white rounded-2xl text-gray-400 hover:text-gray-900 hover:rotate-90 transition-all border border-gray-100 shadow-sm"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div>
                <label className={MODAL_LABEL}>Razão Social / Nome da Loja</label>
                <input type="text" value={editingFeirante.business_name || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, business_name: e.target.value })} className={MODAL_INPUT} />
              </div>
              <div>
                <label className={MODAL_LABEL}>Nome Completo</label>
                <input type="text" value={editingFeirante.full_name || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, full_name: e.target.value })} className={MODAL_INPUT} />
              </div>
              <div>
                <label className={MODAL_LABEL}>CPF / CNPJ</label>
                <input type="text" value={editingFeirante.cpf_cnpj || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, cpf_cnpj: e.target.value })} className={MODAL_INPUT} />
              </div>
              <div>
                <label className={MODAL_LABEL}>E-mail</label>
                <input type="email" value={editingFeirante.email || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, email: e.target.value })} className={MODAL_INPUT} />
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className={MODAL_LABEL}>Telefone</label>
                <input type="text" value={editingFeirante.phone || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, phone: e.target.value })} className={MODAL_INPUT} />
              </div>
              <div>
                <label className={MODAL_LABEL}>Categoria / Especialidade</label>
                <input type="text" value={editingFeirante.specialty || ''} onChange={(e) => setEditingFeirante({ ...editingFeirante, specialty: e.target.value })} className={MODAL_INPUT} />
              </div>
              <div>
                <label className={MODAL_LABEL}>Tipo de Feirante</label>
                <div className="relative">
                  <select value={editingFeirante.user_type || 'varejista'} onChange={(e) => setEditingFeirante({ ...editingFeirante, user_type: e.target.value })} className={MODAL_SELECT}>
                    <option value="varejista">Varejista</option>
                    <option value="atacadista">Atacadista</option>
                    <option value="chef">Chef</option>
                  </select>
                  <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className={MODAL_LABEL}>Status da Conta</label>
                <div className="relative">
                  <select value={editingFeirante.status || 'pending'} onChange={(e) => setEditingFeirante({ ...editingFeirante, status: e.target.value })} className={MODAL_SELECT}>
                    <option value="pending">Pendente (Aguardando Aprovação)</option>
                    <option value="approved">Ativo (Aprovado)</option>
                    <option value="suspended">Suspenso / Bloqueado</option>
                  </select>
                  <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 md:p-8 border-t border-gray-100 flex justify-between">
          <button type="button" onClick={onClose} className={MODAL_BTN_SECONDARY}>Cancelar</button>
          <button type="button" onClick={saveFeiranteEdit} disabled={saving} className={MODAL_BTN_PRIMARY}>
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>
      </div>
    </div>
  );
}
