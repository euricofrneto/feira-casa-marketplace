'use server';
import 'server-only';

// Lacres de segurança (anti-violação) por pedido — PRD "Ecossistema de
// Feira Livre Digital & Despacho Autônomo com IA". Fase 1: registro manual
// (e opcionalmente uma foto anexada só para guarda, sem OCR ainda) + gate de
// despacho. Leitura automática por câmera/IA fica para uma fase seguinte.

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser } from '@/lib/auth';
import { notifyOrderSealed } from '@/lib/notify';

async function resolveProducerId(sessionUserId: string) {
  // mktplace_feira_producers.id é o próprio id de sessão do feirante — a
  // tabela não tem coluna user_id (o .or() antigo errava sempre nisso,
  // tratando silenciosamente qualquer feirante como "sem produtor").
  const { data: producer } = await supabaseAdmin
    .from('mktplace_feira_producers')
    .select('id')
    .eq('id', sessionUserId)
    .maybeSingle();
  return producer?.id || null;
}

async function assertOwnsOrder(orderId: string, producerId: string) {
  const { count } = await supabaseAdmin
    .from('mktplace_feira_order_items')
    .select('id', { count: 'exact', head: true })
    .eq('order_id', orderId)
    .eq('producer_id', producerId);
  if (!count || count === 0) throw new Error('Sem permissão para este pedido.');
}

export async function fetchOrderSealsAction(orderId: string) {
  try {
    const sessionUser = await requireUser();
    const producerId = await resolveProducerId(sessionUser.id);
    if (!producerId) return { success: false, error: 'Vendedor não encontrado.', data: [] };
    await assertOwnsOrder(orderId, producerId);

    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_order_seals')
      .select('id, seal_code, label, photo_url, created_at')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function addOrderSealsAction(
  orderId: string,
  seals: { code: string; label?: string; photoUrl?: string | null }[]
) {
  try {
    const sessionUser = await requireUser();
    const producerId = await resolveProducerId(sessionUser.id);
    if (!producerId) return { success: false, error: 'Vendedor não encontrado.' };
    await assertOwnsOrder(orderId, producerId);

    const validSeals = seals.filter((s) => s.code.trim());
    if (validSeals.length === 0) return { success: false, error: 'Informe pelo menos um código de lacre.' };

    const rows = validSeals.map((s) => ({
      order_id: orderId,
      seal_code: s.code.trim().toUpperCase(),
      label: s.label?.trim() || null,
      photo_url: s.photoUrl || null,
      created_by: sessionUser.id,
    }));

    const { error } = await supabaseAdmin.from('mktplace_feira_order_seals').insert(rows);
    if (error) throw new Error(error.message);

    // Fire-and-forget — nunca deve travar o registro do lacre.
    notifyOrderSealed(orderId, validSeals.map((s) => s.code.trim().toUpperCase())).catch(() => {});

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteOrderSealAction(sealId: string) {
  try {
    const sessionUser = await requireUser();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_order_seals')
      .delete()
      .eq('id', sealId)
      .eq('created_by', sessionUser.id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Validates at least one seal exists, advances order to 'pronto', and triggers
// motoboy dispatch. Used by vendor portal, admin panel, and WhatsApp AI webhook.
export async function setOrderReadyAction(orderId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { count } = await supabaseAdmin
      .from('mktplace_feira_order_seals')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId);

    if (!count || count === 0) {
      return { success: false, error: 'Registre pelo menos um código de lacre antes de marcar como pronto.' };
    }

    const { error } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update({ status: 'pronto', updated_at: new Date().toISOString() })
      .eq('id', orderId);

    if (error) throw new Error(error.message);

    // Dispatch motoboy — dynamic import avoids circular dep with dispatch.ts
    const { dispatchMotoboy } = await import('@/lib/dispatch');
    dispatchMotoboy(orderId).catch(() => {});

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// Admin override: add a seal code and immediately advance to pronto + dispatch.
// No ownership check — admin can operate on any order.
export async function adminAddSealAndSetReadyAction(
  orderId: string,
  sealCode: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!sealCode.trim()) return { success: false, error: 'Código de lacre é obrigatório.' };

    const sessionUser = await requireUser();

    const { error } = await supabaseAdmin.from('mktplace_feira_order_seals').insert({
      order_id: orderId,
      seal_code: sealCode.trim().toUpperCase(),
      label: 'Admin',
      created_by: sessionUser.id,
    });
    if (error) throw new Error(error.message);

    return setOrderReadyAction(orderId);
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
