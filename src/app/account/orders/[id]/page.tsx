import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft, Package, Store, CreditCard, MapPin, Truck, CheckCircle2, Clock, AlertCircle,
} from 'lucide-react';
import ReorderButton from '@/components/account/ReorderButton';
import SaveAsListButton from '@/components/account/SaveAsListButton';
import { getSessionUser } from '@/lib/auth';
import { getUserOrder } from '@/lib/userOrders';
import { orderStatusStyle, paymentLabel, formatAddress, brl } from '@/lib/orderStatus';

// SSR puro: pedido lido no servidor, filtrado por customer_id da sessão —
// um comprador que sabe o UUID de outro pedido recebe 404.

const STATUS_ICON = {
  waiting:   <Clock size={16} />,
  confirmed: <CheckCircle2 size={16} />,
  preparing: <Package size={16} />,
  transit:   <Truck size={16} />,
  delivered: <CheckCircle2 size={16} />,
  cancelled: <AlertCircle size={16} />,
} as const;

function fmtDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
}

export default async function DetalhesPedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const user = await getSessionUser();
  if (!user) redirect(`/logincliente?next=/account/orders/${id}`);

  const order = await getUserOrder(user.id, id);
  if (!order) notFound();

  const statusInfo = orderStatusStyle(order.status);
  const producers = [...new Set(order.items.map((i) => i.producer).filter(Boolean))] as string[];

  return (
    <div className="animate-in fade-in duration-500 font-['Plus_Jakarta_Sans']">

      {/* Header */}
      <div className="mb-8">
        <Link href="/account/orders" className="flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-green-700 mb-4 transition-colors w-fit">
          <ArrowLeft size={15} /> Meus Pedidos
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-black text-[#1b1c19] tracking-tight">
              Pedido {order.publicCode}
            </h1>
            <p className="text-[#707a6f] font-medium mt-1 text-sm">
              Realizado em {fmtDateTime(order.createdAt)}
            </p>
          </div>
          <span className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-black ${statusInfo.bg} ${statusInfo.color}`}>
            {STATUS_ICON[statusInfo.kind]} {statusInfo.longLabel}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap mb-6">
        <ReorderButton orderId={order.id} label="Repetir este pedido" variant="primary" />
        <SaveAsListButton orderId={order.id} />
      </div>

      <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">

        {/* Vendor row */}
        {producers.length > 0 && (
          <div className="p-6 border-b border-gray-100 flex items-center gap-4 bg-gray-50/50">
            <div className="w-12 h-12 bg-white rounded-full border border-gray-100 flex items-center justify-center text-green-600">
              <Store size={22} />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-0.5">Vendido por</p>
              <h2 className="text-base font-black text-gray-900">{producers.join(', ')}</h2>
            </div>
          </div>
        )}

        {/* Items */}
        <div className="p-6 md:p-8 border-b border-gray-100">
          <h3 className="text-sm font-black uppercase tracking-widest text-gray-400 mb-5 flex items-center gap-2">
            <Package size={14} /> Itens do Pedido
          </h3>
          {order.items.length === 0 ? (
            <p className="text-sm text-gray-400 font-medium">Detalhes dos itens não disponíveis.</p>
          ) : (
            <div className="space-y-4">
              {order.items.map((item, i) => (
                <div key={i} className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-xl bg-green-50 text-green-700 font-black flex items-center justify-center text-xs">
                      {item.quantity}x
                    </span>
                    <div>
                      <p className="text-sm font-bold text-gray-800">{item.title}</p>
                      {item.producer && (
                        <p className="text-[10px] text-gray-400 font-medium">{item.producer}</p>
                      )}
                    </div>
                  </div>
                  {item.totalPrice > 0 && (
                    <span className="text-sm font-black text-gray-900">{brl(item.totalPrice)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Address + Payment */}
        <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-gray-100 bg-gray-50/30">
          <div>
            <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3 flex items-center gap-1.5">
              <MapPin size={11} /> {order.deliveryMethod === 'pickup' ? 'Retirada' : 'Endereço de Entrega'}
            </h3>
            <p className="text-sm text-gray-700 font-medium leading-relaxed whitespace-pre-line">
              {order.deliveryMethod === 'pickup' ? 'Retirada na feira' : formatAddress(order.deliveryAddress)}
            </p>
            {order.scheduledDate && (
              <p className="text-xs text-gray-400 font-medium mt-2">
                Agendado para {new Date(`${order.scheduledDate}T12:00:00`).toLocaleDateString('pt-BR')}
                {order.scheduledTime ? ` · ${order.scheduledTime}` : ''}
              </p>
            )}
          </div>
          <div>
            <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3 flex items-center gap-1.5">
              <CreditCard size={11} /> Pagamento
            </h3>
            <p className="text-sm text-gray-700 font-medium">{paymentLabel(order.paymentMethod)}</p>
            {order.trackingUrl && (
              <a href={order.trackingUrl} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-black text-green-700 hover:underline mt-2">
                <Truck size={12} /> Acompanhar entrega
              </a>
            )}
          </div>
        </div>

        {/* Totals */}
        <div className="p-6 md:p-8">
          <div className="flex justify-between items-center mb-2 text-sm font-medium text-gray-500">
            <span>Subtotal</span>
            <span>{brl(order.subtotal)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between items-center mb-2 text-sm font-medium text-green-700">
              <span>Desconto</span>
              <span>- {brl(order.discountAmount)}</span>
            </div>
          )}
          {order.deliveryFee > 0 && (
            <div className="flex justify-between items-center mb-2 text-sm font-medium text-gray-500">
              <span>Taxa de Entrega</span>
              <span>{brl(order.deliveryFee)}</span>
            </div>
          )}
          {order.serviceFee > 0 && (
            <div className="flex justify-between items-center mb-2 text-sm font-medium text-gray-500">
              <span>Taxa de Serviço</span>
              <span>{brl(order.serviceFee)}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-5 mt-3 border-t border-gray-100">
            <span className="text-base font-black text-gray-900">Total</span>
            <span className="text-2xl font-black text-green-700">{brl(order.totalAmount)}</span>
          </div>
        </div>

      </div>
    </div>
  );
}
