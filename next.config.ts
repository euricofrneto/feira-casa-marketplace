import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: '*.supabase.co' },
      { protocol: 'https', hostname: 'unpkg.com' },
      { protocol: 'https', hostname: 'supabase.feiracasa.net' },
          ],
  },
  async redirects() {
    return [
      // Slugs de categoria com erro de digitação → corrigidos (permanent 301)
      { source: '/search', has: [{ type: 'query', key: 'category', value: 'aretsanato' }], destination: '/search?category=artesanato', permanent: true },
      { source: '/search', has: [{ type: 'query', key: 'category', value: 'cofumelos' }],  destination: '/search?category=cogumelos',  permanent: true },
      { source: '/search', has: [{ type: 'query', key: 'category', value: 'tempeiros' }],  destination: '/search?category=temperos',   permanent: true },

      // Canonical signup routes (PT-BR /cadastro/ is the canonical path)
      { source: '/signup/vendor',   destination: '/cadastro/feirante', permanent: true },
      { source: '/signup/chef',     destination: '/cadastro/chef',     permanent: true },
      // Legacy register route kept as alias
      { source: '/register/feirante', destination: '/cadastro/feirante', permanent: false },
      // Login do feirante é a aba "Acessar Painel" de /cadastro/feirante.
      { source: '/login/vendor',     destination: '/cadastro/feirante?view=login', permanent: false },
      // Painel único do comprador: /account. O antigo /portal/usuario e o /orders
      // soltos viraram redirects para não quebrar links, e-mails e favoritos salvos.
      { source: '/portal/usuario',                destination: '/account',           permanent: true },
      { source: '/portal/usuario/pedidos',        destination: '/account/orders',    permanent: true },
      { source: '/portal/usuario/pedidos/:id',    destination: '/account/orders/:id', permanent: true },
      { source: '/portal/usuario/favoritos',      destination: '/account/favorites', permanent: true },
      { source: '/portal/usuario/perfil',         destination: '/account/profile',   permanent: true },
      { source: '/portal/usuario/parceiro-crm',   destination: '/account/parceiro',  permanent: true },
      { source: '/orders',                        destination: '/account/orders',    permanent: true },
    ];
  },
  experimental: {
    serverActions: {
      // Levantado pra caber anexos maiores no chat do Assistente do Painel
      // (dumps .sql, planilhas grandes) — até 250MB de arquivo bruto, que
      // vira ~333MB em base64 (+33%) antes de chegar aqui; por isso o teto
      // do body fica acima disso, com folga. Isso NÃO muda quanto texto a
      // IA de fato lê por prompt (ver TEXT_EXCERPT_CHARS em admin_agent.ts)
      // — é só o que passa de upload/anexo pro card.
      bodySizeLimit: '400mb',
    },
    // O proxy.ts (antigo middleware.ts) buffereia o corpo da requisição
    // separadamente do limite acima, e por padrão trunca em 10MB — foi
    // isso que causava "Unterminated string in JSON" nos anexos grandes
    // do chat do Assistente (o corpo chegava cortado no meio do JSON).
    proxyClientMaxBodySize: '400mb',
    // Desligado: o cache persistente do Turbopack em .next/dev ficava
    // desatualizado em relação ao código depois de várias sessões de edição,
    // causando 404 em todas as rotas no cold start até se autocorrigir.
    // Sem o cache, o rebuild fica um pouco mais lento entre reinícios, mas
    // elimina essa classe de bug.
    turbopackFileSystemCacheForDev: false,
  },
  allowedDevOrigins: ['192.168.1.6'],
};

export default nextConfig;
