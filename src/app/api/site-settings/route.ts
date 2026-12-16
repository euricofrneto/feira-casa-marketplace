import { NextRequest, NextResponse } from 'next/server';
import { fetchSiteSettings, syncSiteSettings } from '@/lib/database';
import { requireAdmin } from '@/lib/auth';

// GET — retorna todas as configurações do site (leitura pública)
export async function GET() {
  console.log("STARTING GET /api/site-settings");
  console.log("SUPABASE URL:", process.env.NEXT_PUBLIC_SUPABASE_URL);
  try {
    const settings = await fetchSiteSettings();
    console.log("FETCHED SETTINGS:", settings);
    return NextResponse.json({ success: true, data: settings });
  } catch (error: any) {
    console.log("ERROR IN GET:", error);
    // Em caso de erro (ex: banco offline), retornar fallback vazio para não travar a UI
    return NextResponse.json({ success: false, data: {}, error: error.message }, { status: 200 });
  }
}

// POST — salva configurações (usado pelo painel admin)
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();

    const body = await req.json();

    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Payload inválido' }, { status: 400 });
    }

    const result = await syncSiteSettings(body as Record<string, string>);

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    const status = /Não autorizado|Acesso negado|Sessão inválida/.test(error.message) ? 401 : 500;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}