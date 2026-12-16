'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { sendEmail } from '@/lib/email';

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let pass = 'Feira@';
  for (let i = 0; i < 6; i++) pass += chars[Math.floor(Math.random() * chars.length)];
  return pass;
}

function buildTempPasswordEmail(email: string, tempPassword: string, loginUrl: string): string {
  return `<!DOCTYPE html>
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
      <h2>Sua senha temporária</h2>
      <p>Uma senha temporária foi gerada para o seu acesso à Feira.Casa. Use as credenciais abaixo para entrar:</p>
      <div class="credentials">
        <p>E-mail: <strong>${email}</strong></p>
        <p>Senha temporária: <strong>${tempPassword}</strong></p>
      </div>
      <a href="${loginUrl}" class="cta">Acessar o Painel</a>
      <p>Ao entrar, você será solicitado a criar uma nova senha permanente.</p>
      <div class="divider"></div>
      <div class="warning">🔒 Por segurança, troque sua senha assim que acessar o painel. Se você não solicitou a redefinição, entre em contato com o suporte.</div>
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Feira.Casa — Todos os direitos reservados</p>
      <p>Você recebeu este e-mail pois tem uma conta na plataforma.</p>
    </div>
  </div>
</body>
</html>`;
}

// Ação pública para o fluxo "Esqueci minha senha".
// Gera senha temporária, define must_change_password: true, envia via SMTP próprio.
// Sempre retorna success:true para não revelar se o e-mail existe.
export async function requestPasswordResetAction(
  email: string,
  loginUrl = 'https://feira.casa/cadastro/feirante?view=login'
): Promise<{ success: boolean; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return { success: true };

  try {
    // Usa generateLink para encontrar o usuário pelo e-mail (Supabase NÃO envia e-mail)
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: normalizedEmail,
      options: { redirectTo: 'https://feira.casa' },
    });

    if (linkError || !linkData?.user?.id) {
      // E-mail não encontrado — retorna success sem revelar
      return { success: true };
    }

    const tempPassword = generateTempPassword();
    const currentMeta = linkData.user.user_metadata || {};

    // Envia o e-mail PRIMEIRO — só altera a senha se o envio funcionar.
    // Caso contrário o usuário fica bloqueado sem saber a nova senha.
    const emailResult = await sendEmail({
      to: normalizedEmail,
      subject: 'Sua senha temporária — Feira.Casa',
      html: buildTempPasswordEmail(normalizedEmail, tempPassword, loginUrl),
      templateKey: 'reset_senha_temporaria',
    });

    if (!emailResult.ok) {
      console.error('[requestPasswordReset] sendEmail falhou:', emailResult.error);
      return { success: false, error: emailResult.error || 'Falha ao enviar e-mail. Verifique as configurações de SMTP em Admin → Configurações → SMTP.' };
    }

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(linkData.user.id, {
      password: tempPassword,
      user_metadata: { ...currentMeta, must_change_password: true },
    });

    if (updateError) {
      console.error('[requestPasswordReset] updateUserById error:', updateError.message);
      // E-mail já foi enviado mas não conseguiu salvar a senha — situação rara
      return { success: false, error: 'E-mail enviado mas houve erro ao definir a senha temporária. Contate o suporte.' };
    }

    return { success: true };
  } catch (err: any) {
    console.error('[requestPasswordReset] error:', err?.message);
    // Retorna false para erros reais (SMTP, banco). O caso "e-mail não existe"
    // é tratado explicitamente acima com return { success: true } para não
    // revelar se o endereço está cadastrado.
    return { success: false, error: 'Erro interno ao processar a solicitação. Tente novamente.' };
  }
}
