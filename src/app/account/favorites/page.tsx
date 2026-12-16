import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Heart, Store } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { listFavoriteProducers, listFavoriteProducts } from '@/lib/accountData';
import { brl } from '@/lib/orderStatus';
import FavoriteButton from '@/components/account/FavoriteButton';
import FavoriteProducersGrid from '@/components/account/FavoriteProducersGrid';

type Tab = 'feirantes' | 'itens';

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect('/logincliente?next=/account/favorites');

  const { tab: rawTab } = await searchParams;
  const tab: Tab = rawTab === 'itens' ? 'itens' : 'feirantes';

  const [producers, products] = await Promise.all([
    listFavoriteProducers(user.id),
    listFavoriteProducts(user.id),
  ]);

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'feirantes', label: 'Feirantes', count: producers.length },
    { key: 'itens', label: 'Itens', count: products.length },
  ];

  return (
    <div className="flex flex-col gap-6 font-['Plus_Jakarta_Sans']">
      <div>
        <h1 className="text-[28px] font-black text-[#1b1c19] tracking-tight">Favoritos</h1>
        <p className="text-sm text-[#707a6b] font-medium">Seus feirantes e produtos preferidos, num só lugar.</p>
      </div>

      <div className="flex bg-gray-100 p-1.5 rounded-2xl gap-1 w-fit">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/account/favorites?tab=${t.key}`}
            className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest whitespace-nowrap transition-all ${
              tab === t.key ? 'bg-white text-green-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label} ({t.count})
          </Link>
        ))}
      </div>

      {tab === 'feirantes' ? (
        producers.length === 0 ? (
          <Empty icon={<Store size={36} />} text="Você ainda não favoritou nenhum feirante." hint="Abra a página de um feirante e toque no coração." />
        ) : (
          <FavoriteProducersGrid producers={producers} />
        )
      ) : products.length === 0 ? (
        <Empty icon={<Heart size={36} />} text="Você ainda não favoritou nenhum item." hint="Toque no coração em qualquer produto." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {products.map((p) => (
            <div key={p.favoriteId} className="content-card flex items-center gap-4" style={{ padding: 16 }}>
              <div className="w-16 h-16 rounded-2xl bg-gray-50 overflow-hidden shrink-0">
                {p.imageUrl && <img src={p.imageUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <Link href={`/produto/${p.id}`} className="flex-1 min-w-0 hover:opacity-80">
                <p className="text-sm font-black text-gray-900 truncate">{p.title}</p>
                <p className="text-xs text-gray-400 font-medium truncate">{p.producerName ?? 'Feirante'}</p>
                <p className="text-sm font-black text-green-700 mt-1">
                  {brl(p.price)} <span className="text-xs font-medium text-gray-400">/{p.unit}</span>
                  {!p.isActive && <span className="ml-2 text-[10px] font-black uppercase text-amber-600">indisponível</span>}
                </p>
              </Link>
              <FavoriteButton kind="product" targetId={p.id} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Empty({ icon, text, hint }: { icon: React.ReactNode; text: string; hint: string }) {
  return (
    <div className="content-card text-center text-gray-300" style={{ padding: 48 }}>
      <div className="flex justify-center mb-3">{icon}</div>
      <p className="text-sm font-black text-gray-400 uppercase tracking-widest">{text}</p>
      <p className="text-xs text-gray-400 mt-1">{hint}</p>
    </div>
  );
}
