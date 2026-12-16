import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import ProductPageClient from '@/components/ProductPageClient';
import { getProductPublicAction } from '@/actions/storefront';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id: rawId } = await params;
  const id = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)?.[0] ?? rawId;
  const res = await getProductPublicAction(id);
  const product = res.data?.product;
  if (!product) return { title: 'Produto não encontrado' };
  return {
    title: product.title,
    description: product.description || `${product.title} direto do feirante ${product.producer?.stall_name ?? ''}`.trim(),
    openGraph: {
      title: product.title,
      description: product.description || undefined,
      images: product.image_url ? [product.image_url] : undefined,
    },
  };
}

function extractProductId(raw: string): string {
  // Aceita tanto UUID puro quanto slug "nome-do-produto-{uuid}"
  const uuidMatch = raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  return uuidMatch ? uuidMatch[0] : raw;
}

export default async function ProdutoPage({ params }: Props) {
  const { id: rawId } = await params;
  const id = extractProductId(rawId);
  const res = await getProductPublicAction(id);
  if (!res.data) notFound();

  const { product } = res.data;
  const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.description || undefined,
    image: product.image_url || undefined,
    url: `${APP_URL}/produto/${product.id}`,
    brand: product.producer?.stall_name ? { '@type': 'Brand', name: product.producer.stall_name } : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'BRL',
      price: product.promotion_price ?? product.price ?? 0,
      availability: 'https://schema.org/InStock',
      url: `${APP_URL}/produto/${product.id}`,
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ProductPageClient product={res.data.product} cep={res.data.cep} related={res.data.related} />
    </>
  );
}
