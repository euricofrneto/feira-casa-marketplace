/**
 * Supabase Auth Hook — Send Email
 *
 * Configure no Supabase Dashboard:
 *   Authentication → Hooks → Send Email
 *   URL: https://[seu-dominio]/api/auth/email-hook
 *
 * Este endpoint intercepta TODOS os e-mails de autenticação do Supabase
 * (OTP, recuperação de senha, confirmação de cadastro, magic link)
 * e os envia via SMTP configurado no painel admin.
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { sendEmail, emailTemplates } from '@/lib/email';

// Verificação de assinatura no padrão Standard Webhooks (o mesmo que Supabase
// Auth Hooks usa): secret "v1,whsec_<base64>", conteúdo assinado
// "{id}.{timestamp}.{body}", HMAC-SHA256 em base64. Sem o secret configurado
// (rollout antes da variável existir em produção), a verificação é pulada —
// assim que SUPABASE_AUTH_HOOK_SECRET existir, passa a ser obrigatória.
function verifyHookSignature(rawBody: string, headers: Headers): boolean {
  const secretEnv = process.env.SUPABASE_AUTH_HOOK_SECRET;
  if (!secretEnv) {
    console.warn('[email-hook] SUPABASE_AUTH_HOOK_SECRET não configurado — pulando verificação de assinatura.');
    return true;
  }

  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signature = headers.get('webhook-signature');
  if (!id || !timestamp || !signature) return false;

  const secretKey = secretEnv.split(',').pop()?.replace('whsec_', '') || '';
  const secretBytes = Buffer.from(secretKey, 'base64');
  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const expectedSig = crypto.createHmac('sha256', secretBytes).update(signedContent).digest('base64');
  const expected = `v1,${expectedSig}`;

  return signature.split(' ').some(sig => {
    try {
      return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    } catch {
      return false;
    }
  });
}

interface EmailHookPayload {
  user: {
    id: string;
    email: string;
    user_metadata?: { full_name?: string; name?: string };
  };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type:
      | 'signup'
      | 'recovery'
      | 'invite'
      | 'magiclink'
      | 'email_change'
      | 'reauthentication';
    site_url: string;
    token_new?: string;
    token_hash_new?: string;
  };
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!verifyHookSignature(rawBody, req.headers)) {
    return NextResponse.json({ error: 'Assinatura inválida' }, { status: 401 });
  }

  let payload: EmailHookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Payload inválido' }, { status: 400 });
  }

  const { user, email_data } = payload;
  const to = user.email;
  const name = user.user_metadata?.full_name || user.user_metadata?.name || '';
  const { email_action_type, token, token_hash, redirect_to, site_url } = email_data;

  // Prioriza o origin de redirect_to (o domínio de onde o usuário realmente
  // clicou "esqueci minha senha", enviado dinamicamente pelo client) em vez
  // da Site URL estática do Supabase Dashboard, que fica desatualizada com
  // facilidade e gera links quebrados quando diverge do domínio real.
  let baseUrl = site_url || process.env.NEXT_PUBLIC_SITE_URL || 'https://feira.casa';
  if (redirect_to) {
    try {
      baseUrl = new URL(redirect_to).origin;
    } catch {
      // redirect_to inválido/relativo — mantém o fallback acima
    }
  }

  let subject = '';
  let html = '';
  let templateKey = '';

  switch (email_action_type) {
    case 'signup': {
      const link = `${baseUrl}/auth/confirm?token_hash=${token_hash}&type=signup&next=${encodeURIComponent(redirect_to || '/account')}`;
      const tmplSignup = await emailTemplates.confirmacao_cadastro(name, link);
      subject = tmplSignup.subject;
      html = tmplSignup.html;
      templateKey = 'confirmacao_cadastro';
      break;
    }

    case 'recovery': {
      const link = `${baseUrl}/reset-password?token_hash=${token_hash}&type=recovery`;
      const tmpl = await emailTemplates.recuperacao_senha(link);
      subject = tmpl.subject;
      html = tmpl.html;
      templateKey = 'recuperacao_senha';
      break;
    }

    case 'magiclink': {
      const link = `${baseUrl}/auth/confirm?token_hash=${token_hash}&type=magiclink&next=${encodeURIComponent(redirect_to || '/')}`;
      const tmplMagic = await emailTemplates.otp(token, `fazer login via link`);
      subject = tmplMagic.subject;
      html = tmplMagic.html;
      templateKey = 'otp';
      break;
    }

    case 'reauthentication':
    case 'invite': {
      const tmplOtp = await emailTemplates.otp(token, email_action_type === 'invite' ? 'ativar seu convite' : 'verificar sua identidade');
      subject = tmplOtp.subject;
      html = tmplOtp.html;
      templateKey = 'otp';
      break;
    }

    case 'email_change': {
      const link = `${baseUrl}/auth/confirm?token_hash=${email_data.token_hash_new || token_hash}&type=email_change`;
      const tmplChange = await emailTemplates.confirmacao_cadastro(name, link);
      subject = tmplChange.subject;
      html = tmplChange.html;
      templateKey = 'confirmacao_cadastro';
      break;
    }

    default:
      return NextResponse.json({ error: `Tipo de e-mail desconhecido: ${email_action_type}` }, { status: 400 });
  }

  const result = await sendEmail({ to, subject, html, templateKey });

  if (!result.ok) {
    console.error('[email-hook] Falha ao enviar:', result.error);
    // Retorna 200 mesmo com erro para o Supabase não bloquear o fluxo de auth
    return NextResponse.json({ ok: false, error: result.error }, { status: 200 });
  }

  return NextResponse.json({ ok: true });
}
