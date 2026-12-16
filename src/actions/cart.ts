'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// Dados públicos de vitrine (info de produto/produtor pro carrinho, cupom
// válido pra qualquer visitante) — sem requireUser, mesma lógica que já
// rodava direto do navegador com a chave anon, só movida pro servidor.

export async function fetchCartContextAction(vendorIds: string[], cartTitles: string[]) {
  try {
    if (vendorIds.length === 0) {
      return { success: true, productInfo: {}, verifiedProducers: {}, crossSell: {} };
    }

    const { data } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id, producer_id, is_organic, category:category_id(name)')
      .in('id', vendorIds);

    const productInfo: Record<string, { categoryName?: string; isOrganic?: boolean; producerId?: string }> = {};
    (data || []).forEach((p: any) => {
      productInfo[p.id] = { categoryName: p.category?.name, isOrganic: p.is_organic, producerId: p.producer_id };
    });

    const producerIds = [...new Set((data || []).map((p: any) => p.producer_id).filter(Boolean))];
    if (producerIds.length === 0) {
      return { success: true, productInfo, verifiedProducers: {}, crossSell: {} };
    }

    const { data: producers } = await supabaseAdmin
      .from(getTableName('producers'))
      .select('id, is_verified')
      .in('id', producerIds);
    const verifiedProducers: Record<string, boolean> = {};
    (producers || []).forEach((p: any) => { verifiedProducers[p.id] = !!p.is_verified; });

    const titlesInCart = new Set(cartTitles);
    const { data: moreProducts } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id, title, price, promotion_price, unit, image_url, producer_id')
      .in('producer_id', producerIds)
      .eq('is_active', true);

    const crossSell: Record<string, Array<{ id: string; title: string; price: number; unit: string; imageUrl: string }>> = {};
    (moreProducts || []).forEach((p: any) => {
      if (titlesInCart.has(p.title)) return;
      if (!crossSell[p.producer_id]) crossSell[p.producer_id] = [];
      if (crossSell[p.producer_id].length >= 2) return;
      crossSell[p.producer_id].push({
        id: p.id,
        title: p.title,
        price: p.promotion_price ?? p.price,
        unit: p.unit,
        imageUrl: p.image_url,
      });
    });

    return { success: true, productInfo, verifiedProducers, crossSell };
  } catch (error: any) {
    return { success: false, error: error.message, productInfo: {}, verifiedProducers: {}, crossSell: {} };
  }
}

export async function validateCouponAction(code: string, subtotal: number) {
  try {
    const { data, error } = await supabaseAdmin
      .from(getTableName('coupons'))
      .select('*')
      .eq('code', code)
      .eq('active', true)
      .single();

    if (error || !data) {
      return { success: false, error: 'Cupom inválido ou expirado.' };
    }
    if (data.min_purchase && subtotal < data.min_purchase) {
      return { success: false, error: `Valor mínimo para este cupom é R$ ${Number(data.min_purchase).toFixed(2)}` };
    }
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      return { success: false, error: 'Este cupom já expirou.' };
    }

    let discount = data.discount_type === 'percent' ? subtotal * (data.value / 100) : Number(data.value);
    if (discount > subtotal) discount = subtotal;

    return { success: true, discount, message: data.description || 'Cupom aplicado com sucesso!' };
  } catch {
    return { success: false, error: 'Erro ao validar cupom. Tente novamente.' };
  }
}
