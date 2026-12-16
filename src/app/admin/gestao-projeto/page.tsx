'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus, X, Loader2, Paperclip, CheckSquare, Calendar, Trash2, Send,
  Image as ImageIcon, File as FileIcon, Flag, User as UserIcon,
  ClipboardList, ShieldAlert, Diamond, Circle, Link2, Sparkles, Settings,
  ChevronUp, ChevronDown, Palette, GripVertical, Kanban, Stethoscope, Bot, Pencil,
  Copy, Check,
} from 'lucide-react';
import Modal, { MODAL_LABEL, MODAL_INPUT, MODAL_SELECT, MODAL_TEXTAREA, MODAL_BTN_PRIMARY } from '@/components/admin/Modal';
import SystemAuditPage from '@/app/admin/configuracoes/auditoria/page';
import AgentHarnessPanel from '@/components/admin/AgentHarnessPanel';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';
import {
  type AIProviderConfig, type AIProviderType,
  newAIProvider, isProviderConfigured, isProviderAvailableToday, sentTodayFor,
  PROVIDER_PRESETS, PROVIDER_LABELS, parseProviderCodeSnippet,
} from '@/lib/ai_providers';
import {
  checkProjectAccessAction,
  fetchBoardsAction,
  ensureDefaultBoardAction,
  createBoardAction,
  fetchBoardDataAction,
  createColumnAction,
  deleteColumnAction,
  updateColumnColorAction,
  reorderColumnsAction,
  createCardAction,
  updateCardAction,
  moveCardAction,
  deleteCardAction,
  fetchCardDetailAction,
  addChecklistItemAction,
  toggleChecklistItemAction,
  deleteChecklistItemAction,
  uploadCardAttachmentAction,
  deleteAttachmentAction,
  addCommentAction,
  createSubtaskAction,
  generateCardAIContentAction,
  runCardAgentCommandAction,
  testAIProviderAction,
  fetchAssignableUsersAction,
} from '@/actions/project_management';

type Board = { id: string; name: string };
type Column = { id: string; board_id: string; name: string; color: string | null; position: number };
type CardType = 'epico' | 'tarefa' | 'subtarefa';
type Card = {
  id: string;
  board_id: string;
  column_id: string;
  title: string;
  description: string | null;
  priority: string | null;
  due_date: string | null;
  assignee_ids: string[] | null;
  cover_image_url: string | null;
  position: number;
  card_type: CardType;
  parent_card_id: string | null;
  checklist_total: number;
  checklist_done: number;
  attachment_count: number;
  subtask_total: number;
  subtask_done: number;
};
type Subtask = { id: string; title: string; column_id: string; column_name: string; card_type: CardType; assignee_ids: string[] | null };
type ChecklistItem = { id: string; card_id: string; text: string; done: boolean; position: number };
type Attachment = { id: string; card_id: string; file_url: string; file_name: string; file_type: string };
type Comment = { id: string; card_id: string; author_name: string; text: string; created_at: string };
type AdminUser = { id: string; full_name: string | null; email: string | null };

const CARD_TYPE_CONFIG: Record<CardType, { label: string; icon: React.ElementType; color: string }> = {
  epico: { label: 'Épico', icon: Diamond, color: 'text-purple-500' },
  tarefa: { label: 'Tarefa', icon: Circle, color: 'text-blue-500' },
  subtarefa: { label: 'Subtarefa', icon: Link2, color: 'text-gray-400' },
};

const PRIORITY_OPTIONS = [
  { value: 'baixa', label: 'Baixa', color: 'text-gray-400' },
  { value: 'normal', label: 'Normal', color: 'text-blue-500' },
  { value: 'alta', label: 'Alta', color: 'text-orange-500' },
  { value: 'urgente', label: 'Urgente', color: 'text-red-500' },
];

const priorityConfig = (p: string | null) => PRIORITY_OPTIONS.find((o) => o.value === p) || PRIORITY_OPTIONS[1];

const COLUMN_COLOR_PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e',
  '#10b981', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#a855f7', '#ec4899', '#6b7280', '#111827',
];

// Exemplos de comandos que o campo de comentário aceita — ao começar com
// "/agent", o texto é interpretado pela IA e executado como ação real no
// card (mudar prioridade, gerar checklist/subtarefas, mover coluna, etc.)
const AGENT_COMMAND_EXAMPLES = [
  '/agent mude a prioridade para alta',
  '/agent gere um checklist de testes para isso',
  '/agent crie 3 subtarefas para dividir esse trabalho',
  '/agent mova este card para Concluído',
  '/agent resuma o que ainda falta e comente aqui',
];

function adminName(admins: AdminUser[], id: string): string {
  const a = admins.find((x) => x.id === id);
  return a?.full_name || a?.email || 'Usuário';
}

function adminInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

type ProjectTab = 'quadro' | 'auditoria' | 'harness';

