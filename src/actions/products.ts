'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin, requireUser } from '@/lib/auth';
import { checkPlanLimitAction } from '@/actions/subscriptions';

// requireUser() cobre o fallback pro cookie padrão do Supabase quando
// sb-access-token não existe — ver mesmo bug corrigido em feirante.ts e
// feirante_pages.ts.
async function getSecureUserId() {
  const user = await requireUser();
  return user.id;
}

export async function fetchProductsAction() {
  try {
    const producerId = await getSecureUserId();
    const { data, error } = await supabaseAdmin
      .from(getTableName('products'))
      .select('*')
      .eq('producer_id', producerId)
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getProducerIdAction() {
  try {
    const userId = await getSecureUserId();
    let { data: producer } = await supabaseAdmin
      .from(getTableName('producers'))
      .select('id')
      .or(`id.eq.${userId},user_id.eq.${userId}`)
      .maybeSingle();

    if (!producer) {
      const { data: created } = await supabaseAdmin
        .from(getTableName('producers'))
        .insert({ id: userId, stall_name: 'Minha Banca' })
        .select('id')
        .maybeSingle();
      producer = created;
    }

    return { success: true, producerId: producer?.id ?? userId };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveProductAction(payload: {
  base: any;
  isVariable: boolean;
  variations: any[];
  editId: string | null;
  producerId?: string; // admin cadastrando em nome de outro feirante (ex: chat do Assistente)
}) {
  try {
    const { base, isVariable, variations, editId, producerId: explicitProducerId } = payload;

    const runInsert = async (rows: Record<string, any>[]) => {
      const { error } = await supabaseAdmin.from(getTableName('products')).insert(rows);
      if (error) {
        if (error.message.includes('column') && error.message.includes('does not exist')) {
          const safeRow = rows.map(r => {
            const safe = { ...r };
            delete safe.price; delete safe.unit; delete safe.stock; delete safe.promotion_price;
            return safe;
          });
          const { error: e2 } = await supabaseAdmin.from(getTableName('products')).insert(safeRow);
          if (e2) throw new Error(e2.message);
        } else if (error.message.includes('unique') || error.message.includes('duplicate key')) {
          throw new Error('Já existe um produto com esse nome nesta barraca. Use um nome diferente ou edite o produto existente.');
        } else {
          throw new Error(error.message);
        }
      }
    };

    const runUpdate = async (updatePayload: Record<string, any>, id: string, producerId: string) => {
      const { error } = await supabaseAdmin.from(getTableName('products')).update(updatePayload).eq('id', id).eq('producer_id', producerId);
      if (error) throw new Error(error.message);
    };

    const producerId = explicitProducerId
      ? (await requireAdmin(), explicitProducerId)
      : await getSecureUserId();

    // Ensure base has the correct producer_id
    base.producer_id = producerId;

    if (!editId) {
      const rowsToAdd = isVariable && variations.length > 0 ? variations.length : 1;
      const { count } = await supabaseAdmin
        .from(getTableName('products'))
        .select('id', { count: 'exact', head: true })
        .eq('producer_id', producerId);
      const limitCheck = await checkPlanLimitAction(producerId, 'max_items', (count ?? 0) + rowsToAdd - 1, 'itens cadastrados');
      if (!limitCheck.allowed) {
        return { success: false, error: `Limite de ${limitCheck.max} itens do seu plano atingido. Faça upgrade para cadastrar mais produtos.` };
      }
    }

    if (isVariable && variations.length > 0) {
      const rows = variations.map(v => ({
        ...base,
        title: v.title,
        price: Number(v.price) || Number(base.price) || 0,
        promotion_price: Number(v.price) || null,
        description: v.description,
      }));
      await runInsert(rows);
    } else if (editId) {
      await runUpdate(base, editId, producerId);
    } else {
      await runInsert([base]);
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteProductAction(id: string) {
  try {
    const producerId = await getSecureUserId();
    const { error } = await supabaseAdmin.from(getTableName('products')).delete().eq('id', id).eq('producer_id', producerId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleProductActiveAction(id: string, active: boolean) {
  try {
    const producerId = await getSecureUserId();
    const { error } = await supabaseAdmin
      .from(getTableName('products'))
      .update({ is_active: active, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('producer_id', producerId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleAdminProductActiveAction(id: string, active: boolean) {
  try {
    await requireAdmin();
    // Admin gerenciando produto de OUTRO feirante — RLS de products é
    // "producer_id = auth.uid()", então o cliente anon nunca passaria aqui;
    // supabaseAdmin (service-role) contorna isso, igual ao resto das ações
    // de admin neste arquivo.
    const { error } = await supabaseAdmin
      .from(getTableName('products'))
      .update({ is_active: active, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getCategoriesAction() {
  try {
    const { data, error } = await supabaseAdmin.from('mktplace_feira_categories').select('*').order('name');
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
export async function saveAdminCatalogProductAction(payload: any, id?: string) {
  try {
    await requireAdmin();
    if (id) {
      const { error } = await supabaseAdmin.from(getTableName('products')).update(payload).eq('id', id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from(getTableName('products')).insert(payload);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAdminCatalogProductAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('products')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
export async function saveCategoryAction(payload: any, id?: string) {
  try {
    await requireAdmin();
    if (id) {
      const { error } = await supabaseAdmin.from(getTableName('categories')).update(payload).eq('id', id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from(getTableName('categories')).insert(payload);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCategoryAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('categories')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveTagAction(payload: any, id?: string) {
  try {
    await requireAdmin();
    if (id) {
      const { error } = await supabaseAdmin.from(getTableName('tags')).update(payload).eq('id', id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from(getTableName('tags')).insert(payload);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteTagAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('tags')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function saveMeasurementUnitAction(payload: any, id?: string) {
  try {
    await requireAdmin();
    if (id) {
      const { error } = await supabaseAdmin.from('mktplace_feira_measurement_units').update(payload).eq('id', id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseAdmin.from('mktplace_feira_measurement_units').insert(payload);
      if (error) throw new Error(error.message);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteMeasurementUnitAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_measurement_units').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleAdminProductFeaturedAction(id: string, is_featured: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_products').update({ is_featured }).eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// End of file
