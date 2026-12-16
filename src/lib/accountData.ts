import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// Leituras do painel do comprador (/account): favoritos e lista de compras.
// Sempre filtradas pelo id da sessão — quem chama passa o user.id validado.

export interface FavoriteProduct {
  favoriteId: string;
  id: string;
  title: string;
  price: number;
  oldPrice?: number;
  unit: string;
  imageUrl: string | null;
  isActive: boolean;
  producerName: string | null;
}

export interface FrequentProduct {
  productId: string | null;
  title: string;
  imageUrl: string | null;
  quantity: number;      // unidades compradas no total
  timesBought: number;   // em quantos pedidos apareceu
  price: number | null;  // preço de hoje (null se o produto saiu do catálogo)
  unit: string | null;
  isActive: boolean;
}

export interface FavoriteProducer {
  favoriteId: string;
  id: string;
  stallName: string;
  bio: string | null;
  bannerUrl: string | null;
  logoUrl: string | null;
  isVerified: boolean;
  ordersCount: number;           // pedidos pagos do comprador com esse feirante
  totalSpent: number;
  lastPurchaseAt: string | null;
  topProducts: FrequentProduct[]; // o que mais compra, até 6
}

export interface ShoppingListItem {
  id: string;
  productId: string | null;
  title: string;
  quantity: number;
  checked: boolean;
}

export interface ShoppingList {
  id: string;
  name: string;
  updatedAt: string;
  items: ShoppingListItem[];
}

