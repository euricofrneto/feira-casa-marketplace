'use server';
import 'server-only';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { getSessionUser, requireUser } from '@/lib/auth';
import { getBuyerDocument, saveBuyerDocument } from '@/lib/buyerDocument';

// Ações do painel unificado do comprador (/account). Toda escrita usa o id da
// sessão — nunca um id enviado pelo cliente — e confere a posse do registro.

// ── Itens de carrinho (repetir pedido / lista de compras) ─────────────────────

// Mesmo formato do CartItem de '@/context/CartContext', sem o id gerado lá.
export interface ReorderCartItem {
  productId: string;
  vendorId: string;
  producerId: string;
  cep: string | null;
  title: string;
  price: number;
  unit: string;
  quantity: number;
  imageUrl: string;
  producer: string;
  variationName?: string;
}

export interface ReorderResult {
  success: boolean;
  items: ReorderCartItem[];
  skipped: string[]; // itens que não puderam voltar ao carrinho, com o motivo
  error?: string;
}

interface Wanted {
  productId: string;
  quantity: number;
  title: string;
  variationName?: string;
}

// Preço, estoque ativo e feirante são os de HOJE, não os do pedido antigo.
async function buildCartItems(wanted: Wanted[]): Promise<{ items: ReorderCartItem[]; skipped: string[] }> {
  const items: ReorderCartItem[] = [];
  const skipped: string[] = [];
  if (wanted.length === 0) return { items, skipped };

  const ids = [...new Set(wanted.map((w) => w.productId))];
  const { data: products, error } = await supabaseAdmin
    .from(getTableName('products'))
    .select('id, title, price, promotion_price, unit, image_url, producer_id, is_active, is_variable, variations, producer:producer_id(stall_name, status)')
    .in('id', ids);
  if (error) throw new Error(error.message);

  const producerIds = [...new Set((products || []).map((p: any) => p.producer_id).filter(Boolean))];
  const ceps = new Map<string, string | null>();
  if (producerIds.length > 0) {
    const { data: pos } = await supabaseAdmin
      .from(getTableName('pos'))
      .select('producer_id, zip_code')
      .in('producer_id', producerIds);
    (pos || []).forEach((r: any) => {
      if (!ceps.has(r.producer_id)) ceps.set(r.producer_id, r.zip_code ?? null);
    });
  }

  const byId = new Map((products || []).map((p: any) => [p.id, p]));

  for (const w of wanted) {
    const p: any = byId.get(w.productId);
    if (!p || p.is_active === false || p.producer?.status !== 'active') {
      skipped.push(`${w.title} (indisponível)`);
      continue;
    }

    let price = Number(p.promotion_price ?? p.price);
    if (p.is_variable) {
      const variation = (Array.isArray(p.variations) ? p.variations : []).find(
        (v: any) => `${v.amount} ${v.unit}` === w.variationName,
      );
      if (!variation) {
        skipped.push(`${w.title} (variação não está mais à venda)`);
        continue;
      }
      price = parseFloat(variation.price);
    }
    if (!Number.isFinite(price) || price <= 0) {
      skipped.push(`${w.title} (sem preço)`);
      continue;
    }

    items.push({
      productId: p.id,
      vendorId: p.producer_id,
      producerId: p.producer_id,
      cep: ceps.get(p.producer_id) ?? null,
      title: p.title,
      price,
      unit: p.unit,
      quantity: w.quantity,
      imageUrl: p.image_url || '',
      producer: p.producer?.stall_name || 'Feirante',
      variationName: w.variationName,
    });
  }

  return { items, skipped };
}

