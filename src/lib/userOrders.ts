import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { orderPublicCode } from '@/lib/orderRef';

// Leitura dos pedidos do comprador (painel /account).
//
// O dono do pedido é `customer_id` e os itens ficam em
// `mktplace_feira_order_items` — é isso que createOrderAction grava. As
// colunas `user_id` e `items` ainda existem na tabela (resto do schema
// antigo) mas ficam sempre null/[] nos pedidos novos, então filtrar por elas
// devolve lista vazia sem dar erro. Por isso TODA leitura de pedido do
// comprador passa por aqui, sempre filtrando por customer_id.

export interface UserOrderItem {
  title: string;
  image: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  producer: string | null;
}

export interface UserOrderSeal {
  id: string;
  code: string;
  label: string | null;
  photoUrl: string | null;
}

export interface UserOrder {
  id: string;
  orderNumber: string;
  publicCode: string; // FC- + 12 caracteres: o que o cliente vê
  status: string;
  createdAt: string;
  paidAt: string | null;
  totalAmount: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  serviceFee: number;
  paymentMethod: string | null;
  deliveryMethod: string | null;
  deliveryAddress: Record<string, any> | null;
  scheduledDate: string | null;
  scheduledTime: string | null;
  trackingUrl: string | null;
  items: UserOrderItem[];
  seals: UserOrderSeal[];
}

const ORDER_COLUMNS = `
  id, order_number, status, created_at, paid_at,
  total_amount, subtotal, delivery_fee, discount_amount, service_fee,
  payment_method, delivery_method, delivery_address,
  scheduled_date, scheduled_time, tracking_url,
  mktplace_feira_order_items(product_title, product_image, quantity, unit_price, total_price, producer_id),
  mktplace_feira_order_seals(id, seal_code, label, photo_url, created_at)
`;

async function producerNames(rows: any[]): Promise<Map<string, string>> {
  const ids = [
    ...new Set(
      rows.flatMap((o) => (o.mktplace_feira_order_items || []).map((i: any) => i.producer_id)).filter(Boolean),
    ),
  ] as string[];
  const names = new Map<string, string>();
  if (ids.length === 0) return names;

  const { data, error } = await supabaseAdmin
    .from(getTableName('producers'))
    .select('id, stall_name')
    .in('id', ids);
  if (error) throw new Error(error.message);
  (data || []).forEach((p: any) => p.stall_name && names.set(p.id, p.stall_name));
  return names;
}

function toOrder(row: any, names: Map<string, string>): UserOrder {
  return {
    id: row.id,
    orderNumber: row.order_number,
    publicCode: orderPublicCode(row.id),
    status: row.status ?? 'pendente',
    createdAt: row.created_at,
    paidAt: row.paid_at ?? null,
    totalAmount: Number(row.total_amount) || 0,
    subtotal: Number(row.subtotal) || 0,
    deliveryFee: Number(row.delivery_fee) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    serviceFee: Number(row.service_fee) || 0,
    paymentMethod: row.payment_method ?? null,
    deliveryMethod: row.delivery_method ?? null,
    deliveryAddress: row.delivery_address ?? null,
    scheduledDate: row.scheduled_date ?? null,
    scheduledTime: row.scheduled_time ?? null,
    trackingUrl: row.tracking_url ?? null,
    items: (row.mktplace_feira_order_items || []).map((i: any) => ({
      title: i.product_title,
      image: i.product_image ?? null,
      quantity: i.quantity,
      unitPrice: Number(i.unit_price) || 0,
      totalPrice: Number(i.total_price) || 0,
      producer: i.producer_id ? names.get(i.producer_id) ?? null : null,
    })),
    seals: (row.mktplace_feira_order_seals || []).map((s: any) => ({
      id: s.id,
      code: s.seal_code,
      label: s.label ?? null,
      photoUrl: s.photo_url ?? null,
    })),
  };
}

export async function listUserOrders(customerId: string): Promise<UserOrder[]> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('user_orders'))
    .select(ORDER_COLUMNS)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Falha ao carregar pedidos: ${error.message}`);
  const rows = data || [];
  const names = await producerNames(rows);
  return rows.map((r) => toOrder(r, names));
}

// Filtra também por customer_id: um comprador nunca lê pedido de outro, mesmo
// sabendo o UUID.
export async function getUserOrder(customerId: string, orderId: string): Promise<UserOrder | null> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('user_orders'))
    .select(ORDER_COLUMNS)
    .eq('id', orderId)
    .eq('customer_id', customerId)
    .maybeSingle();

  if (error) throw new Error(`Falha ao carregar pedido: ${error.message}`);
  if (!data) return null;
  const names = await producerNames([data]);
  return toOrder(data, names);
}

// Agrupa os status reais do fluxo de compra para os filtros e KPIs do painel.
export const ORDER_STATUS_GROUPS = {
  em_aberto: ['pendente', 'aguardando_pagamento', 'pago', 'confirmado', 'preparando', 'saiu_para_entrega'],
  entregues: ['entregue'],
  cancelados: ['cancelado', 'reembolsado'],
} as const;
