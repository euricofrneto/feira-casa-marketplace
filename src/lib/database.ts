import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';
import { supabase, supabasePublic, getTableName } from './supabase';

/**
 * Retenta uma chamada de rede (ex: Supabase) quando o erro parece ser uma
 * falha transitória de conexão/DNS (comum em containers Docker logo após o
 * start, ou em overlay networks do Swarm) — nunca em erros de negócio.
 */
async function withNetworkRetry<T>(fn: () => Promise<T>, retries = 2, delayMs = 300): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      const isNetworkError =
        error?.message === 'fetch failed' ||
        ['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(error?.cause?.code);
      if (!isNetworkError || attempt >= retries) throw error;
      await new Promise(resolve => setTimeout(resolve, delayMs * (attempt + 1)));
    }
  }
}

/**
 * REGRA DE OURO - PERSISTÊNCIA FEIRA.CASA:
 * 1. Toda inserção de dados DEVE usar UPSERT (PostgreSQL).
 * 2. Se o dado não existe, é criado. Se existe, é atualizado (Override).
 * 3. As tabelas devem possuir restrições UNIQUE para garantir a integridade do conflito.
 * 4. O prefixo 'mktplace_feira_' é obrigatório em todas as tabelas (gerido automaticamente).
 * 
 * @param tableName Nome da tabela (sem o prefixo mktplace_feira_)
 * @param data Objeto com os dados a serem inseridos ou atualizados
 * @param conflictColumn A coluna que define a unicidade para o conflito (ex: 'id', 'email' ou 'cidade,estado')
 */
