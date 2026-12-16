import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShoppingBag, Package, Store, Calendar, ChevronRight, ArrowLeft, ShieldCheck } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { listUserOrders } from '@/lib/userOrders';
import ReorderButton from '@/components/account/ReorderButton';
import { orderStatusGroup, orderStatusStyle, brl, type OrderStatusGroup } from '@/lib/orderStatus';

// SSR puro: a sessão e os pedidos são lidos no servidor (cookies do usuário),
// nada é consultado direto do navegador.

type Filter = 'todos' | OrderStatusGroup;

const TABS: { key: Filter; label: string }[] = [
  { key: 'todos',      label: 'Todos' },
  { key: 'em_aberto',  label: 'Em andamento' },
  { key: 'entregues',  label: 'Entregues' },
  { key: 'cancelados', label: 'Cancelados' },
];

function StatusBadge({ status }: { status: string }) {
  const s = orderStatusStyle(status);
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${s.bg} ${s.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

function fmtDate(iso: string) {
  try { return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return iso; }
}

export default async function MeusPedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect('/logincliente?next=/account/orders');

  const { status } = await searchParams;
  const filter: Filter = TABS.some((t) => t.key === status) ? (status as Filter) : 'todos';

  const orders = await listUserOrders(user.id);
  const filtered = filter === 'todos' ? orders : orders.filter((o) => orderStatusGroup(o.status) === filter);

  return (
    <div className="animate-in fade-in duration-500 font-['Plus_Jakarta_Sans']">

      {/* Header */}
      <div className="mb-8">
        <Link href="/account" className="flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-green-700 mb-4 transition-colors w-fit">
          <ArrowLeft size={15} /> Voltar ao início
        </Link>
        <h1 className="text-[32px] font-black text-[#1b1c19] tracking-tight leading-none mb-2">Meus Pedidos</h1>
        <p className="text-[#707a6f] font-medium text-sm">Acompanhe o status das suas compras e histórico completo.</p>
      </div>

      {/* Filter tabs */}
      <div className="flex bg-gray-100 p-1.5 rounded-2xl gap-1 w-fit mb-8 overflow-x-auto">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === 'todos' ? '/account/orders' : `/account/orders?status=${t.key}`}
            className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest whitespace-nowrap transition-all ${
              filter === t.key ? 'bg-white text-green-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.key === 'todos' ? `${t.label} (${orders.length})` : t.label}
          </Link>
        ))}
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-[40px] border border-gray-100 py-20 text-center">
          <ShoppingBag size={40} className="text-gray-200 mx-auto mb-4" />
          <p className="text-sm font-black text-gray-400 uppercase tracking-widest mb-2">
            {orders.length === 0 ? 'Nenhum pedido ainda' : 'Nenhum pedido nesta categoria'}
          </p>
          {orders.length === 0 && (
            <Link href="/"
              className="mt-4 inline-flex items-center gap-2 px-6 py-3 bg-green-700 text-white rounded-2xl font-black text-sm hover:bg-green-800 transition-colors"
            >
              <Store size={16} /> Explorar feiras
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);
            const producers = [...new Set(order.items.map((i) => i.producer).filter(Boolean))] as string[];

            return (
              <div
                key={order.id}
                className="bg-white rounded-[24px] border border-gray-100 shadow-sm hover:shadow-md hover:border-green-200 transition-all p-5"
              >
                <Link href={`/account/orders/${order.id}`} className="block">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className="w-12 h-12 bg-green-50 rounded-2xl flex items-center justify-center shrink-0">
                      <Package size={20} className="text-green-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <p className="text-sm font-black text-gray-900">
                          Pedido {order.publicCode}
                        </p>
                        <StatusBadge status={order.status} />
                      </div>
                      <div className="flex items-center gap-4 text-[11px] text-gray-400 font-medium flex-wrap">
                        <span className="flex items-center gap-1">
                          <Calendar size={11} /> {fmtDate(order.createdAt)}
                        </span>
                        {itemCount > 0 && (
                          <span className="flex items-center gap-1">
                            <Package size={11} /> {itemCount} {itemCount === 1 ? 'item' : 'itens'}
                          </span>
                        )}
                        {producers.length > 0 && (
                          <span className="flex items-center gap-1">
                            <Store size={11} />
                            {producers.slice(0, 2).join(', ')}
                            {producers.length > 2 ? ` +${producers.length - 2}` : ''}
                          </span>
                        )}
                      </div>
                      {/* Miniaturas dos itens e Lacres de Segurança */}
                      {(order.items.length > 0 || (order.seals && order.seals.length > 0)) && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {order.items.slice(0, 4).map((item, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1.5 bg-[#fbfaf5] border border-gray-100 rounded-xl px-2.5 py-1 text-[11px] font-bold text-gray-700"
                            >
                              {item.image && (
                                <img src={item.image} alt="" className="w-4 h-4 rounded object-cover" />
                              )}
                              {item.quantity}x {item.title}
                            </span>
                          ))}
                          {order.items.length > 4 && (
                            <span className="text-[11px] font-bold text-gray-400">
                              +{order.items.length - 4} mais
                            </span>
                          )}
                          {order.seals && order.seals.length > 0 && (
                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl px-2.5 py-1 text-[10px] font-black uppercase tracking-wider">
                              <ShieldCheck size={12} className="text-amber-600" />
                              Lacre{order.seals.length > 1 ? 's' : ''}: {order.seals.map((s) => `#${s.code}`).join(', ')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-base font-black text-green-700">{brl(order.totalAmount)}</span>
                    <ChevronRight size={18} className="text-gray-300" />
                  </div>
                </div>
                </Link>
                <div className="mt-3 flex justify-end"><ReorderButton orderId={order.id} /></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
