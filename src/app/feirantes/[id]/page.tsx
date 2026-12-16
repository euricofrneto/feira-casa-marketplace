import type { Metadata } from 'next';
import { getVendorProfilePublicAction } from '@/actions/storefront';
import FeirantePageContent from './FeirantePageContent';

type Props = { params: Promise<{ id: string }> };

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id: rawSlug } = await params;

  // Extrai UUID do slug (formato nome-do-feirante-{uuid})
  const uuidMatch = rawSlug?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  const id = uuidMatch ? uuidMatch[0] : rawSlug;

  const res = await getVendorProfilePublicAction(id).catch(() => null);
  const v = res?.data;
  if (!v) return { title: 'Feirante não encontrado' };

  const name = v.business_name || v.full_name || 'Feirante';
  const title = `${name} — Feirante na Feira.Casa`;
  const description = v.specialty
    ? `${name}: ${v.specialty}. Produtos frescos e artesanais direto do feirante.`
    : `Conheça ${name} na Feira.Casa e compre produtos frescos direto do produtor.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: v.banner_url || v.avatar_url ? [v.banner_url || v.avatar_url] : undefined,
      url: `${APP_URL}/feirantes/${rawSlug}`,
    },
  };
}

export default async function FeirantePage({ params }: Props) {
  const { id } = await params;
  return <FeirantePageContent slug={id} />;
}
