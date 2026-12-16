import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email';
import { requireAdmin } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Não autorizado.' }, { status: 401 });
  }

  try {
    const { to, subject, html, text, providerId } = await req.json();

    if (!to || !subject || !html) {
      return NextResponse.json(
        { error: 'Campos obrigatórios: to, subject, html' },
        { status: 400 }
      );
    }

    // sendEmail() já grava o log (mktplace_feira_email_logs) internamente —
    // sem templateKey aqui, então este teste manual aparece nas métricas
    // separado dos envios reais de cada template.
    const result = await sendEmail({ to, subject, html, text, forceProviderId: providerId });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({ ok: true, providerLabel: result.providerLabel });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
