'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';

const TABLE = 'mktplace_feira_feirante_contracts';
const AGREEMENTS = 'mktplace_feira_user_agreements';

export type ContractType = 'feirante' | 'chef' | 'franchisee' | 'atacadista' | 'generico';

// agreement_type salvo em user_agreements para cada tipo de contrato
const AGREEMENT_TYPE_MAP: Record<ContractType, string> = {
  feirante:   'vendor_contract',
  chef:       'chef_contract',
  franchisee: 'franchisee_contract',
  atacadista: 'atacadista_contract',
  generico:   'generico_contract',
};

export type FeiranteContract = {
  id: string;
  version: string;
  title: string;
  body_html: string;
  published: boolean;
  published_at: string | null;
  contract_type: ContractType;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

// ─── Admin: listar versões ──────────────────────────────────────────────────

export async function listContractsAction(
  contractType?: ContractType
): Promise<{ success: boolean; data?: FeiranteContract[]; error?: string }> {
  try { await requireAdmin(); } catch (e: any) { return { success: false, error: e.message }; }

  let query = supabaseAdmin
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: false });

  if (contractType) query = query.eq('contract_type', contractType);

  const { data, error } = await query;

  if (error) return { success: false, error: error.message };
  return { success: true, data: data ?? [] };
}

// ─── Admin: salvar rascunho (cria ou atualiza) ─────────────────────────────

export async function saveContractDraftAction(
  payload: { id?: string; version: string; title: string; body_html: string; contract_type?: ContractType }
): Promise<{ success: boolean; data?: FeiranteContract; error?: string }> {
  let adminId: string | undefined;
  try {
    const session = await requireAdmin();
    adminId = (session as any)?.user?.id;
  } catch (e: any) { return { success: false, error: e.message }; }

  const now = new Date().toISOString();
  const contract_type = payload.contract_type ?? 'feirante';

  if (payload.id) {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({ version: payload.version, title: payload.title, body_html: payload.body_html, contract_type, updated_at: now })
      .eq('id', payload.id)
      .select()
      .single();
    if (error) return { success: false, error: error.message };
    await logAuditAction({ action: 'update_contract_draft', module: 'feirante_contracts', details: { id: payload.id, version: payload.version, contract_type } });
    return { success: true, data };
  }

  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .insert({ version: payload.version, title: payload.title, body_html: payload.body_html, contract_type, created_by: adminId, updated_at: now })
    .select()
    .single();
  if (error) return { success: false, error: error.message };
  await logAuditAction({ action: 'create_contract_draft', module: 'feirante_contracts', details: { id: data.id, version: payload.version, contract_type } });
  return { success: true, data };
}

// ─── Admin: publicar versão ────────────────────────────────────────────────

export async function publishContractAction(id: string): Promise<{ success: boolean; error?: string }> {
  try { await requireAdmin(); } catch (e: any) { return { success: false, error: e.message }; }

  // Busca o tipo do contrato que será publicado
  const { data: target } = await supabaseAdmin.from(TABLE).select('contract_type').eq('id', id).single();
  const contractType = target?.contract_type ?? 'feirante';

  // Despublica apenas versões do mesmo tipo
  await supabaseAdmin.from(TABLE).update({ published: false }).neq('id', id).eq('contract_type', contractType);

  const { error } = await supabaseAdmin
    .from(TABLE)
    .update({ published: true, published_at: new Date().toISOString() })
    .eq('id', id);

  if (error) return { success: false, error: error.message };
  await logAuditAction({ action: 'publish_contract', module: 'feirante_contracts', details: { id, contract_type: contractType } });
  return { success: true };
}

// ─── Admin: excluir rascunho (não publicado) ───────────────────────────────

export async function deleteContractAction(id: string): Promise<{ success: boolean; error?: string }> {
  try { await requireAdmin(); } catch (e: any) { return { success: false, error: e.message }; }

  const { error } = await supabaseAdmin
    .from(TABLE)
    .delete()
    .eq('id', id)
    .eq('published', false); // segurança: só apaga rascunho

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Público: buscar contrato publicado por tipo ──────────────────────────

export async function getPublishedContractAction(
  contractType: ContractType = 'feirante'
): Promise<{ success: boolean; data?: FeiranteContract; error?: string }> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('*')
    .eq('published', true)
    .eq('contract_type', contractType)
    .order('published_at', { ascending: false })
    .limit(1)
    .single();

  if (error && error.code !== 'PGRST116') return { success: false, error: error.message };
  return { success: true, data: data ?? undefined };
}

// ─── Portal: verificar se já assinou ──────────────────────────────────────

export async function checkContractSignedAction(
  userId: string,
  contractType: ContractType = 'feirante'
): Promise<{ signed: boolean; contractId?: string }> {
  const agreementType = AGREEMENT_TYPE_MAP[contractType];
  const { data } = await supabaseAdmin
    .from(AGREEMENTS)
    .select('id, contract_id')
    .eq('user_id', userId)
    .eq('agreement_type', agreementType)
    .limit(1)
    .single();

  return { signed: !!data, contractId: data?.contract_id };
}

// ─── Portal: verificar se deve bloquear (controlado pelo toggle do admin) ──────

export async function checkContractGateAction(
  userId: string,
  contractType: ContractType = 'feirante'
): Promise<{ gated: boolean }> {
  // 1. Verificar se o gate está ativo para este tipo (flag no admin settings)
  //    Query direta via supabaseAdmin — getAdminSettingAction requer requireAdmin()
  //    e não pode ser chamada no contexto do portal do feirante.
  const { data: setting } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', 'contract_gate_config')
    .maybeSingle();

  const config = setting?.value as Record<string, boolean> | null;
  const gateEnabled = config?.[contractType] ?? false; // padrão: gate DESATIVADO

  if (!gateEnabled) return { gated: false };

  // 2. Gate ativo: verificar se já assinou
  const { signed } = await checkContractSignedAction(userId, contractType);
  return { gated: !signed };
}

// ─── Portal: registrar aceite + opt-ins ───────────────────────────────────

export async function signContractAction(payload: {
  contractId: string;
  whatsappOptin: boolean;
  emailOptin: boolean;
  contractType?: ContractType;
}): Promise<{ success: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Não autenticado.' };

  const contractType: ContractType = payload.contractType ?? 'feirante';
  const agreementType = AGREEMENT_TYPE_MAP[contractType];

  // Evita duplicidade
  const { data: existing } = await supabaseAdmin
    .from(AGREEMENTS)
    .select('id')
    .eq('user_id', user.id)
    .eq('agreement_type', agreementType)
    .eq('contract_id', payload.contractId)
    .limit(1)
    .single();

  if (existing) return { success: true }; // já assinou esta versão

  const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent : '';

  const { error } = await supabaseAdmin.from(AGREEMENTS).insert({
    user_id: user.id,
    agreement_type: agreementType,
    version: payload.contractId,
    contract_id: payload.contractId,
    whatsapp_optin: payload.whatsappOptin,
    email_optin: payload.emailOptin,
    user_agent: userAgent,
  });

  if (error) return { success: false, error: error.message };
  return { success: true };
}
