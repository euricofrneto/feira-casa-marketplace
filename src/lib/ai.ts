import 'server-only';
import { supabaseAdmin } from './supabaseAdmin';
import {
  type AIProviderConfig,
  isProviderConfigured,
  isProviderAvailableToday,
  sentTodayFor,
  todayStr,
} from './ai_providers';

const SETTINGS_KEY = 'ai_providers';

export interface CallAIOptions {
  prompt: string;
  system?: string;
  // Força o uso de um provedor específico (botão "Testar" de cada card na
  // tela de admin) — ignora rotação e checagem de cota.
  forceProviderId?: string;
  // Associa o log de uso a um card da Gestão de Projeto, se aplicável.
  cardId?: string;
  kind?: string; // 'descricao' | 'checklist' | 'resumo'
}

export interface CallAIResult {
  ok: boolean;
  text?: string;
  error?: string;
  providerLabel?: string;
}

async function loadProviders(): Promise<AIProviderConfig[]> {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const value = data?.value as { providers?: AIProviderConfig[] } | undefined;
  return value?.providers ?? [];
}

async function bumpProviderUsage(providerId: string) {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const value = (data?.value as { providers?: AIProviderConfig[] }) || {};
  if (!value.providers?.length) return;

  const today = todayStr();
  const providers = value.providers.map((p) =>
    p.id === providerId ? { ...p, sentToday: sentTodayFor(p) + 1, lastResetDate: today } : p
  );

  await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .upsert({ key: SETTINGS_KEY, value: { ...value, providers }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
}

async function logUsage(opts: CallAIOptions, providerLabel: string | null, result: { ok: boolean; text?: string; error?: string }) {
  try {
    await supabaseAdmin.from('mktplace_feira_ai_usage_logs').insert({
      card_id: opts.cardId ?? null,
      provider_label: providerLabel,
      kind: opts.kind ?? null,
      prompt: opts.prompt.slice(0, 4000),
      response: result.text?.slice(0, 8000) ?? null,
      success: result.ok,
      error: result.error ?? null,
    });
  } catch {
    // Log é só telemetria — nunca deve derrubar a chamada de IA em si.
  }
}

// ─── Chamadas por provedor ──────────────────────────────────────────────────

// OpenAI, NVIDIA NIM, OpenRouter, OpenCode e "custom" implementam o mesmo
// formato de Chat Completions da OpenAI — um único caminho serve os 5.
async function callOpenAICompatible(cfg: AIProviderConfig, prompt: string, system?: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const res = await fetch(`${cfg.base_url.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.api_key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        // Repassa exatamente as regras que vieram do snippet colado em
        // "Adicionar Código" (temperature/top_p/max_tokens/seed/etc.) — omite
        // o que não foi preenchido pra deixar o provedor usar o padrão dele.
        ...(cfg.temperature !== undefined && { temperature: cfg.temperature }),
        ...(cfg.top_p !== undefined && { top_p: cfg.top_p }),
        ...(cfg.max_tokens !== undefined && { max_tokens: cfg.max_tokens }),
        ...(cfg.seed !== undefined && { seed: cfg.seed }),
        ...(cfg.extraParams || {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
    const text = data?.choices?.[0]?.message?.content;
    if (!text) return { ok: false, error: 'Resposta vazia do provedor.' };
    return { ok: true, text };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function callAnthropic(cfg: AIProviderConfig, prompt: string, system?: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const base = cfg.base_url?.replace(/\/$/, '') || 'https://api.anthropic.com/v1';
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.api_key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: cfg.max_tokens ?? 2048,
        ...(cfg.temperature !== undefined && { temperature: cfg.temperature }),
        ...(cfg.top_p !== undefined && { top_p: cfg.top_p }),
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content: prompt }],
        ...(cfg.extraParams || {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
    const text = data?.content?.[0]?.text;
    if (!text) return { ok: false, error: 'Resposta vazia do provedor.' };
    return { ok: true, text };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function callGemini(cfg: AIProviderConfig, prompt: string, system?: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    const base = cfg.base_url?.replace(/\/$/, '') || 'https://generativelanguage.googleapis.com/v1beta';
    const res = await fetch(`${base}/models/${cfg.model}:generateContent?key=${cfg.api_key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ parts: [{ text: prompt }] }],
        ...((cfg.temperature !== undefined || cfg.top_p !== undefined || cfg.max_tokens !== undefined) && {
          generationConfig: {
            ...(cfg.temperature !== undefined && { temperature: cfg.temperature }),
            ...(cfg.top_p !== undefined && { topP: cfg.top_p }),
            ...(cfg.max_tokens !== undefined && { maxOutputTokens: cfg.max_tokens }),
          },
        }),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error?.message || `HTTP ${res.status}` };
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return { ok: false, error: 'Resposta vazia do provedor.' };
    return { ok: true, text };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function callVia(cfg: AIProviderConfig, prompt: string, system?: string) {
  switch (cfg.provider) {
    case 'anthropic':
      return callAnthropic(cfg, prompt, system);
    case 'gemini':
      return callGemini(cfg, prompt, system);
    default: // openai | nvidia | openrouter | opencode | custom
      return callOpenAICompatible(cfg, prompt, system);
  }
}

// ─── Rotação ─────────────────────────────────────────────────────────────────
// Mesma lógica do sistema de rotação de SMTP: tenta o primeiro provedor
// ATIVO, configurado e com cota disponível (na ordem cadastrada); qualquer
// falha (não só cota) cai pro próximo antes de desistir.
export async function callAI(opts: CallAIOptions): Promise<CallAIResult> {
  const providers = await loadProviders();
  if (providers.length === 0) {
    return { ok: false, error: 'Nenhum provedor de IA configurado. Configure em Gestão de Projeto → IA.' };
  }

  if (opts.forceProviderId) {
    const cfg = providers.find((p) => p.id === opts.forceProviderId);
    if (!cfg) return { ok: false, error: 'Provedor não encontrado.' };
    if (!isProviderConfigured(cfg)) return { ok: false, error: 'Este provedor ainda não tem chave de API/modelo preenchidos.' };
    const result = await callVia(cfg, opts.prompt, opts.system);
    if (result.ok) await bumpProviderUsage(cfg.id);
    await logUsage(opts, cfg.label, result);
    return { ...result, providerLabel: cfg.label };
  }

  const candidates = providers.filter((p) => p.active && isProviderConfigured(p));
  if (candidates.length === 0) {
    return { ok: false, error: 'Nenhum provedor de IA está configurado e ativo.' };
  }

  let lastError = 'Todos os provedores de IA configurados falharam ou esgotaram a cota diária.';
  for (const cfg of candidates) {
    if (!isProviderAvailableToday(cfg)) {
      lastError = `Provedor "${cfg.label}" esgotou a cota diária (${sentTodayFor(cfg)}/${cfg.dailyQuota}).`;
      continue;
    }
    const result = await callVia(cfg, opts.prompt, opts.system);
    if (result.ok) {
      await bumpProviderUsage(cfg.id);
      await logUsage(opts, cfg.label, result);
      return { ok: true, text: result.text, providerLabel: cfg.label };
    }
    lastError = `Provedor "${cfg.label}" falhou: ${result.error}`;
  }

  await logUsage(opts, null, { ok: false, error: lastError });
  return { ok: false, error: lastError };
}
