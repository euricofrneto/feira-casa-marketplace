'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { callAI } from '@/lib/ai';

// Papéis (mktplace_feira_roles.name) autorizados a ver e mexer no módulo de
// Gestão de Projeto — é uma ferramenta interna da equipe, não deve aparecer
// pra outros perfis administrativos mais restritos.
const ALLOWED_ROLE_NAMES = ['Admin', 'Admin Master'];

const DEFAULT_COLUMNS = ['A Fazer', 'Em Andamento', 'Icebox', 'Em Progresso', 'Concluído'];

async function getCurrentAdminRoleName(): Promise<string | null> {
  const user = await requireAdmin();
  const { data: admin } = await supabaseAdmin
    .from(getTableName('admins'))
    .select('role_id')
    .or(`id.eq.${user.id},email.eq.${user.email}`)
    .maybeSingle();

  if (!admin?.role_id) return null;

  const { data: role } = await supabaseAdmin
    .from(getTableName('roles'))
    .select('name')
    .eq('id', admin.role_id)
    .maybeSingle();

  return role?.name ?? null;
}

export async function requireProjectAdmin() {
  const roleName = await getCurrentAdminRoleName();
  if (!roleName || !ALLOWED_ROLE_NAMES.includes(roleName)) {
    throw new Error('Acesso restrito a Admin ou Admin Master.');
  }
  return roleName;
}

export async function checkProjectAccessAction() {
  try {
    await requireProjectAdmin();
    return { allowed: true };
  } catch {
    return { allowed: false };
  }
}

