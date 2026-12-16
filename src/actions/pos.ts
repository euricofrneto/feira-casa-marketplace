'use server';
import 'server-only';

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase, getTableName } from '@/lib/supabase';
import { cookies } from 'next/headers';

import { createClient } from '@/lib/supabase/server';

import { rateLimit } from '@/lib/rate-limit';
import { isAdminUser } from '@/lib/auth';

function parseProductPrice(p: any) {
  if (p.isVariable && p.variations?.length > 0) {
    return parseFloat(String(p.variations[0].price).replace(',', '.')) || 0;
  }
  return parseFloat(String(p.price).replace(',', '.')) || 0;
}

async function getSecureUserId(fallbackUid?: string) {
  const cookieStore = await cookies();
  const token = cookieStore.get('sb-access-token')?.value;

  let sessionUser = null;

  if (token) {
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (!error && user) sessionUser = user;
  }

  if (!sessionUser) {
    const supabaseServer = await createClient();
    const { data: { user } } = await supabaseServer.auth.getUser();
    if (user) sessionUser = user;
  }

  if (sessionUser) {
    if (fallbackUid && fallbackUid !== sessionUser.id) {
      // Allow admins to act on behalf of the fallbackUid. Uses the same
      // isAdminUser() check as requireAdmin() everywhere else — the old
      // inline check here only matched by id and silently missed admins
      // recognized via email fallback or profiles.user_type === 'admin',
      // which meant a POS created by such an admin got attributed to the
      // admin's own account instead of the feirante's (no error, just
      // wrong producer_id, so it never showed up in the feirante's list).
      const isAdmin = await isAdminUser({ id: sessionUser.id, email: sessionUser.email ?? null });
      if (isAdmin) {
        return fallbackUid;
      }
    }
    return sessionUser.id;
  }

  // Only reached with no session at all — allowed exclusively outside
  // production, for local dev testing.
  if (fallbackUid && process.env.NODE_ENV !== 'production') return fallbackUid;
  throw new Error('Não autorizado. Token ausente ou inválido.');
}

