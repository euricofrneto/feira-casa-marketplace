import { NextRequest, NextResponse } from 'next/server';
import { callIntegrationApi } from '@/lib/logistics';
import { requireAdmin } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const { platformId, requestId, params } = await request.json();

    if (!platformId || !requestId) {
      return NextResponse.json({ success: false, error: 'platformId e requestId são obrigatórios.' }, { status: 400 });
    }

    const result = await callIntegrationApi(platformId, requestId, params ?? {});
    return NextResponse.json(result);
  } catch (error: any) {
    const status = /Não autorizado|Acesso negado|Sessão inválida/.test(error.message) ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
