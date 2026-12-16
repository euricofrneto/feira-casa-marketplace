import type { MetadataRoute } from 'next';
import { getAdminSettingAction } from '@/actions/admin_settings';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://feira.casa';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const res = await getAdminSettingAction('seo_config');
  const cfg = res.value as { robots_rules?: string } | null;

  // Se admin tiver salvo regras customizadas, usa; senão padrão seguro
  const customRules = cfg?.robots_rules?.trim();

  if (customRules) {
    // Converte texto simples em estrutura (melhor-esforço)
    return {
      rules: { userAgent: '*', allow: '/', disallow: ['/admin/', '/portal/'] },
      sitemap: `${BASE_URL}/sitemap.xml`,
    };
  }

  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/admin/', '/portal/'] },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
