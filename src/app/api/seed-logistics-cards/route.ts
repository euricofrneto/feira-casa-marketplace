import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

const t = getTableName;

const CARDS_DATA = [
  {
    title: '🚚 Painel do Parceiro/Motoboy',
    card_type: 'epico' as const,
    priority: 'alta',
    description: `Permitir que parceiros (motoboys, transportadoras locais) se cadastrem em cidades menores e acessem um painel próprio integrado ao sistema de logística do Feira.Casa.

**Situação atual:**
- Couriers existem como registros no banco (\`mktplace_feira_couriers\`) mas não têm auth/login
- Sem campo de cidade/estado/zona para geo-filtrar por cidade
- Nenhuma rota /entregador ou /parceiro existe no app

**Resultado esperado:**
- Motoboy em Quirinópolis se cadastra, faz login e vê seus pedidos do dia
- Aceita entrega, atualiza status para "saiu / entregue"
- Admin vê entregadores ativos por cidade no Monitoramento`,
    subtasks: [
      {
        title: 'Migration: adicionar cidade, estado, delivery_zone_id e user_id em mktplace_feira_couriers',
        description: `Migração necessária:\n\`\`\`sql\nALTER TABLE mktplace_feira_couriers\n  ADD COLUMN IF NOT EXISTS cidade text,\n  ADD COLUMN IF NOT EXISTS estado text,\n  ADD COLUMN IF NOT EXISTS delivery_zone_id uuid REFERENCES mktplace_feira_delivery_zones(id),\n  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id);\nCREATE INDEX ON mktplace_feira_couriers(user_id);\nCREATE INDEX ON mktplace_feira_couriers(cidade, estado);\n\`\`\`\nTambém adicionar campo de UI na tela /admin/logistica/delivery para filtrar por cidade.`,
        priority: 'alta',
      },
      {
        title: "Migration: adicionar 'courier' ao enum user_role em mktplace_feira_profiles",
        description: `O enum user_role atual é: customer, vendor, chef, b2b, admin.\nPrecisa incluir 'courier' para que a auth/sessão identifique o perfil do entregador.\n\n\`\`\`sql\nALTER TYPE user_role ADD VALUE IF NOT EXISTS 'courier';\n\`\`\`\n\nOu se for text: apenas atualizar a constraint CHECK na tabela profiles.`,
        priority: 'alta',
      },
      {
        title: 'Criar fluxo de cadastro/login do entregador (auth)',
        description: `MVP recomendado: admin cadastra no painel /admin/logistica/delivery, preenche o e-mail e clica em "Enviar Convite". O sistema chama \`supabaseAdmin.auth.admin.inviteUserByEmail()\` e define user_metadata.user_role = 'courier'. Ao aceitar o convite, o entregador cria sua senha e já cai no /entregador.`,
        priority: 'alta',
      },
      {
        title: 'Criar painel /entregador — tela do motoboy (mobile-first)',
        description: `Nova rota protegida por user_role === 'courier'.\n\nTelas necessárias (MVP):\n- /entregador → Home: pedidos atribuídos do dia\n- /entregador/pedido/[id] → Detalhes + botões "Saiu para entrega" / "Entregue"\n- /entregador/historico → Entregas concluídas + ganhos\n\nLayout mobile-first (entregador usa celular).`,
        priority: 'alta',
      },
    ],
    checklist: [
      'Migration couriers (cidade, estado, zone_id, user_id)',
      "Migration user_role enum (adicionar 'courier')",
      'Fluxo de convite de entregador no admin',
      'Rota /entregador com auth guard (user_role courier)',
      'Tela de pedidos do dia (/entregador)',
      'Tela de detalhes do pedido com botões de status',
      'Histórico e ganhos do entregador',
      'Filtro por cidade no /admin/logistica/delivery',
    ],
  },
  {
    title: '🔄 Webhook de Entrada da Logística (fechar o loop)',
    card_type: 'epico' as const,
    priority: 'alta',
    description: `Atualmente o sistema envia pedidos para plataformas externas (PicknGo, Loggi, Uber Direct) mas não recebe confirmação de volta. O status do pedido nunca passa de "em_andamento" para "saiu_para_entrega" ou "entregue" automaticamente.

**Situação atual:**
- \`dispatchOrderToLogistics()\` envia o pedido via HTTP (funciona ✅)
- Sem rota de webhook de entrada em /api/webhooks/logistics/
- \`order.tracking_url\` armazena o ID externo mas não é usado para sync

**Resultado esperado:**
- PicknGo confirma pickup → status do pedido vira "saiu_para_entrega"
- PicknGo confirma entrega → status vira "entregue"
- Comprador e feirante veem o status atualizado em tempo real`,
    subtasks: [
      {
        title: 'Criar rota /api/webhooks/logistics/[platform]/route.ts',
        description: `Rota dinâmica que recebe eventos de cada plataforma:\n\`\`\`ts\nexport async function POST(req, { params }) {\n  const { platform } = params;\n  // 1. Validar assinatura/secret\n  // 2. Mapear evento → status interno\n  // 3. Buscar pedido pelo tracking_url\n  // 4. updateLogisticsOrderStatusAction(orderId, novoStatus)\n}\n\`\`\`\nMapear: PicknGo PICKED_UP → saiu_para_entrega; DELIVERED → entregue`,
        priority: 'alta',
      },
      {
        title: 'Exibir URL de webhook de entrada no Hub de Integrações',
        description: `Adicionar campo "URL de Webhook de Entrada" na tela /admin/logistica/integracoes para cada plataforma, mostrando: \`https://feira.casa/api/webhooks/logistics/{platform}\` + botão "Copiar".\n\nO secret de verificação salvo em mktplace_credentials com chave \`logistics_webhook_secret_{platform}\`.`,
        priority: 'normal',
      },
    ],
    checklist: [
      'Criar /api/webhooks/logistics/[platform]/route.ts',
      'Mapear eventos PicknGo → status interno',
      'Validação de assinatura/secret por plataforma',
      'Exibir URL de webhook de entrada no Hub de Integrações',
      'Salvar secret em mktplace_credentials',
      'Teste end-to-end: pedido → dispatch → webhook → status atualizado',
    ],
  },
  {
    title: '🗃️ Ativar tabelas dormentes de rota/driver/payout',
    card_type: 'epico' as const,
    priority: 'normal',
    description: `Cinco tabelas foram criadas no schema de logística mas nenhum código as utiliza:
- \`mktplace_feira_logistics_drivers\` — motoristas com vínculo de veículo
- \`mktplace_feira_logistics_vehicles\` — frota por zona
- \`mktplace_feira_logistics_routes\` — rotas do dia (driver + vehicle + date)
- \`mktplace_feira_logistics_route_stops\` — paradas da rota (order_id FK)
- \`mktplace_feira_logistics_payouts\` — pagamentos aos entregadores

Ativar após o painel do motoboy (Épico 1) estar funcional.

**Nota:** o FK \`route_stops.order_id\` aponta para \`mktplace_feira_orders\` (tabela antiga) — precisa ser atualizado para \`mktplace_feira_user_orders\`.`,
    subtasks: [
      {
        title: 'Corrigir FK route_stops.order_id → mktplace_feira_user_orders',
        description: `O FK atual aponta para mktplace_feira_orders (tabela legada). Migration:\n\`\`\`sql\nALTER TABLE mktplace_feira_logistics_route_stops\n  DROP CONSTRAINT IF EXISTS logistics_route_stops_order_id_fkey,\n  ADD CONSTRAINT logistics_route_stops_order_id_fkey\n    FOREIGN KEY (order_id) REFERENCES mktplace_feira_user_orders(id);\n\`\`\``,
        priority: 'normal',
      },
      {
        title: 'Implementar geração de rota diária (route + route_stops)',
        description: `Agrupar pedidos por zona de entrega e criar:\n1. Uma logistics_route por zona/driver ativo\n2. logistics_route_stops para cada pedido com sequência otimizada (nearest neighbor)\n\nExibir no /admin/logistica/rotas como "Rota do Dia" com mapa Leaflet das paradas.`,
        priority: 'normal',
      },
      {
        title: 'Implementar payouts — cálculo e registro de ganhos dos entregadores',
        description: `Cálculo semanal: soma de entregas concluídas × valor por entrega (campo a adicionar em delivery_zones).\n\nTelas necessárias:\n- /entregador/ganhos → histórico do entregador\n- /admin/logistica/delivery → aba "Pagamentos" para aprovar/marcar como pago`,
        priority: 'baixa',
      },
    ],
    checklist: [
      'Decidir relação couriers × logistics_drivers',
      'Corrigir FK route_stops.order_id → user_orders',
      'Implementar agrupamento de pedidos por zona → route + stops',
      'Exibir Rota do Dia no /admin/logistica/rotas com mapa',
      'Implementar cálculo de payout semanal',
      'Tela de ganhos no painel /entregador',
      'Tela de aprovação de payout no admin',
    ],
  },
  {
    title: '🏙️ Filtro por cidade no cadastro de entregadores',
    card_type: 'tarefa' as const,
    priority: 'alta',
    description: `A tela /admin/logistica/delivery lista todos os couriers sem filtro de cidade. Para cidades menores como Quirinópolis, o admin local precisa ver apenas os entregadores da sua região.

**Mudanças em src/actions/admin_operations.ts:**
- \`fetchCouriersAction\`: aceitar parâmetro \`cidade?\` para filtrar
- \`saveCourierAction\`: salvar campos cidade/estado

**UI em /admin/logistica/delivery:**
- Dropdown de cidade/estado no topo da lista
- Contador "X ativos em {cidade}" no Monitoramento Global`,
    checklist: [
      'Adicionar cidade/estado no formulário de cadastro de courier',
      'Adicionar filtro de cidade na lista de entregadores',
      'Atualizar fetchCouriersAction para aceitar filtro cidade/estado',
      'Adicionar contador de couriers por cidade no Monitoramento',
    ],
  },
];