export async function savePosAction(payload: any) {
  try {
    const {
      wizardFeirante,
      isEditMode,
      editingPos,
      wPosName,
      wPosType,
      wBannerUrl,
      wSelectedFairIds,
      wProducts,
      existingProducts,
      wStreet,
      wNeighborhood,
      wCity,
      wState,
      wZipCode,
      wLat,
      wLng,
      wSchedule,
      wSaleMode,
      wPeriodicity,
    } = payload;

    const uid = await getSecureUserId(wizardFeirante?.id);

    // RATE LIMITING
    const rateLimitResult = await rateLimit(`savePosAction:${uid}`, 5, 60); // max 5 per minute
    if (!rateLimitResult.success) {
      return { success: false, error: 'Muitas requisições. Tente novamente em alguns segundos.' };
    }

    if (!wPosName?.trim()) {
      return { success: false, error: 'Dados insuficientes.' };
    }

    // Um PDV só fica visível/ativo no site público depois que o feirante for
    // aprovado — checa direto no banco (não confia no status vindo do client).
    const { data: partnerRow } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('status')
      .eq('id', uid)
      .maybeSingle();
    const posStatus = partnerRow?.status === 'approved' ? 'active' : 'inactive';

    if (isEditMode && editingPos) {
      let finalBannerUrl = wBannerUrl || null;
      if (finalBannerUrl && finalBannerUrl.startsWith('data:image/')) {
        const { uploadImageAction } = await import('@/actions/upload');
        const uploadRes = await uploadImageAction({
          base64: finalBannerUrl,
          fileName: `pos-banner-${editingPos.id}-${Date.now()}.png`,
          folder: `pos/${editingPos.id}`,
          bucket: 'site-assets'
        });
        if (uploadRes.success) {
          finalBannerUrl = uploadRes.url;
        }
      }

      const posFields = {
        name: wPosName,
        type: wPosType,
        banner_url: finalBannerUrl,
        address: wPosType === 'loja_fisica' ? [wStreet, wNeighborhood].filter(Boolean).join(', ') || null : null,
        city: wPosType === 'loja_fisica' ? wCity || null : null,
        state: wPosType === 'loja_fisica' ? wState || null : null,
        zip_code: wPosType === 'loja_fisica' ? wZipCode || null : null,
        lat: wPosType === 'loja_fisica' && wLat ? parseFloat(wLat) : null,
        lng: wPosType === 'loja_fisica' && wLng ? parseFloat(wLng) : null,
        status: posStatus,
        schedule: wSchedule || null,
      };

      const { error: updErr } = await supabaseAdmin
        .from('mktplace_feira_pos')
        .update(posFields)
        .eq('id', editingPos.id)
        .eq('producer_id', uid);
      if (updErr) throw new Error(updErr.message);

      // Replace fair links
      await supabaseAdmin.from('mktplace_feira_pos_fairs').delete().eq('pos_id', editingPos.id);
      if (wSelectedFairIds?.length > 0) {
        await supabaseAdmin.from('mktplace_feira_pos_fairs').insert(
          wSelectedFairIds.map((fairId: string) => ({ pos_id: editingPos.id, fair_id: fairId }))
        );
      }

      const originalIds = new Set((existingProducts || []).map((p: any) => p.id).filter(Boolean));
      const currentTempIds = new Set((wProducts || []).map((p: any) => p.tempId));

      const existingProds = (wProducts || []).filter((p: any) => originalIds.has(p.tempId));
      if (existingProds.length) {
        for (const p of existingProds) {
          if (p.imageUrl && p.imageUrl.startsWith('data:image/')) {
            const { uploadImageAction } = await import('@/actions/upload');
            const uploadRes = await uploadImageAction({
              base64: p.imageUrl,
              fileName: `product-${Date.now()}-${Math.random().toString(36).slice(2)}.png`,
              folder: `products/${editingPos.id}`,
              bucket: 'product-images'
            });
            if (uploadRes.success) {
              p.imageUrl = uploadRes.url;
            }
          }
          const parsedPrice = parseProductPrice(p);
          await supabaseAdmin.from(getTableName('products'))
            .update({
              pos_id: editingPos.id,
              title: p.title,
              ...(parsedPrice > 0 ? { price: parsedPrice } : {}),
              unit: p.isVariable ? (p.variations?.[0]?.unit || p.unit) : p.unit,
              is_organic: p.organic,
              tags: p.fresh ? ['Frescor Diário'] : [],
              stock: parseInt(p.stock) || 0,
              low_stock_threshold: parseInt(p.threshold || '0') || 0,
              ...(p.imageUrl !== undefined ? { image_url: p.imageUrl || null } : {}),
              is_variable: p.isVariable || false,
              variations: p.isVariable ? p.variations : []
            })
            .eq('id', p.tempId);
        }
      }

      const toUnlink = [...originalIds].filter(id => !currentTempIds.has(id as string)) as string[];
      if (toUnlink.length) {
        // Exclusivos desta barraca (pos_id = editingPos.id) → deletar de vez
        await supabaseAdmin.from(getTableName('products')).delete()
          .in('id', toUnlink).eq('pos_id', editingPos.id);
        // Produtos de nível produtor (pos_id diferente) → apenas desvincular
        await supabaseAdmin.from(getTableName('products'))
          .update({ pos_id: null })
          .in('id', toUnlink).neq('pos_id', editingPos.id);
      }

      const newProds = (wProducts || []).filter((p: any) => !originalIds.has(p.tempId));
      if (newProds.length) {
        // Upload images for new products
        for (const p of newProds) {
          if (p.imageUrl && p.imageUrl.startsWith('data:image/')) {
            const { uploadImageAction } = await import('@/actions/upload');
            const uploadRes = await uploadImageAction({
              base64: p.imageUrl,
              fileName: `product-${Date.now()}-${Math.random().toString(36).slice(2)}.png`,
              folder: `products/${editingPos.id}`,
              bucket: 'product-images'
            });
            if (uploadRes.success) {
              p.imageUrl = uploadRes.url;
            }
          }
        }
        const { error: insertErr } = await supabaseAdmin.from(getTableName('products')).insert(
          newProds.map((p: any) => ({
            producer_id: uid,
            pos_id: editingPos.id,
            title: p.title,
            price: parseProductPrice(p),
            unit: p.isVariable ? (p.variations?.[0]?.unit || p.unit) : p.unit,
            is_organic: p.organic,
            tags: p.fresh ? ['Frescor Diário'] : [],
            stock: parseInt(p.stock) || 0,
            low_stock_threshold: parseInt(p.threshold || '0') || 0,
            is_active: true, description: '',
            image_url: p.imageUrl || null,
            is_variable: p.isVariable || false,
            variations: p.isVariable ? p.variations : []
          }))
        );
        if (insertErr) {
          if (insertErr.message.includes('unique') || insertErr.message.includes('duplicate key')) {
            throw new Error('Um dos produtos já existe nesta barraca. Verifique se há nomes duplicados e tente novamente.');
          }
          throw new Error(insertErr.message);
        }
      }

      revalidatePath('/feiras');
      revalidatePath('/feirantes');
      revalidatePath('/admin/gestao/feirantes', 'layout');
      return { success: true, posId: editingPos.id };
    }

    // CREATE MODE
    await supabaseAdmin.from(getTableName('profiles'))
      .upsert({ id: uid, user_type: 'feirante' }, { onConflict: 'id', ignoreDuplicates: true });
    await supabaseAdmin.from(getTableName('producers'))
      .upsert({ id: uid, stall_name: wPosName }, { onConflict: 'id', ignoreDuplicates: true });
    
    const producerId = uid;

    let finalBannerUrl = wBannerUrl || null;
    if (finalBannerUrl && finalBannerUrl.startsWith('data:image/')) {
      const { uploadImageAction } = await import('@/actions/upload');
      const uploadRes = await uploadImageAction({
        base64: finalBannerUrl,
        fileName: `pos-banner-${producerId}-${Date.now()}.png`,
        folder: `pos/${producerId}`,
        bucket: 'site-assets'
      });
      if (uploadRes.success) {
        finalBannerUrl = uploadRes.url;
      }
    }

    const posFields = {
      name: wPosName,
      type: wPosType,
      banner_url: finalBannerUrl,
      address: wPosType === 'loja_fisica' ? [wStreet, wNeighborhood].filter(Boolean).join(', ') || null : null,
      city: wPosType === 'loja_fisica' ? wCity || null : null,
      state: wPosType === 'loja_fisica' ? wState || null : null,
      zip_code: wPosType === 'loja_fisica' ? wZipCode || null : null,
      lat: wPosType === 'loja_fisica' && wLat ? parseFloat(wLat) : null,
      lng: wPosType === 'loja_fisica' && wLng ? parseFloat(wLng) : null,
      status: posStatus,
      schedule: wSchedule || null,
      sale_mode: wSaleMode || null,
      periodicity: wPeriodicity || null,
    };

    const { data: posData, error: posErr } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .insert({ producer_id: producerId, ...posFields })
      .select('id').single();
    if (posErr) throw new Error(posErr.message);

    if (wSelectedFairIds?.length > 0) {
      await supabaseAdmin.from('mktplace_feira_pos_fairs').insert(
        wSelectedFairIds.map((fairId: string) => ({ pos_id: posData.id, fair_id: fairId }))
      );
    }

    if (wProducts?.length > 0) {
      // Upload images for products
      for (const p of wProducts) {
        if (p.imageUrl && p.imageUrl.startsWith('data:image/')) {
          const { uploadImageAction } = await import('@/actions/upload');
          const uploadRes = await uploadImageAction({
            base64: p.imageUrl,
            fileName: `product-${Date.now()}-${Math.random().toString(36).slice(2)}.png`,
            folder: `products/${posData.id}`,
            bucket: 'product-images'
          });
          if (uploadRes.success) {
            p.imageUrl = uploadRes.url;
          }
        }
      }
      const { error: createProdErr } = await supabaseAdmin.from(getTableName('products')).insert(
        wProducts.map((p: any) => ({
          producer_id: producerId,
          pos_id: posData.id,
          title: p.title,
          price: parseProductPrice(p),
          unit: p.isVariable ? (p.variations?.[0]?.unit || p.unit) : p.unit,
          is_organic: p.organic,
          tags: p.fresh ? ['Frescor Diário'] : [],
          stock: parseInt(p.stock) || 0,
          low_stock_threshold: parseInt(p.threshold || '0') || 0,
          is_active: true, description: '',
          image_url: p.imageUrl || null,
          is_variable: p.isVariable || false,
          variations: p.isVariable ? p.variations : []
        }))
      );
      if (createProdErr) {
        if (createProdErr.message.includes('unique') || createProdErr.message.includes('duplicate key')) {
          throw new Error('Há produtos com nomes duplicados na barraca. Verifique e remova os repetidos antes de salvar.');
        }
        throw new Error(createProdErr.message);
      }
    }

    revalidatePath('/feiras');
    revalidatePath('/feirantes');
    revalidatePath('/admin/gestao/feirantes', 'layout');
    return { success: true, posId: posData.id };
  } catch (error: any) {
    console.error('savePosAction error:', error);
    return { success: false, error: error.message || 'Erro interno.' };
  }
}

export async function fetchProductSuggestionsAction(searchQuery: string) {
  try {
    const { data } = await supabaseAdmin
      .from(getTableName('products'))
      .select('title, image_url, unit, description, category_id, is_organic, tags, price, promotion_price')
      .ilike('title', `%${searchQuery}%`)
      .is('producer_id', null)
      .limit(8);
      
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
