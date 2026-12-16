// GTM / GA4 ecommerce dataLayer helper
// Funciona apenas no browser — verificação de typeof window garante isso.

declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
  }
}

function push(event: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(event);
}

export interface GtmItem {
  item_id: string;
  item_name: string;
  item_brand?: string;      // nome do feirante / stall_name
  item_category?: string;   // categoria do produto
  price?: number;
  quantity?: number;
}

export function gtmViewItem(item: GtmItem) {
  push({ ecommerce: null });
  push({
    event: 'view_item',
    ecommerce: {
      currency: 'BRL',
      value: (item.price ?? 0) * (item.quantity ?? 1),
      items: [item],
    },
  });
}

export function gtmAddToCart(item: GtmItem) {
  push({ ecommerce: null });
  push({
    event: 'add_to_cart',
    ecommerce: {
      currency: 'BRL',
      value: (item.price ?? 0) * (item.quantity ?? 1),
      items: [item],
    },
  });
}

export function gtmRemoveFromCart(item: GtmItem) {
  push({ ecommerce: null });
  push({
    event: 'remove_from_cart',
    ecommerce: {
      currency: 'BRL',
      value: (item.price ?? 0) * (item.quantity ?? 1),
      items: [item],
    },
  });
}

export function gtmViewItemList(items: GtmItem[], listName = 'Produtos') {
  push({ ecommerce: null });
  push({
    event: 'view_item_list',
    ecommerce: {
      item_list_name: listName,
      items,
    },
  });
}

export function gtmBeginCheckout(items: GtmItem[], value: number) {
  push({ ecommerce: null });
  push({
    event: 'begin_checkout',
    ecommerce: {
      currency: 'BRL',
      value,
      items,
    },
  });
}

export function gtmPurchase(orderId: string, items: GtmItem[], value: number) {
  push({ ecommerce: null });
  push({
    event: 'purchase',
    ecommerce: {
      transaction_id: orderId,
      currency: 'BRL',
      value,
      items,
    },
  });
}

// Rastreia um evento localmente (banco de dados) para intel de mercado
// Fire-and-forget — não bloqueia o UX
export function trackLocal(payload: {
  event_type: string;
  product_id?: string;
  product_name?: string;
  producer_id?: string;
  quantity?: number;
  price?: number;
  order_id?: string;
}) {
  if (typeof window === 'undefined') return;
  try {
    const session_id = getOrCreateSession();
    fetch('/api/events/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, session_id }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

function getOrCreateSession(): string {
  try {
    const key = 'feira_session_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}
