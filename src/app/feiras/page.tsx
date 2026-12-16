import 'server-only';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import FeirasClient from './FeirasClient';

export const revalidate = 120;

export default async function FairsPage() {
  const [fairsRes, storesRes] = await Promise.all([
    supabaseAdmin
      .from('mktplace_feira_fairs')
      .select('id, name, address, neighborhood, city, state, operating_days, operating_hours, image_url, is_active, latitude, longitude')
      .eq('is_active', true)
      .order('name'),
    supabaseAdmin
      .from('mktplace_feira_pos')
      .select('id, name, address, city, state, lat, lng, banner_url, schedule')
      .eq('type', 'loja_fisica')
      .eq('status', 'active')  // 'active' só quando o parceiro está aprovado
      .not('lat', 'is', null)
      .not('lng', 'is', null),
  ]);

  return (
    <FeirasClient
      initialFairs={fairsRes.data || []}
      initialStores={storesRes.data || []}
    />
  );
}