export async function GET() {
  try {
    // Buscar primeiro board
    const { data: boards, error: boardsErr } = await supabaseAdmin
      .from(t('project_boards'))
      .select('id, name')
      .order('created_at')
      .limit(5);

    if (boardsErr || !boards || boards.length === 0) {
      return NextResponse.json({ error: 'Nenhum board encontrado. Acesse /admin/gestao-projeto primeiro.' }, { status: 404 });
    }

    const board = boards[0];

    // Buscar colunas
    const { data: columns } = await supabaseAdmin
      .from(t('project_columns'))
      .select('id, name, position')
      .eq('board_id', board.id)
      .order('position');

    if (!columns || columns.length === 0) {
      return NextResponse.json({ error: 'Board sem colunas.' }, { status: 404 });
    }

    const aFazerCol = columns.find(c => c.name.toLowerCase().includes('fazer') || c.name.toLowerCase().includes('todo') || c.name.toLowerCase().includes('backlog')) || columns[0];

    // Posição máxima atual
    const { data: existingCards } = await supabaseAdmin
      .from(t('project_cards'))
      .select('position')
      .eq('column_id', aFazerCol.id)
      .order('position', { ascending: false })
      .limit(1);

    let position = existingCards && existingCards.length > 0 ? (existingCards[0].position + 1) : 0;

    const created: string[] = [];

    for (const cardData of CARDS_DATA) {
      const { data: card, error: cardErr } = await supabaseAdmin
        .from(t('project_cards'))
        .insert({
          board_id: board.id,
          column_id: aFazerCol.id,
          title: cardData.title,
          description: cardData.description,
          card_type: cardData.card_type,
          priority: cardData.priority,
          position: position++,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (cardErr || !card) { created.push(`ERRO: ${cardData.title} — ${cardErr?.message}`); continue; }

      // Checklist
      if (cardData.checklist) {
        await supabaseAdmin.from(t('project_checklist_items')).insert(
          cardData.checklist.map((text, i) => ({ card_id: card.id, text, done: false, position: i, created_at: new Date().toISOString() }))
        );
      }

      // Subtasks
      if (cardData.subtasks) {
        await supabaseAdmin.from(t('project_cards')).insert(
          cardData.subtasks.map((sub, i) => ({
            board_id: board.id,
            column_id: aFazerCol.id,
            parent_card_id: card.id,
            title: sub.title,
            description: sub.description,
            card_type: 'subtarefa',
            priority: sub.priority,
            position: i,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }))
        );
      }

      created.push(`✅ ${cardData.title}`);
    }

    return NextResponse.json({
      message: 'Cards de logística criados com sucesso!',
      board: board.name,
      coluna: aFazerCol.name,
      cards: created,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
