import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const start = Date.now();
    const res = await fetch(`${supabaseUrl}/rest/v1/`, { method: 'GET' });
    const time = Date.now() - start;
    return NextResponse.json({ status: res.status, time });
  } catch (error: any) {
    return NextResponse.json({ error: error.message, stack: error.stack }, { status: 500 });
  }
}
