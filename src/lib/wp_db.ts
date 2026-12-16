import 'server-only';
// Conexão com o MySQL do WordPress (WooCommerce + Dokan) — só usado pela
// importação em Admin > Configurações > Importar do WordPress.
//
// O banco do WordPress vive no mesmo Swarm/rede overlay `feiracasa` que este
// app (serviço `mysql`, ver o docker-stack.yml do wordpress_feira), então só
// é alcançável a partir do container já implantado em produção — não do
// ambiente local de desenvolvimento.
//
// As credenciais podem vir de dois lugares, nessa ordem de prioridade:
//   1. mktplace_feira_admin_settings (chave wp_db_config) — preenchido pela
//      própria tela de importação. Nunca é lido nem gravado pelo navegador
//      diretamente: só passa por Server Actions com supabaseAdmin (service-
//      role), então não fica exposto no bundle do cliente — igual ao padrão
//      já usado pra credenciais de SMTP.
//   2. Variáveis de ambiente WP_DB_HOST/WP_DB_USER/WP_DB_PASSWORD/WP_DB_NAME
//      (docker-stack.yml / Portainer) — mantido só como fallback pra quem já
//      configurava assim antes desta tela existir.

import mysql from 'mysql2/promise';
import { supabaseAdmin } from './supabaseAdmin';

export interface WpDbConfig {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
}

const SETTINGS_KEY = 'wp_db_config';

let pool: mysql.Pool | null = null;
let poolSignature: string | null = null;

export async function getWpDbConfig(): Promise<WpDbConfig | null> {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const saved = data?.value as WpDbConfig | undefined;
  if (saved?.host && saved?.user && saved?.password && saved?.database) {
    return { ...saved, port: saved.port || '3306' };
  }

  const host = process.env.WP_DB_HOST;
  const user = process.env.WP_DB_USER;
  const password = process.env.WP_DB_PASSWORD;
  const database = process.env.WP_DB_NAME;
  const port = process.env.WP_DB_PORT || '3306';
  if (host && user && password && database) {
    return { host, port, user, password, database };
  }

  return null;
}

export async function saveWpDbConfig(config: WpDbConfig): Promise<{ error?: string }> {
  const { error } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .upsert({ key: SETTINGS_KEY, value: config, updated_at: new Date().toISOString() }, { onConflict: 'key' });

  // Invalida o pool em cache — a próxima conexão usa a config nova em vez de
  // continuar presa nas credenciais antigas até o processo reiniciar.
  if (pool) { try { pool.end(); } catch {} }
  pool = null;
  poolSignature = null;

  return { error: error?.message };
}

export async function getWpPool(): Promise<mysql.Pool> {
  const config = await getWpDbConfig();
  if (!config) {
    throw new Error(
      'Conexão com o WordPress não configurada. Preencha host/usuário/senha/banco na própria tela de importação (ou defina WP_DB_HOST, WP_DB_USER, WP_DB_PASSWORD e WP_DB_NAME nas variáveis de ambiente).'
    );
  }

  const signature = JSON.stringify(config);
  if (pool && poolSignature === signature) return pool;

  if (pool) { try { await pool.end(); } catch {} }

  pool = mysql.createPool({
    host: config.host,
    port: Number(config.port) || 3306,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: true,
    connectionLimit: 3,
    connectTimeout: 10_000,
  });
  poolSignature = signature;

  return pool;
}

export async function testWpConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    const conn = await getWpPool();
    await conn.query('SELECT 1');
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err.message };
  }
}
