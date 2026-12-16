import { NextResponse } from 'next/server';
import { getAdminSettingAction } from '@/actions/admin_settings';

const DEFAULT = `# Feira.Casa

> Feira.Casa é um marketplace digital que conecta feirantes e produtores regionais diretamente ao consumidor final, levando o frescor e a diversidade das feiras livres ao mundo digital.

## O que fazemos

Feira.Casa permite que feirantes criem sua vitrine digital e recebam pedidos online, enquanto compradores encontram produtos frescos, artesanais e regionais de produtores locais.

## Produtos e categorias

- Hortifrúti (frutas, legumes, verduras)
- Produtos coloniais e artesanais
- Laticínios e ovos caipiras
- Panificação e confeitaria artesanal
- Temperos, conservas e mel
- Carnes e embutidos artesanais

## Como funciona

1. Compradores navegam pelo catálogo de feirantes e produtos
2. Adicionam ao carrinho e escolhem forma de entrega
3. Feirantes recebem notificação e preparam o pedido
4. Entrega ou retirada conforme acordado

## Links importantes

- Site: ${process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa'}
- Catálogo de feirantes: ${process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa'}/feirantes
- Feiras disponíveis: ${process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa'}/feiras

## Contato e suporte

Para dúvidas, utilize o chat ou WhatsApp disponível no site.
`;

export async function GET() {
  const res = await getAdminSettingAction('seo_config');
  const cfg = res.value as { llms_txt_content?: string } | null;
  const content = cfg?.llms_txt_content?.trim() || DEFAULT;

  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
