import 'server-only';
import React from 'react';
import FeirantesClient from './FeirantesClient';
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- Server Component (sem 'use client'), uso legítimo de supabaseAdmin
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';

// Força a página a ser renderizada dinamicamente para ter os dados mais atualizados
export const dynamic = 'force-dynamic';

export default async function FeirantesPage() {
  // Fetch initial fairs
  const { data: fairs } = await supabaseAdmin
    .from('mktplace_feira_fairs')
    .select('id, name, city, state, neighborhood, cep, operating_hours, operating_days, image_url')
    .eq('is_active', true)
    .order('name');

  // Fetch initial partners (feirantes), producers ratings, and sales
  const [{ data: partners }, { data: producers }, { data: payouts }] = await Promise.all([
    supabaseAdmin
      .from('mktplace_feira_partners')
      .select('*')
      .or('is_hidden.is.null,is_hidden.eq.false')
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('mktplace_feira_producers')
      .select('id, rating, banner_url'),
    supabaseAdmin
      .from('mktplace_feira_seller_payouts')
      .select('producer_id, gross_amount'),
  ]);

  const ratingByProducer = new Map<string, number>();
  (producers || []).forEach((pr: any) => {
    ratingByProducer.set(pr.id, Number(pr.rating) || 5.0);
  });

  const salesByProducer = new Map<string, { count: number; total: number }>();
  (payouts || []).forEach((pay: any) => {
    if (!pay.producer_id) return;
    const prev = salesByProducer.get(pay.producer_id) || { count: 0, total: 0 };
    salesByProducer.set(pay.producer_id, {
      count: prev.count + 1,
      total: prev.total + Number(pay.gross_amount || 0),
    });
  });

  // Deduplicar por nome comercial / e-mail (ex: Barraca da Lindaura duplicada), mantendo o registro aprovado/mais completo
  const dedupedPartnersMap = new Map<string, any>();
  for (const p of partners || []) {
    const bKey = (p.business_name || p.full_name || p.email || p.id || '').trim().toLowerCase();
    const existing = dedupedPartnersMap.get(bKey);
    if (!existing) {
      dedupedPartnersMap.set(bKey, p);
    } else {
      const scoreNew = (p.status === 'approved' ? 4 : 0) + (p.avatar_url ? 2 : 0) + (p.cpf_cnpj ? 1 : 0);
      const scoreOld = (existing.status === 'approved' ? 4 : 0) + (existing.avatar_url ? 2 : 0) + (existing.cpf_cnpj ? 1 : 0);
      if (scoreNew > scoreOld) dedupedPartnersMap.set(bKey, p);
    }
  }
  const uniquePartners = Array.from(dedupedPartnersMap.values());

  // Fetch which fairs each partner attends, via their points of sale
  const partnerIds = uniquePartners.map((p: any) => p.id);
  const { data: posRows } = partnerIds.length
    ? await supabaseAdmin
        .from('mktplace_feira_pos')
        .select('producer_id, mktplace_feira_pos_fairs(mktplace_feira_fairs(name))')
        .in('producer_id', partnerIds)
    : { data: [] as any[] };

  const fairNamesByProducer = new Map<string, string[]>();
  (posRows || []).forEach((row: any) => {
    const names: string[] = (row.mktplace_feira_pos_fairs || [])
      .map((pf: any) => pf.mktplace_feira_fairs?.name)
      .filter(Boolean);
    if (!names.length) return;
    const existing = fairNamesByProducer.get(row.producer_id) || [];
    names.forEach((n: string) => { if (!existing.includes(n)) existing.push(n); });
    fairNamesByProducer.set(row.producer_id, existing);
  });

  // Map partners to FeiranteItem format used in the client
  const mappedPartners = uniquePartners.map((p: any) => {
    const bName = p.business_name && p.business_name !== 'null' ? p.business_name : null;
    const fName = p.full_name && p.full_name !== 'null' ? p.full_name : null;
    const displayName = bName || fName || 'Feirante sem nome';
    const avatarUrl = p.avatar_url && p.avatar_url !== 'null' ? p.avatar_url : `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`;
    const fairNames = fairNamesByProducer.get(p.id) || [];
    const salesInfo = salesByProducer.get(p.id);
    const salesLabel = salesInfo && salesInfo.total > 0
      ? `R$ ${salesInfo.total.toFixed(0)} (${salesInfo.count})`
      : 'R$ 0 (0)';
    const ratingVal = ratingByProducer.get(p.id) ?? 5.0;

    return {
      id: p.id,
      name: displayName,
      type: p.user_type === 'atacadista' ? 'Atacadista' : p.user_type === 'chef' ? 'Chef' : 'Varejista',
      category: p.specialty || 'Geral',
      rating: ratingVal,
      sales: salesLabel,
      status: p.status === 'approved' ? 'Ativo' : p.status === 'pending' ? 'Pendente' : 'Suspenso',
      location: fairNames.length ? fairNames.join(', ') : '—',
      locations: fairNames,
      image: avatarUrl,
      financial_status: p.financial_status || 'adimplente',
      is_hidden: p.is_hidden || false,
      risk_level: p.risk_level || 'low',
      raw: p,
    };
  });

  return <FeirantesClient initialFeirantes={mappedPartners} initialFairs={fairs || []} />;
}
