// Tipos e helpers compartilhados do sistema de rotação de provedores de
// e-mail (SMTP/SendGrid/SendPulse/Resend). Ficam fora de src/lib/email.ts e
// de qualquer arquivo 'use server' de propósito — só funções async podem
// ser exportadas por um 'use server', e este módulo é importado tanto pela
// UI (client) quanto pelo sender (server) quanto pelas Server Actions.

export type EmailEncryption = 'TLS' | 'SSL' | 'none';
export type EmailProviderType = 'custom' | 'sendgrid' | 'sendpulse' | 'resend' | 'brevo';

export interface EmailProviderConfig {
  id: string;
  label: string;
  provider: EmailProviderType;
  host: string;
  port: string;
  user: string;
  password: string;
  encryption: EmailEncryption;
  from_email: string;
  from_name: string;
  // 0 = sem limite rastreado (usa só como fallback/último recurso, nunca "esgota").
  dailyQuota: number;
  sentToday: number;
  lastResetDate: string; // 'YYYY-MM-DD' — quando sentToday foi zerado por último
  active: boolean; // desmarcar tira o provedor da rotação sem apagar as credenciais
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function makeProviderId(): string {
  return `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function newEmailProvider(): EmailProviderConfig {
  return {
    id: makeProviderId(),
    label: 'Novo Provedor',
    provider: 'custom',
    host: '',
    port: '587',
    user: '',
    password: '',
    encryption: 'TLS',
    from_email: '',
    from_name: 'Feira.Casa',
    dailyQuota: 0,
    sentToday: 0,
    lastResetDate: todayStr(),
    active: true,
  };
}

export function isProviderConfigured(p: EmailProviderConfig): boolean {
  return !!(p.host && p.user && p.password && p.from_email);
}

// Quantos e-mails esse provedor já enviou HOJE — zera automaticamente se
// lastResetDate for de um dia diferente de hoje (sem precisar de um cron).
export function sentTodayFor(p: EmailProviderConfig): number {
  return p.lastResetDate === todayStr() ? p.sentToday : 0;
}

export function isProviderAvailableToday(p: EmailProviderConfig): boolean {
  if (!p.active || !isProviderConfigured(p)) return false;
  if (p.dailyQuota <= 0) return true; // sem cota cadastrada = sempre disponível
  return sentTodayFor(p) < p.dailyQuota;
}

// Migra o formato antigo (um único objeto "smtp") para a lista de provedores,
// preservando as credenciais que já estavam salvas.
export function migrateLegacySmtpConfig(smtp: Record<string, any>): EmailProviderConfig {
  return {
    id: 'legacy',
    label: 'Servidor Principal',
    provider: smtp.provider || 'custom',
    host: smtp.host || '',
    port: smtp.port || '587',
    user: smtp.user || '',
    password: smtp.password || '',
    encryption: smtp.encryption || 'TLS',
    from_email: smtp.from_email || '',
    from_name: smtp.from_name || 'Feira.Casa',
    dailyQuota: 0,
    sentToday: 0,
    lastResetDate: todayStr(),
    active: true,
  };
}

export const PROVIDER_PRESETS: Record<Exclude<EmailProviderType, 'custom'>, { host: string; port: string; user?: string; defaultQuota: number }> = {
  sendgrid: { host: 'smtp.sendgrid.net', port: '587', user: 'apikey', defaultQuota: 100 },
  sendpulse: { host: 'smtp-pulse.com', port: '587', defaultQuota: 0 },
  resend: { host: 'smtp.resend.com', port: '587', user: 'resend', defaultQuota: 100 },
  brevo: { host: 'smtp-relay.brevo.com', port: '587', defaultQuota: 300 },
};
