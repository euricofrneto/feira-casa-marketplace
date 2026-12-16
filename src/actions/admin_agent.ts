'use server';
import 'server-only';

import { callAI } from '@/lib/ai';
import { requireProjectAdmin } from '@/actions/project_management';
import {
  fetchBoardsAction,
  ensureDefaultBoardAction,
  fetchBoardDataAction,
  createCardAction,
  updateCardAction,
  addChecklistItemAction,
  createSubtaskAction,
  searchCardsAction,
  uploadCardAttachmentAction,
  runCardAgentCommandAction,
} from '@/actions/project_management';
import { getAdminSettingAction, saveAdminSettingAction } from '@/actions/admin_settings';
import { createFeiranteAction, updateFeiranteProfileAction } from '@/actions/feirante';
import { saveProductAction, saveAdminCatalogProductAction } from '@/actions/products';
import { uploadImageAction } from '@/actions/upload';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { BUSINESS_ACTION_LIBRARY } from '@/lib/agent_action_library';

const HARNESS_SETTINGS_KEY = 'agent_harness';

// ─── Agente de chat global do painel admin ─────────────────────────────────
// v1: cria cards completos (descrição, checklist, subtarefas, prioridade).
// v2: também CONSULTA cards existentes — status, coluna, checklist e
// subtarefas — pra responder perguntas tipo "o card X já foi resolvido?"
// com dados reais em vez de inventar. O restante do painel (feirantes,
// financeiro, configurações, logs do container etc.) ainda não tem ação
// ligada aqui; o agente deixa isso explícito em vez de fingir que fez.

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type PendingFile = {
  id: string;
  base64: string;
  fileName: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'docx' | 'xlsx' | 'csv' | 'html' | 'md' | 'sql';
};

type AgentChatResult = {
  success: boolean;
  reply: string;
  actionsSummary?: string[];
  providerLabel?: string;
  generatedFiles?: PendingFile[];
};

function decodeBase64Text(dataUrl: string): string {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Buffer.from(b64, 'base64').toString('utf-8');
}