export async function listFavoriteProducts(userId: string): Promise<FavoriteProduct[]> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('favorites'))
    .select('id, product:product_id(id, title, price, promotion_price, unit, image_url, is_active, producer:producer_id(stall_name))')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Falha ao carregar favoritos: ${error.message}`);

  return (data || [])
    .filter((f: any) => f.product)
    .map((f: any) => ({
      favoriteId: f.id,
      id: f.product.id,
      title: f.product.title,
      price: Number(f.product.promotion_price ?? f.product.price) || 0,
      oldPrice: f.product.promotion_price ? Number(f.product.price) : undefined,
      unit: f.product.unit,
      imageUrl: f.product.image_url ?? null,
      isActive: f.product.is_active !== false,
      producerName: f.product.producer?.stall_name ?? null,
    }));
}

export async function listFavoriteProducers(userId: string): Promise<FavoriteProducer[]> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('favorite_producers'))
    .select('id, producer:producer_id(id, stall_name, bio, banner_url, is_verified)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Falha ao carregar feirantes favoritos: ${error.message}`);

  const rows = (data || []).filter((f: any) => f.producer);
  const producerIds = rows.map((f: any) => f.producer.id as string);
  if (producerIds.length === 0) return [];

  // A logo fica em partners.avatar_url (producers.id = partners.id).
  // Pedidos ainda não pagos ou cancelados não contam como "compra".
  const [partnersRes, ordersRes] = await Promise.all([
    supabaseAdmin.from(getTableName('partners')).select('id, avatar_url').in('id', producerIds),
    supabaseAdmin
      .from(getTableName('user_orders'))
      .select('id, created_at')
      .eq('customer_id', userId)
      .not('status', 'in', '(cancelado,reembolsado,aguardando_pagamento)'),
  ]);
  if (partnersRes.error) throw new Error(partnersRes.error.message);
  if (ordersRes.error) throw new Error(ordersRes.error.message);

  const logos = new Map<string, string | null>((partnersRes.data || []).map((p: any) => [p.id, p.avatar_url ?? null]));
  const orderDates = new Map<string, string>((ordersRes.data || []).map((o: any) => [o.id, o.created_at]));

  let items: any[] = [];
  if (orderDates.size > 0) {
    const { data: itemRows, error: itemsErr } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('order_id, producer_id, product_id, product_title, product_image, quantity, total_price')
      .in('order_id', [...orderDates.keys()])
      .in('producer_id', producerIds);
    if (itemsErr) throw new Error(itemsErr.message);
    items = itemRows || [];
  }

  // Estado atual dos produtos comprados (preço de hoje, ativo, imagem).
  const productIds = [...new Set(items.map((i) => i.product_id).filter(Boolean))] as string[];
  const current = new Map<string, any>();
  if (productIds.length > 0) {
    const { data: prods, error: prodErr } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id, price, promotion_price, unit, image_url, is_active')
      .in('id', productIds);
    if (prodErr) throw new Error(prodErr.message);
    (prods || []).forEach((p: any) => current.set(p.id, p));
  }

  return rows.map((f: any) => {
    const pid = f.producer.id as string;
    const mine = items.filter((i) => i.producer_id === pid);

    const orderIds = new Set(mine.map((i) => i.order_id as string));
    const totalSpent = mine.reduce((sum, i) => sum + (Number(i.total_price) || 0), 0);
    const lastPurchaseAt = [...orderIds].map((id) => orderDates.get(id)!).sort().pop() ?? null;

    // Agrupa por produto (ou pelo título, se o produto foi apagado depois da compra).
    const groups = new Map<string, { productId: string | null; title: string; image: string | null; quantity: number; orders: Set<string> }>();
    for (const i of mine) {
      const key = i.product_id || `t:${i.product_title}`;
      const g = groups.get(key) ?? { productId: i.product_id ?? null, title: i.product_title, image: i.product_image ?? null, quantity: 0, orders: new Set<string>() };
      g.quantity += Number(i.quantity) || 0;
      g.orders.add(i.order_id);
      groups.set(key, g);
    }

    const topProducts: FrequentProduct[] = [...groups.values()]
      .sort((a, b) => b.orders.size - a.orders.size || b.quantity - a.quantity)
      .slice(0, 6)
      .map((g) => {
        const cur = g.productId ? current.get(g.productId) : null;
        return {
          productId: g.productId,
          title: g.title,
          imageUrl: cur?.image_url ?? g.image,
          quantity: g.quantity,
          timesBought: g.orders.size,
          price: cur ? Number(cur.promotion_price ?? cur.price) || 0 : null,
          unit: cur?.unit ?? null,
          isActive: !!cur && cur.is_active !== false,
        };
      });

    return {
      favoriteId: f.id,
      id: pid,
      stallName: f.producer.stall_name || 'Feirante',
      bio: f.producer.bio ?? null,
      bannerUrl: f.producer.banner_url ?? null,
      logoUrl: logos.get(pid) ?? null,
      isVerified: !!f.producer.is_verified,
      ordersCount: orderIds.size,
      totalSpent,
      lastPurchaseAt,
      topProducts,
    };
  });
}

export async function listShoppingLists(userId: string): Promise<ShoppingList[]> {
  const { data, error } = await supabaseAdmin
    .from(getTableName('shopping_lists'))
    .select('id, name, updated_at, items:mktplace_feira_shopping_list_items(id, product_id, title, quantity, checked, created_at)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) throw new Error(`Falha ao carregar listas: ${error.message}`);

  return (data || []).map((l: any) => ({
    id: l.id,
    name: l.name,
    updatedAt: l.updated_at,
    items: (l.items || [])
      .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((i: any) => ({
        id: i.id,
        productId: i.product_id ?? null,
        title: i.title,
        quantity: i.quantity,
        checked: !!i.checked,
      })),
  }));
}

export interface AccountSummary {
  fullName: string;
  address: { street: string; number: string; complement: string | null; neighborhood: string; city: string; state: string } | null;
}

export async function getAccountSummary(userId: string): Promise<AccountSummary> {
  const [profile, address] = await Promise.all([
    supabaseAdmin.from(getTableName('userb2c')).select('full_name').eq('id', userId).maybeSingle(),
    supabaseAdmin
      .from(getTableName('user_addresses'))
      .select('street, number, complement, neighborhood, city, state')
      .eq('user_id', userId)
      .eq('is_default', true)
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error) throw new Error(profile.error.message);
  if (address.error) throw new Error(address.error.message);
  return { fullName: profile.data?.full_name || '', address: address.data ?? null };
}
