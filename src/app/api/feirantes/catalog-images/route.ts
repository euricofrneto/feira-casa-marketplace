import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(req: NextRequest) {
  try {
    const { titles, producer_id } = await req.json();
    if (!Array.isArray(titles) || titles.length === 0) {
      return NextResponse.json({ images: [] });
    }

    let query = supabaseAdmin
      .from('mktplace_feira_products')
      .select('title, image_url')
      .in('title', titles)
      .like('image_url', 'http%');

    // Filter by producer when provided to avoid returning another vendor's image for same title
    if (producer_id) {
      query = query.eq('producer_id', producer_id);
    }

    const { data: catalog } = await query;

    return NextResponse.json({ images: catalog || [] });
  } catch (err: any) {
    console.error('[catalog-images] error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
