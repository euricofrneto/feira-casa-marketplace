'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth';

const VALID_LINK_TYPES = ['url', 'loja'];

export async function fetchBannersAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('ad_banners'))
      .select('*')
      .order('ordem');
    if (error) throw new Error(error.message);
    return { success: true, banners: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, banners: [] };
  }
}

export async function saveBannerAction(banner: Record<string, any>) {
  try {
    await requireAdmin();

    if (banner.link_type && !VALID_LINK_TYPES.includes(banner.link_type)) {
      throw new Error('Tipo de redirecionamento inválido.');
    }

    const { id, ...rest } = banner;
    const payload = { ...rest, updated_at: new Date().toISOString() };

    const query = id
      ? supabaseAdmin.from(getTableName('ad_banners')).update(payload).eq('id', id)
      : supabaseAdmin.from(getTableName('ad_banners')).insert(payload);

    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteBannerAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('ad_banners')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchPendingAdsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .select('*, producer:producer_id(stall_name)')
      .eq('status', 'Em Análise')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, ads: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, ads: [] };
  }
}

export async function approveAdAction(adId: string) {
  try {
    await requireAdmin();

    const { data: ad, error: fetchError } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .select('*, producer:producer_id(stall_name)')
      .eq('id', adId)
      .maybeSingle();
    if (fetchError) throw new Error(fetchError.message);
    if (!ad) throw new Error('Anúncio não encontrado.');

    const { data: maxOrdem } = await supabaseAdmin
      .from(getTableName('ad_banners'))
      .select('ordem')
      .order('ordem', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error: insertError } = await supabaseAdmin.from(getTableName('ad_banners')).insert({
      titulo: ad.title,
      subtitulo: ad.subtitle,
      cta: ad.cta || 'Ver Banca',
      badge: 'PATROCINADO',
      badge_type: 'patrocinado',
      image_url: ad.image_url,
      mobile_image_url: ad.mobile_image_url,
      link_url: ad.link_type === 'url' ? ad.image_url : null,
      link_type: ad.link_type,
      target_id: ad.target_id,
      anunciante: (ad.producer as any)?.stall_name || null,
      anunciante_type: 'feirante',
      is_ad: true,
      ativo: true,
      ordem: (maxOrdem?.ordem ?? 0) + 1,
      plataforma: ad.platform,
      package_id: ad.package_id,
    });
    if (insertError) throw new Error(insertError.message);

    const { error: updateError } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .update({ status: 'Ativo' })
      .eq('id', adId);
    if (updateError) throw new Error(updateError.message);

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ── Banners de conteúdo (mid-content / sidebar na home) ──────────────────
// Tabela separada de ad_banners (carrossel hero) — mktplace_feira_banners.
// Antes não tinha nenhuma tela de admin pra isso: a home lia a tabela mas
// nada escrevia nela, então ficava sempre vazia.

const CONTENT_BANNER_POSITIONS = ['mid-content', 'sidebar'];

export async function fetchContentBannersAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(getTableName('banners'))
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, banners: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, banners: [] };
  }
}

export async function saveContentBannerAction(banner: Record<string, any>) {
  try {
    await requireAdmin();

    if (!banner.image_url) throw new Error('A imagem do banner é obrigatória.');
    if (!CONTENT_BANNER_POSITIONS.includes(banner.position)) {
      throw new Error('Posição inválida — use mid-content ou sidebar.');
    }

    const { id, ...rest } = banner;
    const payload = { ...rest, updated_at: new Date().toISOString() };

    const query = id
      ? supabaseAdmin.from(getTableName('banners')).update(payload).eq('id', id)
      : supabaseAdmin.from(getTableName('banners')).insert(payload);

    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteContentBannerAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from(getTableName('banners')).delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function rejectAdAction(adId: string, note?: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_ads')
      .update({ status: 'Rejeitado', note: note || null })
      .eq('id', adId);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