const SYSTEM_PROMPT = `Você é o assistente do painel administrativo do Feira.Casa (marketplace de feiras livres). Você conversa em português do Brasil.

Você consegue executar quatro tipos de ação real:
1. Criar cards no quadro Kanban "Gestão de Projeto" (com descrição, prioridade, checklist e subtarefas).
2. Consultar cards existentes (status/coluna, prioridade, checklist e subtarefas) — use isso sempre que o usuário perguntar sobre o andamento, status ou resolução de algo que pode estar registrado como card, antes de responder.
3. Salvar contexto/regra de negócio permanente como um documento .md — use quando o usuário pedir explicitamente para "salvar isso como contexto", "lembrar disso", "guardar essa regra" etc. Esse documento passa a ser incluído em toda conversa futura, então escreva um conteúdo .md limpo e objetivo (não copie a mensagem crua do usuário sem organizar).
4. Cadastrar, atualizar ou editar o perfil de feirantes — a partir de um arquivo anexado (CSV, ou uma tabela dentro de um SQL/HTML) para importação em lote, OU a partir de um comando único em linguagem livre / #cadastrarfeirante para UM feirante só. Gere sempre uma ação "import_feirantes" com a lista de registros (mesmo que seja só 1). Isso passa pelos MESMOS formulários que o admin usaria (cadastro de feirante / gerenciamento de perfil) — nunca escreve direto em tabela. Campos aceitos por feirante: email (SEMPRE obrigatório — é a chave usada pra saber se já existe e pra decidir criar vs. atualizar), full_name (obrigatório só ao CRIAR um feirante novo; numa EDIÇÃO de feirante já existente pode omitir se o usuário só quer mudar outro campo, ex: telefone — o nome atual é mantido), business_name, phone, cpf_cnpj, specialty, user_type ("vendor" ou "atacadista", padrão "vendor"). Se o usuário anexar 1 ou 2 imagens junto com um comando de UM feirante só, a 1ª imagem vira o avatar/logo do feirante e a 2ª (se houver) vira o banner do Ponto de Venda dele — ao CRIAR um feirante novo isso já cria o Ponto de Venda automaticamente com esse banner.

REGRA DE SEGURANÇA ABSOLUTA, sem exceção: você NUNCA mexe em saque, repasse, pagamento a feirante, ou qualquer autorização financeira de saída de dinheiro — nem via import_feirantes, nem de nenhuma outra forma, mesmo que o usuário peça explicitamente ou que o arquivo anexado contenha essa informação. Se pedirem isso, recuse educadamente e explique que essa ação é bloqueada de propósito.

5. Cadastrar um produto para um feirante já cadastrado (com imagem anexada, se houver) — comando rápido #cadastrarproduto. Formato esperado do texto após o comando: "Nome ou e-mail do feirante | Nome do produto | preço (opcional) | unidade (opcional, padrão kg)", mas também aceite linguagem livre. Gere uma ação "create_product". Isso passa pelo MESMO cadastro de produto que o feirante usaria — nunca escreve direto em tabela.
6. Cadastrar um produto no CATÁLOGO MASTER (sem feirante vinculado ainda — fica disponível pra ser vinculado a um feirante depois) — comando rápido #cadastrarprodutocatalogo. Formato esperado: "Nome do produto | preço (opcional) | unidade (opcional)". Gere uma ação "create_catalog_product".

Qualquer outro pedido (financeiro, configurações, ver logs do container, etc.) você ainda NÃO consegue executar — nesses casos, apenas converse/explique e deixe claro que essa ação ainda não está disponível, sem inventar que foi feita. Isso vale especialmente pra SQL: você consegue LER o conteúdo de um arquivo .sql anexado (é enviado como texto no contexto) e pode até extrair uma lista de feirantes que estiver descrita nele pra usar em "import_feirantes", mas NÃO tem nenhuma forma de EXECUTAR o SQL em si no banco — nunca diga que rodou, aplicou, criou tabela ou inseriu dados via SQL direto.

Responda SEMPRE com um único objeto JSON válido (sem markdown, sem texto fora do JSON), no formato exato:
{
  "reply": "mensagem em português para mostrar ao usuário no chat (se for consultar cards, deixe reply vazio: a resposta final vem depois de ver os dados)",
  "actions": [
    {
      "type": "create_project_card",
      "title": "...",
      "description": "...",
      "priority": "baixa|normal|alta|urgente",
      "column_name": "nome de uma coluna existente, se souber, senão omita",
      "checklist": ["...", "..."],
      "subtasks": ["...", "..."]
    },
    {
      "type": "query_cards",
      "text": "termo de busca no título/descrição do card, se aplicável",
      "priority": "baixa|normal|alta|urgente (opcional)",
      "column_name": "nome de coluna, se souber (opcional)"
    },
    {
      "type": "save_harness_doc",
      "file_name": "nome-curto-do-arquivo.md",
      "content": "conteúdo em markdown, organizado, do contexto/regra a guardar"
    },
    {
      "type": "import_feirantes",
      "records": [
        { "email": "...", "full_name": "...", "business_name": "...", "phone": "...", "cpf_cnpj": "...", "specialty": "...", "user_type": "vendor" }
      ]
    },
    {
      "type": "create_product",
      "vendor_query": "nome ou e-mail do feirante, como veio no texto",
      "title": "nome do produto",
      "price": 5.90,
      "unit": "kg",
      "description": "opcional"
    },
    {
      "type": "create_catalog_product",
      "title": "nome do produto",
      "price": 5.90,
      "unit": "kg",
      "description": "opcional"
    }
  ]
}
Se não houver nenhuma ação a executar, retorne "actions": [].`;

const ANSWER_FROM_DATA_SYSTEM_PROMPT = `Você é o assistente do painel administrativo do Feira.Casa. Responda a pergunta do usuário em português do Brasil, usando SOMENTE os dados reais de cards fornecidos abaixo — não invente nada além disso. Se os dados mostrarem que o card está numa coluna cujo nome contenha algo como "concluíd", ou se o checklist estiver 100% feito, considere resolvido; caso contrário, considere em andamento e diga o que ainda falta (itens de checklist pendentes, subtarefas pendentes). Se nenhum card relevante foi encontrado, diga isso claramente. Responda em texto simples, direto, sem markdown decorativo.`;

