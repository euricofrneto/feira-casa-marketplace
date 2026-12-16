import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

// GET /api/debug/supabase — diagnóstico de conectividade (remover após uso)
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '(não definida)';
  const keyOk = !!(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  let dbOk = false;
  let fairCount = 0;
  let dbError: string | null = null;
  let pingMs: number | null = null;

  try {
    const t0 = Date.now();
    const { data, error, count } = await supabaseAdmin
      .from('mktplace_feira_fairs')
      .select('id', { count: 'exact', head: false })
      .limit(1);
    pingMs = Date.now() - t0;
    if (error) {
      dbError = error.message;
    } else {
      dbOk = true;
      fairCount = count ?? (data?.length ?? 0);
    }
  } catch (e: any) {
    dbError = e?.message ?? String(e);
  }

  return NextResponse.json({
    supabaseUrl: url,
    serviceKeyPresent: keyOk,
    dbConnected: dbOk,
    fairCount,
    pingMs,
    error: dbError,
    nodeEnv: process.env.NODE_ENV,
  });
}
