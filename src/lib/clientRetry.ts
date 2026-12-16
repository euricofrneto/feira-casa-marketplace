import { supabase } from '@/lib/supabase';

/**
 * Reexecuta uma Server Action se ela falhar por "Não autorizado" — cobre a
 * corrida em que o cookie sb-access-token (setado por SupabaseSessionSync em
 * um useEffect separado) ainda não existia quando o useEffect da página
 * chamou a action, algo comum logo após F5/navegação direta. Ver
 * src/components/SupabaseSessionSync.tsx.
 *
 * Uma única reexecução com um atraso fixo se mostrou insuficiente em cold
 * loads mais lentos (getSession() do Supabase demorando mais que o delay para
 * resolver, ex.: refresh de token expirado) — por isso tenta algumas vezes
 * com backoff crescente antes de desistir. Também vimos o erro reaparecer em
 * sessões já antigas (token de acesso expirado com o usuário parado na
 * mesma tela por um tempo): esperar sozinho não ajuda nesse caso porque o
 * cookie só é reescrito quando o supabase-js efetivamente atualiza a sessão.
 * Por isso forçamos `getSession()` antes de cada nova tentativa — ele
 * resolve na hora se o token ainda é válido, ou dispara o refresh (e o
 * listener em SupabaseSessionSync reescreve o cookie) se estiver expirado.
 */
export async function withAuthRetry<T extends { success: boolean; error?: string }>(
  fn: () => Promise<T>,
  delaysMs: number[] = [300, 800, 1500]
): Promise<T> {
  let res = await fn();
  for (const delay of delaysMs) {
    if (res.success || !res.error?.toLowerCase().includes('autorizado')) break;
    await new Promise(resolve => setTimeout(resolve, delay));
    await supabase.auth.getSession();
    res = await fn();
  }
  return res;
}
