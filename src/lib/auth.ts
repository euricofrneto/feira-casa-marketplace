import 'server-only';
// Server-side session/authorization helpers for Server Actions and API routes.
// Reuses the existing `sb-access-token` cookie (set client-side by
// SupabaseSessionSync) and validates it against Supabase Auth — this is a
// real JWT verification, not a client-supplied claim.
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase, getTableName } from '@/lib/supabase';

export interface SessionUser {
  id: string;
  email: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  let token = cookieStore.get('sb-access-token')?.value;
  
  if (!token) {
    // Tenta encontrar o cookie padrão do Supabase (ex: sb-[project_id]-auth-token)
    const allCookies = cookieStore.getAll();
    const sbAuthCookie = allCookies.find(c => c.name.startsWith('sb-') && c.name.endsWith('-auth-token'));
    
    if (sbAuthCookie) {
      try {
        let decoded = sbAuthCookie.value;
        try { decoded = decodeURIComponent(decoded); } catch(e) {}
        
        if (decoded.startsWith('"') && decoded.endsWith('"')) {
          decoded = decoded.slice(1, -1);
        }
        
        if (decoded.startsWith('base64-')) {
          decoded = atob(decoded.replace('base64-', ''));
        }

        const parsed = JSON.parse(decoded);
        if (Array.isArray(parsed) && parsed.length > 0) token = parsed[0];
        else if (parsed && parsed.access_token) token = parsed.access_token;
        else if (typeof parsed === 'string') token = parsed;
      } catch (e) {
        console.error('[getSessionUser] Error parsing sb-auth-token:', e);
      }
    }
  }

  if (!token) {
    console.error('[getSessionUser] Token sb-access-token is MISSING in cookies:', cookieStore.getAll().map(c => c.name));
    return null;
  }

  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    console.error('[getSessionUser] getUser failed for token:', { error: error?.message, hasUser: !!user });
    return null;
  }

  return { id: user.id, email: user.email ?? null };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error('Não autorizado. Faça login para continuar.');
  return user;
}

export async function isAdminUser(user: SessionUser): Promise<boolean> {
  // Tenta buscar pelo ID (novo padrão) ou pelo E-mail (fallback legado)
  let query = supabaseAdmin.from(getTableName('admins')).select('id');
  
  if (user.email) {
    query = query.or(`id.eq.${user.id},email.eq.${user.email}`);
  } else {
    query = query.eq('id', user.id);
  }
  
  const { data: admin, error } = await query.limit(1);

  if (error) {
    console.error('[isAdminUser] Error:', error.message);
  }

  if (admin && admin.length > 0) return true;

  // Fallback temporário para não bloquear admins existentes
  // que ainda não foram migrados para a tabela mktplace_feira_admins
  const { data: profile } = await supabaseAdmin
    .from(getTableName('profiles'))
    .select('user_type')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.user_type === 'admin') {
    // Tenta migrar automaticamente para evitar o erro futuramente
    supabaseAdmin.from(getTableName('admins')).upsert({
      id: user.id,
      email: user.email || '',
      full_name: 'Admin Migrado',
      department: 'Administrativo',
      job_role: 'Admin',
      permissions: '[]',
      access_level: 'master'
    }, { onConflict: 'id' }).then();
    return true;
  }

  return false;
}

export async function isCustomer(user: SessionUser): Promise<boolean> {
  const { data: customer } = await supabaseAdmin
    .from(getTableName('customers'))
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
  
  return !!customer;
}

export async function isVendor(user: SessionUser): Promise<boolean> {
  const { data: producer } = await supabaseAdmin
    .from(getTableName('producers'))
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
    
  return !!producer;
}

export async function isFranchisee(user: SessionUser): Promise<boolean> {
  const { data: franchisee } = await supabaseAdmin
    .from(getTableName('franchisees'))
    .select('id')
    .eq('id', user.id)
    .maybeSingle();
    
  return !!franchisee;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  const isAdmin = await isAdminUser(user);
  if (!isAdmin) {
    // Busca dados para debug
    let query = supabaseAdmin.from(getTableName('admins')).select('id, email');
    if (user.email) query = query.or(`id.eq.${user.id},email.eq.${user.email}`);
    else query = query.eq('id', user.id);
    const { data: adminData } = await query.limit(1);
    
    const { data: profileData } = await supabaseAdmin
      .from(getTableName('profiles'))
      .select('user_type')
      .eq('id', user.id)
      .maybeSingle();
      
    throw new Error(`Acesso negado. Debug: userId=${user.id}, userEmail=${user.email}, adminFound=${JSON.stringify(adminData)}, profileType=${profileData?.user_type}`);
  }
  return user;
}

// Resolves the producer/vendor record id (mktplace_feira_producers.id) for a
// signed-in user. mktplace_feira_producers.id IS the auth user id directly —
// the table has no separate `user_id` column (confirmed against the live
// schema); a previous .or('id.eq....,user_id.eq....') here always errored
// on the nonexistent column, silently resolving to null.
export async function getOwnedProducerId(userId: string): Promise<string | null> {
  const { data: producer } = await supabaseAdmin
    .from(getTableName('producers'))
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  return producer?.id ?? null;
}

// Throws unless the given POS record belongs to the signed-in user.
export async function assertOwnsPos(posId: string, userId: string): Promise<void> {
  const { data: pos } = await supabaseAdmin
    .from('mktplace_feira_pos')
    .select('id, producer_id')
    .eq('id', posId)
    .maybeSingle();

  if (!pos || pos.producer_id !== userId) {
    throw new Error('Você não tem permissão para acessar este ponto de venda.');
  }
}

// Throws unless the given product belongs to the signed-in user (directly
// via producer_id, or indirectly via the POS it's linked to).
export async function assertOwnsProduct(productId: string, userId: string): Promise<void> {
  const { data: product } = await supabaseAdmin
    .from('mktplace_feira_products')
    .select('id, producer_id, pos_id')
    .eq('id', productId)
    .maybeSingle();

  if (!product) throw new Error('Produto não encontrado.');
  if (product.producer_id === userId) return;

  if (product.pos_id) {
    const { data: pos } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .select('producer_id')
      .eq('id', product.pos_id)
      .maybeSingle();
    if (pos?.producer_id === userId) return;
  }

  throw new Error('Você não tem permissão para acessar este produto.');
}