export async function getReorderItemsAction(orderId: string): Promise<ReorderResult> {
  try {
    const user = await requireUser();

    const { data: order, error } = await supabaseAdmin
      .from(getTableName('user_orders'))
      .select('id, mktplace_feira_order_items(product_id, product_title, quantity, variation_data)')
      .eq('id', orderId)
      .eq('customer_id', user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) return { success: false, items: [], skipped: [], error: 'Pedido não encontrado.' };

    const wanted: Wanted[] = ((order as any).mktplace_feira_order_items || []).map((i: any) => ({
      productId: i.product_id,
      quantity: i.quantity,
      title: i.product_title,
      variationName: i.variation_data?.name || undefined,
    }));

    // product_id fica null se o produto foi apagado depois da compra.
    const withProduct = wanted.filter((w) => w.productId);
    const orphans = wanted.filter((w) => !w.productId).map((w) => `${w.title} (produto removido)`);

    const { items, skipped } = await buildCartItems(withProduct);
    return { success: true, items, skipped: [...orphans, ...skipped] };
  } catch (e: any) {
    return { success: false, items: [], skipped: [], error: e.message };
  }
}

export async function getListCartItemsAction(listId: string): Promise<ReorderResult> {
  try {
    const user = await requireUser();
    const { data: list, error } = await supabaseAdmin
      .from(getTableName('shopping_lists'))
      .select('id, items:mktplace_feira_shopping_list_items(product_id, title, quantity, checked)')
      .eq('id', listId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!list) return { success: false, items: [], skipped: [], error: 'Lista não encontrada.' };

    const pending = ((list as any).items || []).filter((i: any) => !i.checked);
    const catalog = pending.filter((i: any) => i.product_id);
    const freeText = pending.filter((i: any) => !i.product_id).map((i: any) => `${i.title} (item sem produto do catálogo)`);

    const { items, skipped } = await buildCartItems(
      catalog.map((i: any) => ({ productId: i.product_id, quantity: i.quantity, title: i.title })),
    );
    return { success: true, items, skipped: [...freeText, ...skipped] };
  } catch (e: any) {
    return { success: false, items: [], skipped: [], error: e.message };
  }
}

// ── Favoritos ─────────────────────────────────────────────────────────────────

// Chamado por componentes públicos (coração do card): sem sessão, devolve vazio.
export async function getMyFavoriteIdsAction(): Promise<{ products: string[]; producers: string[] }> {
  const user = await getSessionUser();
  if (!user) return { products: [], producers: [] };

  const [prods, vendors] = await Promise.all([
    supabaseAdmin.from(getTableName('favorites')).select('product_id').eq('user_id', user.id),
    supabaseAdmin.from(getTableName('favorite_producers')).select('producer_id').eq('user_id', user.id),
  ]);
  return {
    products: (prods.data || []).map((r: any) => r.product_id),
    producers: (vendors.data || []).map((r: any) => r.producer_id),
  };
}

async function toggle(table: string, column: 'product_id' | 'producer_id', targetId: string) {
  const user = await requireUser();
  const t = getTableName(table);

  const { data: existing, error: findErr } = await supabaseAdmin
    .from(t).select('id').eq('user_id', user.id).eq(column, targetId).maybeSingle();
  if (findErr) throw new Error(findErr.message);

  if (existing) {
    const { error } = await supabaseAdmin.from(t).delete().eq('id', existing.id);
    if (error) throw new Error(error.message);
    return false;
  }
  const { error } = await supabaseAdmin.from(t).insert({ user_id: user.id, [column]: targetId });
  if (error) throw new Error(error.message);
  return true;
}

