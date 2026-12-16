'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireUser, requireAdmin, assertOwnsPos, assertOwnsProduct } from '@/lib/auth';
import { checkPlanLimitAction } from '@/actions/subscriptions';
import { brDateKey } from '@/lib/brTime';
import { PAID_ORDER_STATUSES } from '@/lib/orderStatus';

export async function fetchMyPointsAction(_userId: string) {
  try {
    const sessionUser = await requireUser();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .select(`
        id, name, type, banner_url, created_at, schedule,
        mktplace_feira_pos_fairs (
          fair:fair_id ( id, name, location, city, state )
        )
      `)
      .eq('producer_id', sessionUser.id);

    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchPosMetricsAction() {
  try {
    const sessionUser = await requireUser();

    const { data: products } = await supabaseAdmin
      .from('mktplace_feira_products')
      .select('id, pos_id')
      .eq('producer_id', sessionUser.id);

    const posIdByProduct = new Map<string, string | null>();
    (products || []).forEach((p: any) => posIdByProduct.set(p.id, p.pos_id));

    const { data: items } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select('product_id, quantity, unit_price, created_at, order:order_id(status)')
      .eq('producer_id', sessionUser.id);

    const todayKey = brDateKey(new Date());

    let vendaTotalHoje = 0;
    const vendaPorPos: Record<string, number> = {};

    for (const item of items || []) {
      const order = item.order as any;
      // Venda = pedido pago (não conta aguardando_pagamento, cancelado, reembolsado).
      if (!PAID_ORDER_STATUSES.includes(order?.status)) continue;
      if (brDateKey(new Date(item.created_at)) !== todayKey) continue;

      const value = (item.quantity || 1) * (item.unit_price || 0);
      vendaTotalHoje += value;

      const posId = posIdByProduct.get(item.product_id);
      if (posId) vendaPorPos[posId] = (vendaPorPos[posId] || 0) + value;
    }

    return { success: true, vendaTotalHoje, vendaPorPos };
  } catch (error: any) {
    return { success: false, error: error.message, vendaTotalHoje: 0, vendaPorPos: {} as Record<string, number> };
  }
}

export async function fetchManageProductsAction(posId: string) {
  try {
    const sessionUser = await requireUser();
    await assertOwnsPos(posId, sessionUser.id);

    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_products')
      .select('*')
      .eq('pos_id', posId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deletePosAction(recordId: string) {
  try {
    const sessionUser = await requireUser();
    await assertOwnsPos(recordId, sessionUser.id);

    // Delete dependent relationships explicitly to avoid Foreign Key constraint errors
    const { error: err1 } = await supabaseAdmin.from('mktplace_feira_pos_fairs').delete().eq('pos_id', recordId);
    if (err1) throw new Error(`Erro ao deletar feiras do POS: ${err1.message}`);

    const { error: err2 } = await supabaseAdmin
      .from('mktplace_feira_products')
      .update({ pos_id: null, is_active: false })
      .eq('pos_id', recordId);
    if (err2) throw new Error(`Erro ao desvincular produtos do POS: ${err2.message}`);

    const { error } = await supabaseAdmin.from('mktplace_feira_pos').delete().eq('id', recordId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    console.error("DEBUG deletePosAction error:", error);
    return { success: false, error: error.message };
  }
}

// Versão usada pelo painel administrativo: a RLS de mktplace_feira_pos só libera
// DELETE quando producer_id = auth.uid(), então um admin excluindo o PDV de outra
// pessoa é sempre bloqueado pela RLS — sem erro, mas sem apagar nada (o cliente
// recebe { error: null }, atualiza o estado local e mostra sucesso, mas a linha
// continua no banco). Aqui usamos supabaseAdmin (service role) para ignorar a RLS,
// e checamos privilégio de admin em vez de dono do PDV.
export async function adminDeletePosAction(recordId: string) {
  try {
    await requireAdmin();

    const { error: err1 } = await supabaseAdmin.from('mktplace_feira_pos_fairs').delete().eq('pos_id', recordId);
    if (err1) throw new Error(`Erro ao deletar feiras do POS: ${err1.message}`);

    const { error: err2 } = await supabaseAdmin
      .from('mktplace_feira_products')
      .update({ pos_id: null, is_active: false })
      .eq('pos_id', recordId);
    if (err2) throw new Error(`Erro ao desvincular produtos do POS: ${err2.message}`);

    const { error } = await supabaseAdmin.from('mktplace_feira_pos').delete().eq('id', recordId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    console.error("DEBUG adminDeletePosAction error:", error);
    return { success: false, error: error.message };
  }
}

// 'active' = Aprovado (o dropdown usa os rótulos em PT-BR; o nome da coluna
// em si ficou 'active' por já ser o valor usado desde antes deste dropdown
// existir — trocar o valor gravado quebraria os PDVs já aprovados).
export type AdminPosStatus = 'pending' | 'active' | 'inadimplente' | 'inactive';

export async function adminUpdatePosStatusAction(recordId: string, status: AdminPosStatus) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_pos').update({ status }).eq('id', recordId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveIdentityAction(payload: any) {
  try {
    const sessionUser = await requireUser();
    const {
      managingPointId,
      posType,
      editPosName,
      editPosBannerUrl,
      editPosSelectedFairs,
      address, city, state, zipCode, lat, lng
    } = payload;

    await assertOwnsPos(managingPointId, sessionUser.id);

    if (posType === 'loja_fisica') {
      const updateFields: Record<string, any> = {
        name: editPosName,
        banner_url: editPosBannerUrl || null,
      };
      if (address !== undefined) updateFields.address = address;
      if (city !== undefined) updateFields.city = city;
      if (state !== undefined) updateFields.state = state;
      if (zipCode !== undefined) updateFields.zip_code = zipCode;
      if (lat !== undefined && lat !== '') updateFields.lat = Number(lat) || null;
      if (lng !== undefined && lng !== '') updateFields.lng = Number(lng) || null;
      if (payload.schedule !== undefined) updateFields.schedule = payload.schedule;
      const { error: updErr } = await supabaseAdmin.from('mktplace_feira_pos').update(updateFields).eq('id', managingPointId);
      if (updErr) console.warn("Failed to update extra address fields", updErr);
    } else {
      const { error: posError } = await supabaseAdmin.from('mktplace_feira_pos').update({
        name: editPosName,
        banner_url: editPosBannerUrl || null
      }).eq('id', managingPointId);
      if (posError) throw new Error(posError.message);
    }

    await supabaseAdmin.from('mktplace_feira_pos_fairs').delete().eq('pos_id', managingPointId);
    if (editPosSelectedFairs && editPosSelectedFairs.length > 0) {
      const fairsToInsert = editPosSelectedFairs.map((fid: string) => ({ pos_id: managingPointId, fair_id: fid }));
      await supabaseAdmin.from('mktplace_feira_pos_fairs').insert(fairsToInsert);
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function savePromoAction(promoProductId: string, updates: any) {
  try {
    const sessionUser = await requireUser();
    await assertOwnsProduct(promoProductId, sessionUser.id);

    const { error } = await supabaseAdmin
      .from('mktplace_feira_products')
      .update(updates)
      .eq('id', promoProductId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function quickAddProductAction(payload: { isEdit: boolean, editingProductId: string | null, productData: any }) {
  try {
    const sessionUser = await requireUser();
    const rows = Array.isArray(payload.productData) ? payload.productData : [payload.productData];
    // producer_id is never trusted from the client — always the caller's own id.
    rows.forEach((row: any) => { row.producer_id = sessionUser.id; });

    if (payload.isEdit && payload.editingProductId) {
      await assertOwnsProduct(payload.editingProductId, sessionUser.id);
      const { error } = await supabaseAdmin.from('mktplace_feira_products').update(payload.productData).eq('id', payload.editingProductId).eq('producer_id', sessionUser.id);
      if (error) throw new Error(error.message);
    } else {
      for (const row of rows) {
        if (row.pos_id) await assertOwnsPos(row.pos_id, sessionUser.id);
      }
      const { error } = await supabaseAdmin.from('mktplace_feira_products').insert(payload.productData);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// POS Creation Wizard action
export async function createPosWizardAction(payload: any) {
  try {
    const sessionUser = await requireUser();
    const {
      posName, posType, bannerUrl,
      address, city, state, zipCode, lat, lng,
      selectedFairIds, productsToInsert,
      schedule, fairType, saleMode, periodicity,
    } = payload;
    // Identity always comes from the verified session, never from the client payload.
    const userId = sessionUser.id;
    const userEmail = sessionUser.email ?? payload.userEmail;

    // Todo PDV novo nasce pendente de aprovação do admin — independente do
    // status já aprovado da conta do feirante. A barraca em si (endereço,
    // feiras vinculadas etc.) precisa ser revisada antes de ficar visível/
    // ativa no site, não só a conta do feirante como um todo.
    const posStatus = 'pending';

    const { count: posCount } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .select('id', { count: 'exact', head: true })
      .eq('producer_id', userId);
    const limitCheck = await checkPlanLimitAction(userId, 'max_stalls', posCount ?? 0, 'barracas/pontos de venda');
    if (!limitCheck.allowed) {
      return { success: false, error: `Limite de ${limitCheck.max} barraca(s) do seu plano atingido. Faça upgrade para criar mais pontos de venda.` };
    }

    const { data: profileExists } = await supabaseAdmin.from(getTableName('profiles')).select('id').eq('id', userId).maybeSingle();
    if (!profileExists) {
      await supabaseAdmin.from(getTableName('profiles')).insert({ 
        id: userId, 
        full_name: 'Feirante', 
        user_type: 'feirante',
        email: userEmail
      });
    }

    const { data: producerExists } = await supabaseAdmin.from(getTableName('producers')).select('id').eq('id', userId).maybeSingle();
    if (!producerExists) {
      await supabaseAdmin.from(getTableName('producers')).insert({ id: userId, stall_name: posName });
    }

    const { data: posData, error: posError } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .insert({
        producer_id: userId,
        name: posName,
        type: posType,
        banner_url: bannerUrl || null,
        address: posType === 'loja_fisica' ? address : null,
        city: posType === 'loja_fisica' ? city : null,
        state: posType === 'loja_fisica' ? state : null,
        zip_code: posType === 'loja_fisica' ? zipCode : null,
        lat: posType === 'loja_fisica' ? lat : null,
        lng: posType === 'loja_fisica' ? lng : null,
        status: posStatus,
        schedule: schedule || null,
        fair_type: fairType || null,
        sale_mode: saleMode || null,
        periodicity: periodicity || null,
      })
      .select('id')
      .single();

    if (posError) throw new Error(posError.message);

    if (selectedFairIds && selectedFairIds.length > 0 && posType === 'barraca') {
      const fairsToInsert = selectedFairIds.map((fairId: string) => ({
        pos_id: posData.id,
        fair_id: fairId
      }));
      await supabaseAdmin.from('mktplace_feira_pos_fairs').insert(fairsToInsert);
    }

    if (productsToInsert && productsToInsert.length > 0) {
      const products = productsToInsert.map((p: any) => ({ ...p, pos_id: posData.id, producer_id: userId }));
      const { error: prodErr } = await supabaseAdmin.from('mktplace_feira_products').insert(products);
      if (prodErr) throw new Error(prodErr.message);
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
