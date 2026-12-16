import { createBrowserClient } from '@supabase/ssr';

// Lê config injetada pelo layout.tsx via window.__FEIRA_CONFIG__ (valores de
// runtime do servidor) com fallback para as variáveis baked na build.
// Isso permite que a URL e a anon key sejam trocadas no Portainer sem rebuild.
function getPublicConfig() {
  if (typeof window !== 'undefined') {
    const cfg = (window as { __FEIRA_CONFIG__?: { supabaseUrl?: string; supabaseAnonKey?: string } }).__FEIRA_CONFIG__;
    if (cfg?.supabaseUrl) return { url: cfg.supabaseUrl, key: cfg.supabaseAnonKey || '' };
  }
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  };
}

const { url: supabaseUrl, key: supabaseAnonKey } = getPublicConfig();

// Cliente público — respeita RLS, usa JWT do usuário logado.
// Usa createBrowserClient (@supabase/ssr) em vez de createClient para que a
// sessão seja gravada em cookies, não só no localStorage — o proxy.ts (que
// protege /admin e /portal) lê a sessão via cookies através do
// createServerClient, então sem isso o login nunca é reconhecido pelo proxy
// e o usuário é sempre redirecionado de volta para a tela de login.
// SEM 'server-only' de propósito: este arquivo é seguro em Client Components
// (só expõe o cliente anônimo, RLS-gated). O cliente admin (service-role)
// mora isolado em @/lib/supabaseAdmin, que sim tem 'server-only'.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);

// Alias mantido para compatibilidade com imports existentes
export const supabasePublic = supabase;

// Reexportado por compatibilidade — o valor real vive em @/lib/supabaseAdmin
// (server-only). Reexportar aqui reintroduziria o problema (um Client
// Component importando QUALQUER coisa deste arquivo voltaria a puxar o
// módulo admin para o bundle), então isso é proposital: NÃO reexportar.
// Importe supabaseAdmin direto de '@/lib/supabaseAdmin' nos arquivos server-only.

export const TABLE_PREFIX = 'mktplace_feira_';
export const getTableName = (name: string) => `${TABLE_PREFIX}${name}`;