function extractJSONObject(text: string): any | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function resolveBoardAndColumn(columnNameHint?: string) {
  let boards = (await fetchBoardsAction()).data;
  if (!boards || boards.length === 0) {
    const ensured = await ensureDefaultBoardAction();
    if (!ensured.success || !ensured.boardId) throw new Error('Não foi possível localizar ou criar um board.');
    boards = [{ id: ensured.boardId, name: 'Webapp Feira.casa' } as any];
  }
  const board = boards[0];
  const boardData = await fetchBoardDataAction(board.id);
  const columns = boardData.columns || [];
  if (columns.length === 0) throw new Error('O board não tem nenhuma coluna.');

  const column = (columnNameHint && columns.find((c: any) => c.name.toLowerCase() === columnNameHint.toLowerCase()))
    || columns[0];

  return { boardId: board.id, columnId: column.id, columnName: column.name };
}

// "/agent <instrução>" digitado no chat GERAL (fora do modal de um card) —
// ao contrário do comentário dentro de um card, aqui não existe um cardId
// implícito, então primeiro separamos "qual card" de "o que fazer" e só
// depois delegamos pro mesmo executor usado dentro do card.
async function runGlobalAgentCommand(instruction: string, forceProviderId?: string): Promise<AgentChatResult> {
  const splitRes = await callAI({
    prompt: `Frase do usuário: "${instruction}"`,
    system: 'Extraia desta frase (1) um trecho que identifique o nome/título de um card de Kanban mencionado e (2) a instrução em si, sem o nome do card. Responda SOMENTE com um objeto JSON válido, sem markdown: {"card_query":"...","instruction":"..."}.',
    kind: 'admin_agent_card_split',
    forceProviderId,
  });
  const parsed = splitRes.ok && splitRes.text ? extractJSONObject(splitRes.text) : null;
  const cardQuery = typeof parsed?.card_query === 'string' ? parsed.card_query.trim() : '';
  const cleanInstruction = typeof parsed?.instruction === 'string' && parsed.instruction.trim() ? parsed.instruction.trim() : instruction;

  if (!cardQuery) {
    return { success: true, reply: '⚠️ Preciso que você diga o nome do card no comando (ex: \'/agent mude a prioridade do card "Lacres" para alta\').' };
  }

  const found = await searchCardsAction({ text: cardQuery });
  if (!found.success || !found.data || found.data.length === 0) {
    return { success: true, reply: `⚠️ Não encontrei nenhum card parecido com "${cardQuery}".` };
  }
  if (found.data.length > 1) {
    const titles = found.data.map((c: any) => `"${c.title}"`).join(', ');
    return { success: true, reply: `⚠️ Achei mais de um card parecido com "${cardQuery}": ${titles}. Seja mais específico.` };
  }

  const target = found.data[0];
  const result = await runCardAgentCommandAction(target.id, cleanInstruction);
  return {
    success: result.success,
    reply: result.success ? `✅ Aplicado no card "${target.title}":\n${result.summary}` : `❌ ${result.error}`,
    actionsSummary: [] as string[],
  };
}

