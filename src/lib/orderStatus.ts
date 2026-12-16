// Apresentação dos status de pedido do comprador. Sem 'server-only' de
// propósito: é só dado puro, usado por Server e Client Components.
// Os status reais do fluxo de compra estão em português (createOrderAction /
// webhook do Mercado Pago); as chaves em inglês são aliases do schema antigo.

export type OrderStatusGroup = 'em_aberto' | 'entregues' | 'cancelados';

export interface OrderStatusStyle {
  label: string;      // curto — badge da lista
  longLabel: string;  // frase — cabeçalho do detalhe
  color: string;
  bg: string;
  dot: string;
  group: OrderStatusGroup;
  kind: 'waiting' | 'confirmed' | 'preparing' | 'transit' | 'delivered' | 'cancelled';
}

const WAITING:   Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-yellow-700', bg: 'bg-yellow-50', dot: 'bg-yellow-500', group: 'em_aberto', kind: 'waiting' };
const CONFIRMED: Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-blue-700',   bg: 'bg-blue-50',   dot: 'bg-blue-500',   group: 'em_aberto', kind: 'confirmed' };
const PREPARING: Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-orange-700', bg: 'bg-orange-50', dot: 'bg-orange-500', group: 'em_aberto', kind: 'preparing' };
const TRANSIT:   Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-sky-700',    bg: 'bg-sky-50',    dot: 'bg-sky-500',    group: 'em_aberto', kind: 'transit' };
const DELIVERED: Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-green-700',  bg: 'bg-green-50',  dot: 'bg-green-600',  group: 'entregues', kind: 'delivered' };
const CANCELLED: Pick<OrderStatusStyle, 'color' | 'bg' | 'dot' | 'group' | 'kind'> = { color: 'text-red-700',    bg: 'bg-red-50',    dot: 'bg-red-500',    group: 'cancelados', kind: 'cancelled' };

export const ORDER_STATUS: Record<string, OrderStatusStyle> = {
  pendente:             { ...WAITING,   label: 'Pendente',             longLabel: 'Aguardando confirmação' },
  aguardando_pagamento: { ...WAITING,   label: 'Aguardando pagamento', longLabel: 'Aguardando pagamento' },
  pago:                 { ...CONFIRMED, label: 'Pago',                 longLabel: 'Pagamento confirmado' },
  confirmado:           { ...CONFIRMED, label: 'Confirmado',           longLabel: 'Pedido confirmado' },
  preparando:           { ...PREPARING, label: 'Preparando',           longLabel: 'Preparando seu pedido' },
  saiu_para_entrega:    { ...TRANSIT,   label: 'Em transporte',        longLabel: 'Saiu para entrega' },
  entregue:             { ...DELIVERED, label: 'Entregue',             longLabel: 'Pedido entregue' },
  cancelado:            { ...CANCELLED, label: 'Cancelado',            longLabel: 'Pedido cancelado' },
  reembolsado:          { ...CANCELLED, label: 'Reembolsado',          longLabel: 'Pedido reembolsado' },
  // aliases do schema antigo
  pending:       { ...WAITING,   label: 'Pendente',      longLabel: 'Aguardando confirmação' },
  confirmed:     { ...CONFIRMED, label: 'Confirmado',    longLabel: 'Pedido confirmado' },
  preparing:     { ...PREPARING, label: 'Preparando',    longLabel: 'Preparando seu pedido' },
  in_transit:    { ...TRANSIT,   label: 'Em transporte', longLabel: 'Saiu para entrega' },
  em_transporte: { ...TRANSIT,   label: 'Em transporte', longLabel: 'Saiu para entrega' },
  delivered:     { ...DELIVERED, label: 'Entregue',      longLabel: 'Pedido entregue' },
  cancelled:     { ...CANCELLED, label: 'Cancelado',     longLabel: 'Pedido cancelado' },
};

export const DEFAULT_ORDER_STATUS: OrderStatusStyle = {
  label: 'Em processamento',
  longLabel: 'Em processamento',
  color: 'text-gray-600',
  bg: 'bg-gray-50',
  dot: 'bg-gray-400',
  group: 'em_aberto',
  kind: 'waiting',
};

export function orderStatusStyle(status: string): OrderStatusStyle {
  return ORDER_STATUS[status] ?? DEFAULT_ORDER_STATUS;
}

export function orderStatusGroup(status: string): OrderStatusGroup {
  return orderStatusStyle(status).group;
}

const PAYMENT_LABEL: Record<string, string> = {
  pix: 'Pix',
  credit_card: 'Cartão de crédito',
  debit_card: 'Cartão de débito',
  boleto: 'Boleto',
};

export function paymentLabel(method: string | null): string {
  if (!method) return 'Não registrado';
  return PAYMENT_LABEL[method] ?? method;
}

export function formatAddress(addr: Record<string, any> | null): string {
  if (!addr || Object.keys(addr).length === 0) return 'Endereço não registrado';
  const line1 = [addr.street, addr.number].filter(Boolean).join(', ');
  const line2 = [addr.complement, addr.neighborhood].filter(Boolean).join(' - ');
  const line3 = [[addr.city, addr.state].filter(Boolean).join('/'), addr.zip].filter(Boolean).join(' · ');
  return [line1, line2, line3].filter(Boolean).join('\n') || 'Endereço não registrado';
}

export function brl(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

// Quais status contam como o quê nos painéis do feirante. "Venda" só existe
// depois do pagamento: aguardando_pagamento, pendente, cancelado e reembolsado
// não entram em faturamento nem em gráficos.
export const PAID_ORDER_STATUSES = ['pago', 'confirmado', 'preparando', 'saiu_para_entrega', 'na_portaria', 'entregue'];
export const OPEN_VENDOR_ORDER_STATUSES = ['pago', 'confirmado', 'preparando', 'saiu_para_entrega', 'na_portaria']; // pagos, ainda não entregues
export const DELIVERED_ORDER_STATUSES = ['entregue'];
