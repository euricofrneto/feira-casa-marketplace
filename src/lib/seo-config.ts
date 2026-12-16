import 'server-only';
// Utility PÚBLICA (sem requireAdmin) para ler seo_config em contextos server-side
// como generateMetadata no layout e robots.ts.
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export interface PublicSeoConfig {
  site_name: string;
  meta_title: string;
  meta_description: string;
  og_image_url: string;
  twitter_handle: string;
  search_console_verification: string;
}

const DEFAULTS: PublicSeoConfig = {
  site_name: 'Feira.Casa',
  meta_title: 'Feira Livre Digital - O frescor da feira na sua casa',
  meta_description: 'Conectando você aos melhores produtores regionais com a conveniência do digital. Compre direto do feirante.',
  og_image_url: '',
  twitter_handle: '',
  search_console_verification: '',
};

export async function getPublicSeoConfig(): Promise<PublicSeoConfig> {
  try {
    const { data } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', 'seo_config')
      .maybeSingle();
    return { ...DEFAULTS, ...(data?.value || {}) };
  } catch {
    return DEFAULTS;
  }
}
