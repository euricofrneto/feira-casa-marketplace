// Tipos e helpers compartilhados do sistema de rotação de provedores de IA
// (OpenAI, NVIDIA, Gemini, Anthropic, OpenRouter, OpenCode/custom). Mesmo
// padrão do sistema de rotação de SMTP em email_providers.ts — fica fora de
// qualquer arquivo 'use server' porque é usado tanto pela UI (client) quanto
// pelo executor (server) quanto pelas Server Actions.

export type AIProviderType = 'openai' | 'nvidia' | 'gemini' | 'anthropic' | 'openrouter' | 'opencode' | 'custom';
export type AITier = 'free' | 'paid';

export interface AIProviderConfig {
  id: string;
  label: string;
  provider: AIProviderType;
  api_key: string;
  base_url: string;
  model: string;
  tier: AITier;
  // 0 = sem limite rastreado (usa só como fallback/último recurso, nunca "esgota").
  dailyQuota: number;
  sentToday: number;
  lastResetDate: string; // 'YYYY-MM-DD'
  active: boolean;
  // Parâmetros de geração — preenchidos automaticamente ao colar o snippet
  // de código da página do provedor (botão "Adicionar Código"). Omitidos =
  // não são enviados na chamada, o provedor usa o próprio padrão dele.
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  seed?: number;
  // Qualquer outro parâmetro específico do provedor encontrado no snippet
  // (ex: chat_template_kwargs da NVIDIA) — repassado como está na chamada.
  extraParams?: Record<string, unknown>;
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function makeProviderId(): string {
  return `ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function newAIProvider(): AIProviderConfig {
  return {
    id: makeProviderId(),
    label: 'Novo Provedor',
    provider: 'custom',
    api_key: '',
    base_url: '',
    model: '',
    tier: 'free',
    dailyQuota: 0,
    sentToday: 0,
    lastResetDate: todayStr(),
    active: true,
  };
}

export function isProviderConfigured(p: AIProviderConfig): boolean {
  if (p.provider === 'gemini') return !!(p.api_key && p.model);
  return !!(p.api_key && p.base_url && p.model);
}

export function sentTodayFor(p: AIProviderConfig): number {
  return p.lastResetDate === todayStr() ? p.sentToday : 0;
}

export function isProviderAvailableToday(p: AIProviderConfig): boolean {
  if (!p.active || !isProviderConfigured(p)) return false;
  if (p.dailyQuota <= 0) return true;
  return sentTodayFor(p) < p.dailyQuota;
}

export const PROVIDER_PRESETS: Record<Exclude<AIProviderType, 'custom' | 'opencode'>, { base_url: string; model: string; label: string; defaultQuota: number; tier: AITier }> = {
  openai:     { base_url: 'https://api.openai.com/v1',                          model: 'gpt-4o-mini',                          label: 'OpenAI',     defaultQuota: 0,   tier: 'paid' },
  nvidia:     { base_url: 'https://integrate.api.nvidia.com/v1',                model: 'meta/llama-3.1-8b-instruct',           label: 'NVIDIA NIM', defaultQuota: 40,  tier: 'free' },
  gemini:     { base_url: 'https://generativelanguage.googleapis.com/v1beta',  model: 'gemini-1.5-flash',                     label: 'Google Gemini', defaultQuota: 50, tier: 'free' },
  anthropic:  { base_url: 'https://api.anthropic.com/v1',                       model: 'claude-3-5-haiku-20241022',            label: 'Anthropic',  defaultQuota: 0,   tier: 'paid' },
  openrouter: { base_url: 'https://openrouter.ai/api/v1',                       model: 'meta-llama/llama-3.1-8b-instruct:free', label: 'OpenRouter', defaultQuota: 50, tier: 'free' },
};

export const PROVIDER_LABELS: Record<AIProviderType, string> = {
  openai: 'OpenAI',
  nvidia: 'NVIDIA NIM',
  gemini: 'Google Gemini',
  anthropic: 'Anthropic',
  openrouter: 'OpenRouter',
  opencode: 'OpenCode',
  custom: 'Custom (compatível OpenAI)',
};

export interface ParsedProviderSnippet {
  base_url?: string;
  model?: string;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  seed?: number;
  extraParams?: Record<string, unknown>;
}

const SNIPPET_KNOWN_KEYS = new Set(['model', 'messages', 'temperature', 'top_p', 'max_tokens', 'seed', 'stream']);

// Extrai baseURL/model/parâmetros de geração do snippet Node.js colado
// direto da página do provedor (build.nvidia.com, platform.openai.com etc).
// Não mexe em api_key de propósito — o botão "Adicionar Código" só
// completa URL/modelo/regras, a chave continua sendo a que já foi digitada
// no campo "Chave de API".
export function parseProviderCodeSnippet(code: string): ParsedProviderSnippet {
  const result: ParsedProviderSnippet = {};

  const baseUrlMatch = code.match(/baseURL\s*:\s*['"`]([^'"`]+)['"`]/);
  if (baseUrlMatch) result.base_url = baseUrlMatch[1];

  const modelMatch = code.match(/model\s*:\s*['"`]([^'"`]+)['"`]/);
  if (modelMatch) result.model = modelMatch[1];

  const tempMatch = code.match(/temperature\s*:\s*([\d.]+)/);
  if (tempMatch) result.temperature = parseFloat(tempMatch[1]);

  const topPMatch = code.match(/top_p\s*:\s*([\d.]+)/);
  if (topPMatch) result.top_p = parseFloat(topPMatch[1]);

  const maxTokensMatch = code.match(/max_tokens\s*:\s*(\d+)/);
  if (maxTokensMatch) result.max_tokens = parseInt(maxTokensMatch[1], 10);

  const seedMatch = code.match(/seed\s*:\s*(\d+)/);
  if (seedMatch) result.seed = parseInt(seedMatch[1], 10);

  // Qualquer outra chave dentro do objeto passado pra .create({...}) que não
  // seja uma das já tratadas acima vira um parâmetro extra, repassado como
  // está na chamada (ex: chat_template_kwargs: {"thinking": false} da NVIDIA).
  const objectMatch = code.match(/\.create\(\s*\{([\s\S]*)\}\s*\)/);
  if (objectMatch) {
    const body = objectMatch[1];
    const extraParams: Record<string, unknown> = {};
    const kvRegex = /(\w+)\s*:\s*(\{[^{}]*\}|\[[^[\]]*\]|"[^"]*"|'[^']*'|[\d.]+|true|false)/g;
    let m: RegExpExecArray | null;
    while ((m = kvRegex.exec(body))) {
      const key = m[1];
      if (SNIPPET_KNOWN_KEYS.has(key)) continue;
      const raw = m[2];
      try {
        if (raw.startsWith('{') || raw.startsWith('[')) {
          extraParams[key] = JSON.parse(raw.replace(/'/g, '"'));
        } else if (raw.startsWith('"') || raw.startsWith("'")) {
          extraParams[key] = raw.slice(1, -1);
        } else if (raw === 'true' || raw === 'false') {
          extraParams[key] = raw === 'true';
        } else {
          extraParams[key] = parseFloat(raw);
        }
      } catch {
        // parâmetro com formato que não deu pra interpretar com segurança — ignora
      }
    }
    if (Object.keys(extraParams).length > 0) result.extraParams = extraParams;
  }

  return result;
}
