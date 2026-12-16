import { NextRequest, NextResponse } from 'next/server';

// Server-side geocoding proxy — browser cannot set User-Agent (forbidden header).
// Tries multiple strategies with progressive fallback, because:
// - Brazilian street-level CEPs are often NOT in Nominatim's postalcode index
// - Brasília addresses use unique formats ("Quadra EQN 313/314") that Nominatim misses
// - Fallback to neighborhood → city level always succeeds
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const cep          = searchParams.get('cep')?.replace(/\D/g, '') ?? '';
  const address      = searchParams.get('address') ?? '';   // full address string
  const neighborhood = searchParams.get('neighborhood') ?? '';
  const city         = searchParams.get('city') ?? '';
  const state        = searchParams.get('state') ?? '';

  const headers = {
    'User-Agent': 'feira.casa/1.0 (contato@feira.casa)',
    'Accept-Language': 'pt-BR,pt;q=0.9',
  };

  // Helper: fetch Nominatim and return first result or null
  const nom = async (q: string, isPostal = false) => {
    const url = isPostal
      ? `https://nominatim.openstreetmap.org/search?format=json&postalcode=${q}&countrycodes=BR&limit=1`
      : `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=BR&limit=1`;
    try {
      const res = await fetch(url, { headers });
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) return data[0];
    } catch { /* ignore */ }
    return null;
  };

  try {
    let result = null;

    // 1. CEP as postal code
    if (cep) result = await nom(cep, true);

    // 2. Full address string (e.g. "Quadra EQN 313/314, Asa Norte, Brasília, DF")
    if (!result && address) result = await nom(address);

    // 3. Neighborhood + city + state  (works well even for unusual Brasília addresses)
    if (!result && neighborhood && city) {
      result = await nom(`${neighborhood}, ${city}${state ? ', ' + state : ''}, Brasil`);
    }

    // 4. City + state only — almost always succeeds
    if (!result && city) {
      result = await nom(`${city}${state ? ', ' + state : ''}, Brasil`);
    }

    if (result) {
      console.log(`[geocode] found via ${result.type ?? 'unknown'} — display: ${result.display_name}`);
      return NextResponse.json({ lat: result.lat, lon: result.lon });
    }

    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (err) {
    console.error('[geocode] error:', err);
    return NextResponse.json({ error: 'geocode_failed' }, { status: 500 });
  }
}