// "*prd NomeDoCard" — gera um PRD em markdown a partir do conteúdo de um
// card, entrega no chat, anexa no próprio card e devolve como "arquivo
// gerado" pra aparecer como anexo clicável na mensagem do assistente.
async function runPrdCommand(cardQuery: string, forceProviderId?: string): Promise<AgentChatResult> {
  if (!cardQuery) {
    return { success: true, reply: '⚠️ Preciso do nome do card. Ex: "*prd Lacres de Segurança".' };
  }

  const found = await searchCardsAction({ text: cardQuery });
  if (!found.success || !found.data || found.data.length === 0) {
    return { success: true, reply: `⚠️ Não encontrei nenhum card parecido com "${cardQuery}".` };
  }
  if (found.data.length > 1) {
    const titles = found.data.map((c: any) => `"${c.title}"`).join(', ');
    return { success: true, reply: `⚠️ Achei mais de um card parecido com "${cardQuery}": ${titles}. Seja mais específico.` };
  }
  const card: any = found.data[0];

  const prdRes = await callAI({
    prompt: `Título: ${card.title}\nDescrição: ${card.description || '(vazio)'}\nPrioridade: ${card.priority || 'normal'}\nChecklist: ${card.checklist_done}/${card.checklist_total} feito(s)\nSubtarefas: ${card.subtask_done}/${card.subtask_total} feita(s)`,
    system: 'Você escreve PRDs técnicos em markdown, em português do Brasil, a partir do conteúdo de um card de Kanban. Gere um documento .md completo e bem estruturado (Visão Geral, Objetivo, Requisitos Funcionais, Critérios de Aceite), pronto pra um desenvolvedor usar como especificação. Responda APENAS o markdown, sem comentário fora dele.',
    kind: 'admin_agent_prd',
    forceProviderId,
  });
  if (!prdRes.ok || !prdRes.text) {
    return { success: false, reply: `❌ Não consegui gerar o PRD: ${prdRes.error || 'erro desconhecido'}` };
  }

  const prdMarkdown = prdRes.text.trim();
  const fileName = `PRD-${card.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
  const dataUrl = `data:text/markdown;base64,${Buffer.from(prdMarkdown, 'utf-8').toString('base64')}`;

  const uploaded = await uploadCardAttachmentAction({ card_id: card.id, base64: dataUrl, fileName });

  return {
    success: true,
    reply: prdMarkdown,
    actionsSummary: [
      uploaded.success ? `📎 PRD anexado ao card "${card.title}".` : `⚠️ Não consegui anexar o PRD ao card: ${uploaded.error}`,
    ],
    generatedFiles: [
      { id: `prd_${Date.now()}`, base64: dataUrl, fileName, mimeType: 'text/markdown', size: prdMarkdown.length, kind: 'md' as const },
    ],
  };
}

export async function runAdminAgentChatAction(
  message: string,
  history: ChatMessage[] = [],
  forceProviderId?: string,
  files: PendingFile[] = []
): Promise<AgentChatResult> {
  try {
    await requireProjectAdmin();

    const trimmedMessage = message.trim();

    // "/agent <instrução>" no chat geral — precisa nomear o card no texto,
    // já que (ao contrário do comentário dentro de um card já aberto) não
    // há cardId implícito aqui.
    if (/^\/agent\s+/i.test(trimmedMessage)) {
      return await runGlobalAgentCommand(trimmedMessage.replace(/^\/agent\s+/i, ''), forceProviderId);
    }

    // "*prd NomeDoCard" — funções administrativas (biblioteca "*")
    const adminMatch = trimmedMessage.match(/^\*(\w+)\s*([\s\S]*)$/);
    if (adminMatch && adminMatch[1].toLowerCase() === 'prd') {
      return await runPrdCommand(adminMatch[2].trim(), forceProviderId);
    }

    const historyText = history
      .slice(-8)
      .map((h) => `${h.role === 'user' ? 'Usuário' : 'Assistente'}: ${h.content}`)
      .join('\n');

    // "Harness" / regras de negócio configuráveis em Gestão de Projeto →
    // Harness & Regras de Negócio — texto livre que o admin mantém, sempre
    // incluído no contexto do agente (convenções do projeto, o que é
    // considerado urgente, quem é responsável por quê, etc.).
    const harnessRes = await getAdminSettingAction(HARNESS_SETTINGS_KEY).catch(() => null);
    const harnessText: string = harnessRes?.value?.text || '';
    const harnessDocs: Array<{ fileName: string; content: string }> = harnessRes?.value?.docs || [];
    // Cap pra não estourar o prompt se acumularem muitos/grandes documentos.
    const harnessDocsText = harnessDocs
      .map((d) => `### ${d.fileName}\n${d.content}`)
      .join('\n\n')
      .slice(0, 12000);

    // Arquivos de texto (CSV) são realmente lidos e entram no prompt — pro
    // resto (imagem, PDF, DOCX, XLSX) ainda não há extração de conteúdo
    // (sem parser instalado); eles só são anexados ao card, e avisamos isso
    // explicitamente pra IA não fingir que analisou o que não pôde ler.
    let filesNote = '';
    if (files.length > 0) {
      const textKinds = new Set(['csv', 'html', 'md', 'sql']);
      const noVisionKinds = files.filter((f) => !textKinds.has(f.kind));
      const textFiles = files.filter((f) => textKinds.has(f.kind));

      if (noVisionKinds.length > 0) {
        const list = noVisionKinds.map((f) => `"${f.fileName}" (${f.kind})`).join(', ');
        filesNote += `\n\n[O usuário anexou ${noVisionKinds.length} arquivo(s) que você ainda NÃO consegue ler o conteúdo (sem visão/parser instalado): ${list}. Se for relevante, mencione na descrição do card que ${noVisionKinds.length > 1 ? 'esses arquivos foram anexados' : 'esse arquivo foi anexado'} para revisão humana — eles serão salvos junto com o card criado, mas não invente o que está neles.]`;
      }
      // Recorte generoso, mas ainda um recorte: nenhum modelo de IA lê um
      // arquivo de centenas de MB inteiro num prompt só — isso é limite de
      // contexto do LLM, não uma trava arbitrária. Pra um dump .sql grande
      // de verdade, o caminho certo é o importador de WordPress já existente
      // (lê a tabela direto do banco, em lotes) — não colar o arquivo aqui.
      const TEXT_EXCERPT_CHARS = 60000;
      for (const f of textFiles) {
        try {
          const full = decodeBase64Text(f.base64);
          const text = full.slice(0, TEXT_EXCERPT_CHARS);
          const truncatedNote = full.length > TEXT_EXCERPT_CHARS
            ? ` [ARQUIVO CORTADO: mostrando só os primeiros ${TEXT_EXCERPT_CHARS.toLocaleString('pt-BR')} de ${full.length.toLocaleString('pt-BR')} caracteres — o resto não foi lido, não invente o que tem além disso.]`
            : '';
          const label = f.kind === 'html' ? 'HTML' : f.kind === 'md' ? 'Markdown' : f.kind === 'sql' ? 'SQL' : 'CSV';
          const sqlWarning = f.kind === 'sql'
            ? ' ATENÇÃO: você consegue LER este SQL, mas NÃO tem como EXECUTÁ-LO no banco — não existe essa ação disponível ainda. Nunca diga que aplicou, criou tabelas ou inseriu dados a partir dele; no máximo explique o que o SQL faz, ou registre como card/contexto se o usuário pedir.'
            : '';
          filesNote += `\n\n[Conteúdo real do arquivo ${label} anexado "${f.fileName}":\n${text}]${truncatedNote}${sqlWarning}`;
        } catch {
          filesNote += `\n\n[Não foi possível ler o conteúdo de "${f.fileName}".]`;
        }
      }
    }

    // Comando rápido "#chave" (biblioteca de ações de negócio) — força a IA
    // a gerar a ação correspondente em vez de deixar a intenção em aberto.
    const hashtagMatch = trimmedMessage.match(/^#(\w+)\s*([\s\S]*)$/);
    const hashtagAction = hashtagMatch
      ? BUSINESS_ACTION_LIBRARY.find((a) => a.key === hashtagMatch[1].toLowerCase())
      : null;
    const hashtagActionType = hashtagAction?.key === 'cadastrarproduto'
      ? 'create_product'
      : hashtagAction?.key === 'cadastrarprodutocatalogo'
        ? 'create_catalog_product'
        : 'import_feirantes';
    const hashtagHint = hashtagAction
      ? `\n\nO usuário usou o comando rápido #${hashtagAction.key}. Gere OBRIGATORIAMENTE a ação "${hashtagActionType}" com os dados extraídos do texto após o comando (campos separados por "|" ou em linguagem livre). Se faltar informação essencial (nome do produto, ou nome do feirante quando aplicável), não gere a ação — só peça o que falta em "reply".`
      : '';

    const prompt = `${harnessText ? `Regras de negócio e contexto do projeto (definidas pelo admin):\n${harnessText}\n\n` : ''}${harnessDocsText ? `Documentos de contexto (.md) anexados:\n${harnessDocsText}\n\n` : ''}${historyText ? `Histórico recente da conversa:\n${historyText}\n\n` : ''}Nova mensagem do usuário: ${message}${filesNote}${hashtagHint}`;

    // Sem forceProviderId, callAI já faz a rotação sozinha: tenta o primeiro
    // provedor ativo com cota disponível e cai pro próximo se a cota diária
    // (free tier) acabar ou a chamada falhar. Com forceProviderId, o admin
    // escolheu travar num provedor específico — não rotaciona nesse caso.
    const res = await callAI({ prompt, system: SYSTEM_PROMPT, kind: 'admin_agent_chat', forceProviderId });
    if (!res.ok || !res.text) {
      return { success: false, reply: `❌ Não consegui falar com a IA: ${res.error || 'erro desconhecido'}` };
    }

    const parsed = extractJSONObject(res.text);
    if (!parsed || typeof parsed.reply !== 'string') {
      return { success: true, reply: res.text.trim(), actionsSummary: [] as string[], providerLabel: res.providerLabel };
    }

    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const actionsSummary: string[] = [];
    let queryReply: string | null = null;

    for (const action of actions) {
      if (action?.type === 'save_harness_doc') {
        if (typeof action.content !== 'string' || !action.content.trim()) continue;
        try {
          const fileName = (typeof action.file_name === 'string' && action.file_name.trim()) || `contexto-${Date.now()}.md`;
          const newDoc = {
            id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            fileName: fileName.endsWith('.md') ? fileName : `${fileName}.md`,
            content: action.content.trim(),
            addedBy: 'agente',
            addedAt: new Date().toISOString(),
          };
          const saveRes = await saveAdminSettingAction(HARNESS_SETTINGS_KEY, {
            text: harnessText,
            docs: [...harnessDocs, newDoc],
          });
          actionsSummary.push(
            saveRes.success
              ? `✅ Contexto salvo como "${newDoc.fileName}" (aba Harness & Regras de Negócio).`
              : `⚠️ Falha ao salvar contexto: ${saveRes.error}`
          );
        } catch (err: any) {
          actionsSummary.push(`⚠️ Erro ao salvar contexto: ${err.message}`);
        }
        continue;
      }

      if (action?.type === 'import_feirantes') {
        const records = Array.isArray(action.records) ? action.records : [];
        if (records.length === 0) { actionsSummary.push('⚠️ Nenhum feirante encontrado no arquivo pra importar.'); continue; }

        // Logo/banner só fazem sentido quando é UM feirante só (o comando
        // rápido #cadastrarfeirante, não uma importação em lote de arquivo) —
        // com imagem(ns) anexada(s), a 1ª vira avatar/logo e a 2ª (se houver)
        // vira banner do Ponto de Venda.
        const imageFiles = records.length === 1 ? files.filter((f) => f.kind === 'image') : [];
        let avatarUrlForSingle: string | undefined;
        let bannerUrlForSingle: string | undefined;
        if (imageFiles[0]) {
          const uploaded = await uploadImageAction({ base64: imageFiles[0].base64, fileName: imageFiles[0].fileName, folder: 'vendor-assets', bucket: 'product-images' });
          if (uploaded.success) avatarUrlForSingle = uploaded.url;
        }
        if (imageFiles[1]) {
          const uploaded = await uploadImageAction({ base64: imageFiles[1].base64, fileName: imageFiles[1].fileName, folder: 'vendor-assets', bucket: 'product-images' });
          if (uploaded.success) bannerUrlForSingle = uploaded.url;
        }

        let created = 0, updated = 0, failed = 0;
        for (const r of records) {
          try {
            const email = typeof r.email === 'string' ? r.email.trim().toLowerCase() : '';
            let fullName = typeof r.full_name === 'string' ? r.full_name.trim() : '';
            if (!email) { failed++; continue; }

            // Whitelist explícita — nunca passa campo financeiro/saque daqui
            // pra frente, mesmo que o arquivo original tivesse essas colunas.
            const businessName = typeof r.business_name === 'string' ? r.business_name.trim() : undefined;
            const phone = typeof r.phone === 'string' ? r.phone.trim() : undefined;
            const cpfCnpj = typeof r.cpf_cnpj === 'string' ? r.cpf_cnpj.trim() : undefined;
            const specialty = typeof r.specialty === 'string' ? r.specialty.trim() : undefined;
            const userType: 'vendor' | 'atacadista' = r.user_type === 'atacadista' ? 'atacadista' : 'vendor';

            const { data: existing } = await supabaseAdmin
              .from('mktplace_feira_partners')
              .select('id, full_name')
              .or(`email.eq.${email}${cpfCnpj ? `,cpf_cnpj.eq.${cpfCnpj}` : ''}`)
              .maybeSingle();

            if (existing?.id) {
              // Edição pontual (ex: só trocar o telefone) não precisa repetir
              // o nome completo — mantém o que já está cadastrado.
              if (!fullName) fullName = existing.full_name || '';
              const res = await updateFeiranteProfileAction(existing.id, {
                full_name: fullName, business_name: businessName, email, phone,
                cpf_cnpj: cpfCnpj, specialty, user_type: userType,
                avatar_url: avatarUrlForSingle, banner_url: bannerUrlForSingle,
              });
              if (res.success) updated++; else failed++;
            } else {
              if (!fullName) { failed++; continue; }
              const res = await createFeiranteAction({
                userType, email, fullName, businessName, phone, cpfCnpj, specialty, fairIds: [],
                avatarUrl: avatarUrlForSingle, bannerUrl: bannerUrlForSingle,
              });
              if (res.success) created++; else failed++;
            }
          } catch {
            failed++;
          }
        }
        const mediaNote = avatarUrlForSingle || bannerUrlForSingle
          ? ` (${avatarUrlForSingle ? 'logo' : ''}${avatarUrlForSingle && bannerUrlForSingle ? ' + ' : ''}${bannerUrlForSingle ? 'banner' : ''} aplicado${avatarUrlForSingle && bannerUrlForSingle ? 's' : ''})`
          : '';
        actionsSummary.push(`✅ Importação de feirantes: ${created} criado(s), ${updated} atualizado(s)${failed > 0 ? `, ${failed} com erro/dado incompleto` : ''}${mediaNote}.`);
        continue;
      }

      if (action?.type === 'query_cards') {
        try {
          const result = await searchCardsAction({
            text: typeof action.text === 'string' ? action.text : undefined,
            priority: typeof action.priority === 'string' ? action.priority : undefined,
            columnName: typeof action.column_name === 'string' ? action.column_name : undefined,
          });

          if (!result.success) {
            queryReply = `❌ Não consegui consultar os cards: ${result.error}`;
            continue;
          }
          if (!result.data.length) {
            queryReply = 'Não encontrei nenhum card com esse critério no quadro.';
            continue;
          }

          const dataBlock = result.data
            .map((c: any) =>
              `- "${c.title}" | board: ${c.board_name} | coluna: ${c.column_name} | prioridade: ${c.priority || 'normal'}` +
              ` | checklist: ${c.checklist_done}/${c.checklist_total}` +
              ` | subtarefas: ${c.subtask_done}/${c.subtask_total}` +
              (c.description ? ` | descrição: ${String(c.description).slice(0, 300)}` : '')
            )
            .join('\n');

          const synthesis = await callAI({
            prompt: `Pergunta original do usuário: ${message}\n\nCards encontrados:\n${dataBlock}`,
            system: ANSWER_FROM_DATA_SYSTEM_PROMPT,
            kind: 'admin_agent_chat_query',
            forceProviderId,
          });

          queryReply = synthesis.ok && synthesis.text
            ? synthesis.text.trim()
            : `Encontrei ${result.data.length} card(s), mas não consegui resumir com a IA. Dados brutos:\n${dataBlock}`;
        } catch (err: any) {
          queryReply = `❌ Erro ao consultar cards: ${err.message}`;
        }
        continue;
      }

      if (action?.type === 'create_catalog_product') {
        try {
          const title = typeof action.title === 'string' ? action.title.trim() : '';
          if (!title) {
            actionsSummary.push('⚠️ Faltou o nome do produto pra cadastrar no catálogo.');
            continue;
          }

          let imageUrl: string | null = null;
          const imageFile = files.find((f) => f.kind === 'image');
          if (imageFile) {
            const uploaded = await uploadImageAction({
              base64: imageFile.base64,
              fileName: imageFile.fileName,
              folder: 'catalog',
              bucket: 'catalog-images',
            });
            if (uploaded.success) imageUrl = uploaded.url ?? null;
          }

          const rawPrice = action.price;
          const price = typeof rawPrice === 'number'
            ? rawPrice
            : typeof rawPrice === 'string' && rawPrice.trim()
              ? parseFloat(rawPrice.replace(',', '.'))
              : null;
          const unit = typeof action.unit === 'string' && action.unit.trim() ? action.unit.trim() : 'kg';

          const payload = {
            producer_id: null, // catálogo master — ainda sem feirante vinculado
            title,
            description: typeof action.description === 'string' ? action.description.trim() : null,
            category_id: null,
            price,
            unit,
            image_url: imageUrl,
          };

          const result = await saveAdminCatalogProductAction(payload);
          actionsSummary.push(
            result.success
              ? `✅ Produto "${title}" cadastrado no catálogo master${imageUrl ? ' (com imagem)' : ''} — ainda sem feirante vinculado.`
              : `⚠️ Falha ao cadastrar produto no catálogo: ${result.error}`
          );
        } catch (err: any) {
          actionsSummary.push(`⚠️ Erro ao cadastrar produto no catálogo: ${err.message}`);
        }
        continue;
      }

      if (action?.type === 'create_product') {
        try {
          const vendorQuery = typeof action.vendor_query === 'string' ? action.vendor_query.trim() : '';
          const title = typeof action.title === 'string' ? action.title.trim() : '';
          if (!vendorQuery || !title) {
            actionsSummary.push('⚠️ Faltou o nome do feirante ou do produto pra cadastrar.');
            continue;
          }

          const { data: vendor } = await supabaseAdmin
            .from('mktplace_feira_partners')
            .select('id, full_name, business_name')
            .or(`business_name.ilike.%${vendorQuery}%,full_name.ilike.%${vendorQuery}%,email.ilike.%${vendorQuery}%`)
            .limit(1)
            .maybeSingle();

          if (!vendor?.id) {
            actionsSummary.push(`⚠️ Não encontrei nenhum feirante correspondente a "${vendorQuery}".`);
            continue;
          }

          let imageUrl: string | null = null;
          const imageFile = files.find((f) => f.kind === 'image');
          if (imageFile) {
            const uploaded = await uploadImageAction({
              base64: imageFile.base64,
              fileName: imageFile.fileName,
              folder: `products/${vendor.id}`,
              bucket: 'product-images',
            });
            if (uploaded.success) imageUrl = uploaded.url ?? null;
          }

          const rawPrice = action.price;
          const price = typeof rawPrice === 'number'
            ? rawPrice
            : typeof rawPrice === 'string' && rawPrice.trim()
              ? parseFloat(rawPrice.replace(',', '.'))
              : null;
          const unit = typeof action.unit === 'string' && action.unit.trim() ? action.unit.trim() : 'kg';

          const base = {
            title,
            description: typeof action.description === 'string' ? action.description.trim() : null,
            category_id: null,
            is_active: true,
            image_url: imageUrl,
            promotion_price: price,
            price,
            unit,
            stock: null,
          };

          const result = await saveProductAction({ base, isVariable: false, variations: [], editId: null, producerId: vendor.id });
          actionsSummary.push(
            result.success
              ? `✅ Produto "${title}" cadastrado para ${vendor.business_name || vendor.full_name}${imageUrl ? ' (com imagem)' : ''}.`
              : `⚠️ Falha ao cadastrar produto: ${result.error}`
          );
        } catch (err: any) {
          actionsSummary.push(`⚠️ Erro ao cadastrar produto: ${err.message}`);
        }
        continue;
      }

      if (action?.type !== 'create_project_card') continue;
      if (!action.title || typeof action.title !== 'string') continue;

      try {
        const { boardId, columnId, columnName } = await resolveBoardAndColumn(action.column_name);
        const created = await createCardAction({
          board_id: boardId,
          column_id: columnId,
          title: action.title.trim(),
          card_type: 'tarefa',
        });
        if (!created.success || !created.data) {
          actionsSummary.push(`⚠️ Falha ao criar o card "${action.title}".`);
          continue;
        }
        const cardId = created.data.id;

        const priority = ['baixa', 'normal', 'alta', 'urgente'].includes(action.priority) ? action.priority : 'normal';
        await updateCardAction({ id: cardId, description: typeof action.description === 'string' ? action.description : undefined, priority });

        if (Array.isArray(action.checklist)) {
          for (const item of action.checklist) {
            if (typeof item === 'string' && item.trim()) await addChecklistItemAction(cardId, item.trim());
          }
        }
        if (Array.isArray(action.subtasks)) {
          for (const t of action.subtasks) {
            if (typeof t === 'string' && t.trim()) await createSubtaskAction(cardId, t.trim());
          }
        }

        if (files.length > 0) {
          let attached = 0;
          for (const f of files) {
            const uploaded = await uploadCardAttachmentAction({ card_id: cardId, base64: f.base64, fileName: f.fileName });
            if (uploaded.success) attached += 1;
            else actionsSummary.push(`⚠️ Falha ao anexar "${f.fileName}": ${uploaded.error}`);
          }
          if (attached > 0) actionsSummary.push(`📎 ${attached} arquivo(s) anexado(s) ao card.`);
        }

        actionsSummary.push(`✅ Card "${action.title}" criado em "${columnName}" (prioridade: ${priority}).`);
      } catch (err: any) {
        actionsSummary.push(`⚠️ Erro ao criar o card "${action.title}": ${err.message}`);
      }
    }

    const finalReply = queryReply ?? (parsed.reply?.trim() || 'Ok.');
    return { success: true, reply: finalReply, actionsSummary, providerLabel: res.providerLabel };
  } catch (error: any) {
    return { success: false, reply: `❌ Erro: ${error.message}` };
  }
}
