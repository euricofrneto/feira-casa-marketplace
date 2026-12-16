import 'server-only';
import nodemailer from 'nodemailer';
import { supabaseAdmin } from './supabaseAdmin';
import {
  type EmailProviderConfig,
  isProviderConfigured,
  isProviderAvailableToday,
  sentTodayFor,
  todayStr,
  migrateLegacySmtpConfig,
} from './email_providers';

const SETTINGS_KEY = 'smtp_config';

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  // Força o envio por um provedor específico (usado pelo botão "Testar" de
  // cada card, na tela de admin) — ignora rotação e checagem de cota.
  forceProviderId?: string;
  // Chave do template (ex: 'confirmacao_pedido') pra métricas de
  // Comunicação > Métricas — omitido em envios manuais/de teste.
  templateKey?: string;
}

async function logEmailAttempt(opts: SendEmailOptions, status: 'sent' | 'failed', providerResponse?: string) {
  try {
    await supabaseAdmin.from('mktplace_feira_email_logs').insert({
      to_email: opts.to,
      subject: opts.subject,
      status,
      provider_response: providerResponse || null,
      template_key: opts.templateKey || null,
    });
  } catch {
    // Nunca deixa a falha de log quebrar o envio em si
  }
}

async function loadProviders(): Promise<EmailProviderConfig[]> {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const value = data?.value as { providers?: EmailProviderConfig[]; smtp?: Record<string, any> } | undefined;
  if (value?.providers?.length) return value.providers;
  if (value?.smtp) return [migrateLegacySmtpConfig(value.smtp)];
  return [];
}

