import { NextResponse } from 'next/server';

// GET /api/health — used by Traefik healthcheck and uptime monitors
export async function GET() {
  return NextResponse.json({ ok: true, ts: Date.now() });
}
