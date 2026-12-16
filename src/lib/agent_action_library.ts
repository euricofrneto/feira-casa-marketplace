// Registros de "biblioteca de ações" do chat do Assistente do Painel — sem
// 'use server', pra poder ser importado tanto no client (menus de sugestão
// ao digitar #, / ou *) quanto no server (montagem do prompt da IA).

export type AgentLibraryAction = {
  key: string;
  label: string;
  description: string;
  example: string;
};

// Gatilho "#" — ações de negócio (feirante/produto/serviço)
export const BUSINESS_ACTION_LIBRARY: AgentLibraryAction[] = [
  {
    key: 'cadastrarproduto',
    label: 'Cadastrar Produto',
    description: 'Cria um produto para um feirante existente. Anexe uma imagem se quiser.',
    example: '#cadastrarproduto Barraca do Neto | Alface | 5,90 | kg',
  },
  {
    key: 'cadastrarfeirante',
    label: 'Cadastrar Feirante',
    description: 'Cria ou atualiza um feirante (mesmo fluxo do formulário de cadastro).',
    example: '#cadastrarfeirante email@exemplo.com | Nome Completo | Nome da Banca',
  },
  {
    key: 'cadastrarprodutocatalogo',
    label: 'Cadastrar Produto no Catálogo',
    description: 'Cria um produto no catálogo master (sem feirante vinculado ainda) — depois pode ser vinculado a um feirante pelo cadastro de produto normal.',
    example: '#cadastrarprodutocatalogo Alface | 5,90 | kg',
  },
];

// Gatilho "/" — mesmas sugestões já usadas no comentário de card (/agent),
// exigindo o nome do card no próprio texto (fora do card não há contexto
// implícito de qual card o comando deve afetar).
export const CARD_COMMAND_LIBRARY: AgentLibraryAction[] = [
  {
    key: 'mude a prioridade para alta',
    label: 'Mudar prioridade',
    description: 'Aplica num card existente.',
    example: '/agent mude a prioridade do card "NomeDoCard" para alta',
  },
  {
    key: 'gere um checklist de testes para isso',
    label: 'Gerar checklist',
    description: 'Aplica num card existente.',
    example: '/agent gere um checklist de testes para o card "NomeDoCard"',
  },
  {
    key: 'crie 3 subtarefas para dividir esse trabalho',
    label: 'Criar subtarefas',
    description: 'Aplica num card existente.',
    example: '/agent crie 3 subtarefas pro card "NomeDoCard"',
  },
  {
    key: 'mova este card para Concluído',
    label: 'Mover de coluna',
    description: 'Aplica num card existente.',
    example: '/agent mova o card "NomeDoCard" para Concluído',
  },
  {
    key: 'resuma o que ainda falta e comente aqui',
    label: 'Resumir pendências',
    description: 'Aplica num card existente.',
    example: '/agent resuma o que falta no card "NomeDoCard"',
  },
];

// Gatilho "*" — funções administrativas (não feirante/produto/serviço)
export const ADMIN_ACTION_LIBRARY: AgentLibraryAction[] = [
  {
    key: 'prd',
    label: 'Gerar PRD do card',
    description: 'Cria um PRD em markdown a partir do conteúdo de um card, pra usar na IDE.',
    example: '*prd NomeDoCard',
  },
];
