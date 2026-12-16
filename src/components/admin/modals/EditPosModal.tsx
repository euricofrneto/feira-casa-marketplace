"use client";

import React, { useState } from 'react';
import { Store, MapPin, ChevronRight, X, Check, Loader2 } from 'lucide-react';
import { MODAL_INPUT, MODAL_SELECT, MODAL_LABEL, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';

interface EditPosModalProps {
  pos: any;
  onClose: () => void;
  onSuccess: (updated: any) => void;
}

export default function EditPosModal({ pos, onClose, onSuccess }: EditPosModalProps) {
  const [editingPos, setEditingPos] = useState(pos);
  const [saving, setSaving] = useState(false);

  async function savePosEdit() {
    if (!editingPos) return;
    setSaving(true);
    // API call should be implemented here or handled by the parent
    setTimeout(() => {
      setSaving(false);
      onSuccess(editingPos);
    }, 500);
  }

  if (!editingPos) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in" onClick={onClose} />
      <div className="bg-white w-full h-full sm:h-[90vh] md:w-[90vw] max-w-[1800px] rounded-none sm:rounded-[40px] shadow-2xl relative z-10 border border-gray-100 animate-in fade-in zoom-in-95 slide-in-from-bottom-8 duration-300 flex flex-col">
        <div className="p-6 md:p-8 pb-5 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-none sm:rounded-t-[40px]">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-100 text-blue-600 rounded-2xl"><Store size={24} /></div>
            <div>
              <h2 className="text-xl md:text-2xl font-black text-gray-900">Editar Ponto de Venda</h2>
              <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mt-0.5">Gestão de PDV</p>
            </div>
          </div>
          <button onClick={onClose} className="p-3 bg-white rounded-2xl text-gray-400 hover:text-gray-900 hover:rotate-90 transition-all border border-gray-100 shadow-sm"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-5">
              <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><Store size={14} /> Dados Básicos</h3>
              <div><label className={MODAL_LABEL}>Nome do PDV</label><input type="text" value={editingPos.name || ''} onChange={(e) => setEditingPos({ ...editingPos, name: e.target.value })} className={MODAL_INPUT} /></div>
              <div>
                <label className={MODAL_LABEL}>Status</label>
                <div className="relative">
                  <select value={editingPos.status || 'pending'} onChange={(e) => setEditingPos({ ...editingPos, status: e.target.value })} className={MODAL_SELECT}>
                    <option value="pending">Pendente (Aguardando Aprovação)</option>
                    <option value="approved">Aprovado (Ativo)</option>
                    <option value="rejected">Reprovado</option>
                  </select>
                  <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                </div>
              </div>
              <div>
                <label className={MODAL_LABEL}>Tipo</label>
                <div className="relative">
                  <select value={editingPos.type || 'barraca'} onChange={(e) => setEditingPos({ ...editingPos, type: e.target.value })} className={MODAL_SELECT}>
                    <option value="barraca">Barraca em Feira</option>
                    <option value="loja_fisica">Loja Física / Box</option>
                  </select>
                  <ChevronRight size={18} className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 rotate-90 pointer-events-none" />
                </div>
              </div>
            </div>
            <div className="space-y-5">
              <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 flex items-center gap-2"><MapPin size={14} /> Localização</h3>
              <div><label className={MODAL_LABEL}>Endereço Completo</label><input type="text" value={editingPos.address || ''} onChange={(e) => setEditingPos({ ...editingPos, address: e.target.value })} className={MODAL_INPUT} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className={MODAL_LABEL}>Cidade</label><input type="text" value={editingPos.city || ''} onChange={(e) => setEditingPos({ ...editingPos, city: e.target.value })} className={MODAL_INPUT} /></div>
                <div><label className={MODAL_LABEL}>Estado</label><input type="text" value={editingPos.state || ''} onChange={(e) => setEditingPos({ ...editingPos, state: e.target.value })} className={MODAL_INPUT} /></div>
              </div>
              <div><label className={MODAL_LABEL}>CEP</label><input type="text" value={editingPos.zip_code || ''} onChange={(e) => setEditingPos({ ...editingPos, zip_code: e.target.value })} className={MODAL_INPUT} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={MODAL_LABEL}>Latitude</label>
                  <input type="text" value={editingPos.lat || ''} onChange={(e) => setEditingPos({ ...editingPos, lat: e.target.value })} placeholder="-18.456789" className={MODAL_INPUT} />
                </div>
                <div>
                  <label className={MODAL_LABEL}>Longitude</label>
                  <input type="text" value={editingPos.lng || ''} onChange={(e) => setEditingPos({ ...editingPos, lng: e.target.value })} placeholder="-50.123456" className={MODAL_INPUT} />
                </div>
              </div>
              <p className="text-[11px] text-gray-400 font-medium">
                Para corrigir o pin: abra o Google Maps, clique com botão direito no local exato → "O que tem aqui?" e cole as coordenadas.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 md:p-8 border-t border-gray-100 flex justify-between">
          <button type="button" onClick={onClose} className={MODAL_BTN_SECONDARY}>Cancelar</button>
          <button type="button" onClick={savePosEdit} disabled={saving} className={MODAL_BTN_PRIMARY}>
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            {saving ? 'Salvando...' : 'Salvar Ponto de Venda'}
          </button>
        </div>
      </div>
    </div>
  );
}
