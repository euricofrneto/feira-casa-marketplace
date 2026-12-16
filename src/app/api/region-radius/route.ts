import { NextResponse } from 'next/server';
import { fetchSiteSettings } from '@/lib/database';

// GET — retorna o raio padrão de busca configurado pelo admin
export async function GET() {
  try {
    const settings = await fetchSiteSettings();
    const radius = parseInt(settings['regiao_raio_padrao'] ?? '20', 10) || 20;
    return NextResponse.json({ success: true, radius });
  } catch (error: any) {
    return NextResponse.json({ success: false, radius: 20, error: error.message });
  }
}