export async function toggleFavoriteProductAction(productId: string) {
  try {
    const favorited = await toggle('favorites', 'product_id', productId);
    revalidatePath('/account/favorites');
    return { success: true, favorited };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function toggleFavoriteProducerAction(producerId: string) {
  try {
    const favorited = await toggle('favorite_producers', 'producer_id', producerId);
    revalidatePath('/account/favorites');
    return { success: true, favorited };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

// ── Lista de compras ──────────────────────────────────────────────────────────

async function ownedList(listId: string, userId: string) {
  const { data, error } = await supabaseAdmin
    .from(getTableName('shopping_lists')).select('id').eq('id', listId).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Lista não encontrada.');
}

async function ownedItem(itemId: string, userId: string) {
  const { data, error } = await supabaseAdmin
    .from(getTableName('shopping_list_items'))
    .select('id, list:list_id!inner(user_id)')
    .eq('id', itemId)
    .eq('list.user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Item não encontrado.');
}

function run<T>(fn: () => Promise<T>) {
  return fn()
    .then((data) => {
      revalidatePath('/account/lists');
      return { success: true as const, data };
    })
    .catch((e: any) => ({ success: false as const, error: e.message as string }));
}

export async function createShoppingListAction(name: string) {
  return run(async () => {
    const user = await requireUser();
    const clean = name.trim().slice(0, 80) || 'Minha lista';
    const { data, error } = await supabaseAdmin
      .from(getTableName('shopping_lists')).insert({ user_id: user.id, name: clean }).select('id').single();
    if (error) throw new Error(error.message);
    return data.id as string;
  });
}

export async function deleteShoppingListAction(listId: string) {
  return run(async () => {
    const user = await requireUser();
    await ownedList(listId, user.id);
    const { error } = await supabaseAdmin.from(getTableName('shopping_lists')).delete().eq('id', listId);
    if (error) throw new Error(error.message);
  });
}

export async function addShoppingListItemAction(
  listId: string,
  item: { productId?: string | null; title: string; quantity?: number },
) {
  return run(async () => {
    const user = await requireUser();
    await ownedList(listId, user.id);

    let title = item.title.trim().slice(0, 120);
    if (item.productId) {
      const { data: p } = await supabaseAdmin
        .from(getTableName('products')).select('title').eq('id', item.productId).maybeSingle();
      if (!p) throw new Error('Produto não encontrado.');
      title = p.title;
    }
    if (!title) throw new Error('Informe o nome do item.');

    const quantity = Math.max(1, Math.floor(item.quantity ?? 1));
    const { error } = await supabaseAdmin.from(getTableName('shopping_list_items')).insert({
      list_id: listId, product_id: item.productId || null, title, quantity,
    });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from(getTableName('shopping_lists')).update({ updated_at: new Date().toISOString() }).eq('id', listId);
  });
}

export async function toggleShoppingListItemAction(itemId: string, checked: boolean) {
  return run(async () => {
    const user = await requireUser();
    await ownedItem(itemId, user.id);
    const { error } = await supabaseAdmin.from(getTableName('shopping_list_items')).update({ checked }).eq('id', itemId);
    if (error) throw new Error(error.message);
  });
}

export async function removeShoppingListItemAction(itemId: string) {
  return run(async () => {
    const user = await requireUser();
    await ownedItem(itemId, user.id);
    const { error } = await supabaseAdmin.from(getTableName('shopping_list_items')).delete().eq('id', itemId);
    if (error) throw new Error(error.message);
  });
}

// Salva o pedido (ou o carrinho atual) como lista, para recomprar depois.
export async function createListFromOrderAction(orderId: string) {
  return run(async () => {
    const user = await requireUser();
    const { data: order, error } = await supabaseAdmin
      .from(getTableName('user_orders'))
      .select('created_at, mktplace_feira_order_items(product_id, product_title, quantity)')
      .eq('id', orderId).eq('customer_id', user.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) throw new Error('Pedido não encontrado.');

    const date = new Date((order as any).created_at).toLocaleDateString('pt-BR');
    const { data: list, error: listErr } = await supabaseAdmin
      .from(getTableName('shopping_lists')).insert({ user_id: user.id, name: `Pedido de ${date}` }).select('id').single();
    if (listErr) throw new Error(listErr.message);

    const rows = ((order as any).mktplace_feira_order_items || []).map((i: any) => ({
      list_id: list.id, product_id: i.product_id, title: i.product_title, quantity: i.quantity,
    }));
    if (rows.length > 0) {
      const { error: itemsErr } = await supabaseAdmin.from(getTableName('shopping_list_items')).insert(rows);
      if (itemsErr) throw new Error(itemsErr.message);
    }
    return list.id as string;
  });
}

// Nomes das listas do comprador (seletor "Adicionar à lista de compras"). Sem sessão: loggedIn=false.
export async function getMyShoppingListsAction(): Promise<{ loggedIn: boolean; lists: { id: string; name: string; count: number }[] }> {
  const user = await getSessionUser();
  if (!user) return { loggedIn: false, lists: [] };

  const { data, error } = await supabaseAdmin
    .from(getTableName('shopping_lists'))
    .select('id, name, items:mktplace_feira_shopping_list_items(id)')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });
  if (error) return { loggedIn: true, lists: [] };

  return {
    loggedIn: true,
    lists: (data || []).map((l: any) => ({ id: l.id, name: l.name, count: (l.items || []).length })),
  };
}

// Sugestões de produto ao montar a lista (busca simples por nome, só ativos).
export async function searchCatalogAction(query: string) {
  try {
    await requireUser();
    const q = query.trim().replace(/[%,()]/g, ' ').slice(0, 60);
    if (q.length < 2) return { success: true, data: [] as { id: string; title: string; unit: string }[] };

    const { data, error } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id, title, unit, producer:producer_id!inner(status)')
      .eq('is_active', true)
      .eq('producer.status', 'active')
      .ilike('title', `%${q}%`)
      .limit(8);
    if (error) throw new Error(error.message);
    return { success: true, data: (data || []).map((p: any) => ({ id: p.id, title: p.title, unit: p.unit })) };
  } catch (e: any) {
    return { success: false, error: e.message, data: [] as { id: string; title: string; unit: string }[] };
  }
}

// ── Documento fiscal: CPF (B2C) ou CNPJ (B2B), obrigatório para a nota fiscal ─

// Usado pelo checkout para decidir se abre o modal antes de fechar a compra.
export async function getMyDocumentStatusAction(): Promise<{ loggedIn: boolean; hasValidDocument: boolean; kind: 'cpf' | 'cnpj' }> {
  const user = await getSessionUser();
  if (!user) return { loggedIn: false, hasValidDocument: false, kind: 'cpf' };
  const doc = await getBuyerDocument(user.id);
  return { loggedIn: true, hasValidDocument: doc.valid, kind: doc.kind };
}

export async function saveMyDocumentAction(value: string): Promise<{ success: boolean; kind?: 'cpf' | 'cnpj'; error?: string }> {
  try {
    const user = await requireUser();
    const res = await saveBuyerDocument(user.id, value);
    if (res.success) revalidatePath('/account', 'layout');
    return res;
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

// ── Foto de perfil ────────────────────────────────────────────────────────────

const AVATAR_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const AVATAR_MAX_BYTES = 3 * 1024 * 1024;

// Recebe a imagem já recortada/comprimida pelo navegador (data URL). Valida de
// novo aqui: tipo, tamanho e o conteúdo real (assinatura dos primeiros bytes).
export async function updateMyAvatarAction(dataUrl: string): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const user = await requireUser();

    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
    if (!m) return { success: false, error: 'Envie uma imagem JPG, PNG ou WebP.' };

    const buffer = Buffer.from(m[2], 'base64');
    if (buffer.length === 0 || buffer.length > AVATAR_MAX_BYTES) {
      return { success: false, error: 'A imagem deve ter até 3 MB.' };
    }
    const sig = buffer.subarray(0, 12);
    const isJpeg = sig[0] === 0xff && sig[1] === 0xd8;
    const isPng = sig.subarray(0, 4).toString('hex') === '89504e47';
    const isWebp = sig.subarray(0, 4).toString('ascii') === 'RIFF' && sig.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) return { success: false, error: 'O arquivo não é uma imagem válida.' };

    const path = `buyer-avatars/${user.id}/avatar-${Date.now()}.${AVATAR_TYPES[m[1]]}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from('product-images')
      .upload(path, buffer, { contentType: m[1], upsert: true });
    if (upErr) throw new Error(upErr.message);

    const { data: { publicUrl } } = supabaseAdmin.storage.from('product-images').getPublicUrl(path);

    const { data, error } = await supabaseAdmin
      .from(getTableName('userb2c'))
      .update({ avatar_url: publicUrl, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select('id');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return { success: false, error: 'Perfil de comprador não encontrado.' };

    revalidatePath('/account', 'layout');
    return { success: true, url: publicUrl };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}
