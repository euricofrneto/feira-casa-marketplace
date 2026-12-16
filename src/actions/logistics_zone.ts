'use server';
import 'server-only';

// Camada de Server Actions para as escritas de Zona de Entrega / Config
// Logística. src/lib/database.ts não tem 'use server', então quando suas
// funções eram chamadas direto de componentes 'use client' (NovaZonaModal,
// rotas/page.tsx), o Next.js empacotava esse código para o navegador —
// lá `process.env.SUPABASE_SERVICE_ROLE_KEY` nunca existe (só variáveis
// NEXT_PUBLIC_* chegam no client), então `supabaseAdmin` caía de volta pra
// chave anônima e os saves ficavam sujeitos a RLS, falhando silenciosamente
// sempre que a policy bloqueava o anon. Este arquivo garante que a escrita
// real sempre rode no servidor, com a service-role key de verdade.

import { requireAdmin } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import {
  syncDeliveryZone,
  syncLogisticsConfig,
  deleteLogisticsConfig,
  syncFair,
  deleteFair,
  syncEngineConfig,
  fetchDeliveryZones,
  fetchLogisticsTags,
  fetchEngineConfig,
  fetchFairsByCity,
  fetchCredential,
  saveCredential,
  insertDeliveryZone,
  fetchDeliveryZonesSummary,
  fetchDeliveryZonesGrouped,
  fetchFreightRules,
  insertFreightRule,
  upsertData,
  syncLogisticsTag,
  deleteLogisticsTag,
  type DeliveryZone,
  type LogisticsTag,
} from '@/lib/database';

// Mesmo motivo do comentário acima, agora para as LEITURAS: fetchDeliveryZones
// e as demais rodavam com supabaseAdmin dentro de um bundle client-side —
// sem a service-role key (nunca chega no navegador), a query falhava e cada
// uma dessas funções engolia o erro devolvendo [] / null, deixando a tela de
// Gestão de Rotas sempre com "0 zonas" mesmo tendo zonas de verdade no banco.

export async function fetchDeliveryZonesAction() {
  await requireAdmin();
  return fetchDeliveryZones();
}

export async function fetchLogisticsTagsAction() {
  await requireAdmin();
  return fetchLogisticsTags();
}

export async function fetchEngineConfigAction() {
  await requireAdmin();
  return fetchEngineConfig();
}

export async function fetchFairsByCityAction(city: string, state: string, deliveryZoneId?: string) {
  await requireAdmin();
  return fetchFairsByCity(city, state, deliveryZoneId);
}

export async function fetchCredentialAction(serviceName: string) {
  await requireAdmin();
  return fetchCredential(serviceName);
}

// Lista branca restrita a credenciais que já são inerentemente públicas
// (ex: chave de navegador do Google Maps, restrita por domínio/referrer no
// próprio Google Cloud Console — não é um segredo verdadeiro). Usada por
// telas de feirante/usuário comum que precisam da chave pra renderizar um
// autocomplete de endereço, sem precisar de privilégio de admin. NUNCA
// adicionar aqui uma credencial de verdade sensível (gateway de pagamento,
// WhatsApp, etc.) — essas continuam exclusivas de fetchCredentialAction.
const PUBLIC_CREDENTIAL_SERVICES = new Set(['google_maps']);

export async function fetchPublicCredentialAction(serviceName: string) {
  if (!PUBLIC_CREDENTIAL_SERVICES.has(serviceName)) {
    throw new Error(`Credencial "${serviceName}" não está liberada para leitura pública.`);
  }
  return fetchCredential(serviceName);
}

export async function saveCredentialAction(serviceName: string, apiKey: string) {
  await requireAdmin();
  return saveCredential(serviceName, apiKey);
}

export async function syncDeliveryZoneAction(zone: DeliveryZone) {
  await requireAdmin();
  return syncDeliveryZone(zone);
}

// Leitura da configuração logística de uma cidade para os editores do admin.
// Precisa ser no servidor: o navegador usa a chave anônima e o RLS devolve vazio,
// o que fazia o editor reabrir com os valores padrão (e a tela de Rotas regravar
// a zona sem as faixas de preço). Sem cidade/UF, devolve a primeira configuração.
export async function fetchLogisticsConfigAction(cidade?: string, estado?: string) {
  try {
    await requireAdmin();
    let q = supabaseAdmin.from('mktplace_feira_logistics_configs').select('*');
    if (cidade) q = q.eq('cidade', cidade);
    if (estado) q = q.eq('estado', estado);
    const { data, error } = await q.limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true as const, data: data ?? null };
  } catch (error: any) {
    return { success: false as const, error: error.message as string, data: null };
  }
}

export async function syncLogisticsConfigAction(config: any) {
  await requireAdmin();
  return syncLogisticsConfig(config);
}

export async function deleteLogisticsConfigAction(cidade: string, estado: string) {
  await requireAdmin();
  return deleteLogisticsConfig(cidade, estado);
}

export async function syncFairAction(fair: any) {
  await requireAdmin();
  return syncFair(fair);
}

export async function deleteFairAction(id: string) {
  await requireAdmin();
  return deleteFair(id);
}

export async function syncEngineConfigAction(config: { defaultRadius: number; dispatchPriority: string; smartRerouting: boolean }) {
  await requireAdmin();
  return syncEngineConfig(config);
}

export async function insertDeliveryZoneAction(zone: {
  cidade: string;
  estado: string;
  parceiro: string;
  tipos_frete: string[];
  status: string;
}) {
  await requireAdmin();
  return insertDeliveryZone(zone);
}

export async function fetchDeliveryZonesSummaryAction() {
  await requireAdmin();
  return fetchDeliveryZonesSummary();
}

export async function fetchDeliveryZonesGroupedAction() {
  await requireAdmin();
  return fetchDeliveryZonesGrouped();
}

export async function getPublicFreightRuleAction(cidade: string, estado?: string) {
  let query = supabaseAdmin
    .from('mktplace_feira_logistics_freight_rules')
    .select('*')
    .ilike('cidade', cidade)
    .eq('ativo', true);
    
  if (estado) {
    query = query.ilike('estado', estado);
  }

  const { data } = await query.limit(1).maybeSingle();
  return data;
}

export async function fetchFreightRulesAction() {
  await requireAdmin();
  return fetchFreightRules();
}

export async function insertFreightRuleAction(rule: any) {
  await requireAdmin();
  return insertFreightRule(rule);
}

export async function upsertFreightRuleAction(data: Record<string, any>) {
  await requireAdmin();
  return upsertData('logistics_freight_rules', data);
}

export async function syncLogisticsTagAction(tag: LogisticsTag) {
  await requireAdmin();
  return syncLogisticsTag(tag);
}

export async function deleteLogisticsTagAction(id: string) {
  await requireAdmin();
  return deleteLogisticsTag(id);
}
