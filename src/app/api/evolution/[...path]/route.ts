import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';

async function proxyRequest(req: NextRequest, params: { path: string[] }) {
  try {
    await requireAdmin();
  } catch (error: any) {
    console.error('[proxyRequest] requireAdmin failed:', error.message);
    return NextResponse.json({ error: error.message }, { status: 401 });
  }

  const { path } = await params;
  const targetBase = req.headers.get('x-evo-url') || 'http://localhost:4000';
  const apikey = req.headers.get('x-evo-key') || '';

  let targetUrl: URL;
  try {
    targetUrl = new URL(targetBase);
  } catch {
    return NextResponse.json({ error: 'x-evo-url inválida' }, { status: 400 });
  }
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return NextResponse.json({ error: 'Protocolo não permitido para x-evo-url' }, { status: 400 });
  }

  const endpoint = '/' + path.join('/');

  let body: string | undefined;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    body = await req.text();
  }

  let res: Response;
  try {
    res = await fetch(`${targetBase}${endpoint}`, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        apikey,
      },
      body: body || undefined,
      signal: AbortSignal.timeout(10000),
    });
  } catch (err: any) {
    console.error('[proxyRequest] fetch to Evolution failed:', err.message);
    return NextResponse.json(
      { error: `Não foi possível conectar à Evolution GO em ${targetBase}. Verifique se o servidor está rodando.` },
      { status: 502 }
    );
  }

  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }

  if (!res.ok) {
    console.error(`[proxyRequest] Evolution API returned ${res.status}:`, json);
  }

  return NextResponse.json(json, { status: res.status });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await ctx.params);
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await ctx.params);
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await ctx.params);
}
export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, await ctx.params);
}
