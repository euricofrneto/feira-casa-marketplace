import { NextRequest, NextResponse } from 'next/server';

// POST /api/products/webhook
// Accepts product creation from admin panel or external webhooks.
// No prices or variations — feirante sets those in their own portal.
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const required = ['name', 'category', 'type'] as const;
  for (const field of required) {
    if (!body[field] || typeof body[field] !== 'string' || !(body[field] as string).trim()) {
      return NextResponse.json({ error: `Missing required field: ${field}` }, { status: 400 });
    }
  }

  const allowedTypes = ['simple', 'variable'];
  if (!allowedTypes.includes(body.type as string)) {
    return NextResponse.json(
      { error: `Invalid type. Must be one of: ${allowedTypes.join(', ')}` },
      { status: 400 }
    );
  }

  const source = request.headers.get('x-webhook-source') ?? 'external';

  const product = {
    id: `prod_${Date.now()}`,
    name: body.name,
    category: body.category,
    type: body.type,
    ncm: body.ncm ?? null,
    unit: body.unit ?? null,
    description: body.description ?? null,
    tags: Array.isArray(body.tags) ? body.tags : [],
    attributes: Array.isArray(body.attributes) ? body.attributes : [],
    images: Array.isArray(body.images) ? body.images : [],
    status: 'active',
    createdBy: body.createdBy ?? 'api',
    createdVia: source,
    createdAt: new Date().toISOString(),
  };

  // TODO: persist to database (Supabase insert into products table)

  return NextResponse.json({ success: true, product }, { status: 201 });
}

// GET /api/products/webhook — endpoint documentation
export async function GET() {
  return NextResponse.json({
    endpoint: '/api/products/webhook',
    description: 'Create a master product. No prices or variations — feirante sets those in their portal.',
    method: 'POST',
    required: { name: 'string', category: 'string', type: '"simple" | "variable"' },
    optional: {
      ncm: 'string — fiscal classification code',
      unit: 'string — unit of sale (e.g. "kg", "unidade")',
      description: 'string',
      tags: 'string[]',
      attributes: 'Array<{ name: string; options: string[] }> — variable products only',
      images: 'string[] — URLs',
      createdBy: 'string',
    },
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-source': 'optional — identifies the caller (e.g. "admin-panel", "erp")',
    },
    example: {
      name: 'Alface Crespa',
      category: 'Hortaliças',
      type: 'variable',
      ncm: '07051100',
      attributes: [{ name: 'Peso', options: ['100g', '500g', '1kg'] }],
    },
  });
}
