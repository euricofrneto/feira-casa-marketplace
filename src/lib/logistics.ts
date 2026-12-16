import { supabase } from './supabase';
import { supabaseAdmin } from './supabaseAdmin';

export interface IntegrationConfig {
  platform_id: string;
  base_url: string;
  global_headers: { name: string; value: string }[];
  auth_token?: string;
  token_expires_at?: string;
  requests: {
    id: string;
    name: string;
    method: string;
    endpoint: string;
    bodyTemplate: string;
  }[];
}

/**
 * Busca a configuração de integração de uma plataforma específica.
 */
export async function getIntegrationConfig(platformId: string): Promise<IntegrationConfig | null> {
  // Usa supabaseAdmin se disponível (server-side) para contornar RLS
  const client = typeof supabaseAdmin !== 'undefined' ? supabaseAdmin : supabase;
  const { data, error } = await client
    .from('mktplace_feira_integration_configs')
    .select('*')
    .eq('platform_id', platformId)
    .single();

  if (error) {
    console.error(`[Logistics] Erro ao buscar config para ${platformId}:`, error.message);
    return null;
  }

  return data as IntegrationConfig;
}

/**
 * Gerencia a autenticação e renovação automática de tokens.
 */
async function ensureValidToken(config: IntegrationConfig): Promise<string | null> {
  const now = new Date();
  
  // Se já temos um token e ele é válido por mais 30 minutos, usamos ele
  if (config.auth_token && config.token_expires_at) {
    const expiresAt = new Date(config.token_expires_at);
    const bufferTime = 30 * 60 * 1000; // 30 min
    if (expiresAt.getTime() > now.getTime() + bufferTime) {
      return config.auth_token;
    }
  }

  console.log(`[Logistics] Renovando token para ${config.platform_id}...`);
  
  const authReq = config.requests.find(r => r.id === 'auth');
  if (!authReq) return null;

  const url = authReq.endpoint.startsWith('http') ? authReq.endpoint : `${config.base_url}${authReq.endpoint}`;
  const headers: Record<string, string> = {};
  let body: any = null;

  // Montar headers globais
  config.global_headers.forEach(h => {
    if (h.name && h.value) headers[h.name] = h.value;
  });

  if (config.platform_id === 'ifood') {
    const client_id = config.global_headers.find(h => h.name === 'client_id')?.value || '';
    const client_secret = config.global_headers.find(h => h.name === 'client_secret')?.value || '';

    body = new URLSearchParams();
    body.append('grant_type', 'client_credentials');
    body.append('client_id', client_id);
    body.append('client_secret', client_secret);
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  } else if (config.platform_id === 'ubereats') {
    // Uber Eats usa multipart/form-data conforme Developer Dashboard (-F flag)
    const client_id = config.global_headers.find(h => h.name === 'client_id')?.value || '';
    const client_secret = config.global_headers.find(h => h.name === 'client_secret')?.value || '';

    const form = new FormData();
    form.append('client_id', client_id);
    form.append('client_secret', client_secret);
    form.append('grant_type', 'client_credentials');
    form.append('scope', 'eats.store eats.order');
    body = form;
    // Content-Type é definido automaticamente com boundary pelo browser/fetch
  } else if (config.platform_id === 'rappi') {
    // Rappi usa JSON para o token (Auth0)
    const client_id = config.global_headers.find(h => h.name === 'client_id')?.value || '';
    const client_secret = config.global_headers.find(h => h.name === 'client_secret')?.value || '';
    const audience = config.global_headers.find(h => h.name === 'audience')?.value || 'https://int-public-api-v2/api';
    
    body = JSON.stringify({
      client_id,
      client_secret,
      audience,
      grant_type: 'client_credentials'
    });
    headers['Content-Type'] = 'application/json';
  } else {
    // PicknGo ou outros
    body = '{}';
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(url, {
      method: authReq.method,
      headers: headers,
      body: body
    });

    const result = await response.json();
    
    // Sucesso PicknGo
    if (result.sucesso && result.token) {
      const expiresInMin = result.expiracao_minutos || 1440;
      const expiresAt = new Date(now.getTime() + expiresInMin * 60000);
      await saveToken(config.platform_id, result.token, expiresAt);
      return result.token;
    }
    
    // Sucesso iFood / Uber Eats / Rappi
    const accessToken = result.accessToken || result.access_token;
    if (accessToken) {
      const expiresIn = result.expiresIn || result.expires_in || 3600;
      const expiresAt = new Date(now.getTime() + expiresIn * 1000);
      await saveToken(config.platform_id, accessToken, expiresAt);
      return accessToken;
    }
  } catch (error: any) {
    console.error(`[Logistics] Erro na autenticação ${config.platform_id}:`, error.message);
  }

  return null;
}