export async function upsertData(tableName: string, data: any, conflictColumn: string = 'id') {
  try {
    const { data: result, error } = await supabase
      .from(getTableName(tableName))
      .upsert(data, { onConflict: conflictColumn })
      .select()
      .single();

    if (error) throw error;
    return { success: true, data: result };
  } catch (error: any) {
    console.error(`[Database Utils] Erro no upsert na tabela ${tableName}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Sincroniza o perfil do usuário na tabela de profiles.
 * Útil para chamadas após o SignUp ou alteração de dados cadastrais.
 */
export async function syncUserProfile(profileData: {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  user_type: string;
  [key: string]: any;
}) {
  return await upsertData('profiles', profileData, 'id');
}

/**
 * Sincroniza ou cria um registro administrativo.
 */
export async function syncAdminRecord(adminData: {
  email: string;
  full_name: string;
  department: string;
  job_role: string;
  access_level: string;
  role_id?: string;
  [key: string]: any;
}) {
  return await upsertData('admins', adminData, 'email');
}

/**
 * Sincroniza (upsert) um papel/perfil de acesso.
 * Usa supabaseAdmin para bypassar RLS — operação exclusiva do painel admin.
 */
export async function syncRole(roleData: {
  id?: string;
  name: string;
  description?: string;
  color?: string;
  permissions?: any;
  is_active?: boolean;
}) {
  try {
    if (roleData.id) {
      const { id, ...updates } = roleData;
      const { data: result, error } = await supabaseAdmin
        .from(getTableName('roles'))
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data: result };
    }

    const { data: result, error } = await supabaseAdmin
      .from(getTableName('roles'))
      .upsert(roleData, { onConflict: 'name' })
      .select()
      .single();

    if (error) throw error;
    return { success: true, data: result };
  } catch (error: any) {
    console.error('[Database] Erro ao salvar role:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Busca todos os papéis de acesso cadastrados.
 * Usa supabaseAdmin para garantir leitura mesmo sem perfil admin configurado.
 */
export async function fetchRoles() {
  const { data, error } = await supabaseAdmin
    .from(getTableName('roles'))
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    console.error('[Database] Erro ao buscar roles:', error.message);
    return [];
  }
  return data ?? [];
}

/**
 * Registra um log de auditoria.
 * Usa supabaseAdmin para não depender de RLS no INSERT.
 */
export async function logAudit(logData: {
  user_id: string;
  action: string;
  module: string;
  details?: any;
  ip_address?: string;
}) {
  const { error } = await supabaseAdmin
    .from(getTableName('audit_logs'))
    .insert(logData);

  if (error) {
    console.error('[Database] Erro ao registrar log de auditoria:', error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

/**
 * Busca os logs de auditoria.
 */
export async function fetchAuditLogs(limit = 100) {
  // supabaseAdmin bypasses RLS — audit_logs has no public read policy
  const { data, error } = await supabaseAdmin
    .from(getTableName('audit_logs'))
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[Database] Erro ao buscar logs de auditoria:', error.message);
    return [];
  }
  const logs = data ?? [];
  if (logs.length === 0) return logs;

  // audit_logs.user_id referencia auth.users, não mktplace_feira_profiles —
  // PostgREST não consegue fazer o embed automático (sem FK entre as duas
  // tabelas), então buscamos os perfis à parte e juntamos aqui.
  const userIds = [...new Set(logs.map((l) => l.user_id).filter(Boolean))];
  if (userIds.length === 0) return logs.map((l) => ({ ...l, profiles: null }));

  const { data: profilesData } = await supabaseAdmin
    .from(getTableName('profiles'))
    .select('id, full_name, email')
    .in('id', userIds);

  const profilesById = new Map((profilesData ?? []).map((p) => [p.id, p]));
  return logs.map((l) => ({ ...l, profiles: profilesById.get(l.user_id) ?? null }));
}

/**
 * Registra ou atualiza dados de verificação/KYC.
 */
export async function syncVerificationData(userId: string, verificationType: string, status: string, details: any = {}) {
  return await upsertData('verifications', {
    user_id: userId,
    type: verificationType,
    status: status,
    details: details,
    updated_at: new Date().toISOString()
  }, 'user_id');
}

export interface DeliveryZone {
  id?: string;
  cidade: string;
  estado: string;
  cep: string;
  tipos_frete: string[];
  parceiro: string;
  status?: string;
  rain_tax?: number;
  weekend_tax?: number;
  fairs?: any[];
  distance_tiers?: any[];
  fleet?: any[];
  created_at?: string;
  updated_at?: string;
}

/**
 * Upsert de zona de entrega — conflict em (cidade, estado).
 * Cria a zona se não existir; atualiza se já houver uma com mesma cidade+estado.
 */
export async function syncDeliveryZone(zone: DeliveryZone) {
  try {
    if (zone.id) {
      const { id, ...updates } = zone;
      const { data, error } = await supabaseAdmin
        .from(getTableName('delivery_zones'))
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return { success: true, data: data as DeliveryZone };
    }

    const { data, error } = await supabaseAdmin
      .from(getTableName('delivery_zones'))
      .upsert(
        { ...zone, updated_at: new Date().toISOString() },
        { onConflict: 'cidade,estado' }
      )
      .select()
      .single();

    if (error) throw error;
    return { success: true, data: data as DeliveryZone };
  } catch (error: any) {
    console.error('[Database] Erro ao salvar delivery_zone:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Busca todas as zonas de entrega ativas.
 */
export async function fetchDeliveryZones(): Promise<DeliveryZone[]> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('delivery_zones'))
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[Database] Erro ao buscar delivery_zones:', error.message);
    return [];
  }
  return (data ?? []) as DeliveryZone[];
}

/**
 * Cria uma nova zona de entrega (insert simples, sem upsert por
 * cidade/estado — usado pela tela de Fornecedores Logísticos, que permite
 * cadastrar múltiplas zonas mesmo repetindo cidade/estado com parceiros
 * diferentes).
 */
export async function insertDeliveryZone(zone: {
  cidade: string;
  estado: string;
  parceiro: string;
  tipos_frete: string[];
  status: string;
}) {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('delivery_zones'))
      .insert(zone)
      .select('*')
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    console.error('[Database] Erro ao criar delivery_zone:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Busca zonas de entrega com colunas resumidas (para dashboards de
 * métricas), ordenadas por estado.
 */
export async function fetchDeliveryZonesSummary() {
  const { data, error } = await supabaseAdmin
    .from(getTableName('delivery_zones'))
    .select('id, cidade, estado, status, parceiro, tipos_frete')
    .order('estado', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

/**
 * Busca zonas de entrega com colunas resumidas, agrupáveis por estado e
 * ordenadas por estado e depois cidade (usado na visão geral de logística).
 */
export async function fetchDeliveryZonesGrouped() {
  const { data, error } = await supabaseAdmin
    .from(getTableName('delivery_zones'))
    .select('id, cidade, estado, status, parceiro, tipos_frete')
    .order('estado')
    .order('cidade');

  if (error) throw error;
  return data ?? [];
}

/**
 * Busca todas as regras de frete cadastradas, ordenadas por estado.
 */
export async function fetchFreightRules() {
  const { data, error } = await supabaseAdmin
    .from(getTableName('logistics_freight_rules'))
    .select('*')
    .order('estado', { ascending: true });

  if (error) {
    console.error('[Database] Erro ao buscar logistics_freight_rules:', error.message);
    return [];
  }
  return data ?? [];
}

/**
 * Cria uma nova regra de frete por cidade/estado.
 */
export async function insertFreightRule(rule: any) {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_freight_rules'))
      .insert(rule)
      .select('*')
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    console.error('[Database] Erro ao criar logistics_freight_rule:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Busca a zona de entrega de uma cidade/estado.
 */
export async function fetchDeliveryZoneByCity(city: string, state: string) {
  try {
    const { data } = await supabaseAdmin
      .from(getTableName('delivery_zones'))
      .select('id, cidade, estado')
      .ilike('cidade', city)
      .ilike('estado', state)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * Busca todas as feiras de uma cidade/estado, com JOIN na zona de entrega.
 * Aceita opcionalmente um delivery_zone_id para busca direta (mais eficiente).
 */
export async function fetchFairsByCity(city: string, state: string, deliveryZoneId?: string) {
  try {
    let query = supabaseAdmin
      .from(getTableName('fairs'))
      .select('*')
      .order('name');

    if (deliveryZoneId) {
      query = query.eq('delivery_zone_id', deliveryZoneId);
    } else {
      query = query.ilike('city', city).ilike('state', state);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (error: any) {
    console.error('[Database] Erro ao buscar feiras por cidade:', error.message);
    return [];
  }
}

/**
 * Sincroniza uma feira individual.
 * Vincula automaticamente à zona de entrega via delivery_zone_id.
 */
export async function syncFair(fair: any) {
  try {
    // Resolve delivery_zone_id from city+state if not provided
    let deliveryZoneId = fair.delivery_zone_id || null;
    if (!deliveryZoneId && (fair.city || fair.cidade)) {
      const city  = fair.city  || fair.cidade || '';
      const state = fair.state || fair.uf     || fair.estado || '';
      const zone  = await fetchDeliveryZoneByCity(city, state);
      deliveryZoneId = zone?.id ?? null;
    }

    const dbFair = {
      id: fair.id && typeof fair.id === 'string' && fair.id.length > 20 ? fair.id : undefined,
      name: fair.name,
      location: fair.neighborhood || fair.city || fair.cidade || fair.name,
      city: fair.city || fair.cidade,
      state: fair.state || fair.uf || fair.estado,
      address: fair.address,
      neighborhood: fair.neighborhood,
      cep: fair.cep,
      latitude: fair.latitude ? Number(fair.latitude) : null,
      longitude: fair.longitude ? Number(fair.longitude) : null,
      operating_days: fair.days || fair.operating_days || [],
      operating_hours: fair.hours
        ? (typeof fair.hours === 'string' ? fair.hours : JSON.stringify(fair.hours))
        : (fair.operating_hours || '07:00 - 13:00'),
      image_url: fair.imageUrl || fair.image_url,
      type: fair.type,
      modality: fair.modality,
      periodicity: fair.periodicity,
      how_to_get_there: fair.howToGetThere || fair.how_to_get_there,
      history: fair.history,
      complement: fair.complement,
      status: fair.status,
      // Explicit false always wins; otherwise derive from status or explicit true
      is_active: fair.is_active === false ? false : (fair.status === 'Ativo' || fair.is_active === true),
      delivery_zone_id: deliveryZoneId,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from(getTableName('fairs'))
      .upsert(dbFair, { onConflict: 'id' })
      .select()
      .single();

    if (error) throw error;

    return { success: true, data };
  } catch (error: any) {
    console.error('[Database] Erro ao sincronizar feira:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Deleta uma feira por ID.
 */
export async function deleteFair(id: string) {
  try {
    const { error } = await supabaseAdmin
      .from(getTableName('fairs'))
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('[Database] Erro ao deletar feira:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Upsert avançado para configuração logística completa por cidade.
 * SQL Recomendado:
 * CREATE TABLE IF NOT EXISTS mktplace_feira_logistics_configs (
 *   id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
 *   cidade TEXT NOT NULL,
 *   estado TEXT NOT NULL,
 *   cep TEXT,
 *   rain_tax NUMERIC DEFAULT 0,
 *   weekend_tax NUMERIC DEFAULT 0,
 *   fairs JSONB DEFAULT '[]',
 *   distance_tiers JSONB DEFAULT '[]',
 *   fleet JSONB DEFAULT '[]',
 *   updated_at TIMESTAMPTZ DEFAULT now(),
 *   UNIQUE(cidade, estado)
 * );
 */
export async function syncLogisticsConfig(config: any) {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_configs'))
      .upsert(
        {
          cidade: config.city,
          estado: config.uf,
          cep: config.cep,
          rain_tax: config.rainTax,
          weekend_tax: config.weekendTax,
          fairs: config.fairs,
          distance_tiers: config.distanceTiers,
          fleet: config.vehicles,
          freight_config: {
            fixedFreightValue: config.fixedFreightValue ?? 15,
            freeAbove: config.freeAbove ?? 0,
            minOrderAtacado: config.minOrderAtacado ?? 500,
            adminFee: config.adminFee ?? 0,
            rainActive: !!config.rainActive,
          },
          updated_at: new Date().toISOString()
        },
        { onConflict: 'cidade,estado' }
      )
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Remove uma configuração logística completa.
 */
export async function deleteLogisticsConfig(cidade: string, estado: string) {
  try {
    const { error } = await supabaseAdmin
      .from(getTableName('logistics_configs'))
      .delete()
      .match({ cidade, estado });

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('[Database] Erro ao deletar logistics_config:', error.message);
    return { success: false, error: error.message };
  }
}

export interface LogisticsTag {
  id?: string;
  name: string;
  group_type: 'tipo_feira' | 'modalidade' | 'periodicidade';
  color?: string;
  created_at?: string;
}

/**
 * Busca todas as tags de logística.
 */
export async function fetchLogisticsTags(): Promise<LogisticsTag[]> {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_tags'))
      .select('*')
      .order('group_type', { ascending: true })
      .order('name', { ascending: true });

    if (error) throw error;
    return (data ?? []) as LogisticsTag[];
  } catch (error: any) {
    console.error('[Database] Erro ao buscar logistics_tags:', error.message);
    return [];
  }
}

/**
 * Sincroniza (update por ID quando editando, ou insert quando criando) uma tag de logística,
 * validando duplicidade de nome no mesmo grupo com mensagem amigável.
 */
export async function syncLogisticsTag(tag: LogisticsTag) {
  try {
    const cleanName = tag.name.trim();
    if (!cleanName) {
      return { success: false, error: 'Informe o nome da tag.' };
    }

    const payload = {
      name: cleanName,
      group_type: tag.group_type,
      color: tag.color || '#125d30',
    };

    // Verifica se já existe outra tag com o mesmo nome no mesmo grupo
    let dupQuery = supabaseAdmin
      .from(getTableName('logistics_tags'))
      .select('id, name')
      .eq('group_type', payload.group_type)
      .ilike('name', cleanName);

    if (tag.id) {
      dupQuery = dupQuery.neq('id', tag.id);
    }

    const { data: existingDup } = await dupQuery.limit(1).maybeSingle();
    if (existingDup) {
      return {
        success: false,
        error: `Já existe uma tag com o nome "${existingDup.name}" neste grupo.`,
      };
    }

    if (tag.id) {
      const { data, error } = await supabaseAdmin
        .from(getTableName('logistics_tags'))
        .update(payload)
        .eq('id', tag.id)
        .select()
        .single();

      if (error) throw error;
      return { success: true, data: data as LogisticsTag };
    }

    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_tags'))
      .insert(payload)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data: data as LogisticsTag };
  } catch (error: any) {
    console.error('[Database] Erro ao salvar logistics_tag:', error.message);
    const msg = String(error?.message || '');
    if (error?.code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint')) {
      return {
        success: false,
        error: 'Já existe uma tag com este nome neste grupo.',
      };
    }
    return { success: false, error: msg || 'Não foi possível salvar a tag.' };
  }
}

/**
 * Deleta uma tag de logística por id.
 */
export async function deleteLogisticsTag(id: string) {
  try {
    const { error } = await supabaseAdmin
      .from(getTableName('logistics_tags'))
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('[Database] Erro ao deletar logistics_tag:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Sincroniza as configurações globais do motor logístico.
 * Usa um registro especial com cidade = '___MOTOR___' e estado = 'GLOBAL'.
 */
export async function syncEngineConfig(config: { defaultRadius: number; dispatchPriority: string; smartRerouting: boolean }) {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_configs'))
      .upsert(
        { 
          cidade: '___MOTOR___', 
          estado: 'GLOBAL',
          rain_tax: config.defaultRadius,
          cep: config.dispatchPriority,
          fairs: [{ smartRerouting: config.smartRerouting }],
          updated_at: new Date().toISOString() 
        },
        { onConflict: 'cidade,estado' }
      )
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Busca as configurações globais do motor logístico.
 */
export async function fetchEngineConfig() {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('logistics_configs'))
      .select('*')
      .eq('cidade', '___MOTOR___')
      .eq('estado', 'GLOBAL')
      .single();

    if (error) {
      if (error.code === 'PGRST116') { // Registro não encontrado
        return {
          defaultRadius: 24,
          dispatchPriority: 'Menor Tempo (ETA)',
          smartRerouting: true
        };
      }
      throw error;
    }

    const smartRerouting = data.fairs?.[0]?.smartRerouting !== false;
    return {
      defaultRadius: Number(data.rain_tax ?? 24),
      dispatchPriority: data.cep ?? 'Menor Tempo (ETA)',
      smartRerouting
    };
  } catch (error: any) {
    console.error('[Database] Erro ao buscar engine config:', error.message);
    return {
      defaultRadius: 24,
      dispatchPriority: 'Menor Tempo (ETA)',
      smartRerouting: true
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SITE SETTINGS
// ─────────────────────────────────────────────────────────────────────────────

export interface SiteSetting {
  id?: string;
  key: string;
  value?: string | null;
  value_json?: any;
  label?: string;
  group_name?: string;
  input_type?: string;
  sort_order?: number;
  updated_at?: string;
}

/**
 * Busca todas as configurações do site.
 * Retorna um objeto { [key]: value } para fácil acesso.
 */
export async function fetchSiteSettings(): Promise<Record<string, string>> {
  try {
    const { data, error } = await withNetworkRetry(async () =>
      await supabasePublic
        .from(getTableName('site_settings'))
        .select('key, value')
        .order('sort_order', { ascending: true })
    );

    if (error) throw error;

    const settings: Record<string, string> = {};
    for (const row of data ?? []) {
      settings[row.key] = row.value ?? '';
    }
    return settings;
  } catch (error: any) {
    console.error('[Database] Erro ao buscar site_settings:', error.message, error.cause ?? '');
    return {};
  }
}

/**
 * Salva múltiplas configurações do site de uma vez.
 * Usa supabaseAdmin para bypassar RLS na escrita.
 */
export async function syncSiteSettings(settings: Record<string, string>) {
  try {
    const { data: existingData } = await supabaseAdmin
      .from(getTableName('site_settings'))
      .select('key, group_name');

    const existingGroups = Object.fromEntries((existingData || []).map(r => [r.key, r.group_name]));

    const rows = Object.entries(settings).map(([key, value]) => ({
      key,
      value,
      group_name: existingGroups[key] || 'geral',
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabaseAdmin
      .from(getTableName('site_settings'))
      .upsert(rows, { onConflict: 'key' });

    if (error) throw error;
    return { success: true };
  } catch (error: any) {
    console.error('[Database] Erro ao salvar site_settings:', error.message);
    return { success: false, error: error.message };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CREDENCIAIS DINÂMICAS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Busca uma credencial salva no banco de dados.
 */
export async function fetchCredential(serviceName: string): Promise<string | null> {
  try {
    const { data, error } = await withNetworkRetry(async () =>
      await supabaseAdmin
        .from('mktplace_credentials')
        .select('api_key')
        .eq('service_name', serviceName)
        .maybeSingle()
    );

    if (error) {
      console.warn(`[Database] Erro ao buscar credencial para ${serviceName}:`, error.message);
      return null;
    }
    return data?.api_key || null;
  } catch (err: any) {
    console.error(`[Database] Exceção ao buscar credencial para ${serviceName}:`, err.message, err.cause ?? '');
    return null;
  }
}

/**
 * Salva ou atualiza uma credencial no banco de dados.
 */
export async function saveCredential(serviceName: string, apiKey: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabaseAdmin
      .from('mktplace_credentials')
      .upsert({ 
        service_name: serviceName, 
        api_key: apiKey,
        updated_at: new Date().toISOString()
      }, { onConflict: 'service_name' });

    if (error) {
      console.error(`[Database] Erro ao salvar credencial para ${serviceName}:`, error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error(`[Database] Exceção ao salvar credencial para ${serviceName}:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Busca uma configuração de webhook com a credencial vinculada.
 */
export async function fetchWebhookConfig(name: string): Promise<{
  webhook_url: string;
  service: string;
  events: string[];
  extra_headers: Record<string, string>;
  credential: { api_key: string } | null;
} | null> {
  try {
    const { data } = await supabaseAdmin
      .from('mktplace_webhook_configs')
      .select('webhook_url, service, events, extra_headers, credential:credential_id(api_key)')
      .eq('name', name)
      .eq('is_active', true)
      .maybeSingle() as { data: any };
    if (!data) return null;
    const credential = Array.isArray(data.credential) ? (data.credential[0] ?? null) : (data.credential ?? null);
    return { ...data, credential };
  } catch {
    return null;
  }
}
