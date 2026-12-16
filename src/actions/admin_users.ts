'use server';
import 'server-only';

// All DB reads happen server-side where SUPABASE_SERVICE_ROLE_KEY is available
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';
import { sendEmail } from '@/lib/email';

export async function fetchAllUsersAction() {
  try {
    await requireAdmin();
    const [b2cRes, partnersRes] = await Promise.all([
      supabaseAdmin
        .from(getTableName('userb2c'))
        .select('*')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from(getTableName('partners'))
        .select('*')
        .order('created_at', { ascending: false }),
    ]);

    return {
      success: true,
      b2c: b2cRes.data || [],
      partners: partnersRes.data || [],
      errors: {
        b2c: b2cRes.error?.message || null,
        partners: partnersRes.error?.message || null,
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message, b2c: [], partners: [], errors: { b2c: err.message, partners: null } };
  }
}

export async function updateUserStatusAction(
  userId: string,
  userKind: 'UC' | 'US' | 'UR',
  newStatus: string
) {
  const admin = await requireAdmin();
  const table = userKind === 'UC' ? getTableName('userb2c') : getTableName('partners');
  const value = newStatus === 'active' ? 'approved' : newStatus;
  const { error } = await supabaseAdmin.from(table).update({ status: value }).eq('id', userId);
  if (!error) {
    await logAuditAction({
      user_id: admin.id,
      action: 'UPDATE_USER_STATUS',
      module: 'USUARIOS',
      details: { user_id: userId, user_kind: userKind, status: value },
    });
  }
  return { success: !error, error: error?.message };
}

export async function toggleSponsorAction(
  userId: string,
  userKind: 'UC' | 'US' | 'UR',
  isSponsored: boolean
) {
  await requireAdmin();
  const table = userKind === 'UC' ? getTableName('userb2c') : getTableName('partners');
  const { error } = await supabaseAdmin.from(table).update({ is_sponsored: isSponsored }).eq('id', userId);
  return { success: !error, error: error?.message };
}

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let pass = 'Feira@';
  for (let i = 0; i < 6; i++) pass += chars[Math.floor(Math.random() * chars.length)];
  return pass;
}

const LOGIN_URL: Record<string, string> = {
  UC: 'https://feira.casa/logincliente',
  US: 'https://feira.casa/cadastro/feirante?view=login',
  UR: 'https://feira.casa/cadastro/chef',
};

