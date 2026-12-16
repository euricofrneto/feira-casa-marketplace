import { NextRequest, NextResponse } from 'next/server';
import { fetchSiteSettings } from '@/lib/database';

export const revalidate = 3600;

export async function GET(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const resolvedParams = await params;
  console.log('[API Assets] Requisitando asset:', resolvedParams.type);
  
  const paramType = resolvedParams.type;
  try {
    const settings = await fetchSiteSettings();

    if (paramType === 'logo') {
      const logoUrl = settings['site_logo_url'];
      if (logoUrl) {
        return NextResponse.redirect(logoUrl, { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
      }
      return NextResponse.redirect(new URL('/Logo-feira.png', req.url), { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
    }

    if (paramType === 'favicon') {
      const faviconUrl = settings['site_favicon_url'];
      if (faviconUrl) {
        return NextResponse.redirect(faviconUrl, { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
      }
      return NextResponse.redirect(new URL('/favicon.ico', req.url), { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
    }

    return new NextResponse('Asset type not found', { status: 404 });
  } catch (error) {
    console.error('[API Assets] Error:', error);
    if (paramType === 'logo') {
      return NextResponse.redirect(new URL('/Logo-feira.png', req.url), { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
    }
    if (paramType === 'favicon') {
      return NextResponse.redirect(new URL('/favicon.ico', req.url), { status: 302, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } });
    }
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
