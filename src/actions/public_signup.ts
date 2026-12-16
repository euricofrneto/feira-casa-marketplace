'use server';
import 'server-only';

// Camada de Server Actions para os formulários PÚBLICOS de cadastro
// (signup/*, cadastro/*). Esses formulários rodam ANTES ou DURANTE a criação
// da conta (supabase.auth.signUp) — normalmente o usuário ainda não tem uma
// sessão válida, então NÃO faz sentido (nem seria possível, na maioria dos
// casos) exigir requireUser()/requireAdmin() aqui: isso quebraria o próprio
// fluxo de cadastro.
//
// src/lib/database.ts tem `import 'server-only'` e importa supabaseAdmin
// internamente, então qualquer componente 'use client' que importasse essas
// funções direto quebrava o build de produção (Turbopack). Este arquivo move
// a chamada para o servidor, sem alterar quem pode fazer o quê: upsertData()
// continua usando o cliente ANON internamente (ver src/lib/database.ts), e é
// esse client anônimo — autenticado com a sessão fresca do signUp — que faz
// o RLS decidir se a escrita é permitida, exatamente como antes.
//
// Nenhum gate de auth foi adicionado: os dados gravados usam o id retornado
// pelo próprio supabase.auth.signUp() feito pelo chamador (ou, no caso do
// syncAdminRecord, o e-mail que o próprio usuário acabou de informar no
// formulário), então não há escalonamento de permissão em relação ao código
// original — apenas o mesmo upsert, agora executado no servidor.

import { syncUserProfile, upsertData, syncAdminRecord } from '@/lib/database';

export async function syncUserProfileAction(profileData: {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  user_type: string;
  [key: string]: any;
}) {
  return syncUserProfile(profileData);
}

export async function upsertDataAction(tableName: string, data: any, conflictColumn: string = 'id') {
  return upsertData(tableName, data, conflictColumn);
}

export async function syncAdminRecordAction(adminData: {
  email: string;
  full_name: string;
  department: string;
  job_role: string;
  access_level: string;
  role_id?: string;
  [key: string]: any;
}) {
  return syncAdminRecord(adminData);
}
