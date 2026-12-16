import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const days = Math.min(Number(req.nextUrl.searchParams.get('days') || '30'), 365);
    const since = new Date(Date.now() - days * 86_400_000).toISOString();

    const { data: events, error } = await supabaseAdmin
      .from('mktplace_feira_product_events')
      .select('event_type, product_id, product_name, producer_id, quantity, price, value')
      .gte('created_at', since);

    if (error) throw new Error(error.message);

    const rows = events || [];

    // KPIs globais
    const views = rows.filter(r => r.event_type === 'view_item');
    const carts = rows.filter(r => r.event_type === 'add_to_cart');
    const purchases = rows.filter(r => r.event_type === 'purchase');

    const total_views = views.length;
    const total_carts = carts.length;
    const total_purchases = purchases.length;
    const total_revenue = purchases.reduce((s, r) => s + (r.value || 0), 0);

    const kpis = {
      total_views,
      total_carts,
      total_purchases,
      total_revenue,
      cart_rate: total_views ? total_carts / total_views : 0,
      purchase_rate: total_carts ? total_purchases / total_carts : 0,
    };

    // Agregação por produto
    const productMap = new Map<string, {
      product_id: string; product_name: string; producer_id: string;
      views: number; carts: number; purchases: number; revenue: number;
    }>();

    for (const r of rows) {
      if (!r.product_id) continue;
      if (!productMap.has(r.product_id)) {
        productMap.set(r.product_id, {
          product_id: r.product_id,
          product_name: r.product_name || '',
          producer_id: r.producer_id || '',
          views: 0, carts: 0, purchases: 0, revenue: 0,
        });
      }
      const p = productMap.get(r.product_id)!;
      if (r.event_type === 'view_item') p.views++;
      if (r.event_type === 'add_to_cart') p.carts++;
      if (r.event_type === 'purchase') { p.purchases++; p.revenue += r.value || 0; }
    }

    const top_products = [...productMap.values()]
      .sort((a, b) => b.views - a.views)
      .slice(0, 50)
      .map(p => ({
        ...p,
        conversion: p.carts ? p.purchases / p.carts : 0,
      }));

    // Agregação por produtor — busca nome no banco
    const producerMap = new Map<string, {
      producer_id: string; views: number; carts: number; purchases: number; revenue: number;
    }>();

    for (const r of rows) {
      if (!r.producer_id) continue;
      if (!producerMap.has(r.producer_id)) {
        producerMap.set(r.producer_id, {
          producer_id: r.producer_id,
          views: 0, carts: 0, purchases: 0, revenue: 0,
        });
      }
      const p = producerMap.get(r.producer_id)!;
      if (r.event_type === 'view_item') p.views++;
      if (r.event_type === 'add_to_cart') p.carts++;
      if (r.event_type === 'purchase') { p.purchases++; p.revenue += r.value || 0; }
    }

    // Busca nomes dos produtores
    const producerIds = [...producerMap.keys()];
    const { data: producers } = producerIds.length
      ? await supabaseAdmin.from('mktplace_feira_producers').select('id, stall_name').in('id', producerIds)
      : { data: [] };

    const producerNames = new Map((producers || []).map((p: any) => [p.id, p.stall_name]));

    const top_producers = [...producerMap.values()]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 30)
      .map(p => ({
        ...p,
        producer_name: producerNames.get(p.producer_id) || '',
      }));

    return NextResponse.json({ kpis, top_products, top_producers, period_days: days });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
