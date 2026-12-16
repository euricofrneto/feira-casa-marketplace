import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET() {
  try {
    const { data } = await supabaseAdmin
      .from('mktplace_feira_categories')
      .select('id, name, slug, icon, parent_id')
      .order('name');
    return NextResponse.json({ categories: data || [] });
  } catch (err: any) {
    console.error('[search/categories] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
