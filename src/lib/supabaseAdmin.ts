import 'server-only';
import { createClient } from '@supabase/supabase-js';

// Isolado num arquivo próprio de propósito: supabase.ts também exporta o
// cliente anônimo (seguro no browser), e um módulo só pode ser 100% marcado
// server-only se TUDO nele for server-only — misturar os dois no mesmo
// arquivo fazia o bundler incluir a construção do client admin (com a
// service-role key) no bundle do navegador sempre que qualquer outra
// exportação daquele arquivo era usada por um Client Component, mesmo sem
// nunca chamar supabaseAdmin de verdade.
// SUPABASE_URL (sem NEXT_PUBLIC_) é lida em runtime do ambiente — não fica
// gravada no bundle do Next.js. Isso permite trocar a URL no Portainer sem
// precisar fazer um novo docker build. NEXT_PUBLIC_SUPABASE_URL fica como
// fallback para dev local sem a variável extra.
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAdminKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Cliente admin — bypassa RLS via service_role key.
// storageKey isolado impede que o GoTrueClient leia a sessão do cliente público
// (que ficaria sobrescrevendo o Bearer token e causando erros de RLS).
export const supabaseAdmin = createClient(supabaseUrl, supabaseAdminKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'supabase-admin-no-session',
  },
});
