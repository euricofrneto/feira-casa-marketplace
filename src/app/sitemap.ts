import 'server-only';
import type { MetadataRoute } from 'next';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { supabaseAdmin } from '@/lib/supabaseAdmin';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';
const NOW = new Date().toISOString();

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: NOW, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE_URL}/feirantes`, lastModified: NOW, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/feiras`, lastModified: NOW, changeFrequency: 'daily', priority: 0.9 },
  ];

  // Produtos públicos
  const { data: products } = await supabaseAdmin
    .from('mktplace_feira_recipes')
    .select('id, updated_at')
    .eq('is_active', true)
    .limit(5000);

  for (const p of products ?? []) {
    entries.push({
      url: `${BASE_URL}/produto/${p.id}`,
      lastModified: p.updated_at || NOW,
      changeFrequency: 'weekly',
      priority: 0.7,
    });
  }

  // Feirantes públicos
  const { data: producers } = await supabaseAdmin
    .from('mktplace_feira_producers')
    .select('id, updated_at')
    .eq('is_active', true)
    .limit(2000);

  for (const p of producers ?? []) {
    entries.push({
      url: `${BASE_URL}/feirantes/${p.id}`,
      lastModified: p.updated_at || NOW,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  // Feiras públicas
  const { data: fairs } = await supabaseAdmin
    .from('mktplace_feira_fairs')
    .select('id, updated_at')
    .eq('is_active', true)
    .limit(1000);

  for (const f of fairs ?? []) {
    entries.push({
      url: `${BASE_URL}/feiras/${f.id}`,
      lastModified: f.updated_at || NOW,
      changeFrequency: 'weekly',
      priority: 0.75,
    });
  }

  return entries;
}
