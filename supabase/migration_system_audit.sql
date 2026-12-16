-- Painel "Auditoria do Sistema" (/admin/configuracoes/auditoria).
-- Guarda, item a item, o que foi verificado no painel admin: o que já
-- funciona de verdade (bate no banco), o que estava quebrado e foi
-- corrigido, e o que ainda falta ligar — com o prompt pronto pra colar
-- numa IA e o SQL necessário, quando aplicável.
--
-- Este é um registro CURADO manualmente (não é gerado automaticamente a
-- cada acesso) — ele é atualizado sempre que uma nova rodada de auditoria
-- ou correção for feita.

CREATE TABLE IF NOT EXISTS public.mktplace_feira_system_audit (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  area        TEXT NOT NULL,                 -- ex: 'Logística', 'CRM', 'Financeiro'
  item        TEXT NOT NULL,                 -- ex: 'Contas a Pagar/Receber'
  file_path   TEXT,                          -- arquivo principal envolvido
  status      TEXT NOT NULL DEFAULT 'broken',-- 'ok' | 'broken' | 'missing'
  summary     TEXT NOT NULL,                 -- o que foi achado / o que falta
  fix_prompt  TEXT,                          -- prompt pronto pra colar numa IA
  fix_sql     TEXT,                          -- SQL necessário, se houver
  checked_at  DATE NOT NULL DEFAULT CURRENT_DATE,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mktplace_feira_system_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin gerencia auditoria" ON public.mktplace_feira_system_audit;
CREATE POLICY "Admin gerencia auditoria" ON public.mktplace_feira_system_audit FOR ALL USING (true) WITH CHECK (true);

-- Limpa uma eventual semeadura anterior antes de re-inserir (idempotente).
DELETE FROM public.mktplace_feira_system_audit WHERE checked_at = '2026-08-24';

INSERT INTO public.mktplace_feira_system_audit (area, item, file_path, status, summary, fix_prompt, fix_sql, resolved_at) VALUES

-- ═══════════════════ CORRIGIDO HOJE (status = ok) ═══════════════════

('Logística', 'Zona de Entrega — Dados da Cidade', 'src/components/NovaZonaModal.tsx', 'ok',
 'Faltavam os campos de Cidade/UF/CEP na aba "Dados da Cidade", tornando impossível criar uma zona nova pela UI. Corrigido: campos restaurados com autofill ViaCEP.', NULL, NULL, NOW()),

('Logística', 'Tabela de Preços por KM incompleta', 'src/components/NovaZonaModal.tsx', 'ok',
 'A tabela de faixas de km só tinha min/max/valor. Corrigido: agora tem as 10 colunas do padrão WooCommerce (Condition, Min, Max, Base Cost, Cost Per Distance/Minute, Unit, Multiply by Qty, Handling Fee, Break, Abort).', NULL, NULL, NOW()),

('Logística', 'Taxa dinâmica de fim de semana sem UI', 'src/components/NovaZonaModal.tsx', 'ok',
 'Colunas rain_tax/weekend_tax existiam no banco mas não tinham controle na tela. Corrigido: toggle + input em % com 100px de largura.', NULL, NULL, NOW()),

('Logística', 'Janela de Entrega duplicava horário da Feira', 'src/app/admin/logistica/rotas/page.tsx', 'ok',
 'Corte de pedido/dia de entrega era configurado separado do horário de funcionamento da feira. Corrigido: agora vive dentro do cadastro da própria Feira, usando o horário que ela já tem — só pede corte, método e intervalo.', NULL, NULL, NOW()),

('Logística', 'Modais administrativos travados abaixo de 80% de largura', 'src/components/NovaZonaModal.tsx', 'ok',
 'max-w-6xl/max-w-4xl travavam a largura mesmo com sm:w-[80vw] configurado. Corrigido: caps elevados pra ~1600px nos modais próprios da Zona/Cidade.', NULL, NULL, NOW()),

('Site Público', 'Busca por raio incluía feiras a centenas de km (CEASA-SIA SUL)', 'src/app/feiras/page.tsx', 'ok',
 'Feira sem lat/lng cadastrada era incluída por padrão numa busca de 15km. Corrigido: distância desconhecida agora exclui a feira, em vez de incluir.', NULL, NULL, NOW()),

('Site Público', 'Feira sem coordenada desaparecia da própria cidade do usuário', 'src/app/page.tsx, src/app/feiras/page.tsx', 'ok',
 'Efeito colateral do fix anterior: feira da mesma cidade do usuário, mas sem lat/lng, também ficava de fora. Corrigido: fallback por nome da cidade quando não há coordenada.', NULL, NULL, NOW()),

('Gestão de Feirantes', 'Aprovar feirante não refletia (enum user_role)', 'trigger fn_sync_partner_to_producer', 'ok',
 'Trigger no banco só traduzia user_type=''partner'' pro enum user_role; feirantes com user_type=''vendor'' quebravam o UPDATE de status inteiro. Corrigido via SQL (vendor/lojista agora mapeiam pra feirante).', NULL,
 'Ver supabase/migration_fix_partner_role_sync.sql (já executado).', NOW()),

('Gestão de Feirantes', 'changeFeiranteStatusAction não checava erro real', 'src/actions/feirante.ts', 'ok',
 'Os dois UPDATE (partners/producers) não checavam {error} — falha no banco era reportada como sucesso. Corrigido: agora checa erro e confirma linha afetada.', NULL, NULL, NOW()),

('Gestão de Feirantes', 'Ponto de Venda não acompanhava aprovação do feirante', 'src/actions/pos.ts, src/actions/feirante.ts', 'ok',
 'PDV nascia sempre "active" independente do feirante estar aprovado. Corrigido: savePosAction busca status real do parceiro; aprovar/reprovar feirante agora cascade no status de todos os PDVs dele.', NULL, NULL, NOW()),

('Arquitetura', 'Saves de Zona/Config Logística rodavam no navegador com anon-key', 'src/actions/logistics_zone.ts', 'ok',
 'NovaZonaModal e rotas/page.tsx chamavam funções de database.ts (sem ''use server'') direto de componente client — a service-role key nunca chega no browser, então o "admin client" caía pra anon-key sem sessão. Corrigido: nova camada de Server Actions garante execução real no servidor.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Logs de Auditoria vazios e decorativos', 'src/app/admin/usuarios/logs/page.tsx', 'ok',
 'Tela lia uma tabela real mas nada gravava nela; Exportar CSV e filtro de Módulos não tinham ação. Corrigido: logAuditAction ligado a aprovação de feirante, status de usuário, exclusão de membro e reset de senha; CSV e filtro de módulo funcionando.', NULL, NULL, NOW()),

('Gestão de Assinaturas', 'Modelos de Implantação salvavam direto do navegador sem checar erro', 'src/app/admin/gestao/feirantes/assinaturas/page.tsx', 'ok',
 'fetch/save/delete chamavam supabase direto do client sem checar {error}. Corrigido: agora usa as Server Actions reais de admin_operations.ts.', NULL, NULL, NOW()),

('Portal Feirante', 'Cupons (Divulgar Produtos) ignoravam erro da action', 'src/app/portal/feirante/divulgar/produtos/page.tsx', 'ok',
 'toggle/delete de cupom não verificavam {success,error} antes de atualizar a tela. Corrigido.', NULL, NULL, NOW()),

('Portal Admin', 'Links "Planos & Assinaturas" e "Marketing & Banners" apontavam pra telas fantasmas', 'src/components/PortalSidebar.tsx', 'ok',
 '/portal/admin/planos e /portal/admin/marketing são 100% mock (não salvam nada). Corrigido: menu agora aponta pras telas reais (/admin/financeiro/planos, /admin/marketing/banners).', NULL, NULL, NOW()),

('Financeiro', 'Contas a Pagar/Receber — save sem checar erro + bug de destructuring', 'src/app/admin/financeiro/contas/page.tsx', 'ok',
 'handleSaveConta desestruturava {id} de um retorno que na verdade é {success,data}; nenhum erro era checado. Corrigido.', NULL, NULL, NOW()),

('B2B & Atacado', 'Aprovação/reprovação de crédito sem checar erro', 'src/app/admin/b2b/credito/page.tsx', 'ok',
 'Comentário no código dizia "ignore — colunas podem não existir"; UI sempre mostrava sucesso mesmo sem salvar. Corrigido: erro real é checado e mostrado.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Alterar status de usuário não checava erro', 'src/app/admin/usuarios/page.tsx', 'ok', 'handleStatusChange não verificava {success,error} da action. Corrigido.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Perfis de Acesso — salvar/criar/excluir perfil sem checar erro', 'src/app/admin/usuarios/perfis/page.tsx', 'ok', 'handleSave, handleCreateRole e handleDeleteRole não verificavam o retorno da action. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Kanban de Leads — mover/editar/criar lead sem checar erro', 'src/app/admin/crm/page.tsx', 'ok', 'handleDrop, updateLead e addLead não verificavam erro do Supabase antes de admitir sucesso. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Franqueados Full — criar lead/avançar etapa sem checar erro', 'src/app/admin/crm/franqueados/page.tsx', 'ok', 'handleCreate e handleAdvance ignoravam o {success,error} das actions reais. Corrigido.', NULL, NULL, NOW()),

('CRM', 'Delivery Partners — aprovar/reprovar descartava resultado', 'src/app/admin/crm/delivery/page.tsx', 'ok', 'updateStatus chamava withAuthRetry mas jogava fora o resultado. Corrigido.', NULL, NULL, NOW()),

('Logística', 'Hub de Integrações — setTimeout falso simulava sucesso', 'src/app/admin/logistica/integracoes/page.tsx', 'ok', 'handleSave usava setTimeout(1500ms) de teatro e persistRegionalMapping/upsert de credenciais não checavam erro. Corrigido (falta ainda: ver item pendente sobre campos não persistidos).', NULL, NULL, NOW()),

('Logística', 'Acompanhamento de Pedidos — erro engolido sem feedback', 'src/app/admin/logistica/pedidos/page.tsx', 'ok', 'Falha ao avançar status do pedido não avisava o admin. Corrigido: agora mostra alerta com o erro real.', NULL, NULL, NOW()),

('Usuários & Perfis', 'Gestão de Permissões — desvincular vendedor sem checar erro', 'src/app/admin/usuarios/permissoes/page.tsx', 'ok', 'unlinkVendorRole não verificava o retorno da action antes de remover da lista. Corrigido.', NULL, NULL, NOW()),

('Gestão de Franqueados', 'Configurações de Franquia 100% mock', 'src/app/admin/gestao/franqueados/configuracoes/page.tsx', 'ok',
 'Nenhum campo salvava — botão "Salvar Configurações" e "Resetar" não tinham onClick. Corrigido: agora usa admin_settings (chave franqueados_config) com histórico real via audit_logs.', NULL, NULL, NOW()),

('Marketing', 'Campanhas & Popups salva só no localStorage do navegador', 'src/app/admin/marketing/comunicacao/components/TabCampanhas.tsx', 'ok',
 'Criar/editar/pausar/excluir campanha gravava em localStorage (fc_campanhas_v1) — não aparecia pra outro admin, sumia ao limpar o navegador. Corrigido: tabela real mktplace_feira_campaigns + src/actions/campaigns.ts + tela religada.',
 NULL, 'Ver supabase/migration_campaigns_and_disparos.sql (já executado).', NOW()),

('CRM', '"Agendar Disparo" não salvava nada', 'src/app/admin/crm/page.tsx', 'ok',
 'NovoDisparoModal só fechava o modal ao clicar "Agendar Disparo" — canal, segmento, mensagem e agendamento digitados eram descartados; lista era MOCK_DISPAROS fixo. Corrigido: tabela real mktplace_feira_crm_disparos + src/actions/crm_disparos.ts + tela religada (criar e excluir disparo).',
 NULL, 'Ver supabase/migration_campaigns_and_disparos.sql (já executado).', NOW()),

('Logística', 'Hub de Integrações perdia webhookUrl/apiUrl/N8N/plataformas ativas', 'src/app/admin/logistica/integracoes/page.tsx', 'ok',
 'Os campos "Webhook URL", "API URL", a configuração do N8N e o toggle de plataformas habilitadas eram digitados/alterados na tela mas nunca persistidos — voltavam ao padrão a cada reload. Corrigido: tudo agora salva via admin_settings (chaves logistics_enabled_platforms, logistics_n8n_config) e junto com o mapeamento regional.',
 NULL, NULL, NOW()),

('Comunicação', 'Aba "Histórico de Envios" (E-mail/SMTP) permanentemente vazia', 'src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx', 'ok',
 'A própria tela avisava que precisaria de uma API Route gravando cada disparo de e-mail no banco — nunca foi implementado. Corrigido: tabela mktplace_feira_email_logs, /api/email/send agora grava cada envio, e a aba lista os logs reais.',
 NULL, 'Ver supabase/migration_email_logs.sql (rode antes de usar esta aba).', NOW()),

('Logística', 'Link morto para /admin/logistica/config', 'src/app/admin/logistica/page.tsx', 'ok',
 'A visão geral de Logística linkava para /admin/logistica/config, que nunca existiu (404 ao clicar). Corrigido: link agora aponta para /admin/logistica/rotas (onde as taxas de frete e regras regionais realmente vivem).',
 NULL, NULL, NOW()),

('CRM', 'Insiders & Insights mostrava dados fixos de exemplo', 'src/app/admin/crm/insiders/page.tsx', 'ok',
 'NPS, risco de churn, oportunidades de crescimento, pedidos de feature e feed de insights eram arrays hardcoded — nenhum useEffect, nenhuma tabela, botões sem onClick. Corrigido direto no banco (por instrução explícita): nova tabela de entrada manual mktplace_feira_crm_insights + src/actions/crm_insights.ts (fetch/save/delete por tipo) + tela toda religada com "Adicionar"/"Remover" em cada seção. Fica vazia até o time de CRM cadastrar os primeiros dados — não havia cálculo real de NPS/churn em nenhum lugar do sistema para automatizar.',
 NULL, 'Ver supabase/migration_crm_insights.sql (rode antes de usar esta tela).', NOW()),

-- ═══════════════════ PORTAL DO FEIRANTE — auditoria completa (prioridade "principalmente feirantes") ═══════════════════

('Portal Feirante', 'Configurações da Conta não salvava NADA (inclusive chave PIX)', 'src/app/portal/feirante/perfil/page.tsx', 'ok',
 'handleSubmit das 4 abas (Pessoal/Endereço/PIX/Segurança) era um setTimeout(800ms) seguido de "Salvo com sucesso!" — nenhuma chamada ao banco. Isso incluía a chave PIX usada pra repassar as vendas do feirante: ele podia trocar a chave, ver sucesso, e o repasse continuar indo pra chave antiga. Corrigido: novas colunas em mktplace_feira_partners (endereço/pix/contador) + updateOwnFeiranteProfileAction (sessão, nunca confia no client) para dados pessoais/endereço/PIX/contador, e supabase.auth.updateUser real para e-mail/senha.',
 NULL, 'Ver supabase/migration_partner_extended_profile.sql (rode antes de usar a aba Financeiro/Endereço).', NOW()),

('Portal Feirante', 'Relatório de Ganhos: saque inseguro, CSV falso, taxa cobrada em dobro', 'src/app/portal/feirante/relatorio/page.tsx', 'ok',
 '3 problemas: (1) "Exportar CSV" era um alert() fingindo que enviou e-mail pro contador, nada era gerado; (2) solicitação de saque inseria direto na tabela financeira do navegador (producer_id vindo do localStorage, sem revalidar saldo no servidor); (3) o modal de saque mostrava uma segunda dedução de 10% sobre um saldo que já é líquido (fetchReportBalanceAction já tira a taxa), implicando que o feirante receberia menos do que realmente cai na conta. Corrigido: CSV real gerado no navegador a partir dos dados já carregados; requestWithdrawalAction (nova) revalida saldo no servidor antes de inserir; texto do modal corrigido pra não cobrar taxa duas vezes.', NULL, NULL, NOW()),

('Portal Feirante', '"Contratar" pacote de anúncio não fazia nada', 'src/app/portal/feirante/divulgar/pacotes/page.tsx', 'ok',
 'Botão "Contratar" em todos os pacotes (R$89 a R$999) não tinha onClick — CTA de monetização morto. Corrigido: leva pro wizard de criação de anúncio já com plataforma/pacote pré-selecionados (pula direto pro passo 3).', NULL, NULL, NOW()),

('Portal Feirante', 'Toggle de Destaque/Promoção e salvar promoção travavam sem aviso', 'src/app/portal/feirante/divulgar/produtos/page.tsx', 'ok',
 'toggleFlag e saveProductPromo lançavam throw sem try/catch: numa falha, a promise rejeitava sem tratamento (unhandled rejection) e o botão "Salvar" ficava girando pra sempre, sem nenhuma mensagem pro feirante. Corrigido: try/catch/finally com alerta do erro real.', NULL, NULL, NOW()),

('Portal Feirante', 'Painel: metas (OKR) inventadas e gráfico de "Visitantes" sempre zero', 'src/app/portal/feirante/page.tsx', 'ok',
 'A seção "Objetivos e Metas" mostrava progresso fabricado (ex: "R$ 3.250 de R$ 5.000", 65%) igual pra todo feirante, sem nenhuma tabela por trás. O gráfico "Visitantes da Banca x Pedidos" tinha uma série de visitantes sempre 0 (fetchSalesChartAction nunca rastreou isso), implicando "rastreamos e você teve zero visitas". Corrigido: seção de metas trocada por um aviso honesto de "em breve"; série de visitantes rotulada "(em breve)" em vez de fingir um dado real zerado.', NULL, NULL, NOW()),

('Portal Feirante', 'Wizard de Ponto de Venda: métricas falsas e campos descartados no submit', 'src/app/portal/feirante/pos/page.tsx', 'ok',
 '5 problemas no wizard/listagem de Pontos de Venda: (1) "Venda Total Hoje"/"Visitantes Hoje" no topo e "Venda Hoje"/"Visitantes" de cada card eram estado nunca atualizado ou string literal "R$ 0,00"; (2) botão "Modo Implementação" era só um alert(); (3) "Detectar no Mapa" não tinha onClick; (4) Horário de Funcionamento, Tipo de Ponto, Modalidade de Venda e Periodicidade eram capturados no formulário mas nunca entravam no payload de createPosWizardAction — descartados ao salvar; (5) o select de "Status" do wizard deixava o feirante escolher Ativo/Inativo, conflitando com o status real (que é derivado da aprovação do cadastro). Corrigido: fetchPosMetricsAction calcula venda real de hoje (total e por ponto) a partir dos pedidos; geolocalização real do navegador em "Detectar no Mapa"; schedule/fair_type/sale_mode/periodicity agora são colunas reais e persistidas; select de Status removido (mostra texto explicando que é definido pela aprovação); botão fake de implementação removido; "Visitantes" agora mostra "Em breve" em vez de zero fabricado.',
 NULL, 'Ver supabase/migration_pos_wizard_fields.sql (rode antes de usar o wizard).', NOW()),

('Portal Feirante', 'Limpeza: MOCK_ADS morto, botão "Visualizar" sem ação, falha de feira silenciosa', 'src/app/portal/feirante/divulgar/shared.tsx, src/app/portal/feirante/divulgar/meus/page.tsx, src/app/portal/feirante/feiras/page.tsx', 'ok',
 'Itens de baixa severidade encontrados na mesma auditoria: array MOCK_ADS não usado por nenhuma tela real (risco de alguém religar por engano); botão "Visualizar" em Meus Anúncios sem onClick; toggle de presença em feira só fazia console.error em caso de falha, sem avisar o feirante. Corrigido: MOCK_ADS removido; "Visualizar" abre a imagem real do anúncio; falha de presença na feira agora mostra alert com o erro.', NULL, NULL, NOW()),

('Portal Feirante', 'Feirante não tinha como vender "serviço", só produto físico', 'src/app/portal/feirante/pos/page.tsx', 'ok',
 'Item explicitamente pedido na auditoria ("venda de produtos e serviços dos feirantes"): não existia nenhum tipo de item "serviço" no wizard de produto nem no cadastro de PDV do feirante — só produto físico com estoque/unidade/variações. Corrigido por decisão explícita do usuário: novo toggle "É um Serviço" no formulário de produto (tanto no wizard de criação do PDV quanto no "Gerenciar Ponto"), reaproveitando o mesmo padrão já usado por /portal/chef/servicos (unit=''serviço'', sem estoque/orgânico/frescor) — zero migração necessária, é só um valor de texto já suportado pela coluna unit.',
 NULL, NULL, NOW()),

('Gestão de Feirantes', 'Admin criava Ponto de Venda para o feirante, mas a POS caía na conta do próprio admin', 'src/actions/pos.ts', 'ok',
 'Ao clicar em "Novo POS" no card de um feirante (Diretório de Feirantes), a checagem interna de "admin agindo em nome de outro usuário" (getSecureUserId, em src/actions/pos.ts) só reconhecia o admin se o id dele batesse EXATAMENTE com uma linha em mktplace_feira_admins — sem o fallback por e-mail nem por profiles.user_type=''admin'' que requireAdmin()/isAdminUser() usam em todo o resto do painel. Resultado: savePosAction reportava sucesso (sem erro nenhum), mas o producer_id gravado era o do PRÓPRIO admin/suporte logado, não o do feirante do card — a loja física existia no banco, só que invisível na lista daquele feirante. Reproduzido e corrigido em produção nesta sessão (2 lojas do "enetto" — "neeto" e "Quiosque do neto" — ficaram órfãs, atribuídas à conta do admin, e foram realocadas via UPDATE manual). Corrigido: getSecureUserId agora usa a mesma isAdminUser() do resto do painel, então qualquer conta capaz de acessar /admin (admin, suporte, superadmin) é reconhecida e a POS criada por ela sempre fica vinculada ao id do card que está sendo editado, nunca ao operador.',
 'Se aparecer de novo: confira se a conta do operador está em mktplace_feira_admins (por id OU email) ou tem profiles.user_type=''admin''. Se um POS "desaparecer" depois de criado por um admin, rode: SELECT pos.id, pos.name, pos.producer_id, partner.full_name, partner.email FROM public.mktplace_feira_pos pos LEFT JOIN public.mktplace_feira_partners partner ON partner.id = pos.producer_id WHERE pos.created_at > NOW() - INTERVAL ''1 day'' ORDER BY pos.created_at DESC; e verifique se o producer_id bate com o e-mail do operador em vez do feirante esperado.',
 'Diagnóstico: ver query acima. Reparo pontual: UPDATE public.mktplace_feira_pos SET producer_id = ''<id_real_do_feirante>'' WHERE id = ''<id_da_pos_orfa>'';', NOW()),

('Logística', 'Tabela de Preços por KM "salvava" mas voltava pro valor antigo ao reabrir', 'src/components/NovaZonaModal.tsx, src/lib/database.ts', 'ok',
 'Ao adicionar faixas na "Tabela de Preços por KM" (Editar Zona de Entrega) e clicar Salvar, o toast confirmava sucesso — e de fato syncLogisticsConfig gravava certinho na coluna de topo distance_tiers. O bug era na LEITURA: loadConfig() do modal lia de dentro de data.freight_config.distanceTiers, um caminho que syncLogisticsConfig nunca escreve (freight_config só guarda fixedFreightValue/freeAbove/minOrderAtacado) — então a tabela sempre recarregava com o valor stale que o modal já tinha ao abrir, dando a impressão de que nada foi salvo. Mesmo bug, mesma causa, no campo de Frota de Entrega: a escrita gravava fleet: config.fleet (chave que nenhum dos dois chamadores — NovaZonaModal nem rotas/page.tsx — realmente envia; ambos enviam vehicles), então a frota também nunca persistia de verdade.',
 NULL, NULL, NOW()),

('Comunicação', 'SMTP: card "Configurações → SMTP" caía em 404, e o painel de e-mail tinha vários bugs', 'src/app/admin/configuracoes/page.tsx, src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx, src/lib/email.ts, src/app/api/email/send/route.ts', 'ok',
 'Card "SMTP" em Configurações apontava pra /admin/configuracoes/smtp, rota que não existia — 404 na cara de quem clicasse (a tela real de SMTP vivia só em Marketing > Comunicação > aba "E-mail & SMTP"). Além disso: (1) os presets de porta 465/25 não ajustavam o campo de Criptografia junto — escolher "465 — SSL" deixava a criptografia em TLS, causando falha de conexão real; (2) o badge "Configurado" não exigia senha preenchida, então mostrava verde mesmo sem credencial completa; (3) botão "Editar" de template não tinha onClick; (4) os 6 toggles de template salvavam num JSON mas nada no código checava esse valor antes de enviar — dos 6, só "Confirmação de Pedido" e "Recuperação de Senha" tinham de fato um caminho de envio real (via notify.ts e email-hook), os outros 4 (Boas-vindas, Atualização de Entrega, Aprovação de Feirante, Resumo Semanal) eram só enfeite, sem nenhuma feature por trás; (5) a tela chamava supabaseAdmin direto do navegador em vez de Server Action, dependendo de RLS permissiva pra funcionar; (6) o endpoint /api/email/send (usado pelo botão "Enviar Teste") não exigia login algum — qualquer um que descobrisse a URL podia mandar e-mail pela conta SMTP configurada. Corrigido: página /admin/configuracoes/smtp criada; presets de porta agora setam a criptografia certa; badge exige senha; botão morto removido; toggle "Confirmação de Pedido" agora é checado de verdade em notify.ts antes de enviar; "Recuperação de Senha" foi travado como sempre-ativo (é fluxo de segurança, não deveria ter kill-switch de marketing) em vez de ganhar uma enforcement perigosa; os 4 templates sem envio real foram marcados "Em breve" com toggle desabilitado; load/save/logs migrados pra Server Actions (getAdminSettingAction/saveAdminSettingAction/fetchEmailLogsAction); /api/email/send agora exige requireAdmin().',
 NULL, NULL, NOW()),

('Usuários & Perfis', 'Login do admin nem sempre redirecionava pro painel depois de autenticar', 'src/app/admin/login/page.tsx', 'ok',
 'Depois de autenticar com sucesso, a tela chamava router.push(''/admin''), uma navegação client-side do App Router. Esse tipo de navegação pode reaproveitar uma resposta em cache do lado do cliente de antes do login (ex: um redirect-pra-login cacheado de uma visita anterior deslogada à mesma rota) em vez de bater no proxy.ts de novo já com os cookies de sessão recém-gravados — o usuário via a tela de login "não sair do lugar" mesmo com o login correto. Corrigido: troca pra navegação completa (window.location.href), direto para /admin/overview (elimina também o pulo extra client-side que /admin/page.tsx fazia via router.replace).',
 NULL, NULL, NOW()),

('Usuários & Perfis', 'Botão de trocar foto de perfil do admin não fazia nada', 'src/app/admin/perfil/page.tsx, src/app/api/admin-profile/route.ts', 'ok',
 'O ícone de câmera sobre o avatar em Meu Perfil não tinha onClick nem input de arquivo — a imagem era hardcoded (https://i.pravatar.cc/150?u=admin) pra sempre. A API /api/admin-profile já suportava avatar_url de ponta a ponta (GET retornava admin_avatar_url, POST já salvava via syncUserProfile) — só o frontend nunca usava esse campo. Corrigido: input de arquivo oculto + clique no avatar aciona upload real via uploadImageAction (bucket site-assets), foto é persistida imediatamente (sem esperar o botão "Salvar Alterações" geral) e o avatar exibido passa a vir de form.admin_avatar_url em vez do placeholder fixo.',
 NULL, NULL, NOW()),

('Comunicação', 'Novo: rotação de provedores de e-mail por cota diária gratuita', 'src/lib/email_providers.ts, src/lib/email.ts, src/app/api/email/send/route.ts, src/app/admin/marketing/comunicacao/components/TabEmailSmtp.tsx', 'ok',
 'Recurso pedido pelo usuário: antes só existia UM servidor SMTP configurável. Agora a aba "Servidor SMTP" gerencia uma LISTA de provedores (SendGrid, Resend, SendPulse ou SMTP genérico), cada um com sua própria cota diária gratuita. sendEmail() percorre a lista na ordem cadastrada e usa o primeiro provedor ativo, configurado e que ainda não tenha atingido a cota do dia; se o envio falhar por qualquer motivo (não só cota — também erro de autenticação/conexão), tenta automaticamente o próximo da lista antes de desistir. Cada envio bem-sucedido incrementa o contador daquele provedor especificamente (zera sozinho à meia-noite, comparando a data salva com a data de hoje — sem precisar de cron). Compatível com configurações antigas de um único servidor (migração automática ao carregar). Cada provedor tem um botão de teste próprio (envia de fato por aquele provedor, ignorando a rotação) e o histórico de envios agora mostra qual provedor atendeu cada e-mail.',
 NULL, NULL, NOW()),

('Configurações do Sistema', 'Importação WordPress (Dokan + WooCommerce) — feature nova', 'src/actions/wordpress_import.ts, src/app/admin/configuracoes/importar-wordpress/page.tsx', 'missing',
 'Feature nova, ainda não testada contra o banco real: tela em Admin > Configurações > Importar do WordPress conecta no MySQL do stack wordpress_feira (mesma rede overlay feiracasa) e traz feirantes (vendedores Dokan, via wp_capabilities/dokan_profile_settings) e produtos (WooCommerce, via post_type=product + postmeta), sempre com preview antes de gravar e uma tabela de mapeamento (mktplace_feira_wp_import_map) pra não duplicar em re-execuções. Só cobre feirantes + produtos por enquanto — pedidos e clientes finais ficaram de fora dessa primeira leva.',
 'Antes de importar em produção: defina WP_DB_USER e WP_DB_PASSWORD nas Environment variables da stack no Portainer (não hardcoded em nenhum arquivo), redeploy, e use "Testar Conexão" na tela antes de qualquer importação. Rode com poucos itens selecionados primeiro pra validar o mapeamento de campos antes de importar tudo.',
 'Ver supabase/migration_wp_import_map.sql (rode antes de usar esta tela).', NULL),

('Usuários & Perfis', 'Meu Perfil (admin): "Salvar Alterações" e troca de foto diziam sucesso mas não gravavam nada', 'src/app/api/admin-profile/route.ts, src/app/admin/perfil/page.tsx', 'ok',
 'A rota /api/admin-profile (POST) chamava syncUserProfile/syncAdminRecord — funções de src/lib/database.ts que fazem upsert usando o cliente ANON do Supabase (correto pra fluxos de auto-cadastro client-side, onde a sessão do próprio navegador libera via RLS). Só que essa é uma Route Handler SERVER-SIDE: não existe sessão de navegador nenhuma pra esse cliente anon carregar, então a policy "auth.uid() = id" da tabela profiles rejeitava o UPDATE. upsertData() até retornava {success:false}, mas a rota nunca checava esse retorno e sempre respondia {success:true} — então qualquer alteração de Dados Pessoais/Endereço, e a troca de foto (chamada extra que nem capturava a resposta do fetch), pareciam salvar e na verdade nunca persistiam. De brinde, achado no mesmo código: a rota forçava access_level=''master'' em TODO save, o que promoveria silenciosamente qualquer admin de acesso limitado. Corrigido: rota agora usa supabaseAdmin direto e retorna erro real se o upsert falhar; frontend agora checa {success} tanto no save geral quanto no upload de foto (desfazendo o preview da foto se a persistência falhar); access_level preservado do registro existente em vez de sobrescrito.',
 NULL, NULL, NOW())

;

SELECT 'Painel de auditoria criado e semeado com ' || count(*) || ' itens.' AS status FROM public.mktplace_feira_system_audit;