// Read-modify-write pontual só no contador do provedor que acabou de enviar
// — não sobrescreve o resto da config (templates, outros provedores).
async function bumpProviderUsage(providerId: string) {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const value = (data?.value as { providers?: EmailProviderConfig[] }) || {};
  if (!value.providers?.length) return;

  const today = todayStr();
  const providers = value.providers.map(p =>
    p.id === providerId
      ? { ...p, sentToday: sentTodayFor(p) + 1, lastResetDate: today }
      : p
  );

  await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .upsert({ key: SETTINGS_KEY, value: { ...value, providers }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
}

// Checa o toggle "ativado/desativado" salvo em Admin > Configurações > SMTP >
// Templates, pra e-mails não-críticos (ex: confirmação de pedido). Nunca use
// isto para gatear e-mails de autenticação (recuperação de senha, OTP) — esses
// não podem depender de um checkbox de marketing.
export async function isEmailTemplateEnabled(templateKey: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();

  const templates = (data?.value as { templates?: Record<string, boolean> })?.templates;
  return templates?.[templateKey] ?? true;
}

// Assunto/HTML customizado salvo em Admin > Comunicação > E-mail & SMTP >
// Templates de E-mail (mesma chave smtp_config, campo "templateContent").
// Cada template real (confirmacao_pedido, recuperacao_senha) checa aqui
// antes de usar o HTML padrão embutido no código.
type EmailTemplateOverride = { subject?: string; html?: string };

async function loadTemplateOverride(key: string): Promise<EmailTemplateOverride | null> {
  const { data } = await supabaseAdmin
    .from('mktplace_feira_admin_settings')
    .select('value')
    .eq('key', SETTINGS_KEY)
    .maybeSingle();
  const content = (data?.value as { templateContent?: Record<string, EmailTemplateOverride> })?.templateContent;
  return content?.[key] || null;
}

function fillVars(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

async function sendVia(cfg: EmailProviderConfig, opts: SendEmailOptions): Promise<{ ok: boolean; error?: string }> {
  const port = parseInt(cfg.port) || 587;
  const secure = cfg.encryption === 'SSL';

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port,
    secure,
    auth: { user: cfg.user, pass: cfg.password },
    ...(cfg.encryption === 'none' && { tls: { rejectUnauthorized: false } }),
  });

  try {
    await transporter.sendMail({
      from: `"${cfg.from_name}" <${cfg.from_email}>`,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text ?? opts.html.replace(/<[^>]+>/g, ''),
    });
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

// Rotação: manda pelo primeiro provedor ATIVO, configurado e com cota diária
// disponível (na ordem em que foram cadastrados). Se o envio falhar por
// qualquer motivo (não só cota — também erro de auth/conexão), tenta o
// próximo da lista antes de desistir. Cada envio bem-sucedido conta pra cota
// daquele provedor específico.
async function sendEmailInner(opts: SendEmailOptions): Promise<{ ok: boolean; error?: string; providerLabel?: string }> {
  const providers = await loadProviders();
  if (providers.length === 0) {
    return { ok: false, error: 'SMTP não configurado. Configure em Admin → Configurações → SMTP.' };
  }

  if (opts.forceProviderId) {
    const cfg = providers.find(p => p.id === opts.forceProviderId);
    if (!cfg) return { ok: false, error: 'Provedor não encontrado.' };
    if (!isProviderConfigured(cfg)) return { ok: false, error: 'Este provedor ainda não tem host/usuário/senha/remetente preenchidos.' };
    const result = await sendVia(cfg, opts);
    if (result.ok) await bumpProviderUsage(cfg.id);
    return { ...result, providerLabel: cfg.label };
  }

  const candidates = providers.filter(p => p.active && isProviderConfigured(p));
  if (candidates.length === 0) {
    return { ok: false, error: 'Nenhum provedor de e-mail está configurado e ativo.' };
  }

  let lastError = 'Todos os provedores de e-mail configurados falharam ou esgotaram a cota diária.';
  for (const cfg of candidates) {
    if (!isProviderAvailableToday(cfg)) {
      lastError = `Provedor "${cfg.label}" esgotou a cota diária (${sentTodayFor(cfg)}/${cfg.dailyQuota}).`;
      continue;
    }
    const result = await sendVia(cfg, opts);
    if (result.ok) {
      await bumpProviderUsage(cfg.id);
      return { ok: true, providerLabel: cfg.label };
    }
    lastError = `Provedor "${cfg.label}" falhou: ${result.error}`;
  }

  return { ok: false, error: lastError };
}

// Rotação: manda pelo primeiro provedor ATIVO, configurado e com cota diária
// disponível (na ordem em que foram cadastrados). Se o envio falhar por
// qualquer motivo (não só cota — também erro de auth/conexão), tenta o
// próximo da lista antes de desistir. Cada envio bem-sucedido conta pra cota
// daquele provedor específico.
//
// Todo envio passa por aqui — inclusive os reais (confirmação de pedido em
// notify.ts, recuperação de senha/cadastro no auth email-hook) — por isso o
// log em mktplace_feira_email_logs vive neste ponto único, não espalhado
// pelos chamadores (antes só o botão "Testar" logava alguma coisa).
export async function sendEmail(opts: SendEmailOptions): Promise<{ ok: boolean; error?: string; providerLabel?: string }> {
  const result = await sendEmailInner(opts);
  await logEmailAttempt(
    opts,
    result.ok ? 'sent' : 'failed',
    result.ok ? (result.providerLabel ? `Enviado via: ${result.providerLabel}` : undefined) : result.error
  );
  return result;
}

// ─── HTML Templates ───────────────────────────────────────────────────────────

const baseLayout = (content: string) => `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { margin: 0; padding: 0; background: #f4f6f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: #0e6b17; padding: 36px 40px; }
    .header h1 { margin: 0; color: #ffffff; font-size: 22px; font-weight: 900; letter-spacing: -0.5px; }
    .header p { margin: 4px 0 0; color: rgba(255,255,255,0.75); font-size: 13px; }
    .body { padding: 40px; }
    .cta { display: inline-block; background: #0e6b17; color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 14px; font-weight: 800; font-size: 15px; margin: 24px 0; }
    .footer { background: #f4f6f0; padding: 24px 40px; text-align: center; color: #8a9489; font-size: 12px; }
    h2 { color: #1b1c19; font-size: 24px; font-weight: 900; margin: 0 0 12px; }
    p { color: #404940; font-size: 15px; line-height: 1.6; margin: 0 0 16px; }
    .code { background: #f0f7f0; border: 2px dashed #0e6b17; border-radius: 12px; padding: 20px; text-align: center; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #0e6b17; margin: 24px 0; }
    .divider { height: 1px; background: #efeee9; margin: 28px 0; }
    .warning { background: #fff8f0; border-left: 4px solid #ff8c00; border-radius: 8px; padding: 14px 18px; font-size: 13px; color: #7a4800; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>🌿 Feira.Casa</h1>
      <p>Produtos frescos do produtor para você</p>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Feira.Casa — Todos os direitos reservados</p>
      <p>Você recebeu este e-mail pois tem uma conta na plataforma.</p>
    </div>
  </div>
</body>
</html>`;

export const emailTemplates = {
  confirmacao_cadastro: async (name: string, link: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = 'Confirme seu e-mail — Feira.Casa';
    const override = await loadTemplateOverride('confirmacao_cadastro');
    const vars = { nome: name || 'bem-vindo(a)', link };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Confirme seu e-mail</h2>
        <p>Olá, <strong>${name || 'bem-vindo(a)'}</strong>! 🎉</p>
        <p>Clique no botão abaixo para confirmar seu e-mail e ativar sua conta na Feira.Casa.</p>
        <a href="${link}" class="cta">Confirmar meu e-mail</a>
        <div class="divider"></div>
        <div class="warning">⏱ Este link expira em 24 horas. Se você não criou esta conta, ignore este e-mail.</div>
      `),
    };
  },

  // "Recuperação de Senha" é SEMPRE ativo (nunca dá pra desligar o envio,
  // é crítico de segurança) mas o conteúdo/HTML pode ser customizado pelo
  // admin — daí ser async (precisa ler o override do banco) e devolver
  // {subject, html} em vez de só a string HTML.
  recuperacao_senha: async (link: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = 'Redefinir sua senha — Feira.Casa';
    const override = await loadTemplateOverride('recuperacao_senha');
    const vars = { link };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Redefinir sua senha</h2>
        <p>Recebemos um pedido para redefinir a senha da sua conta na Feira.Casa.</p>
        <a href="${link}" class="cta">Redefinir minha senha</a>
        <div class="divider"></div>
        <p>Se você não solicitou a redefinição de senha, ignore este e-mail — sua conta está segura.</p>
        <div class="warning">⏱ Este link é válido por apenas 1 hora.</div>
      `),
    };
  },

  otp: async (code: string, action: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = 'Seu código de verificação — Feira.Casa';
    const override = await loadTemplateOverride('otp');
    const vars = { codigo: code, acao: action || 'confirmar sua identidade' };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Seu código de verificação</h2>
        <p>Use o código abaixo para ${action || 'confirmar sua identidade'}:</p>
        <div class="code">${code}</div>
        <div class="warning">⏱ Este código expira em 10 minutos. Não compartilhe com ninguém.</div>
      `),
    };
  },

  confirmacao_pedido: async (orderId: string, total: string, items: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = `Pedido #${orderId} recebido — Feira.Casa`;
    const override = await loadTemplateOverride('confirmacao_pedido');
    // "itens" fica como HTML puro (lista de produtos já formatada pelo
    // chamador) — as outras variáveis são texto simples.
    const vars = { numero_pedido: orderId, total, itens: items };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Pedido confirmado! 🛒</h2>
        <p>Seu pedido <strong>#${orderId}</strong> foi recebido e está sendo preparado.</p>
        ${items}
        <div class="divider"></div>
        <p><strong>Total: ${total}</strong></p>
        <p>Você pode acompanhar o status do seu pedido na plataforma.</p>
      `),
    };
  },

  boas_vindas: async (name: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = 'Bem-vindo(a) à Feira.Casa!';
    const override = await loadTemplateOverride('boas_vindas');
    const vars = { nome: name };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Bem-vindo(a) à Feira.Casa! 🌿</h2>
        <p>Olá, <strong>${name}</strong>! Estamos felizes em ter você com a gente.</p>
        <p>Na Feira.Casa você encontra produtos frescos direto de produtores locais, com entrega rápida e qualidade garantida.</p>
        <a href="${process.env.NEXT_PUBLIC_SITE_URL || 'https://feira.casa'}" class="cta">Explorar a feira</a>
      `),
    };
  },

  aprovacao_feirante: async (name: string): Promise<{ subject: string; html: string }> => {
    const defaultSubject = 'Sua conta foi aprovada — Feira.Casa';
    const override = await loadTemplateOverride('aprovacao_feirante');
    const vars = { nome: name };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Sua conta foi aprovada! 🎉</h2>
        <p>Olá, <strong>${name}</strong>! Boas notícias: sua conta como feirante foi aprovada na Feira.Casa.</p>
        <p>Você já pode acessar seu portal, cadastrar seus produtos e começar a vender.</p>
        <a href="${process.env.NEXT_PUBLIC_SITE_URL || 'https://feira.casa'}/portal/feirante" class="cta">Acessar meu portal</a>
      `),
    };
  },

  repasse_autorizado: async (params: {
    producerName: string;
    orderId: string;
    grossAmount: string;
    platformFee: string;
    netAmount: string;
    authorizedAt: string;
    pixKey?: string;
    itemsHtml: string;
  }): Promise<{ subject: string; html: string }> => {
    const defaultSubject = `Repasse liberado — Pedido #${params.orderId} — Feira.Casa`;
    const override = await loadTemplateOverride('repasse_autorizado');
    const vars = { nome: params.producerName, numero_pedido: params.orderId, valor_bruto: params.grossAmount, taxa: params.platformFee, valor_liquido: params.netAmount };
    if (override?.html) {
      return {
        subject: override.subject ? fillVars(override.subject, vars) : defaultSubject,
        html: baseLayout(fillVars(override.html, vars)),
      };
    }
    return {
      subject: defaultSubject,
      html: baseLayout(`
        <h2>Repasse autorizado! 💸</h2>
        <p>Olá, <strong>${params.producerName}</strong>!</p>
        <p>O repasse referente ao pedido <strong>#${params.orderId}</strong> foi liberado pela plataforma Feira.Casa.</p>

        <div style="background:#f0f7f0;border-radius:16px;padding:24px;margin:24px 0;">
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
            <tr>
              <td style="padding:8px 0;color:#404940;font-size:14px;">Valor bruto das vendas</td>
              <td style="padding:8px 0;color:#1b1c19;font-size:14px;font-weight:700;text-align:right;">${params.grossAmount}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#404940;font-size:14px;">Taxa da plataforma</td>
              <td style="padding:8px 0;color:#c0392b;font-size:14px;font-weight:700;text-align:right;">- ${params.platformFee}</td>
            </tr>
            <tr>
              <td style="padding:12px 0 8px;color:#1b1c19;font-size:16px;font-weight:900;border-top:1px solid #d4e8d4;">Repasse líquido</td>
              <td style="padding:12px 0 8px;color:#0e6b17;font-size:18px;font-weight:900;text-align:right;border-top:1px solid #d4e8d4;">${params.netAmount}</td>
            </tr>
          </table>
        </div>

        ${params.itemsHtml}

        <div class="divider"></div>
        ${params.pixKey ? `<p>O valor será enviado para a chave PIX: <strong>${params.pixKey}</strong></p>` : ''}
        <p style="font-size:13px;color:#6b7280;">Data de autorização: ${params.authorizedAt}</p>
        <a href="${process.env.NEXT_PUBLIC_SITE_URL || 'https://feira.casa'}/portal/feirante" class="cta">Ver meu portal</a>
      `),
    };
  },
};
