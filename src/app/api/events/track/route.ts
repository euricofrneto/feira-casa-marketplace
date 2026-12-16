import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENTS = new Set([
  'view_item', 'add_to_cart', 'remove_from_cart',
  'begin_checkout', 'purchase', 'view_item_list',
]);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      event_type, product_id, product_name, producer_id,
      quantity, price, order_id, session_id,
    } = body;

    if (!event_type || !ALLOWED_EVENTS.has(event_type)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    await supabaseAdmin.from('mktplace_feira_product_events').insert({
      event_type,
      product_id: product_id || null,
      product_name: product_name || null,
      producer_id: producer_id || null,
      quantity: quantity || 1,
      price: price || null,
      value: price && quantity ? price * quantity : (price || null),
      order_id: order_id || null,
      session_id: session_id || null,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