async function saveToken(platformId: string, token: string, expiresAt: Date) {
  const client = typeof supabaseAdmin !== 'undefined' ? supabaseAdmin : supabase;
  await client
    .from('mktplace_feira_integration_configs')
    .update({
      auth_token: token,
      token_expires_at: expiresAt.toISOString()
    })
    .eq('platform_id', platformId);
}

// Retorna todas as plataformas que têm a request 'create-order' configurada.
export async function getLogisticsPlatformsWithCreateOrder(): Promise<IntegrationConfig[]> {
  const client = typeof supabaseAdmin !== 'undefined' ? supabaseAdmin : supabase;
  const { data } = await client
    .from('mktplace_feira_integration_configs')
    .select('*');
  return ((data ?? []) as IntegrationConfig[]).filter(cfg =>
    cfg.requests?.some(r => r.id === 'create-order')
  );
}

/**
 * Executa uma requisição para uma plataforma logística externa.
 */
export async function callIntegrationApi(platformId: string, requestId: string, params: Record<string, any> = {}, directBody?: string) {
  const config = await getIntegrationConfig(platformId);
  if (!config) throw new Error(`Configuração não encontrada para a plataforma: ${platformId}`);

  const request = config.requests.find(r => r.id === requestId);
  if (!request) throw new Error(`Requisição ${requestId} não configurada para a plataforma ${platformId}`);

  // Plataformas com fluxo OAuth gerenciado (renovação automática de token)
  const oauthPlatforms = ['ifood', 'ubereats', 'rappi', 'pickngo'];

  // Gerenciar Token — apenas para plataformas OAuth
  let authToken: string | null = null;
  if (requestId !== 'auth' && oauthPlatforms.includes(platformId)) {
    authToken = await ensureValidToken(config);
  }

  // Substituir parâmetros no endpoint e body
  let endpoint = request.endpoint;
  let body = request.bodyTemplate;

  Object.entries(params).forEach(([key, value]) => {
    const placeholder = `{${key}}`;
    const replacement = typeof value === 'object' ? JSON.stringify(value) : String(value);

    endpoint = endpoint.split(placeholder).join(replacement);
    if (body) {
      body = body.split(placeholder).join(replacement);
    }
  });

  const url = `${config.base_url}${endpoint}`;

  // Montar headers com valores não-vazios de global_headers
  const authKeys = ['client_id', 'client_secret', 'audience'];
  const headers: Record<string, string> = {};
  config.global_headers.forEach(h => {
    if (!authKeys.includes(h.name) && h.name && h.value) {
      headers[h.name] = h.value;
    }
  });

  // Para webhook/custom: se o header de auth está vazio mas auth_token existe no banco, usá-lo
  if (!oauthPlatforms.includes(platformId) && config.auth_token) {
    const authHeaderDef = config.global_headers.find(
      h => h.name && h.name !== 'Content-Type' && !authKeys.includes(h.name)
    );
    if (authHeaderDef && !headers[authHeaderDef.name]) {
      headers[authHeaderDef.name] = config.auth_token;
    }
  }

  // Para OAuth: adicionar token no formato específico da plataforma
  if (authToken) {
    if (platformId === 'ifood' || platformId === 'ubereats') {
      headers['Authorization'] = `Bearer ${authToken}`;
    } else if (platformId === 'rappi') {
      headers['x-authorization'] = `bearer ${authToken}`;
    } else if (platformId === 'pickngo') {
      headers['x-app-token'] = authToken;
    }
  }

  try {
    const finalBody = directBody ?? (request.method !== 'GET' && body ? body : undefined);
    const response = await fetch(url, {
      method: request.method,
      headers: headers,
      body: finalBody,
    });

    const text = await response.text();
    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    // Normalizar sucesso
    const isSuccess = response.ok && (data.sucesso !== false);

    return { success: isSuccess, data };
  } catch (error: any) {
    console.error(`[Logistics] Erro na chamada API (${platformId}/${requestId}):`, error.message);
    return { success: false, error: error.message };
  }
}
