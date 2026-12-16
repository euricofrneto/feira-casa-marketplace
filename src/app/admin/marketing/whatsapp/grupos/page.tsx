'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { ChevronRight, Loader2, Plus, Send, UserPlus, Users, X } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import {
  fetchGroupsAction,
  createGroupAction,
  addGroupParticipantAction,
  sendGroupMessageAction,
} from '@/actions/whatsapp_business';
import { withAuthRetry } from '@/lib/clientRetry';

export default function WhatsappGruposPage() {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<any[]>([]);

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newParticipants, setNewParticipants] = useState('');
  const [creating, setCreating] = useState(false);

  const [messageTarget, setMessageTarget] = useState<any>(null);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  const [participantTarget, setParticipantTarget] = useState<any>(null);
  const [newParticipantPhone, setNewParticipantPhone] = useState('');
  const [addingParticipant, setAddingParticipant] = useState(false);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    const res = await withAuthRetry(fetchGroupsAction);
    if (res.success) setGroups(res.data);
    setLoading(false);
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const phones = newParticipants.split(',').map(p => p.trim()).filter(Boolean);
    if (phones.length === 0) { alert('Adicione ao menos um participante.'); return; }
    setCreating(true);
    const res = await withAuthRetry(() => createGroupAction(newName.trim(), phones));
    setCreating(false);
    if (res.success) {
      setNewModalOpen(false);
      setNewName('');
      setNewParticipants('');
      loadGroups();
    } else {
      alert(res.error || 'Erro ao criar grupo.');
    }
  };

  const handleSendMessage = async () => {
    if (!messageTarget || !messageText.trim()) return;
    setSending(true);
    const res = await withAuthRetry(() => sendGroupMessageAction(messageTarget.id, messageText.trim()));
    setSending(false);
    if (res.success) {
      setMessageTarget(null);
      setMessageText('');
    } else {
      alert(res.error || 'Erro ao enviar mensagem.');
    }
  };

  const handleAddParticipant = async () => {
    if (!participantTarget || !newParticipantPhone.trim()) return;
    setAddingParticipant(true);
    const res = await withAuthRetry(() => addGroupParticipantAction(participantTarget.id, newParticipantPhone.trim()));
    setAddingParticipant(false);
    if (res.success) {
      setParticipantTarget(null);
      setNewParticipantPhone('');
      loadGroups();
    } else {
      alert(res.error || 'Erro ao adicionar participante.');
    }
  };

  return (
    <div className="space-y-6 pb-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-2 text-[13px] font-medium text-gray-400">
        <Link href="/admin/marketing/comunicacao" className="hover:text-green-700 transition-colors">Comunicação</Link>
        <ChevronRight size={14} />
        <Link href="/admin/marketing/whatsapp/configuracao" className="hover:text-green-700 transition-colors">WhatsApp</Link>
        <ChevronRight size={14} />
        <span className="text-green-700 font-bold">Grupos</span>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight">Grupos & Comunidades</h1>
          <p className="text-gray-500 font-medium mt-1">Gestão de grupos via EvoGo (a API oficial da Meta não suporta grupos).</p>
        </div>
        <button onClick={() => setNewModalOpen(true)} className="px-6 py-3.5 bg-green-700 text-white rounded-[20px] font-bold flex items-center gap-2 hover:bg-green-800 transition-all shadow-sm">
          <Plus size={18} /> Novo Grupo
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Loader2 size={28} className="animate-spin text-green-700" /></div>
      ) : groups.length === 0 ? (
        <div className="bg-white rounded-[28px] border border-gray-100 p-16 text-center">
          <Users size={40} className="mx-auto mb-3 text-gray-200" />
          <p className="text-sm text-gray-400 font-bold">Nenhum grupo criado ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map(g => (
            <div key={g.id} className="bg-white rounded-[24px] border border-gray-100 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 bg-green-50 rounded-2xl flex items-center justify-center text-green-700"><Users size={20} /></div>
                <div className="min-w-0">
                  <p className="font-black text-gray-900 truncate">{g.name}</p>
                  <p className="text-xs text-gray-400 font-medium">{(g.participants || []).length} participante(s)</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setMessageTarget(g); setMessageText(''); }}
                  className="flex-1 py-2.5 bg-gray-50 text-gray-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-gray-100 transition-colors flex items-center justify-center gap-1.5">
                  <Send size={13} /> Enviar
                </button>
                <button onClick={() => { setParticipantTarget(g); setNewParticipantPhone(''); }}
                  className="flex-1 py-2.5 bg-gray-50 text-gray-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-gray-100 transition-colors flex items-center justify-center gap-1.5">
                  <UserPlus size={13} /> Participante
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Novo Grupo */}
      <Modal
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="Novo Grupo"
        size="md"
        footer={
          <>
            <button onClick={() => setNewModalOpen(false)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleCreate} disabled={creating} className={MODAL_BTN_PRIMARY}>
              {creating && <Loader2 size={16} className="animate-spin" />}
              Criar Grupo
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <label className={MODAL_LABEL}>Nome do Grupo</label>
            <input type="text" value={newName} onChange={e => setNewName(e.target.value)} className={MODAL_INPUT} placeholder="Ex: Feirantes Vila Mariana" />
          </div>
          <div>
            <label className={MODAL_LABEL}>Participantes (telefones separados por vírgula)</label>
            <textarea value={newParticipants} onChange={e => setNewParticipants(e.target.value)} className={MODAL_TEXTAREA} rows={3} placeholder="5561996119221, 5511888888888" />
          </div>
        </div>
      </Modal>

      {/* Modal: Enviar Mensagem */}
      <Modal
        isOpen={!!messageTarget}
        onClose={() => setMessageTarget(null)}
        title={`Enviar para: ${messageTarget?.name ?? ''}`}
        size="md"
        footer={
          <>
            <button onClick={() => setMessageTarget(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleSendMessage} disabled={sending || !messageText.trim()} className={MODAL_BTN_PRIMARY}>
              {sending && <Loader2 size={16} className="animate-spin" />}
              Enviar
            </button>
          </>
        }
      >
        <div>
          <label className={MODAL_LABEL}>Mensagem</label>
          <textarea value={messageText} onChange={e => setMessageText(e.target.value)} className={MODAL_TEXTAREA} rows={4} placeholder="Escreva a mensagem para o grupo..." />
        </div>
      </Modal>

      {/* Modal: Adicionar Participante */}
      <Modal
        isOpen={!!participantTarget}
        onClose={() => setParticipantTarget(null)}
        title={`Adicionar participante: ${participantTarget?.name ?? ''}`}
        size="md"
        footer={
          <>
            <button onClick={() => setParticipantTarget(null)} className={MODAL_BTN_SECONDARY}>Cancelar</button>
            <button onClick={handleAddParticipant} disabled={addingParticipant || !newParticipantPhone.trim()} className={MODAL_BTN_PRIMARY}>
              {addingParticipant && <Loader2 size={16} className="animate-spin" />}
              Adicionar
            </button>
          </>
        }
      >
        <div>
          <label className={MODAL_LABEL}>Telefone (com DDI)</label>
          <input type="text" value={newParticipantPhone} onChange={e => setNewParticipantPhone(e.target.value)} className={MODAL_INPUT} placeholder="5561996119221" />
        </div>
      </Modal>
    </div>
  );
}