function buildRecoveryLinkEmail(displayName: string, email: string, recoveryLink: string, userKind?: string): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { margin: 0; padding: 0; background: #f4f6f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: #0e6b17; padding: 36px 40px; }
    .header h1 { margin: 0; color: #ffffff; font-size: 22px; font-weight: 900; }
    .header p { margin: 4px 0 0; color: rgba(255,255,255,0.75); font-size: 13px; }
    .body { padding: 40px; }
    .cta { display: inline-block; background: #0e6b17; color: #ffffff; text-decoration: none; padding: 16px 32px; border-radius: 14px; font-weight: 800; font-size: 15px; margin: 24px 0; }
    .footer { background: #f4f6f0; padding: 24px 40px; text-align: center; color: #8a9489; font-size: 12px; }
    h2 { color: #1b1c19; font-size: 24px; font-weight: 900; margin: 0 0 12px; }
    p { color: #404940; font-size: 15px; line-height: 1.6; margin: 0 0 16px; }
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
    <div class="body">
      <h2>Olá, ${displayName}!</h2>
      <p>Um administrador da Feira.Casa solicitou a redefinição do acesso à sua conta. Clique no botão abaixo para criar uma nova senha:</p>
      <a href="${recoveryLink}" class="cta">Redefinir minha senha</a>
      <p style="font-size:13px;color:#6b7280;">Se o botão não funcionar, copie e cole este link no navegador:<br/><span style="word-break:break-all;color:#0e6b17;">${recoveryLink}</span></p>
      <div class="divider"></div>
      <div class="warning">🔒 Este link expira em 1 hora e só pode ser usado uma vez. Se você não solicitou o acesso, ignore este e-mail.</div>
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Feira.Casa — Todos os direitos reservados</p>
    </div>
  </div>
</body>
</html>`;
}

export async function resetUserPasswordAction(userId: string, email: string, userName: string | null, userKind?: string) {
  try {
  const admin = await requireAdmin();
  const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId);
  const currentMeta = userData?.user?.user_metadata || {};

  const tempPassword = generateTempPassword();

  // Passo 1: confirmar e-mail + reparar identities via SQL antes do update
  const { data: confirmResult, error: confirmError } = await supabaseAdmin.rpc('admin_confirm_user_email', { p_user_id: userId });
  if (confirmError) console.warn('[resetPassword] admin_confirm_user_email:', confirmError.message);
  else console.log('[resetPassword] admin_confirm_user_email:', confirmResult);

  // Passo 2: definir senha via Admin API (gera hash argon2id correto)
  let { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    password: tempPassword,
    email_confirm: true,
    user_metadata: { ...currentMeta, must_change_password: true },
  });
  if (updateError) console.warn('[resetPassword] tentativa1 falhou:', updateError.message);

  if (updateError) {
    const { error: retryError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: tempPassword,
      email_confirm: true,
    });
    if (retryError) {
      console.warn('[resetPassword] tentativa2 falhou:', retryError.message);
      // Admin API falhou em ambas tentativas.
      // NÃO usa fallback SQL com bcrypt — é incompatível com argon2id do Supabase moderno.
      // Gera link de recuperação por e-mail como última alternativa confiável.
      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: 'recovery',
        email,
      });
      if (linkError) {
        console.error('[resetPassword] generateLink falhou:', linkError.message);
        return { success: false, error: `Falha ao redefinir senha: ${linkError.message}` };
      }
      const recoveryLink = linkData.properties.action_link;
      const displayName = userName || email;
      const recoveryHtml = buildRecoveryLinkEmail(displayName, email, recoveryLink, userKind);
      const recoveryResult = await sendEmail({ to: email, subject: 'Redefina sua senha — Feira.Casa', html: recoveryHtml, templateKey: 'reset_senha_link' });
      console.log('[resetPassword] recovery link email:', recoveryResult.ok, recoveryResult.error || 'ok');
      await logAuditAction({ user_id: admin.id, action: 'RESET_USER_PASSWORD', module: 'USUARIOS', details: { user_id: userId, email, method: 'recovery_link' } });
      return { success: true, tempPassword: null, recoveryLink, emailSent: recoveryResult.ok, emailError: recoveryResult.ok ? undefined : (recoveryResult.error || 'Falha no envio') };
    }
    updateError = null;
  }

  const displayName = userName || email;
  const html = `<!DOCTYPE html>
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
    .divider { height: 1px; background: #efeee9; margin: 28px 0; }
    .warning { background: #fff8f0; border-left: 4px solid #ff8c00; border-radius: 8px; padding: 14px 18px; font-size: 13px; color: #7a4800; }
    .credentials { background: #f0f7f0; border: 2px solid #0e6b17; border-radius: 16px; padding: 24px; margin: 24px 0; }
    .credentials p { margin: 0 0 8px; font-size: 13px; color: #5a6b59; }
    .credentials p:last-child { margin: 0; }
    .credentials strong { color: #0e6b17; font-size: 18px; font-family: monospace; letter-spacing: 2px; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>🌿 Feira.Casa</h1>
      <p>Produtos frescos do produtor para você</p>
    </div>
    <div class="body">
      <h2>Olá, ${displayName}!</h2>
      <p>Um administrador da Feira.Casa redefiniu o acesso à sua conta. Use as credenciais abaixo para entrar:</p>
      <div class="credentials">
        <p>E-mail: <strong>${email}</strong></p>
        <p>Senha temporária: <strong>${tempPassword}</strong></p>
      </div>
      <a href="${LOGIN_URL[userKind ?? 'US'] ?? LOGIN_URL.US}" class="cta">Acessar o Painel</a>
      <p>Ao entrar, você será solicitado a criar uma nova senha permanente.</p>
      <div class="divider"></div>
      <div class="warning">🔒 Por segurança, troque sua senha assim que acessar o painel. Se você não solicitou este acesso, entre em contato com o suporte.</div>
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Feira.Casa — Todos os direitos reservados</p>
      <p>Você recebeu este e-mail pois tem uma conta na plataforma.</p>
    </div>
  </div>
</body>
</html>`;

  const result = await sendEmail({
    to: email,
    subject: 'Sua senha temporária — Feira.Casa',
    html,
    templateKey: 'reset_senha_admin',
  });
  console.log('[resetPassword] sendEmail result:', result.ok, result.error || result.providerLabel || 'ok');

  await logAuditAction({
    user_id: admin.id,
    action: 'RESET_USER_PASSWORD',
    module: 'USUARIOS',
    details: { user_id: userId, email },
  });

  // Sempre retorna a senha — se o e-mail falhou o admin ainda consegue ver e entregar manualmente
  return { success: true, tempPassword, emailSent: result.ok, emailError: result.ok ? undefined : (result.error || 'Falha no envio do e-mail') };
  } catch (err: any) {
    console.error('[resetPassword] uncaught error:', err);
    return { success: false, error: err.message || 'Erro interno ao redefinir senha.' };
  }
}
