import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', 'loja_config')
      .maybeSingle();

    if (error) throw error;

    const value = (data?.value ?? {}) as Record<string, any>;

    return NextResponse.json({
      success: true,
      items_per_page: typeof value.items_per_page === 'number' ? value.items_per_page : 12,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, items_per_page: 12, error: err.message });
  }
}
