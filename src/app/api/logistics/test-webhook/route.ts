import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const { url, headerName, headerValue, body } = await request.json();

    if (!url) return NextResponse.json({ success: false, error: 'url obrigatória' }, { status: 400 });

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (headerName && headerValue) {
      headers[headerName] = headerValue;
    }

    const testBody = body ?? JSON.stringify({
      ref: 'TESTE-N8N', orderId: 'test-n8n-0000', detalhes: 'Teste n8n Feira.Casa', valor: 0,
      nome: 'Cliente Teste', tel: '61999999999',
    });

    const response = await fetch(url, { method: 'POST', headers, body: testBody });
    const text = await response.text();
    let data: any;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }

    return NextResponse.json({ success: response.ok, status: response.status, data });
  } catch (error: any) {
    const status = /Não autorizado|Acesso negado|Sessão inválida/.test(error.message) ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}
