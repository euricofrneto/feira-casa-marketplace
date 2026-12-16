'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, Zap, Plus, Loader2, Edit2, Trash2, ToggleLeft, ToggleRight, Info } from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY, MODAL_BTN_SECONDARY } from '@/components/admin/Modal';
import {
  fetchAutomationRulesAction, saveAutomationRuleAction,
  deleteAutomationRuleAction, toggleAutomationRuleAction,
  runBimAutomationsAction,
} from '@/actions/bim';
import { withAuthRetry } from '@/lib/clientRetry';

const TRIGGER_OPTIONS = [
  { value: 'cliente_inativo', label: 'Cliente sem comprar há X dias', configLabel: 'Dias de inatividade', configKey: 'days' },
  { value: 'carrinho_abandonado', label: 'Carrinho abandonado', configLabel: 'Horas até disparar', configKey: 'hours' },
  { value: 'primeira_compra', label: 'Primeira compra realizada', configLabel: null, configKey: null },
  { value: 'aniversario_cadastro', label: 'Aniversário de cadastro', configLabel: null, configKey: null },
];

const ACTION_OPTIONS = [
  { value: 'notificacao_interna', label: 'Notificação Interna' },
  { value: 'email', label: 'E-mail' },
  { value: 'whatsapp', label: 'WhatsApp' },
];

const BLANK = {
  name: '', trigger_type: 'cliente_inativo', trigger_config: { days: 30 },
  action_type: 'notificacao_interna', action_config: { title: '', message: '' }, is_active: true,
};