// Lista de admins que podem ser escolhidos como responsável (principal ou
// secundário) de um card — ferramenta interna, então os "usuários" aqui são
// os próprios admins, não feirantes/clientes.
export async function fetchAssignableUsersAction() {
  try {
    await requireProjectAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('admins'))
      .select('id, full_name, email')
      .order('full_name');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// ─── Boards ─────────────────────────────────────────────────────────────────

export async function fetchBoardsAction() {
  try {
    await requireProjectAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('project_boards'))
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function createBoardAction(name: string) {
  try {
    await requireProjectAdmin();
    const { data: board, error } = await supabaseAdmin
      .from(getTableName('project_boards'))
      .insert({ name })
      .select()
      .single();
    if (error) throw new Error(error.message);

    const columns = DEFAULT_COLUMNS.map((colName, i) => ({
      board_id: board.id,
      name: colName,
      position: i,
    }));
    await supabaseAdmin.from(getTableName('project_columns')).insert(columns);

    return { success: true, data: board };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Garante que sempre existe pelo menos um board — evita a tela vazia "crie
// seu primeiro board" na primeira visita do módulo.
export async function ensureDefaultBoardAction() {
  try {
    await requireProjectAdmin();
    const { data: existing } = await supabaseAdmin
      .from(getTableName('project_boards'))
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (existing) return { success: true, boardId: existing.id };

    const res = await createBoardAction('Webapp Feira.casa');
    if (!res.success || !res.data) throw new Error(res.error || 'Falha ao criar board padrão');
    return { success: true, boardId: res.data.id };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Board data (colunas + cards) ───────────────────────────────────────────

export async function fetchBoardDataAction(boardId: string) {
  try {
    await requireProjectAdmin();
    // Só os cards de topo (Épico/Tarefa) aparecem nas colunas do quadro —
    // subtarefas ficam escondidas aqui e só aparecem dentro do modal do card
    // pai, igual ao board view do ClickUp (que também esconde subtarefa).
    const [{ data: columns, error: colError }, { data: cards, error: cardError }] = await Promise.all([
      supabaseAdmin.from(getTableName('project_columns')).select('*').eq('board_id', boardId).order('position'),
      supabaseAdmin.from(getTableName('project_cards')).select('*').eq('board_id', boardId).is('parent_card_id', null).order('position'),
    ]);
    if (colError) throw new Error(colError.message);
    if (cardError) throw new Error(cardError.message);

    const cardIds = (cards || []).map((c) => c.id);
    const checklistCounts: Record<string, { total: number; done: number }> = {};
    const attachmentCounts: Record<string, number> = {};
    const subtaskCounts: Record<string, { total: number; done: number }> = {};

    if (cardIds.length > 0) {
      const [{ data: checklist }, { data: attachments }, { data: subtasks }, { data: doneColumns }] = await Promise.all([
        supabaseAdmin.from(getTableName('project_checklist_items')).select('card_id, done').in('card_id', cardIds),
        supabaseAdmin.from(getTableName('project_attachments')).select('card_id').in('card_id', cardIds),
        supabaseAdmin.from(getTableName('project_cards')).select('parent_card_id, column_id').in('parent_card_id', cardIds),
        supabaseAdmin.from(getTableName('project_columns')).select('id, name').eq('board_id', boardId),
      ]);
      const concludedColumnIds = new Set(
        (doneColumns || []).filter((c: any) => c.name?.toLowerCase().includes('conclu')).map((c: any) => c.id)
      );
      (checklist || []).forEach((item: any) => {
        if (!checklistCounts[item.card_id]) checklistCounts[item.card_id] = { total: 0, done: 0 };
        checklistCounts[item.card_id].total += 1;
        if (item.done) checklistCounts[item.card_id].done += 1;
      });
      (attachments || []).forEach((a: any) => {
        attachmentCounts[a.card_id] = (attachmentCounts[a.card_id] || 0) + 1;
      });
      (subtasks || []).forEach((s: any) => {
        if (!subtaskCounts[s.parent_card_id]) subtaskCounts[s.parent_card_id] = { total: 0, done: 0 };
        subtaskCounts[s.parent_card_id].total += 1;
        if (concludedColumnIds.has(s.column_id)) subtaskCounts[s.parent_card_id].done += 1;
      });
    }

    const cardsWithCounts = (cards || []).map((c: any) => ({
      ...c,
      checklist_total: checklistCounts[c.id]?.total ?? 0,
      checklist_done: checklistCounts[c.id]?.done ?? 0,
      attachment_count: attachmentCounts[c.id] ?? 0,
      subtask_total: subtaskCounts[c.id]?.total ?? 0,
      subtask_done: subtaskCounts[c.id]?.done ?? 0,
    }));

    return { success: true, columns: columns || [], cards: cardsWithCounts };
  } catch (error: any) {
    return { success: false, error: error.message, columns: [], cards: [] };
  }
}

// ─── Colunas ────────────────────────────────────────────────────────────────

export async function createColumnAction(boardId: string, name: string) {
  try {
    await requireProjectAdmin();
    const { data: maxPos } = await supabaseAdmin
      .from(getTableName('project_columns'))
      .select('position')
      .eq('board_id', boardId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabaseAdmin
      .from(getTableName('project_columns'))
      .insert({ board_id: boardId, name, position: (maxPos?.position ?? -1) + 1 });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function renameColumnAction(columnId: string, name: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_columns')).update({ name }).eq('id', columnId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateColumnColorAction(columnId: string, color: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_columns')).update({ color }).eq('id', columnId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function reorderColumnsAction(orderedColumnIds: string[]) {
  try {
    await requireProjectAdmin();
    const { error } = await Promise.all(
      orderedColumnIds.map((id, i) => supabaseAdmin.from(getTableName('project_columns')).update({ position: i }).eq('id', id))
    ).then((results) => {
      const failed = results.find((r) => r.error);
      return { error: failed?.error };
    });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteColumnAction(columnId: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_columns')).delete().eq('id', columnId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Cards ──────────────────────────────────────────────────────────────────

export async function createCardAction(payload: {
  board_id: string;
  column_id: string;
  title: string;
  card_type?: 'epico' | 'tarefa' | 'subtarefa';
  parent_card_id?: string | null;
}) {
  try {
    await requireProjectAdmin();
    const { data: maxPos } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .select('position')
      .eq('column_id', payload.column_id)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .insert({ ...payload, position: (maxPos?.position ?? -1) + 1 })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateCardAction(payload: {
  id: string;
  title?: string;
  description?: string;
  priority?: string;
  due_date?: string | null;
  cover_image_url?: string | null;
  card_type?: 'epico' | 'tarefa' | 'subtarefa';
  // Ordem importa: assignee_ids[0] é o responsável principal, os demais são
  // responsáveis secundários (2º, 3º...).
  assignee_ids?: string[];
}) {
  try {
    await requireProjectAdmin();
    const { id, ...rest } = payload;
    const { error } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .update({ ...rest, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function moveCardAction(cardId: string, newColumnId: string) {
  try {
    await requireProjectAdmin();
    const { data: maxPos } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .select('position')
      .eq('column_id', newColumnId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .update({ column_id: newColumnId, position: (maxPos?.position ?? -1) + 1 })
      .eq('id', cardId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCardAction(cardId: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_cards')).delete().eq('id', cardId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchCardDetailAction(cardId: string) {
  try {
    await requireProjectAdmin();
    const [{ data: card, error: cardError }, { data: checklist }, { data: attachments }, { data: comments }, { data: subtasks }] =
      await Promise.all([
        supabaseAdmin.from(getTableName('project_cards')).select('*').eq('id', cardId).single(),
        supabaseAdmin.from(getTableName('project_checklist_items')).select('*').eq('card_id', cardId).order('position'),
        supabaseAdmin.from(getTableName('project_attachments')).select('*').eq('card_id', cardId).order('created_at'),
        supabaseAdmin.from(getTableName('project_comments')).select('*').eq('card_id', cardId).order('created_at'),
        supabaseAdmin.from(getTableName('project_cards')).select('*').eq('parent_card_id', cardId).order('position'),
      ]);
    if (cardError) throw new Error(cardError.message);

    let subtasksWithColumn: any[] = [];
    if (subtasks && subtasks.length > 0) {
      const columnIds = [...new Set(subtasks.map((s: any) => s.column_id))];
      const { data: cols } = await supabaseAdmin.from(getTableName('project_columns')).select('id, name').in('id', columnIds);
      const colMap = new Map((cols || []).map((c: any) => [c.id, c.name]));
      subtasksWithColumn = subtasks.map((s: any) => ({ ...s, column_name: colMap.get(s.column_id) || '' }));
    }

    return {
      success: true,
      card,
      checklist: checklist || [],
      attachments: attachments || [],
      comments: comments || [],
      subtasks: subtasksWithColumn,
    };
  } catch (error: any) {
    return { success: false, error: error.message, card: null, checklist: [], attachments: [], comments: [], subtasks: [] };
  }
}

export async function createSubtaskAction(parentCardId: string, title: string) {
  try {
    await requireProjectAdmin();
    const { data: parent, error: parentError } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .select('board_id, column_id')
      .eq('id', parentCardId)
      .single();
    if (parentError) throw new Error(parentError.message);

    return await createCardAction({
      board_id: parent.board_id,
      column_id: parent.column_id,
      title,
      card_type: 'subtarefa',
      parent_card_id: parentCardId,
    });
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Busca cards em TODOS os boards (não só o ativo na tela) — usado pelo
// assistente de chat pra responder perguntas tipo "o card X já foi
// resolvido?" com dados reais em vez de achismo.
export async function searchCardsAction(filters: { text?: string; priority?: string; columnName?: string }) {
  try {
    await requireProjectAdmin();

    let query = supabaseAdmin
      .from(getTableName('project_cards'))
      .select('id, board_id, column_id, title, description, priority, card_type, due_date')
      .is('parent_card_id', null)
      .order('updated_at', { ascending: false })
      .limit(20);

    if (filters.text?.trim()) {
      const term = filters.text.trim().replace(/[%_]/g, '');
      query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
    }
    if (filters.priority && ['baixa', 'normal', 'alta', 'urgente'].includes(filters.priority)) {
      query = query.eq('priority', filters.priority);
    }

    const { data: cards, error } = await query;
    if (error) throw new Error(error.message);
    if (!cards || cards.length === 0) return { success: true, data: [] };

    const columnIds = [...new Set(cards.map((c) => c.column_id))];
    const boardIds = [...new Set(cards.map((c) => c.board_id))];
    const cardIds = cards.map((c) => c.id);

    const [{ data: columns }, { data: boards }, { data: checklist }, { data: subtasks }] = await Promise.all([
      supabaseAdmin.from(getTableName('project_columns')).select('id, name, board_id').in('id', columnIds),
      supabaseAdmin.from(getTableName('project_boards')).select('id, name').in('id', boardIds),
      supabaseAdmin.from(getTableName('project_checklist_items')).select('card_id, done').in('card_id', cardIds),
      supabaseAdmin.from(getTableName('project_cards')).select('parent_card_id, column_id').in('parent_card_id', cardIds),
    ]);

    const columnMap = new Map((columns || []).map((c: any) => [c.id, c]));
    const boardMap = new Map((boards || []).map((b: any) => [b.id, b.name]));
    const doneColumnIds = new Set(
      (columns || []).filter((c: any) => c.name?.toLowerCase().includes('conclu')).map((c: any) => c.id)
    );

    const checklistCounts: Record<string, { total: number; done: number }> = {};
    (checklist || []).forEach((i: any) => {
      if (!checklistCounts[i.card_id]) checklistCounts[i.card_id] = { total: 0, done: 0 };
      checklistCounts[i.card_id].total += 1;
      if (i.done) checklistCounts[i.card_id].done += 1;
    });
    const subtaskCounts: Record<string, { total: number; done: number }> = {};
    (subtasks || []).forEach((s: any) => {
      if (!subtaskCounts[s.parent_card_id]) subtaskCounts[s.parent_card_id] = { total: 0, done: 0 };
      subtaskCounts[s.parent_card_id].total += 1;
      if (doneColumnIds.has(s.column_id)) subtaskCounts[s.parent_card_id].done += 1;
    });

    let results = cards.map((c) => {
      const col = columnMap.get(c.column_id);
      return {
        id: c.id,
        title: c.title,
        description: c.description,
        priority: c.priority,
        due_date: c.due_date,
        board_name: boardMap.get(c.board_id) || '',
        column_name: col?.name || '',
        is_in_done_column: doneColumnIds.has(c.column_id),
        checklist_total: checklistCounts[c.id]?.total ?? 0,
        checklist_done: checklistCounts[c.id]?.done ?? 0,
        subtask_total: subtaskCounts[c.id]?.total ?? 0,
        subtask_done: subtaskCounts[c.id]?.done ?? 0,
      };
    });

    if (filters.columnName?.trim()) {
      const wanted = filters.columnName.trim().toLowerCase();
      results = results.filter((c) => c.column_name.toLowerCase().includes(wanted));
    }

    return { success: true, data: results };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

// ─── Checklist ──────────────────────────────────────────────────────────────

export async function addChecklistItemAction(cardId: string, text: string) {
  try {
    await requireProjectAdmin();
    const { data: maxPos } = await supabaseAdmin
      .from(getTableName('project_checklist_items'))
      .select('position')
      .eq('card_id', cardId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabaseAdmin
      .from(getTableName('project_checklist_items'))
      .insert({ card_id: cardId, text, position: (maxPos?.position ?? -1) + 1 });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleChecklistItemAction(itemId: string, done: boolean) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_checklist_items')).update({ done }).eq('id', itemId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteChecklistItemAction(itemId: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_checklist_items')).delete().eq('id', itemId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Anexos ─────────────────────────────────────────────────────────────────

const ATTACHMENTS_BUCKET = 'project-attachments';

export async function uploadCardAttachmentAction(payload: { card_id: string; base64: string; fileName: string }) {
  try {
    await requireProjectAdmin();
    const { card_id, base64, fileName } = payload;

    const matches = base64.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) return { success: false, error: 'Arquivo inválido.' };
    const contentType = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');

    // 250MB — precisa dos dois: createBucket só define o limite na
    // primeira vez (se o bucket já existe, o catch abaixo engole o erro e
    // NÃO atualiza o limite antigo), por isso o updateBucket depois cobre
    // o caso do bucket já ter sido criado com um teto menor.
    const BUCKET_FILE_SIZE_LIMIT = 250 * 1024 * 1024;
    await supabaseAdmin.storage.createBucket(ATTACHMENTS_BUCKET, { public: true, fileSizeLimit: BUCKET_FILE_SIZE_LIMIT }).catch(() => {});
    await supabaseAdmin.storage.updateBucket(ATTACHMENTS_BUCKET, { public: true, fileSizeLimit: BUCKET_FILE_SIZE_LIMIT }).catch(() => {});

    const safeName = fileName.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const path = `${card_id}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabaseAdmin.storage
      .from(ATTACHMENTS_BUCKET)
      .upload(path, buffer, { contentType, upsert: true });
    if (uploadError) throw new Error(uploadError.message);

    const { data: { publicUrl } } = supabaseAdmin.storage.from(ATTACHMENTS_BUCKET).getPublicUrl(path);
    const fileType = contentType.startsWith('image/') ? 'image' : 'file';

    const { error: insertError } = await supabaseAdmin.from(getTableName('project_attachments')).insert({
      card_id,
      file_url: publicUrl,
      file_name: fileName,
      file_type: fileType,
    });
    if (insertError) throw new Error(insertError.message);

    return { success: true, url: publicUrl, fileType };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAttachmentAction(attachmentId: string) {
  try {
    await requireProjectAdmin();
    const { error } = await supabaseAdmin.from(getTableName('project_attachments')).delete().eq('id', attachmentId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Comentários ────────────────────────────────────────────────────────────

export async function addCommentAction(cardId: string, text: string, authorNameOverride?: string) {
  try {
    await requireProjectAdmin();

    let authorName = authorNameOverride;
    if (!authorName) {
      const adminUser = await requireAdmin();
      const { data: admin } = await supabaseAdmin
        .from(getTableName('admins'))
        .select('full_name, email')
        .or(`id.eq.${adminUser.id},email.eq.${adminUser.email}`)
        .maybeSingle();
      authorName = admin?.full_name || adminUser.email || 'Admin';
    }

    const { error } = await supabaseAdmin.from(getTableName('project_comments')).insert({
      card_id: cardId,
      author_name: authorName,
      text,
    });
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── IA — "Peça à IA" (igual ao Brain² do ClickUp), com rotação entre
// provedores free/pagos configurados em Gestão de Projeto → IA ────────────

export async function testAIProviderAction(providerId: string) {
  try {
    await requireProjectAdmin();
    const res = await callAI({
      prompt: 'Responda apenas "OK" para confirmar que a conexão está funcionando.',
      forceProviderId: providerId,
      kind: 'teste',
    });
    return res;
  } catch (error: any) {
    return { ok: false, error: error.message };
  }
}

export async function generateCardAIContentAction(cardId: string, kind: 'descricao' | 'checklist' | 'subtarefas') {
  try {
    await requireProjectAdmin();
    const { data: card, error: cardError } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .select('title, description')
      .eq('id', cardId)
      .single();
    if (cardError) throw new Error(cardError.message);

    const system =
      'Você ajuda uma equipe de desenvolvimento a documentar tarefas de um quadro Kanban interno (projeto Feira.Casa, um marketplace de feiras livres). Responda sempre em português do Brasil, direto ao ponto, sem markdown decorativo.';

    if (kind === 'descricao') {
      const prompt = `Escreva uma descrição curta (3 a 5 frases) para esta tarefa de desenvolvimento, explicando o que precisa ser feito e o contexto provável:\n\nTítulo: ${card.title}\n${card.description ? `Descrição atual: ${card.description}` : ''}`;
      const res = await callAI({ prompt, system, cardId, kind });
      if (!res.ok || !res.text) return { success: false, error: res.error };

      await supabaseAdmin.from(getTableName('project_cards')).update({ description: res.text.trim(), updated_at: new Date().toISOString() }).eq('id', cardId);
      return { success: true, text: res.text, providerLabel: res.providerLabel };
    }

    if (kind === 'checklist') {
      const prompt = `Gere de 3 a 6 itens de checklist (passos objetivos, um por linha, sem numeração nem marcadores) para concluir esta tarefa:\n\nTítulo: ${card.title}\n${card.description ? `Descrição: ${card.description}` : ''}`;
      const res = await callAI({ prompt, system, cardId, kind });
      if (!res.ok || !res.text) return { success: false, error: res.error };

      const items = res.text
        .split('\n')
        .map((line) => line.replace(/^[-*\d.\s]+/, '').trim())
        .filter((line) => line.length > 0);

      const { data: maxPos } = await supabaseAdmin
        .from(getTableName('project_checklist_items'))
        .select('position')
        .eq('card_id', cardId)
        .order('position', { ascending: false })
        .limit(1)
        .maybeSingle();

      let nextPos = (maxPos?.position ?? -1) + 1;
      const rows = items.map((text) => ({ card_id: cardId, text, position: nextPos++ }));
      if (rows.length > 0) {
        await supabaseAdmin.from(getTableName('project_checklist_items')).insert(rows);
      }

      return { success: true, text: res.text, providerLabel: res.providerLabel, itemsAdded: rows.length };
    }

    // kind === 'subtarefas'
    const prompt = `Gere de 3 a 6 subtarefas (títulos curtos e objetivos, um por linha, sem numeração nem marcadores) em que esta tarefa pode ser dividida:\n\nTítulo: ${card.title}\n${card.description ? `Descrição: ${card.description}` : ''}`;
    const res = await callAI({ prompt, system, cardId, kind });
    if (!res.ok || !res.text) return { success: false, error: res.error };

    const titles = res.text
      .split('\n')
      .map((line) => line.replace(/^[-*\d.\s]+/, '').trim())
      .filter((line) => line.length > 0);

    let itemsAdded = 0;
    for (const t of titles) {
      const r = await createSubtaskAction(cardId, t);
      if (r.success) itemsAdded += 1;
    }

    return { success: true, text: res.text, providerLabel: res.providerLabel, itemsAdded };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── "/agent" — comando em linguagem natural no campo de comentário, que a
// IA interpreta e executa como uma ou mais ações reais no card ─────────────

const AGENT_ACTION_SYSTEM_PROMPT =
  'Você é um agente que executa ações em um card de um quadro Kanban interno do projeto Feira.Casa (marketplace de feiras livres). ' +
  'Dado o contexto do card e uma instrução em linguagem natural, responda APENAS com um array JSON (sem markdown, sem texto antes ou depois) ' +
  'contendo uma ou mais ações a executar, na ordem em que fazem sentido. Use somente estes tipos, no formato exato:\n' +
  '{"type":"set_description","text":"..."}\n' +
  '{"type":"add_checklist_items","items":["...","..."]}\n' +
  '{"type":"create_subtasks","titles":["...","..."]}\n' +
  '{"type":"set_priority","priority":"baixa|normal|alta|urgente"}\n' +
  '{"type":"set_due_date","date":"YYYY-MM-DD"}\n' +
  '{"type":"move_column","column_name":"<um dos nomes de coluna existentes fornecidos>"}\n' +
  '{"type":"comment","text":"..."}\n' +
  'Combine várias ações no mesmo array quando fizer sentido. Nunca invente nomes de coluna fora da lista fornecida. ' +
  'Se a instrução pedir algo que não se encaixa em nenhuma ação, responda com [{"type":"comment","text":"<explicação curta do que não foi possível fazer>"}].';

function extractJSONArray(text: string): any[] | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf('[');
  const end = trimmed.lastIndexOf(']');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function runCardAgentCommandAction(cardId: string, instruction: string) {
  try {
    await requireProjectAdmin();

    const { data: card, error: cardError } = await supabaseAdmin
      .from(getTableName('project_cards'))
      .select('*')
      .eq('id', cardId)
      .single();
    if (cardError) throw new Error(cardError.message);

    const [{ data: columns }, { data: checklist }, { data: subtasks }] = await Promise.all([
      supabaseAdmin.from(getTableName('project_columns')).select('id, name').eq('board_id', card.board_id),
      supabaseAdmin.from(getTableName('project_checklist_items')).select('text').eq('card_id', cardId),
      supabaseAdmin.from(getTableName('project_cards')).select('title').eq('parent_card_id', cardId),
    ]);

    const columnList = columns || [];
    const currentColumnName = columnList.find((c) => c.id === card.column_id)?.name || '(desconhecida)';

    const prompt = `Contexto do card:
Título: ${card.title}
Descrição atual: ${card.description || '(vazio)'}
Prioridade atual: ${card.priority || 'normal'}
Vencimento atual: ${card.due_date || '(sem data)'}
Coluna atual: ${currentColumnName}
Colunas disponíveis neste quadro: ${columnList.map((c) => c.name).join(', ') || '(nenhuma)'}
Checklist atual: ${(checklist || []).map((i: any) => i.text).join('; ') || '(vazio)'}
Subtarefas atuais: ${(subtasks || []).map((s: any) => s.title).join('; ') || '(nenhuma)'}

Instrução do usuário: ${instruction}`;

    const res = await callAI({ prompt, system: AGENT_ACTION_SYSTEM_PROMPT, cardId, kind: 'agent_command' });
    if (!res.ok || !res.text) {
      await addCommentAction(cardId, `❌ Não consegui executar: ${res.error || 'sem resposta da IA'}`, 'Agente IA');
      return { success: false, error: res.error };
    }

    const actions = extractJSONArray(res.text);
    if (!actions || actions.length === 0) {
      await addCommentAction(cardId, `❌ Não entendi como transformar isso em ação: "${instruction}"`, 'Agente IA');
      return { success: false, error: 'Resposta da IA não pôde ser interpretada.' };
    }

    const summaries: string[] = [];
    for (const action of actions) {
      switch (action?.type) {
        case 'set_description':
          if (typeof action.text === 'string' && action.text.trim()) {
            await supabaseAdmin.from(getTableName('project_cards')).update({ description: action.text.trim(), updated_at: new Date().toISOString() }).eq('id', cardId);
            summaries.push('✅ Descrição atualizada.');
          }
          break;
        case 'add_checklist_items':
          if (Array.isArray(action.items) && action.items.length) {
            let added = 0;
            for (const item of action.items) {
              if (typeof item === 'string' && item.trim()) {
                await addChecklistItemAction(cardId, item.trim());
                added += 1;
              }
            }
            if (added) summaries.push(`✅ ${added} item(ns) de checklist adicionados.`);
          }
          break;
        case 'create_subtasks':
          if (Array.isArray(action.titles) && action.titles.length) {
            let added = 0;
            for (const t of action.titles) {
              if (typeof t === 'string' && t.trim()) {
                const r = await createSubtaskAction(cardId, t.trim());
                if (r.success) added += 1;
              }
            }
            if (added) summaries.push(`✅ ${added} subtarefa(s) criada(s).`);
          }
          break;
        case 'set_priority':
          if (['baixa', 'normal', 'alta', 'urgente'].includes(action.priority)) {
            await supabaseAdmin.from(getTableName('project_cards')).update({ priority: action.priority, updated_at: new Date().toISOString() }).eq('id', cardId);
            summaries.push(`✅ Prioridade definida como "${action.priority}".`);
          }
          break;
        case 'set_due_date':
          if (typeof action.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(action.date)) {
            await supabaseAdmin.from(getTableName('project_cards')).update({ due_date: action.date, updated_at: new Date().toISOString() }).eq('id', cardId);
            summaries.push(`✅ Vencimento definido para ${action.date}.`);
          }
          break;
        case 'move_column': {
          const target = columnList.find((c) => c.name.toLowerCase() === String(action.column_name).toLowerCase());
          if (target) {
            await moveCardAction(cardId, target.id);
            summaries.push(`✅ Card movido para "${target.name}".`);
          } else {
            summaries.push(`⚠️ Não encontrei a coluna "${action.column_name}".`);
          }
          break;
        }
        case 'comment':
          if (typeof action.text === 'string' && action.text.trim()) summaries.push(action.text.trim());
          break;
      }
    }

    const summaryText = summaries.length > 0 ? summaries.join('\n') : '⚠️ Nenhuma ação executável foi identificada.';
    await addCommentAction(cardId, summaryText, 'Agente IA');

    return { success: true, summary: summaryText };
  } catch (error: any) {
    await addCommentAction(cardId, `❌ Erro ao executar comando: ${error.message}`, 'Agente IA').catch(() => {});
    return { success: false, error: error.message };
  }
}
