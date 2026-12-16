import HomeContent from './HomeContent';
import { fetchHomepageDataAction } from '@/actions/storefront';

export const revalidate = 120;

export default async function Home() {
  const data = await fetchHomepageDataAction(null);
  return <HomeContent serverData={data.success ? (data as any) : null} />;
}