export default function AutomacoesPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(BLANK);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [runningEngine, setRunningEngine] = useState(false);
  const [engineFeedback, setEngineFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await withAuthRetry(fetchAutomationRulesAction);
    if (res.success) setRules(res.data);
    setLoading(false);
  };

  useEffect(() => {
    load();
    withAuthRetry(() => runBimAutomationsAction()).then(res => {
      if (res.success && (res.executedRules ?? 0) > 0) load();
    }).catch(() => {});
  }, []);

  const handleRunNow = async (ruleId?: string) => {
    setRunningEngine(true);
    setEngineFeedback(null);
    const res = await withAuthRetry(() => runBimAutomationsAction(ruleId));
    setRunningEngine(false);
    if (res.success) {
      setEngineFeedback(`Motor executado: ${res.executedRules} regra(s) processada(s) às ${new Date().toLocaleTimeString('pt-BR')}.`);
      await load();
    } else {
      setEngineFeedback(`Erro: ${res.error}`);
    }
  };

  const trigger = TRIGGER_OPTIONS.find(t => t.value === form.trigger_type);

  const openNew = () => { setForm(BLANK); setEditing(null); setModalOpen(true); };
  const openEdit = (r: any) => {
    setForm({
      name: r.name, trigger_type: r.trigger_type, trigger_config: r.trigger_config || {},
      action_type: r.action_type, action_config: r.action_config || {}, is_active: r.is_active,
    });
    setEditing(r);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    await saveAutomationRuleAction(editing ? { ...form, id: editing.id } : form);
    setSaving(false);
    setModalOpen(false);
    load();
  };

  const handleToggle = async (id: string, current: boolean) => {
    setRules(prev => prev.map(r => r.id === id ? { ...r, is_active: !current } : r));
    await toggleAutomationRuleAction(id, !current);
  };

  const handleDelete = async (id: string) => {
    await deleteAutomationRuleAction(id);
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
            <span className="text-gray-900 font-medium">Central de Automações</span>
          </div>
          <h1 className="text-[36px] font-black text-gray-900 leading-tight tracking-tight flex items-center gap-2">
            <Zap size={30} className="text-[#125d30]" />
            Central de Automações
          </h1>
          <p className="text-gray-500 font-medium mt-1">Regras de gatilho para engajamento e retenção de clientes.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => handleRunNow()}
            disabled={runningEngine}
            className="px-5 py-3 bg-white border border-gray-200 text-gray-800 rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-gray-50 transition-all shadow-sm disabled:opacity-50"
          >
            {runningEngine ? <Loader2 size={16} className="animate-spin text-[#125d30]" /> : <Zap size={16} className="text-[#125d30]" />}
            Executar Regras Agora
          </button>
          <button onClick={openNew} className="px-5 py-3 bg-[#125d30] text-white rounded-[20px] font-bold text-sm flex items-center gap-2 hover:bg-[#0e4d27] transition-all shadow-lg shadow-[#125d30]/20 whitespace-nowrap">
            <Plus size={18} /> Nova Regra
          </button>
        </div>
      </div>

      <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-center justify-between gap-3">
        <div className="flex gap-3 items-center">
          <Info size={16} className="text-emerald-700 shrink-0" />
          <p className="text-sm text-emerald-900 font-medium">
            <strong>Motor de Automação Ativo:</strong> as regras habilitadas são avaliadas automaticamente em background e também podem ser disparadas sob demanda.
          </p>
        </div>
        {engineFeedback && (
          <span className="text-xs font-black text-emerald-800 bg-white px-3 py-1 rounded-xl border border-emerald-200 shrink-0">
            {engineFeedback}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 size={32} className="animate-spin text-[#125d30]" /></div>
      ) : rules.length === 0 ? (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-16 text-center text-gray-400">
          <Zap size={40} className="mx-auto mb-3 opacity-30" />
          <p className="font-bold">Nenhuma regra de automação cadastrada ainda.</p>
        </div>
      ) : (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
          <div className="divide-y divide-gray-50">
            {rules.map(r => {
              const t = TRIGGER_OPTIONS.find(o => o.value === r.trigger_type);
              const a = ACTION_OPTIONS.find(o => o.value === r.action_type);
              return (
                <div key={r.id} className={`px-6 py-5 flex items-center gap-4 transition-colors hover:bg-gray-50/30 ${!r.is_active ? 'opacity-50' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-900 text-sm">{r.name}</p>
                    <p className="text-xs text-gray-500 font-medium mt-0.5">
                      {t?.label || r.trigger_type} → {a?.label || r.action_type}
                    </p>
                  </div>
                  <button onClick={() => openEdit(r)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-[#125d30] hover:bg-[#125d30]/5 transition-all">
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => setDeleteTarget(r.id)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all">
                    <Trash2 size={14} />
                  </button>
                  <button onClick={() => handleToggle(r.id, r.is_active)} title={r.is_active ? 'Desativar' : 'Ativar'}>
                    {r.is_active ? <ToggleRight size={26} className="text-green-600" /> : <ToggleLeft size={26} className="text-gray-400" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Regra' : 'Nova Regra de Automação'}>
        <div className="space-y-4">
          <div>
            <label className={MODAL_LABEL}>Nome da Regra</label>
            <input value={form.name} onChange={e => setForm((f: any) => ({ ...f, name: e.target.value }))} placeholder="Ex: Reengajar clientes inativos" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Gatilho</label>
            <select value={form.trigger_type} onChange={e => setForm((f: any) => ({ ...f, trigger_type: e.target.value, trigger_config: {} }))} className={MODAL_SELECT}>
              {TRIGGER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {trigger?.configKey && (
            <div>
              <label className={MODAL_LABEL}>{trigger.configLabel}</label>
              <input type="number" min={1} value={form.trigger_config?.[trigger.configKey] || ''}
                onChange={e => setForm((f: any) => ({ ...f, trigger_config: { [trigger.configKey!]: Number(e.target.value) } }))}
                className={MODAL_INPUT} />
            </div>
          )}
          <div>
            <label className={MODAL_LABEL}>Ação</label>
            <select value={form.action_type} onChange={e => setForm((f: any) => ({ ...f, action_type: e.target.value }))} className={MODAL_SELECT}>
              {ACTION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label className={MODAL_LABEL}>Título da Mensagem</label>
            <input value={form.action_config?.title || ''} onChange={e => setForm((f: any) => ({ ...f, action_config: { ...f.action_config, title: e.target.value } }))} placeholder="Ex: Sentimos sua falta!" className={MODAL_INPUT} />
          </div>
          <div>
            <label className={MODAL_LABEL}>Mensagem</label>
            <textarea value={form.action_config?.message || ''} onChange={e => setForm((f: any) => ({ ...f, action_config: { ...f.action_config, message: e.target.value } }))} rows={3} placeholder="Texto que será enviado..." className={MODAL_TEXTAREA} />
          </div>
          <button onClick={handleSave} disabled={saving || !form.name.trim()} className={`w-full ${MODAL_BTN_PRIMARY}`}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            {editing ? 'Salvar Alterações' : 'Criar Regra'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Excluir Regra">
        <div className="space-y-5">
          <p className="text-sm text-gray-600">Tem certeza que deseja excluir esta regra? Esta ação não pode ser desfeita.</p>
          <div className="flex gap-3">
            <button onClick={() => setDeleteTarget(null)} className={`flex-1 ${MODAL_BTN_SECONDARY}`}>Cancelar</button>
            <button onClick={() => deleteTarget && handleDelete(deleteTarget)} className="flex-1 py-4 bg-red-600 text-white rounded-[20px] font-bold hover:bg-red-700 transition-all">Excluir</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