export default function GestaoProjetoPage() {
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [activeTab, setActiveTab] = useState<ProjectTab>('quadro');

  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [columns, setColumns] = useState<Column[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [admins, setAdmins] = useState<AdminUser[]>([]);

  const [addingColumn, setAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [creatingCardFor, setCreatingCardFor] = useState<string | null>(null);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [addingBoard, setAddingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');

  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
  const [colorPickerColumnId, setColorPickerColumnId] = useState<string | null>(null);
  const [colorHexDraft, setColorHexDraft] = useState('');

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // ── Access check ──────────────────────────────────────────────────────────
  useEffect(() => {
    checkProjectAccessAction().then((res) => {
      setAllowed(res.allowed);
      setChecking(false);
      if (res.allowed) fetchAssignableUsersAction().then((r) => r.success && setAdmins(r.data as AdminUser[]));
    });
  }, []);

  // ── Boards + board data ──────────────────────────────────────────────────
  const loadBoard = useCallback(async (boardId: string) => {
    setLoadingBoard(true);
    const res = await fetchBoardDataAction(boardId);
    if (res.success) {
      setColumns(res.columns as Column[]);
      setCards(res.cards as Card[]);
    }
    setLoadingBoard(false);
  }, []);

  const init = useCallback(async () => {
    const boardsRes = await fetchBoardsAction();
    if (boardsRes.success && boardsRes.data.length > 0) {
      setBoards(boardsRes.data);
      setActiveBoardId(boardsRes.data[0].id);
      await loadBoard(boardsRes.data[0].id);
    } else {
      const ensured = await ensureDefaultBoardAction();
      if (ensured.success && ensured.boardId) {
        const boardsRes2 = await fetchBoardsAction();
        setBoards(boardsRes2.data);
        setActiveBoardId(ensured.boardId);
        await loadBoard(ensured.boardId);
      }
    }
  }, [loadBoard]);

  useEffect(() => {
    if (allowed) init();
  }, [allowed, init]);

  const switchBoard = async (boardId: string) => {
    setActiveBoardId(boardId);
    await loadBoard(boardId);
  };

  const handleCreateBoard = async () => {
    if (!newBoardName.trim()) return;
    const res = await createBoardAction(newBoardName.trim());
    if (res.success && res.data) {
      const boardsRes = await fetchBoardsAction();
      setBoards(boardsRes.data);
      setNewBoardName('');
      setAddingBoard(false);
      await switchBoard(res.data.id);
    }
  };

  // ── Columns ───────────────────────────────────────────────────────────────
  const handleAddColumn = async () => {
    if (!newColumnName.trim() || !activeBoardId) return;
    const res = await createColumnAction(activeBoardId, newColumnName.trim());
    if (res.success) {
      setNewColumnName('');
      setAddingColumn(false);
      await loadBoard(activeBoardId);
    }
  };

  const handleDeleteColumn = async (columnId: string) => {
    if (!confirm('Excluir esta coluna? Os cards dentro dela também serão excluídos.')) return;
    const res = await deleteColumnAction(columnId);
    if (res.success && activeBoardId) await loadBoard(activeBoardId);
  };

  const handleColumnDrop = async (targetColumnId: string) => {
    setDragOverColumn(null);
    const sourceId = draggedColumnId;
    setDraggedColumnId(null);
    if (!sourceId || sourceId === targetColumnId) return;

    const fromIdx = columns.findIndex((c) => c.id === sourceId);
    const toIdx = columns.findIndex((c) => c.id === targetColumnId);
    if (fromIdx === -1 || toIdx === -1) return;

    const reordered = [...columns];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    setColumns(reordered);
    await reorderColumnsAction(reordered.map((c) => c.id));
  };

  const handlePickColumnColor = async (columnId: string, color: string) => {
    setColumns((prev) => prev.map((c) => (c.id === columnId ? { ...c, color } : c)));
    setColorPickerColumnId(null);
    await updateColumnColorAction(columnId, color);
  };

  // ── Cards ─────────────────────────────────────────────────────────────────
  // Cria o card na hora (sem formulário intermediário) e já abre o modal
  // completo de detalhes pra preencher tudo — igual ao ClickUp, que cria a
  // tarefa "sem título" e abre o painel cheio na sequência.
  const handleAddCard = async (columnId: string) => {
    if (!activeBoardId) return;
    setCreatingCardFor(columnId);
    const res = await createCardAction({ board_id: activeBoardId, column_id: columnId, title: 'Novo Card', card_type: 'tarefa' });
    setCreatingCardFor(null);
    if (res.success && res.data) {
      await loadBoard(activeBoardId);
      setSelectedCardId(res.data.id);
    }
  };

  const handleDrop = async (columnId: string) => {
    setDragOverColumn(null);
    if (!draggedCardId || !activeBoardId) return;
    const card = cards.find((c) => c.id === draggedCardId);
    setDraggedCardId(null);
    if (!card || card.column_id === columnId) return;
    // Optimistic update
    setCards((prev) => prev.map((c) => (c.id === draggedCardId ? { ...c, column_id: columnId } : c)));
    await moveCardAction(draggedCardId, columnId);
    await loadBoard(activeBoardId);
  };

  const handleDeleteCardFromBoard = async (e: React.MouseEvent, cardId: string, title: string) => {
    e.stopPropagation();
    if (!confirm(`Excluir o card "${title}"? Esta ação não pode ser desfeita.`)) return;
    setCards((prev) => prev.filter((c) => c.id !== cardId));
    await deleteCardAction(cardId);
    if (activeBoardId) await loadBoard(activeBoardId);
  };

  const cardsForColumn = (columnId: string) =>
    cards.filter((c) => c.column_id === columnId).sort((a, b) => a.position - b.position);

  if (checking) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 size={32} className="animate-spin text-green-700" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center gap-3">
        <ShieldAlert size={40} className="text-gray-300" />
        <p className="font-black text-gray-700 text-lg">Acesso restrito</p>
        <p className="text-gray-400 text-sm max-w-xs">
          A Gestão de Projeto está disponível apenas para os perfis Admin e Admin Master.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">Gestão de Projeto</h1>
          <p className="text-gray-500 font-medium mt-1">Quadro interno para acompanhar o desenvolvimento do Feira.Casa.</p>
        </div>
        <button
          onClick={() => setAiSettingsOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-bold text-gray-600 hover:border-gray-300 transition-all shrink-0"
        >
          <Sparkles size={15} className="text-purple-500" /> Provedores de IA
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 bg-white p-1.5 rounded-2xl border border-gray-100 w-fit">
        {([
          { id: 'quadro', label: 'Quadro', icon: Kanban },
          { id: 'auditoria', label: 'Auditoria', icon: Stethoscope },
          { id: 'harness', label: 'Harness & Regras de Negócio', icon: Bot },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
              activeTab === t.id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:bg-gray-50'
            }`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'auditoria' && <SystemAuditPage />}
      {activeTab === 'harness' && <AgentHarnessPanel />}

      {activeTab === 'quadro' && (
      <>
      {/* Board switcher */}
      <div className="flex items-center gap-2 flex-wrap">
        {boards.map((b) => (
          <button
            key={b.id}
            onClick={() => switchBoard(b.id)}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              activeBoardId === b.id ? 'bg-green-700 text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-300'
            }`}
          >
            {b.name}
          </button>
        ))}
        {addingBoard ? (
          <div className="flex items-center gap-1.5">
            <input
              autoFocus
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateBoard()}
              placeholder="Nome do board"
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
            />
            <button onClick={handleCreateBoard} className="p-2 bg-green-700 text-white rounded-xl"><Plus size={14} /></button>
            <button onClick={() => { setAddingBoard(false); setNewBoardName(''); }} className="p-2 bg-gray-100 text-gray-500 rounded-xl"><X size={14} /></button>
          </div>
        ) : (
          <button onClick={() => setAddingBoard(true)} className="px-3 py-2 rounded-xl text-sm font-bold text-gray-400 hover:text-gray-700 flex items-center gap-1">
            <Plus size={14} /> Novo board
          </button>
        )}
      </div>

      {/* Kanban */}
      {loadingBoard ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 size={28} className="animate-spin text-green-700" />
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((col) => {
            const colCards = cardsForColumn(col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => { e.preventDefault(); setDragOverColumn(col.id); }}
                onDragLeave={() => setDragOverColumn((c) => (c === col.id ? null : c))}
                onDrop={() => (draggedColumnId ? handleColumnDrop(col.id) : handleDrop(col.id))}
                className={`w-[300px] shrink-0 rounded-[24px] p-3 transition-colors border-t-[3px] ${dragOverColumn === col.id ? 'bg-green-50' : 'bg-gray-50'} ${draggedColumnId === col.id ? 'opacity-40' : ''}`}
                style={{ borderTopColor: col.color || '#6b7280' }}
              >
                <div
                  draggable
                  onDragStart={() => setDraggedColumnId(col.id)}
                  onDragEnd={() => setDraggedColumnId(null)}
                  className="flex items-center justify-between px-2 py-1.5 mb-2 cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical size={13} className="text-gray-300 shrink-0" />
                    <span className="font-black text-gray-700 text-sm uppercase tracking-wide truncate">{col.name}</span>
                    <span className="text-xs font-bold text-gray-400 shrink-0">{colCards.length}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 relative">
                    <button
                      onClick={() => { setColorPickerColumnId(colorPickerColumnId === col.id ? null : col.id); setColorHexDraft(col.color || '#6b7280'); }}
                      className="p-1 text-gray-300 hover:text-gray-700 transition-colors"
                      title="Cor da coluna"
                    >
                      <Palette size={13} />
                    </button>
                    <button onClick={() => handleDeleteColumn(col.id)} className="p-1 text-gray-300 hover:text-red-500 transition-colors">
                      <Trash2 size={13} />
                    </button>

                    {colorPickerColumnId === col.id && (
                      <div className="absolute top-full right-0 mt-1 bg-white rounded-xl shadow-xl border border-gray-100 z-30 p-3 w-[200px]">
                        <div className="grid grid-cols-6 gap-1.5 mb-2">
                          {COLUMN_COLOR_PALETTE.map((hex) => (
                            <button
                              key={hex}
                              onClick={() => handlePickColumnColor(col.id, hex)}
                              className={`w-6 h-6 rounded-full transition-transform hover:scale-110 ${col.color === hex ? 'ring-2 ring-offset-1 ring-gray-400' : ''}`}
                              style={{ background: hex }}
                              title={hex}
                            />
                          ))}
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            value={colorHexDraft}
                            onChange={(e) => setColorHexDraft(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(colorHexDraft) && handlePickColumnColor(col.id, colorHexDraft)}
                            placeholder="#RRGGBB"
                            className="flex-1 min-w-0 px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-green-700/30"
                          />
                          <button
                            onClick={() => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(colorHexDraft) && handlePickColumnColor(col.id, colorHexDraft)}
                            className="px-2.5 py-1 bg-gray-900 text-white rounded-lg text-xs font-bold"
                          >
                            OK
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {colCards.map((card) => {
                    const pc = priorityConfig(card.priority);
                    const tc = CARD_TYPE_CONFIG[card.card_type] || CARD_TYPE_CONFIG.tarefa;
                    return (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={() => setDraggedCardId(card.id)}
                        onClick={() => setSelectedCardId(card.id)}
                        className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 cursor-pointer hover:border-green-200 hover:shadow-md transition-all"
                      >
                        <button
                          onClick={(e) => handleDeleteCardFromBoard(e, card.id, card.title)}
                          title="Excluir card"
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 text-gray-300 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-500 transition-all z-10"
                        >
                          <Trash2 size={13} />
                        </button>
                        {card.cover_image_url && (
                          <div className="w-full h-24 rounded-xl overflow-hidden mb-2.5 bg-gray-100">
                            <img src={card.cover_image_url} className="w-full h-full object-cover" alt="" />
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 mb-1 pr-6">
                          <tc.icon size={11} className={tc.color} />
                          <span className={`text-[9px] font-black uppercase tracking-widest ${tc.color}`}>{tc.label}</span>
                        </div>
                        <p className="font-bold text-gray-900 text-sm leading-snug mb-2 pr-6">{card.title}</p>
                        <div className="flex items-center gap-3 flex-wrap text-gray-400">
                          <Flag size={13} className={pc.color} />
                          {card.due_date && (
                            <span className="flex items-center gap-1 text-[11px] font-bold">
                              <Calendar size={12} /> {new Date(card.due_date + 'T00:00').toLocaleDateString('pt-BR')}
                            </span>
                          )}
                          {card.subtask_total > 0 && (
                            <span className="flex items-center gap-1 text-[11px] font-bold">
                              <Link2 size={12} /> {card.subtask_done}/{card.subtask_total} subtarefas
                            </span>
                          )}
                          {card.checklist_total > 0 && (
                            <span className="flex items-center gap-1 text-[11px] font-bold">
                              <CheckSquare size={12} /> {card.checklist_done}/{card.checklist_total}
                            </span>
                          )}
                          {card.attachment_count > 0 && (
                            <span className="flex items-center gap-1 text-[11px] font-bold">
                              <Paperclip size={12} /> {card.attachment_count}
                            </span>
                          )}
                          {card.assignee_ids && card.assignee_ids.length > 0 && (
                            <span className="flex items-center gap-1 text-[11px] font-bold ml-auto">
                              <UserIcon size={12} />
                              {adminName(admins, card.assignee_ids[0])}
                              {card.assignee_ids.length > 1 && ` +${card.assignee_ids.length - 1}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() => handleAddCard(col.id)}
                  disabled={creatingCardFor === col.id}
                  className="mt-2 w-full flex items-center gap-1.5 px-2 py-2 text-gray-400 hover:text-gray-700 hover:bg-white rounded-xl transition-all text-sm font-bold disabled:opacity-60"
                >
                  {creatingCardFor === col.id ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  Adicionar Card
                </button>
              </div>
            );
          })}

          {/* Add column */}
          <div className="w-[260px] shrink-0">
            {addingColumn ? (
              <div className="bg-gray-50 rounded-[24px] p-3">
                <input
                  autoFocus
                  value={newColumnName}
                  onChange={(e) => setNewColumnName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddColumn()}
                  placeholder="Nome da coluna"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
                />
                <div className="flex gap-2 mt-2">
                  <button onClick={handleAddColumn} className="px-3 py-1.5 bg-green-700 text-white rounded-lg text-xs font-bold">Adicionar</button>
                  <button onClick={() => { setAddingColumn(false); setNewColumnName(''); }} className="px-3 py-1.5 text-gray-400 text-xs font-bold">Cancelar</button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAddingColumn(true)}
                className="w-full flex items-center justify-center gap-2 px-4 py-4 rounded-[24px] border-2 border-dashed border-gray-200 text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-all text-sm font-bold"
              >
                <Plus size={16} /> Adicionar Coluna
              </button>
            )}
          </div>
        </div>
      )}
      </>
      )}

      {/* Card detail modal */}
      {selectedCardId && (
        <CardDetailModal
          cardId={selectedCardId}
          admins={admins}
          onClose={() => setSelectedCardId(null)}
          onChanged={() => activeBoardId && loadBoard(activeBoardId)}
          onDeleted={() => { setSelectedCardId(null); activeBoardId && loadBoard(activeBoardId); }}
          onOpenCard={(id) => setSelectedCardId(id)}
        />
      )}

      {aiSettingsOpen && <AISettingsModal onClose={() => setAiSettingsOpen(false)} />}
    </div>
  );
}

// ── Card detail modal ─────────────────────────────────────────────────────

function CardDetailModal({
  cardId,
  admins,
  onClose,
  onChanged,
  onDeleted,
  onOpenCard,
}: {
  cardId: string;
  admins: AdminUser[];
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
  onOpenCard: (id: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState<Card | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('normal');
  const [dueDate, setDueDate] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [assigneePickerOpen, setAssigneePickerOpen] = useState(false);
  const [cardType, setCardType] = useState<CardType>('tarefa');
  const [subtaskAssigneePickerOpenId, setSubtaskAssigneePickerOpenId] = useState<string | null>(null);

  const [newChecklistText, setNewChecklistText] = useState('');
  const [newComment, setNewComment] = useState('');
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [generatingAI, setGeneratingAI] = useState<'descricao' | 'checklist' | 'subtarefas' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [sendingAgentCommand, setSendingAgentCommand] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const copyAsMarkdown = () => {
    if (!card) return;
    const tc = CARD_TYPE_CONFIG[card.card_type] || CARD_TYPE_CONFIG.tarefa;
    const pc = priorityConfig(card.priority);
    const lines: string[] = [];
    lines.push(`# ${title}`);
    lines.push('');
    lines.push(`**Tipo:** ${tc.label}`);
    lines.push(`**Prioridade:** ${pc.label}`);
    if (dueDate) lines.push(`**Vencimento:** ${new Date(dueDate + 'T00:00').toLocaleDateString('pt-BR')}`);
    if (assigneeIds.length > 0) lines.push(`**Responsáveis:** ${assigneeIds.map((id) => adminName(admins, id)).join(', ')}`);
    if (description.trim()) {
      lines.push('');
      lines.push('## Descrição');
      lines.push(description.trim());
    }
    if (checklist.length > 0) {
      lines.push('');
      lines.push(`## Checklist (${checklist.filter((i) => i.done).length}/${checklist.length})`);
      checklist.forEach((item) => lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`));
    }
    if (subtasks.length > 0) {
      lines.push('');
      lines.push(`## Subtarefas (${subtasks.length})`);
      subtasks.forEach((s) => lines.push(`- ${s.title} *(${s.column_name})*`));
    }
    if (comments.length > 0) {
      lines.push('');
      lines.push('## Atividade');
      comments.forEach((c) => {
        lines.push('');
        lines.push(`**${c.author_name}** · ${new Date(c.created_at).toLocaleString('pt-BR')}`);
        lines.push(c.text);
      });
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 2000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchCardDetailAction(cardId);
    if (res.success && res.card) {
      setCard(res.card);
      setChecklist(res.checklist);
      setAttachments(res.attachments);
      setComments(res.comments);
      setSubtasks(res.subtasks as Subtask[]);
      setTitle(res.card.title);
      setDescription(res.card.description || '');
      setPriority(res.card.priority || 'normal');
      setDueDate(res.card.due_date || '');
      setAssigneeIds(res.card.assignee_ids || []);
      setCardType(res.card.card_type || 'tarefa');
    }
    setLoading(false);
  }, [cardId]);

  useEffect(() => { load(); }, [load]);

  const saveField = async (fields: Partial<{ title: string; description: string; priority: string; due_date: string | null; assignee_ids: string[]; card_type: CardType }>) => {
    await updateCardAction({ id: cardId, ...fields });
    onChanged();
  };

  const addAssignee = (userId: string) => {
    if (assigneeIds.includes(userId)) return;
    const next = [...assigneeIds, userId];
    setAssigneeIds(next);
    setAssigneePickerOpen(false);
    saveField({ assignee_ids: next });
  };

  const removeAssignee = (userId: string) => {
    const next = assigneeIds.filter((id) => id !== userId);
    setAssigneeIds(next);
    saveField({ assignee_ids: next });
  };

  const moveAssignee = (userId: string, dir: -1 | 1) => {
    const idx = assigneeIds.indexOf(userId);
    const next2 = idx + dir;
    if (idx < 0 || next2 < 0 || next2 >= assigneeIds.length) return;
    const arr = [...assigneeIds];
    [arr[idx], arr[next2]] = [arr[next2], arr[idx]];
    setAssigneeIds(arr);
    saveField({ assignee_ids: arr });
  };

  const handleAddSubtask = async () => {
    if (!newSubtaskText.trim()) return;
    await createSubtaskAction(cardId, newSubtaskText.trim());
    setNewSubtaskText('');
    load();
    onChanged();
  };

  const updateSubtaskAssignees = async (subtaskId: string, ids: string[]) => {
    setSubtasks((prev) => prev.map((s) => (s.id === subtaskId ? { ...s, assignee_ids: ids } : s)));
    await updateCardAction({ id: subtaskId, assignee_ids: ids });
    onChanged();
  };

  const addSubtaskAssignee = (subtaskId: string, userId: string) => {
    const current = subtasks.find((s) => s.id === subtaskId)?.assignee_ids || [];
    if (current.includes(userId)) return;
    updateSubtaskAssignees(subtaskId, [...current, userId]);
    setSubtaskAssigneePickerOpenId(null);
  };

  const removeSubtaskAssignee = (subtaskId: string, userId: string) => {
    const current = subtasks.find((s) => s.id === subtaskId)?.assignee_ids || [];
    updateSubtaskAssignees(subtaskId, current.filter((id) => id !== userId));
  };

  const handleDeleteSubtask = async (id: string) => {
    if (!confirm('Excluir esta subtarefa?')) return;
    setSubtasks((prev) => prev.filter((s) => s.id !== id));
    await deleteCardAction(id);
    onChanged();
  };

  const handleGenerateAI = async (kind: 'descricao' | 'checklist' | 'subtarefas') => {
    setGeneratingAI(kind);
    setAiError(null);
    setAiMenuOpen(false);
    const res = await generateCardAIContentAction(cardId, kind);
    setGeneratingAI(null);
    if (!res.success) {
      setAiError(res.error || 'Falha ao gerar conteúdo com IA.');
      return;
    }
    load();
    onChanged();
  };

  const handleAddChecklistItem = async () => {
    if (!newChecklistText.trim()) return;
    await addChecklistItemAction(cardId, newChecklistText.trim());
    setNewChecklistText('');
    load();
    onChanged();
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    setChecklist((prev) => prev.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    await toggleChecklistItemAction(item.id, !item.done);
    onChanged();
  };

  const handleDeleteChecklistItem = async (id: string) => {
    setChecklist((prev) => prev.filter((i) => i.id !== id));
    await deleteChecklistItemAction(id);
    onChanged();
  };

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const base64 = await fileToBase64(file);
      const res = await uploadCardAttachmentAction({ card_id: cardId, base64, fileName: file.name });
      if (res.success) {
        if (res.fileType === 'image' && !card?.cover_image_url) {
          await updateCardAction({ id: cardId, cover_image_url: res.url });
        }
        load();
        onChanged();
      } else {
        alert('Erro ao anexar arquivo: ' + res.error);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAttachment = async (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    await deleteAttachmentAction(id);
    onChanged();
  };

  const handleAddComment = async () => {
    const text = newComment.trim();
    if (!text || sendingAgentCommand) return;
    setNewComment('');

    const agentMatch = text.match(/^\/agent\s+([\s\S]+)/i);
    if (agentMatch) {
      await addCommentAction(cardId, text);
      load();
      setSendingAgentCommand(true);
      await runCardAgentCommandAction(cardId, agentMatch[1].trim());
      setSendingAgentCommand(false);
      load();
      onChanged();
      return;
    }

    await addCommentAction(cardId, text);
    load();
  };

  const handleDeleteCard = async () => {
    if (!confirm('Excluir este card permanentemente?')) return;
    await deleteCardAction(cardId);
    onDeleted();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Detalhes do Card"
      size="xl"
      bodyClassName="flex-1 px-6 py-6 md:px-10 md:py-10 overflow-y-auto lg:overflow-hidden custom-scrollbar"
    >
      {loading || !card ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="animate-spin text-green-700" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-8 lg:h-full lg:min-h-0">
          {/* ── Left: main info ── */}
          <div className="space-y-5 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-2 custom-scrollbar">
            <div className="flex items-center gap-2">
              {(['epico', 'tarefa'] as CardType[]).map((t) => {
                const cfg = CARD_TYPE_CONFIG[t];
                return (
                  <button
                    key={t}
                    onClick={() => { setCardType(t); saveField({ card_type: t }); }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      cardType === t ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}
                  >
                    <cfg.icon size={11} /> {cfg.label}
                  </button>
                );
              })}
              {cardType === 'subtarefa' && (
                <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 text-gray-400">
                  <Link2 size={11} /> Subtarefa
                </span>
              )}
              <button
                onClick={copyAsMarkdown}
                title="Copiar card como Markdown"
                className={`ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  copiedMd ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}
              >
                {copiedMd ? <><Check size={11} /> Copiado!</> : <><Copy size={11} /> Copiar .md</>}
              </button>
            </div>

            <div>
              <label className={MODAL_LABEL}>Título</label>
              <input
                autoFocus
                onFocus={(e) => e.target.select()}
                className={MODAL_INPUT}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => title.trim() && title !== card.title && saveField({ title: title.trim() })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={MODAL_LABEL}>Prioridade</label>
                <select
                  className={MODAL_SELECT}
                  value={priority}
                  onChange={(e) => { setPriority(e.target.value); saveField({ priority: e.target.value }); }}
                >
                  {PRIORITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className={MODAL_LABEL}>Vencimento</label>
                <input
                  type="date"
                  className={MODAL_INPUT}
                  value={dueDate}
                  onChange={(e) => { setDueDate(e.target.value); saveField({ due_date: e.target.value || null }); }}
                />
              </div>
            </div>

            {/* Responsáveis — o primeiro da lista é o principal, os
                seguintes são responsáveis secundários (2º, 3º...). */}
            <div className="relative">
              <label className={`${MODAL_LABEL} flex items-center gap-2`}>
                <UserIcon size={12} /> Responsáveis
              </label>
              <div className="space-y-1.5 mt-2">
                {assigneeIds.map((id, idx) => (
                  <div key={id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-white bg-green-700 px-2 py-0.5 rounded-full shrink-0">
                      {idx === 0 ? 'Principal' : `${idx + 1}º`}
                    </span>
                    <span className="flex-1 text-sm font-bold text-gray-800 truncate">{adminName(admins, id)}</span>
                    <button onClick={() => moveAssignee(id, -1)} disabled={idx === 0} className="text-gray-300 hover:text-gray-700 disabled:opacity-20 shrink-0"><ChevronUp size={13} /></button>
                    <button onClick={() => moveAssignee(id, 1)} disabled={idx === assigneeIds.length - 1} className="text-gray-300 hover:text-gray-700 disabled:opacity-20 shrink-0"><ChevronDown size={13} /></button>
                    <button onClick={() => removeAssignee(id)} className="text-gray-300 hover:text-red-500 transition-all shrink-0"><X size={14} /></button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAssigneePickerOpen((v) => !v)}
                className="mt-2 flex items-center gap-1.5 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 hover:border-gray-300 transition-all"
              >
                <Plus size={12} /> Adicionar Responsável
              </button>
              {assigneePickerOpen && (
                <div className="absolute z-20 mt-1 w-64 bg-white rounded-xl shadow-xl border border-gray-100 max-h-56 overflow-y-auto">
                  {admins.filter((a) => !assigneeIds.includes(a.id)).length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-4">Todos os usuários já foram adicionados.</p>
                  ) : (
                    admins.filter((a) => !assigneeIds.includes(a.id)).map((a) => (
                      <button
                        key={a.id}
                        onClick={() => addAssignee(a.id)}
                        className="w-full text-left px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        {a.full_name || a.email}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Peça à IA */}
            <div className="relative">
              <button
                onClick={() => setAiMenuOpen((v) => !v)}
                disabled={!!generatingAI}
                className="w-full flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-100 rounded-xl text-sm font-bold text-purple-700 hover:border-purple-200 transition-all disabled:opacity-60"
              >
                {generatingAI ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {generatingAI === 'descricao' ? 'Gerando descrição...' : generatingAI === 'checklist' ? 'Gerando checklist...' : generatingAI === 'subtarefas' ? 'Gerando subtarefas...' : 'Peça à IA uma descrição, checklist ou subtarefas'}
              </button>
              {aiMenuOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-xl border border-gray-100 z-20 overflow-hidden">
                  <button onClick={() => handleGenerateAI('descricao')} className="w-full text-left px-4 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                    Gerar descrição
                  </button>
                  <button onClick={() => handleGenerateAI('checklist')} className="w-full text-left px-4 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors border-t border-gray-50">
                    Gerar checklist
                  </button>
                  <button onClick={() => handleGenerateAI('subtarefas')} className="w-full text-left px-4 py-3 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors border-t border-gray-50">
                    Gerar subtarefas
                  </button>
                </div>
              )}
              {aiError && <p className="text-xs text-red-500 font-medium mt-1.5">{aiError}</p>}
            </div>

            <div>
              <label className={MODAL_LABEL}>Descrição</label>
              <textarea
                rows={4}
                className={MODAL_TEXTAREA}
                placeholder="Adicione uma descrição..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={() => saveField({ description })}
              />
            </div>

            {/* Checklist */}
            <div>
              <label className={`${MODAL_LABEL} flex items-center gap-2`}>
                <ClipboardList size={12} /> Checklist {checklist.length > 0 && `(${checklist.filter((i) => i.done).length}/${checklist.length})`}
              </label>
              <div className="space-y-1.5 mt-2">
                {checklist.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 group">
                    <input type="checkbox" checked={item.done} onChange={() => handleToggleChecklist(item)} className="w-4 h-4 accent-green-700 rounded" />
                    <span className={`flex-1 text-sm font-medium ${item.done ? 'line-through text-gray-400' : 'text-gray-800'}`}>{item.text}</span>
                    <button onClick={() => handleDeleteChecklistItem(item.id)} className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <input
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddChecklistItem()}
                  placeholder="Novo item..."
                  className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
                />
                <button onClick={handleAddChecklistItem} className="px-3 py-2 bg-gray-100 rounded-xl text-gray-600 hover:bg-gray-200 transition-all">
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* Subtarefas — só cards de tipo épico/tarefa podem ter */}
            {cardType !== 'subtarefa' && (
              <div>
                <label className={`${MODAL_LABEL} flex items-center gap-2`}>
                  <Link2 size={12} /> Subtarefas {subtasks.length > 0 && `(${subtasks.length})`}
                </label>
                <div className="space-y-1.5 mt-2">
                  {subtasks.map((s) => {
                    const sAssignees = s.assignee_ids || [];
                    return (
                      <div key={s.id} className="relative flex items-center gap-2 group bg-gray-50 rounded-lg px-3 py-2">
                        <button onClick={() => onOpenCard(s.id)} className="flex-1 text-left text-sm font-bold text-gray-800 hover:text-green-700 transition-colors truncate">
                          {s.title}
                        </button>
                        <span className="text-[10px] font-black uppercase tracking-widest text-gray-400 bg-white px-2 py-0.5 rounded-full shrink-0">{s.column_name}</span>
                        {sAssignees.length > 0 && (
                          <div className="flex items-center -space-x-1.5 shrink-0">
                            {sAssignees.map((id) => (
                              <span
                                key={id}
                                title={adminName(admins, id)}
                                className="w-5 h-5 rounded-full bg-green-700 text-white text-[9px] font-black flex items-center justify-center border-2 border-gray-50"
                              >
                                {adminInitials(adminName(admins, id))}
                              </span>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setSubtaskAssigneePickerOpenId((v) => (v === s.id ? null : s.id))}
                          title="Definir responsável"
                          className="text-gray-300 hover:text-green-700 transition-all shrink-0"
                        >
                          <UserIcon size={14} />
                        </button>
                        <button onClick={() => handleDeleteSubtask(s.id)} className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all shrink-0">
                          <X size={14} />
                        </button>

                        {subtaskAssigneePickerOpenId === s.id && (
                          <div className="absolute right-0 top-full mt-1 z-30 w-56 bg-white rounded-xl shadow-xl border border-gray-100 max-h-56 overflow-y-auto">
                            {sAssignees.length > 0 && (
                              <div className="border-b border-gray-50 py-1">
                                {sAssignees.map((id) => (
                                  <div key={id} className="flex items-center justify-between px-3 py-1.5 text-sm font-bold text-gray-700">
                                    <span className="truncate">{adminName(admins, id)}</span>
                                    <button onClick={() => removeSubtaskAssignee(s.id, id)} className="text-gray-300 hover:text-red-500 shrink-0"><X size={12} /></button>
                                  </div>
                                ))}
                              </div>
                            )}
                            {admins.filter((a) => !sAssignees.includes(a.id)).length === 0 ? (
                              <p className="text-xs text-gray-400 text-center py-3">Todos os usuários já foram adicionados.</p>
                            ) : (
                              admins.filter((a) => !sAssignees.includes(a.id)).map((a) => (
                                <button
                                  key={a.id}
                                  onClick={() => addSubtaskAssignee(s.id, a.id)}
                                  className="w-full text-left px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                                >
                                  {a.full_name || a.email}
                                </button>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-2 mt-2">
                  <input
                    value={newSubtaskText}
                    onChange={(e) => setNewSubtaskText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddSubtask()}
                    placeholder="Nova subtarefa..."
                    className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30"
                  />
                  <button onClick={handleAddSubtask} className="px-3 py-2 bg-gray-100 rounded-xl text-gray-600 hover:bg-gray-200 transition-all">
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            )}

            {/* Attachments */}
            <div>
              <label className={`${MODAL_LABEL} flex items-center gap-2`}>
                <Paperclip size={12} /> Anexos {attachments.length > 0 && `(${attachments.length})`}
              </label>
              <div className="grid grid-cols-3 gap-2 mt-2">
                {attachments.map((a) => (
                  <div key={a.id} className="relative group border border-gray-100 rounded-xl overflow-hidden bg-gray-50">
                    {a.file_type === 'image' ? (
                      <img src={a.file_url} alt={a.file_name} className="w-full h-20 object-cover" />
                    ) : (
                      <a href={a.file_url} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center justify-center h-20 gap-1 text-gray-500">
                        <FileIcon size={20} />
                        <span className="text-[10px] font-bold truncate max-w-[90%]">{a.file_name}</span>
                      </a>
                    )}
                    <button
                      onClick={() => handleDeleteAttachment(a.id)}
                      className="absolute top-1 right-1 w-5 h-5 bg-black/50 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
                <label className="flex flex-col items-center justify-center h-20 gap-1 border-2 border-dashed border-gray-200 rounded-xl text-gray-400 hover:text-gray-600 hover:border-gray-300 cursor-pointer transition-all">
                  {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImageIcon size={18} />}
                  <span className="text-[10px] font-bold">{uploading ? 'Enviando...' : 'Anexar'}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
                  />
                </label>
              </div>
            </div>

            <button
              onClick={handleDeleteCard}
              className="flex items-center gap-2 text-sm font-bold text-red-500 hover:text-red-600 transition-colors"
            >
              <Trash2 size={14} /> Excluir card
            </button>
          </div>

          {/* ── Right: activity/comments — mesma altura da coluna esquerda,
              rolagem própria e independente (fica "grudado" enquanto a
              esquerda rola) ── */}
          <div className="bg-gray-50 rounded-2xl p-4 flex flex-col h-[500px] lg:h-full lg:min-h-0">
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Atividade</p>
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {comments.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Nenhum comentário ainda.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className={`rounded-xl p-3 border ${c.author_name === 'Agente IA' ? 'bg-purple-50 border-purple-100' : 'bg-white border-gray-100'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs font-black flex items-center gap-1 ${c.author_name === 'Agente IA' ? 'text-purple-700' : 'text-gray-900'}`}>
                        {c.author_name === 'Agente IA' && <Sparkles size={11} />}
                        {c.author_name}
                      </span>
                      <span className="text-[10px] text-gray-400">{new Date(c.created_at).toLocaleString('pt-BR')}</span>
                    </div>
                    <p className="text-sm text-gray-700 whitespace-pre-line">{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3 mb-2">
              {AGENT_COMMAND_EXAMPLES.map((cmd) => (
                <button
                  key={cmd}
                  onClick={() => setNewComment(cmd)}
                  title="Clique para usar este comando"
                  className="text-[10px] font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-full transition-colors"
                >
                  {cmd}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                placeholder="Escreva um comentário, ou use /agent + o que você quer que a IA faça..."
                disabled={sendingAgentCommand}
                className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-green-700/30 bg-white disabled:opacity-60"
              />
              <button onClick={handleAddComment} disabled={sendingAgentCommand} className="p-2.5 bg-green-700 text-white rounded-xl hover:bg-green-800 transition-all disabled:opacity-60">
                {sendingAgentCommand ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
            {sendingAgentCommand && <p className="text-[11px] text-purple-600 font-bold mt-1.5">Agente IA executando o comando...</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ── AI providers settings modal ───────────────────────────────────────────
// Mesmo padrão de rotação multi-provedor já usado no SMTP (Marketing >
// Comunicação > SMTP), agora pra IA: tenta o primeiro provedor ativo e
// dentro da cota, cai pro próximo se falhar ou esgotar.

const SETTINGS_KEY = 'ai_providers';
const PROVIDER_TYPE_OPTIONS: AIProviderType[] = ['openai', 'nvidia', 'gemini', 'anthropic', 'openrouter', 'opencode', 'custom'];

function AISettingsModal({ onClose }: { onClose: () => void }) {
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showKeyFor, setShowKeyFor] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResultFor, setTestResultFor] = useState<Record<string, 'ok' | 'err' | undefined>>({});
  const [testErrorFor, setTestErrorFor] = useState<Record<string, string>>({});
  const [codeSnippetFor, setCodeSnippetFor] = useState<string | null>(null);
  const [codeSnippetText, setCodeSnippetText] = useState<Record<string, string>>({});
  const [snippetAppliedFor, setSnippetAppliedFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getAdminSettingAction(SETTINGS_KEY);
    const value = res.value as { providers?: AIProviderConfig[] } | null;
    setProviders(value?.providers ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const persist = async (next: AIProviderConfig[]) => {
    setProviders(next);
    setSaving(true);
    await saveAdminSettingAction(SETTINGS_KEY, { providers: next });
    setSaving(false);
  };

  const updateProvider = (id: string, patch: Partial<AIProviderConfig>) => {
    setProviders((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addProvider = () => {
    const p = newAIProvider();
    setProviders((prev) => [...prev, p]);
    setExpandedId(p.id);
  };

  const removeProvider = (id: string) => {
    if (!confirm('Remover este provedor de IA?')) return;
    persist(providers.filter((p) => p.id !== id));
  };

  const moveProvider = (id: string, dir: -1 | 1) => {
    const idx = providers.findIndex((p) => p.id === id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= providers.length) return;
    const arr = [...providers];
    [arr[idx], arr[next]] = [arr[next], arr[idx]];
    persist(arr);
  };

  const applyPreset = (id: string, type: AIProviderType) => {
    const preset = type !== 'custom' && type !== 'opencode' ? PROVIDER_PRESETS[type] : null;
    updateProvider(id, {
      provider: type,
      label: preset?.label ?? PROVIDER_LABELS[type],
      base_url: preset?.base_url ?? '',
      model: preset?.model ?? '',
      tier: preset?.tier ?? 'free',
      dailyQuota: preset?.defaultQuota ?? 0,
    });
  };

  const handleTest = async (provider: AIProviderConfig) => {
    setTestingId(provider.id);
    setTestResultFor((prev) => ({ ...prev, [provider.id]: undefined }));
    await saveAdminSettingAction(SETTINGS_KEY, { providers });
    const res = await testAIProviderAction(provider.id);
    setTestingId(null);
    if (res.ok) {
      setTestResultFor((prev) => ({ ...prev, [provider.id]: 'ok' }));
      load();
    } else {
      setTestResultFor((prev) => ({ ...prev, [provider.id]: 'err' }));
      setTestErrorFor((prev) => ({ ...prev, [provider.id]: res.error || 'Falha desconhecida' }));
    }
  };

  // Cola o snippet Node.js exatamente como aparece na página do provedor
  // (build.nvidia.com, platform.openai.com, etc.) — extrai baseURL, modelo e
  // as regras de geração (temperature/top_p/max_tokens/seed/...), sem tocar
  // na chave de API já preenchida.
  const handleApplySnippet = (providerId: string) => {
    const code = codeSnippetText[providerId];
    if (!code?.trim()) return;
    const parsed = parseProviderCodeSnippet(code);
    updateProvider(providerId, {
      ...(parsed.base_url && { base_url: parsed.base_url }),
      ...(parsed.model && { model: parsed.model }),
      ...(parsed.temperature !== undefined && { temperature: parsed.temperature }),
      ...(parsed.top_p !== undefined && { top_p: parsed.top_p }),
      ...(parsed.max_tokens !== undefined && { max_tokens: parsed.max_tokens }),
      ...(parsed.seed !== undefined && { seed: parsed.seed }),
      ...(parsed.extraParams && { extraParams: parsed.extraParams }),
    });
    setCodeSnippetFor(null);
    setSnippetAppliedFor(providerId);
    setTimeout(() => setSnippetAppliedFor((prev) => (prev === providerId ? null : prev)), 3000);
  };

  const hasUsableProvider = providers.some((p) => p.active && isProviderConfigured(p));

  return (
    <Modal isOpen onClose={onClose} title="Provedores de IA" subtitle="Rotação entre modelos free/pagos para o assistente de IA da Gestão de Projeto" size="lg">
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={24} className="animate-spin text-green-700" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-bold ${hasUsableProvider ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'}`}>
            <Sparkles size={15} />
            {hasUsableProvider ? 'Configurado — pelo menos 1 provedor ativo e pronto' : 'Não configurado — adicione ao menos um provedor'}
          </div>

          {providers.map((p, idx) => {
            const configured = isProviderConfigured(p);
            const available = isProviderAvailableToday(p);
            const expanded = expandedId === p.id;
            return (
              <div key={p.id} className="border border-gray-100 rounded-2xl overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3 bg-gray-50/50">
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button onClick={() => moveProvider(p.id, -1)} disabled={idx === 0} className="text-gray-400 hover:text-gray-900 disabled:opacity-20"><ChevronUp size={14} /></button>
                    <button onClick={() => moveProvider(p.id, 1)} disabled={idx === providers.length - 1} className="text-gray-400 hover:text-gray-900 disabled:opacity-20"><ChevronDown size={14} /></button>
                  </div>
                  <button onClick={() => setExpandedId(expanded ? null : p.id)} className="flex-1 text-left min-w-0">
                    <p className="font-bold text-sm text-gray-900 truncate">{p.model || 'sem modelo'} <span className="text-gray-400 font-medium">— {p.label}</span></p>
                    <p className="text-[11px] text-gray-400">
                      {!p.active ? 'Inativo' : !configured ? 'Incompleto' : !available ? 'Cota esgotada' : 'Disponível'} · Hoje: {sentTodayFor(p)}/{p.dailyQuota || '∞'} · {p.tier === 'free' ? 'Free' : 'Pago'}
                    </p>
                  </button>
                  <button onClick={() => updateProvider(p.id, { active: !p.active })} className="shrink-0">
                    <span className={`text-[10px] font-black uppercase px-2 py-1 rounded-full ${p.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'}`}>{p.active ? 'Ativo' : 'Inativo'}</span>
                  </button>
                  <button onClick={() => setExpandedId(expanded ? null : p.id)} className="shrink-0 p-1.5 text-gray-400 hover:text-gray-900 transition-colors" title="Editar">
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => removeProvider(p.id)} className="shrink-0 p-1.5 text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={14} /></button>
                </div>

                {expanded && (
                  <div className="p-4 space-y-3 border-t border-gray-100">
                    <div className="flex flex-wrap gap-1.5">
                      {PROVIDER_TYPE_OPTIONS.map((t) => (
                        <button
                          key={t}
                          onClick={() => applyPreset(p.id, t)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${p.provider === t ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                        >
                          {PROVIDER_LABELS[t]}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={MODAL_LABEL}>Nome</label>
                        <input className={MODAL_INPUT} value={p.label} onChange={(e) => updateProvider(p.id, { label: e.target.value })} />
                      </div>
                      <div>
                        <label className={MODAL_LABEL}>Tier</label>
                        <select className={MODAL_SELECT} value={p.tier} onChange={(e) => updateProvider(p.id, { tier: e.target.value as 'free' | 'paid' })}>
                          <option value="free">Free</option>
                          <option value="paid">Pago</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Chave de API</label>
                      <div className="relative">
                        <input
                          type={showKeyFor[p.id] ? 'text' : 'password'}
                          className={`${MODAL_INPUT} pr-16`}
                          value={p.api_key}
                          onChange={(e) => updateProvider(p.id, { api_key: e.target.value })}
                          placeholder="sk-..."
                        />
                        <button onClick={() => setShowKeyFor((prev) => ({ ...prev, [p.id]: !prev[p.id] }))} className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400 hover:text-gray-700">
                          {showKeyFor[p.id] ? 'Ocultar' : 'Mostrar'}
                        </button>
                      </div>
                    </div>

                    {/* Adicionar Código — cola o snippet Node.js da página do
                        provedor e preenche Base URL/Modelo/regras sozinho,
                        mantendo a chave de API acima. */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setCodeSnippetFor(codeSnippetFor === p.id ? null : p.id)}
                        className="flex items-center gap-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-600 hover:border-gray-300 transition-all"
                      >
                        <Sparkles size={12} /> {codeSnippetFor === p.id ? 'Fechar' : 'Adicionar Código'}
                      </button>
                      {snippetAppliedFor === p.id && <span className="ml-2 text-xs font-bold text-green-600">Código aplicado ✓</span>}
                      {codeSnippetFor === p.id && (
                        <div className="mt-2 space-y-2">
                          <p className="text-[11px] text-gray-400">Cole aqui o exemplo em <strong>Node</strong> da página do provedor (ex: build.nvidia.com, platform.openai.com). Extraio Base URL, Modelo e as regras (temperature, top_p, max_tokens, seed...) automaticamente — a chave de API acima não é mexida.</p>
                          <textarea
                            rows={8}
                            className={`${MODAL_INPUT} font-mono text-[11px] resize-y`}
                            placeholder={`const openai = new OpenAI({ apiKey: '...', baseURL: '...' })\nawait openai.chat.completions.create({ model: '...', ... })`}
                            value={codeSnippetText[p.id] || ''}
                            onChange={(e) => setCodeSnippetText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          />
                          <button
                            type="button"
                            onClick={() => handleApplySnippet(p.id)}
                            disabled={!codeSnippetText[p.id]?.trim()}
                            className="px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-black transition-all disabled:opacity-50"
                          >
                            Aplicar
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={MODAL_LABEL}>{p.provider === 'gemini' ? 'Base URL (opcional)' : 'Base URL'}</label>
                        <input className={`${MODAL_INPUT} font-mono text-xs`} value={p.base_url} onChange={(e) => updateProvider(p.id, { base_url: e.target.value })} placeholder="https://..." />
                      </div>
                      <div>
                        <label className={MODAL_LABEL}>Modelo</label>
                        <input className={MODAL_INPUT} value={p.model} onChange={(e) => updateProvider(p.id, { model: e.target.value })} placeholder="Ex: gpt-4o-mini" />
                      </div>
                    </div>
                    <div>
                      <label className={MODAL_LABEL}>Cota diária (0 = sem limite)</label>
                      <input type="number" className={MODAL_INPUT} value={p.dailyQuota} onChange={(e) => updateProvider(p.id, { dailyQuota: parseInt(e.target.value) || 0 })} />
                    </div>

                    {(p.temperature !== undefined || p.top_p !== undefined || p.max_tokens !== undefined || p.seed !== undefined || p.extraParams) && (
                      <div className="flex flex-wrap gap-1.5">
                        {p.temperature !== undefined && <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">temperature: {p.temperature}</span>}
                        {p.top_p !== undefined && <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">top_p: {p.top_p}</span>}
                        {p.max_tokens !== undefined && <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">max_tokens: {p.max_tokens}</span>}
                        {p.seed !== undefined && <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">seed: {p.seed}</span>}
                        {p.extraParams && Object.keys(p.extraParams).map((k) => (
                          <span key={k} className="text-[10px] font-bold bg-purple-50 text-purple-700 px-2 py-1 rounded-lg">{k}</span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-3 pt-1">
                      <button onClick={() => handleTest(p)} disabled={testingId === p.id || !isProviderConfigured(p)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-200 disabled:opacity-50 flex items-center gap-2">
                        {testingId === p.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Testar
                      </button>
                      {testResultFor[p.id] === 'ok' && <span className="text-xs font-bold text-green-600">Conectado com sucesso.</span>}
                      {testResultFor[p.id] === 'err' && <span className="text-xs font-bold text-red-500">{testErrorFor[p.id]}</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <button onClick={addProvider} className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-gray-200 text-gray-400 hover:text-gray-700 hover:border-gray-300 transition-all text-sm font-bold">
            <Plus size={16} /> Adicionar Provedor
          </button>

          <div className="flex justify-end pt-2">
            <button onClick={() => persist(providers)} disabled={saving} className={MODAL_BTN_PRIMARY}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Settings size={16} />} Salvar
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
