'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';

export type Campaign = {
  id?: string;
  nome: string;
  tipo: 'popup' | 'banner' | 'email' | 'push' | 'social';
  publico: string;
  data_inicio: string | null;
  data_fim: string | null;
  orcamento: string;
  status: 'ativa' | 'pausada' | 'encerrada';
  image_url?: string | null;
  impressoes?: number;
  conversoes?: number;
};

// Tipos de campanha que realmente aparecem como uma peça visual no site —
// só esses geram/atualizam uma linha espelhada em mktplace_feira_ad_banners.
const BANNER_TIPOS = ['popup', 'banner'];

async function syncCampaignBanner(campaignId: string, campaign: Campaign) {
  const isBannerTipo = BANNER_TIPOS.includes(campaign.tipo);

  const { data: existing } = await supabaseAdmin
    .from('mktplace_feira_ad_banners')
    .select('id')
    .eq('campaign_id', campaignId)
    .maybeSingle();

  // Campanha deixou de ser popup/banner ou ainda não tem imagem — remove o
  // banner vinculado (se existir) em vez de deixar uma peça sem imagem
  // "viva" na rotação.
  if (!isBannerTipo || !campaign.image_url) {
    if (existing) {
      await supabaseAdmin.from('mktplace_feira_ad_banners').delete().eq('id', existing.id);
    }
    return;
  }

  const bannerPayload = {
    titulo: campaign.nome,
    badge: campaign.tipo === 'popup' ? 'POPUP' : 'CAMPANHA',
    badge_type: 'novo',
    cta: 'Ver Mais',
    image_url: campaign.image_url,
    link_url: '/',
    is_ad: false,
    ativo: campaign.status === 'ativa',
    plataforma: 'ambos',
    vigencia_fim: campaign.data_fim,
    campaign_id: campaignId,
    updated_at: new Date().toISOString(),
  };

  if (existing) {
    await supabaseAdmin.from('mktplace_feira_ad_banners').update(bannerPayload).eq('id', existing.id);
  } else {
    const { data: maxOrdem } = await supabaseAdmin
      .from('mktplace_feira_ad_banners')
      .select('ordem')
      .order('ordem', { ascending: false })
      .limit(1)
      .maybeSingle();
    await supabaseAdmin
      .from('mktplace_feira_ad_banners')
      .insert({ ...bannerPayload, ordem: (maxOrdem?.ordem ?? 0) + 1 });
  }
}

export async function fetchCampaignsAction() {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }

  const { data, error } = await supabaseAdmin
    .from('mktplace_feira_campaigns')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return { success: false, error: error.message, data: [] };
  return { success: true, data: data || [] };
}

export async function saveCampaignAction(campaign: Campaign) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const payload = { ...campaign, updated_at: new Date().toISOString() };
  const query = campaign.id
    ? supabaseAdmin.from('mktplace_feira_campaigns').update(payload).eq('id', campaign.id)
    : supabaseAdmin.from('mktplace_feira_campaigns').insert(payload);

  const { data, error } = await query.select().single();
  if (error) return { success: false, error: error.message };

  try {
    await syncCampaignBanner(data.id, campaign);
  } catch (bannerError: any) {
    // A campanha em si já foi salva com sucesso — não falhar a operação
    // inteira só porque o espelhamento pro banner deu erro.
    console.error('[campaigns] Falha ao sincronizar banner da campanha:', bannerError.message);
  }

  return { success: true, data };
}

export async function deleteCampaignAction(id: string) {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  await supabaseAdmin.from('mktplace_feira_ad_banners').delete().eq('campaign_id', id);

  const { error } = await supabaseAdmin.from('mktplace_feira_campaigns').delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function toggleCampaignStatusAction(id: string, newStatus: 'ativa' | 'pausada') {
  try {
    await requireAdmin();
  } catch (error: any) {
    return { success: false, error: error.message };
  }

  const { error } = await supabaseAdmin
    .from('mktplace_feira_campaigns')
    .update({ status: newStatus, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) return { success: false, error: error.message };

  await supabaseAdmin
    .from('mktplace_feira_ad_banners')
    .update({ ativo: newStatus === 'ativa' })
    .eq('campaign_id', id);

  return { success: true };
}
