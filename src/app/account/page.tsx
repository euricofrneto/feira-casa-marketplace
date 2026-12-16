import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Package, MapPin, Heart, ListChecks, ChevronRight, ShoppingBag, Store } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { listUserOrders, type UserOrder } from '@/lib/userOrders';
import { getAccountSummary, listFavoriteProducers, listFavoriteProducts, listShoppingLists } from '@/lib/accountData';
import { orderStatusStyle, brl } from '@/lib/orderStatus';
import ReorderButton from '@/components/account/ReorderButton';

// Início do painel único do comprador. SSR: pedidos, endereço e contadores são
// lidos no servidor com a sessão do cookie.

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function itemSummary(order: UserOrder) {
  const names = order.items.slice(0, 3).map((i) => `${i.quantity}x ${i.title}`);
  const rest = order.items.length - names.length;
  return names.join(', ') + (rest > 0 ? ` +${rest}` : '');
}

// Os contadores são um extra da tela: se uma tabela nova ainda não existir
// (migration não rodada), mostra "—" em vez de derrubar o painel inteiro.
async function safeCount<T>(load: Promise<T[]>): Promise<number | null> {
  try { return (await load).length; } catch { return null; }
}

export default async function AccountHome() {
  const user = await getSessionUser();
  if (!user) redirect('/logincliente?next=/account');

  const [orders, summary, favProducts, favProducers, lists] = await Promise.all([
    listUserOrders(user.id),
    getAccountSummary(user.id),
    safeCount(listFavoriteProducts(user.id)),
    safeCount(listFavoriteProducers(user.id)),
    safeCount(listShoppingLists(user.id)),
  ]);

  const firstName = summary.fullName.split(' ')[0] || 'você';
  const address = summary.address;
  const lastOrder = orders[0];
  const recent = orders.slice(0, 5);

  return (
    <div className="flex flex-col gap-8 font-['Plus_Jakarta_Sans']">
      <div>
        <h1 className="text-[28px] font-black text-[#1b1c19] tracking-tight">Olá, {firstName}!</h1>
        <p className="text-sm text-[#707a6b] font-medium">
          {lastOrder ? `Seu último pedido foi em ${fmtDate(lastOrder.createdAt)}.` : 'Bem-vindo! Faça seu primeiro pedido.'}
        </p>
      </div>

      {/* Repetir último pedido */}
      {lastOrder && (
        <section className="content-card" style={{ padding: 28 }}>
          <p className="text-[11px] font-black uppercase tracking-widest text-green-700 mb-2">Compre de novo</p>
          <h2 className="text-xl font-black text-gray-900 mb-1">Quer repetir seu último pedido?</h2>
          <p className="text-sm text-gray-500 font-medium mb-1">{itemSummary(lastOrder) || 'Itens não disponíveis'}</p>
          <p className="text-xs text-gray-400 font-medium mb-5">
            {fmtDate(lastOrder.createdAt)} · {brl(lastOrder.totalAmount)} · preços e disponibilidade são os de hoje.
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <ReorderButton orderId={lastOrder.id} label="Repetir último pedido" variant="primary" />
            <Link href={`/account/orders/${lastOrder.id}`} className="text-sm font-bold text-green-700 hover:underline">
              Ver detalhes
            </Link>
          </div>
        </section>
      )}

      {/* Atalhos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link href="/account/favorites?tab=feirantes" className="content-card flex items-center gap-4 hover:shadow-md transition-shadow" style={{ padding: 20 }}>
          <Store size={22} className="text-green-700" />
          <div>
            <p className="text-2xl font-black text-gray-900 leading-none">{favProducers ?? '—'}</p>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mt-1">Feirantes favoritos</p>
          </div>
        </Link>
        <Link href="/account/favorites?tab=itens" className="content-card flex items-center gap-4 hover:shadow-md transition-shadow" style={{ padding: 20 }}>
          <Heart size={22} className="text-red-500" />
          <div>
            <p className="text-2xl font-black text-gray-900 leading-none">{favProducts ?? '—'}</p>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mt-1">Itens favoritos</p>
          </div>
        </Link>
        <Link href="/account/lists" className="content-card flex items-center gap-4 hover:shadow-md transition-shadow" style={{ padding: 20 }}>
          <ListChecks size={22} className="text-orange-500" />
          <div>
            <p className="text-2xl font-black text-gray-900 leading-none">{lists ?? '—'}</p>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mt-1">Listas de compras</p>
          </div>
        </Link>
      </div>

      {/* Últimos 5 pedidos */}
      <section className="content-card" style={{ padding: 28 }}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-black text-gray-900">Últimos pedidos</h2>
          <Link href="/account/orders" className="text-sm font-bold text-green-700 hover:underline flex items-center gap-1">
            Ver todos <ChevronRight size={14} />
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            <ShoppingBag size={36} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium mb-3">Seu histórico de pedidos aparecerá aqui.</p>
            <Link href="/" className="text-sm font-black text-green-700 hover:underline">Explorar feiras</Link>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {recent.map((order) => {
              const s = orderStatusStyle(order.status);
              const count = order.items.reduce((sum, i) => sum + i.quantity, 0);
              return (
                <li key={order.id} className="py-4 flex items-center gap-4 flex-wrap">
                  <div className="w-10 h-10 rounded-xl bg-green-50 text-green-700 flex items-center justify-center shrink-0">
                    <Package size={18} />
                  </div>
                  <Link href={`/account/orders/${order.id}`} className="flex-1 min-w-[180px] hover:opacity-80">
                    <p className="text-sm font-black text-gray-900">
                      Pedido {order.publicCode}
                      <span className={`ml-2 px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${s.bg} ${s.color}`}>{s.label}</span>
                    </p>
                    <p className="text-xs text-gray-400 font-medium">
                      {fmtDate(order.createdAt)} · {count} {count === 1 ? 'item' : 'itens'}
                    </p>
                  </Link>
                  <span className="text-sm font-black text-gray-900">{brl(order.totalAmount)}</span>
                  <ReorderButton orderId={order.id} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Endereço padrão */}
      <section className="content-card flex items-start gap-4" style={{ padding: 24 }}>
        <MapPin size={22} className="text-orange-500 shrink-0 mt-0.5" />
        <div className="flex-1">
          <h3 className="text-sm font-black text-gray-900 mb-1">Endereço padrão</h3>
          {address ? (
            <p className="text-sm text-gray-600 font-medium leading-relaxed">
              {address.street}, {address.number}{address.complement ? ` - ${address.complement}` : ''}<br />
              {address.neighborhood} - {address.city}/{address.state}
            </p>
          ) : (
            <p className="text-sm text-gray-400 font-medium">Nenhum endereço cadastrado.</p>
          )}
        </div>
        <Link href="/account/addresses" className="text-sm font-bold text-green-700 hover:underline shrink-0">
          {address ? 'Alterar' : '+ Adicionar'}
        </Link>
      </section>
    </div>
  );
}
