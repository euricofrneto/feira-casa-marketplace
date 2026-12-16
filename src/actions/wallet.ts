'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireUser } from '@/lib/auth';

export interface SavedCardInput {
  brand: string;
  last4: string;
  holderName?: string;
  expiry?: string;
  gatewayToken: string;
  isDefault?: boolean;
}

// O número completo do cartão nunca chega aqui — só o token que o SDK do
// Mercado Pago já devolve no navegador (tokenização client-side), mais os
// dados de exibição (bandeira + últimos 4 dígitos). Nenhum PAN é lido,
// gravado nem criptografado neste arquivo.

export async function fetchSavedCardsAction() {
  try {
    const user = await requireUser();
    const { data, error } = await supabaseAdmin
      .from(getTableName('payment_methods'))
      .select('id, brand, last4, expiry, holder_name, is_default, gateway_token')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveCardAction(card: SavedCardInput) {
  try {
    const user = await requireUser();
    if (!card.gatewayToken) throw new Error('Token do cartão ausente.');

    if (card.isDefault) {
      await supabaseAdmin
        .from(getTableName('payment_methods'))
        .update({ is_default: false })
        .eq('user_id', user.id);
    }

    const { data, error } = await supabaseAdmin
      .from(getTableName('payment_methods'))
      .insert({
        user_id: user.id,
        brand: card.brand,
        last4: card.last4,
        expiry: card.expiry || null,
        holder_name: card.holderName || null,
        gateway_token: card.gatewayToken,
        is_default: !!card.isDefault,
      })
      .select('id, brand, last4, expiry, holder_name, is_default, gateway_token')
      .single();
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCardAction(id: string) {
  try {
    const user = await requireUser();
    const { error } = await supabaseAdmin
      .from(getTableName('payment_methods'))
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function setDefaultCardAction(id: string) {
  try {
    const user = await requireUser();
    await supabaseAdmin
      .from(getTableName('payment_methods'))
      .update({ is_default: false })
      .eq('user_id', user.id);
    const { error } = await supabaseAdmin
      .from(getTableName('payment_methods'))
      .update({ is_default: true })
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
