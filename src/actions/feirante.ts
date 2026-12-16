'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { requireAdmin, requireUser } from '@/lib/auth';
import { logAuditAction } from '@/actions/admin_roles';
import { brDateKey, brMonthKey } from '@/lib/brTime';
import { PAID_ORDER_STATUSES, OPEN_VENDOR_ORDER_STATUSES, DELIVERED_ORDER_STATUSES } from '@/lib/orderStatus';
import { z } from 'zod';

const changeFeiranteStatusSchema = z.object({
  vendorId: z.string().uuid('ID de feirante inválido.'),
  status: z.enum(['approved', 'pending']),
});

export async function fetchFeiranteDashboardAction() {
  try {
    // requireUser() já cobre o fallback pro cookie padrão do Supabase
    // (sb-[project]-auth-token) quando sb-access-token não existe — a
    // leitura manual que tinha aqui antes não tinha esse fallback, então
    // bastava a sessão não ter o cookie exato "sb-access-token" setado
    // (comum fora do fluxo de login direto) pra essa action inteira cair no
    // catch e devolver tudo zerado, mesmo com sessão válida.
    const sessionUser = await requireUser();
    const userId = sessionUser.id;

    // producers.id = partners.id = id da sessão. A banca fica em producers
    // (stall_name, status) e os dados da pessoa em partners.
    const [prodRes, partnerRes] = await Promise.all([
      supabaseAdmin.from(getTableName('producers')).select('id, stall_name, status').eq('id', userId).maybeSingle(),
      supabaseAdmin.from(getTableName('partners')).select('full_name, business_name, specialty, email').eq('id', userId).maybeSingle(),
    ]);
    if (prodRes.error) throw new Error(prodRes.error.message);
    if (partnerRes.error) throw new Error(partnerRes.error.message);

    const emptyStats = {
      vendasHoje: 0, pedidosPendentes: 0, produtosAtivos: 0, ganhosMes: 0,
      gastoMedioPorCliente: 0, fregueguesFieis: 0, totalFregueguesMes: 0,
    };

    if (!prodRes.data) {
      return { success: true, partner: null, stats: emptyStats };
    }

    const producerId = prodRes.data.id;
    const prod = {
      full_name: partnerRes.data?.full_name ?? null,
      business_name: partnerRes.data?.business_name ?? null,
      stall_name: prodRes.data.stall_name ?? null,
      specialty: partnerRes.data?.specialty ?? null,
      status: prodRes.data.status,
      email: partnerRes.data?.email ?? '',
    };

    const { count: prodCount, error: prodCountErr } = await supabaseAdmin
      .from(getTableName('products'))
      .select('id', { count: 'exact', head: true })
      .eq('producer_id', producerId)
      .eq('is_active', true);
    if (prodCountErr) throw new Error(prodCountErr.message);

    const { data: orderItems, error: itemsError } = await supabaseAdmin
      .from('mktplace_feira_order_items')
      .select(`
        total_price,
        created_at,
        order_id,
        mktplace_feira_user_orders!inner (
          status,
          order_number,
          customer_id
        )
      `)
      .eq('producer_id', producerId);
    if (itemsError) throw new Error(itemsError.message);

    let vendasHoje = 0;
    let ganhosMes = 0;
    let gastoMedioPorCliente = 0;
    let fregueguesFieis = 0;
    let totalFregueguesMes = 0;

    const now = new Date();
    const todayKey = brDateKey(now);
    const monthKey = brMonthKey(now);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const pendingSet = new Set<string>();
    const last30Customers = new Map<string, number>();
    const priorCustomers = new Set<string>();
    let last30Revenue = 0;

    (orderItems || []).forEach((item: any) => {
      const order = item.mktplace_feira_user_orders;
      const itemDate = new Date(item.created_at);
      const price = Number(item.total_price) || 0;
      const paid = PAID_ORDER_STATUSES.includes(order.status);

      // Pedido não pago (aguardando_pagamento), cancelado ou reembolsado não é venda.
      if (!paid) return;

      if (DELIVERED_ORDER_STATUSES.includes(order.status) && brMonthKey(itemDate) === monthKey) ganhosMes += price;
      if (brDateKey(itemDate) === todayKey) vendasHoje += price;
      if (OPEN_VENDOR_ORDER_STATUSES.includes(order.status)) pendingSet.add(item.order_id);

      const custId = order.customer_id;
      if (custId) {
        if (itemDate >= thirtyDaysAgo) {
          last30Revenue += price;
          last30Customers.set(custId, (last30Customers.get(custId) || 0) + price);
        } else {
          priorCustomers.add(custId);
        }
      }
    });

    totalFregueguesMes = last30Customers.size;
    gastoMedioPorCliente = last30Customers.size > 0 ? last30Revenue / last30Customers.size : 0;
    fregueguesFieis = [...last30Customers.keys()].filter(c => priorCustomers.has(c)).length;

    return {
      success: true,
      partner: prod,
      stats: {
        vendasHoje,
        pedidosPendentes: pendingSet.size,
        produtosAtivos: prodCount ?? 0,
        ganhosMes,
        gastoMedioPorCliente,
        fregueguesFieis,
        totalFregueguesMes,
      }
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateFeiranteProfileAction(vendorId: string, payload: any) {
  try {
    await requireAdmin();
    const { full_name, business_name, email, phone, cpf_cnpj, specialty, user_type, status, avatar_url, banner_url } = payload;

    await supabaseAdmin.from('mktplace_feira_partners').update({
      full_name: full_name || null,
      business_name: business_name || null,
      email,
      phone: phone || null,
      cpf_cnpj: cpf_cnpj || null,
      specialty: specialty || null,
      user_type,
      status,
      avatar_url: avatar_url || null,
      updated_at: new Date().toISOString(),
    }).eq('id', vendorId);

    // Atualização de profile removida: não usamos mais mktplace_feira_profiles

    if (business_name || banner_url !== undefined) {
      const producerUpdate: any = {
        id: vendorId,
        stall_name: business_name || full_name || 'Minha Banca',
      };
      if (banner_url !== undefined) producerUpdate.banner_url = banner_url || null;
      
      await supabaseAdmin.from('mktplace_feira_producers').upsert(producerUpdate, { onConflict: 'id' });
      if (banner_url !== undefined) {
        await supabaseAdmin
          .from('mktplace_feira_pos')
          .update({ banner_url: banner_url || null })
          .eq('producer_id', vendorId);
      }
    }

    const extraKeys = [
      'banner_url', 'country', 'city', 'state', 'address', 'zip',
      'bank_name', 'account_iban', 'pix_key', 'pix_key_type', 'payment_method',
      'instagram', 'facebook', 'twitter'
    ];
    // Só grava as chaves que vieram de fato no payload — chamadores que
    // mandam só um subconjunto de campos (ex: comando do agente que só
    // atualiza nome/telefone) não podem apagar dados bancários/PIX já
    // salvos anteriormente sobrescrevendo com string vazia.
    const providedExtraKeys = extraKeys.filter(k => k in payload);
    if (providedExtraKeys.length > 0) {
      try {
        const inserts = providedExtraKeys.map(k => ({ key: `partner_${vendorId}_${k}`, value: payload[k] || '' }));
        await supabaseAdmin.from(getTableName('site_settings')).upsert(inserts, { onConflict: 'key' });
      } catch {}
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function changeFeiranteStatusAction(vendorId: string, status: string) {
  try {
    const admin = await requireAdmin();
    const parsed = changeFeiranteStatusSchema.safeParse({ vendorId, status });
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message || 'Dados inválidos.');
    }
    ({ vendorId, status } = parsed.data);

    const { data: updatedPartner, error: partnerError } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .update({ status })
      .eq('id', vendorId)
      .select('id');
    if (partnerError) throw new Error(`Falha ao atualizar parceiro: ${partnerError.message}`);
    if (!updatedPartner || updatedPartner.length === 0) {
      throw new Error('Nenhum feirante encontrado com este ID em mktplace_feira_partners.');
    }

    const producerPayload = status === 'approved'
      ? { status: 'active', is_verified: true }
      : { status: 'pending', is_verified: false };
    const { error: producerError } = await supabaseAdmin
      .from('mktplace_feira_producers')
      .update(producerPayload)
      .eq('id', vendorId);
    if (producerError) throw new Error(`Falha ao atualizar produtor: ${producerError.message}`);

    // Um Ponto de Venda só pode ficar visível/ativo no site público depois
    // que o feirante for aprovado — reprovar/retirar aprovação desativa
    // todos os PDVs dele de volta.
    const posStatus = status === 'approved' ? 'active' : 'inactive';
    const { error: posError } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .update({ status: posStatus })
      .eq('producer_id', vendorId);
    if (posError) throw new Error(`Falha ao atualizar pontos de venda: ${posError.message}`);

    await logAuditAction({
      user_id: admin.id,
      action: status === 'approved' ? 'APPROVE_FEIRANTE' : 'REJECT_FEIRANTE',
      module: 'GESTAO_FEIRANTES',
      details: { vendor_id: vendorId, status },
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function toggleFeiranteSponsorshipAction(vendorId: string, is_sponsored: boolean) {
  try {
    const admin = await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_partners').update({ is_sponsored }).eq('id', vendorId);
    if (error) throw new Error(error.message);
    await logAuditAction({ user_id: admin.id, action: is_sponsored ? 'SPONSOR_FEIRANTE' : 'UNSPONSOR_FEIRANTE', module: 'GESTAO_FEIRANTES', details: { vendor_id: vendorId } });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Verifica se um e-mail já existe em mktplace_feira_partners e qual é o user_type.
 * Também verifica auth.users para detectar contas órfãs (auth sem perfil).
 * Usado pela página pública de cadastro para decidir o fluxo antes de chamar signUp.
 */
export async function checkEmailForFeiranteRegistration(email: string): Promise<{
  existsAsFeirante: boolean;
  existsAsBuyer: boolean;
  existsAsOrphanAuthUser: boolean;
  userId?: string;
}> {
  if (!email?.trim()) return { existsAsFeirante: false, existsAsBuyer: false, existsAsOrphanAuthUser: false };
  const { data } = await supabaseAdmin
    .from('mktplace_feira_partners')
    .select('id, user_type')
    .eq('email', email.toLowerCase().trim())
    .maybeSingle();
  if (data) {
    const SELLER_TYPES = ['vendor', 'atacadista', 'varejista'];
    if (SELLER_TYPES.includes(data.user_type)) return { existsAsFeirante: true, existsAsBuyer: false, existsAsOrphanAuthUser: false, userId: data.id };
    return { existsAsFeirante: false, existsAsBuyer: true, existsAsOrphanAuthUser: false, userId: data.id };
  }
  // Não está em partners — verificar se existe em auth.users (conta órfã)
  const { data: { users }, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  if (!listErr) {
    const orphan = users.find(u => u.email?.toLowerCase() === email.toLowerCase().trim());
    if (orphan) return { existsAsFeirante: false, existsAsBuyer: false, existsAsOrphanAuthUser: true, userId: orphan.id };
  }
  return { existsAsFeirante: false, existsAsBuyer: false, existsAsOrphanAuthUser: false };
}

/**
 * Reivindica uma conta órfã do Auth (existe em auth.users, sem registro em partners/b2c)
 * para cadastro como feirante. Redefine a senha via admin API e cria o perfil de produtor.
 */
export async function claimOrphanFeiranteAccountAction(
  orphanUserId: string,
  newPassword: string,
  formData: { name: string; phone: string; bancaName: string; email: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    // Redefinir senha via admin (sem e-mail de confirmação)
    const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(orphanUserId, {
      password: newPassword,
      user_metadata: {
        full_name: formData.name,
        phone: formData.phone,
        user_type: 'vendor',
        banca_name: formData.bancaName,
        business_name: formData.bancaName,
      },
    });
    if (pwErr) throw new Error(pwErr.message);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Cadastro rápido de feirante feito pelo admin (modal "Novo Atacadista" /
 * "Novo Varejista"). Cria a conta no Supabase Auth com uma senha temporária
 * (o admin recebe essa senha para repassar ao feirante), grava o parceiro em
 * mktplace_feira_partners — o trigger trg_sync_partner_to_producer (ver
 * migration_pos_fk_fix.sql) replica automaticamente para
 * mktplace_feira_profiles/mktplace_feira_producers — e cria o Ponto de Venda
 * já vinculado às feiras selecionadas.
 */
export async function createFeiranteAction(payload: {
  userType: 'atacadista' | 'vendor';
  email: string;
  fullName: string;
  businessName?: string;
  phone?: string;
  cpfCnpj?: string;
  specialty?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  fairIds: string[];
}) {
  try {
    await requireAdmin();
    const { userType, email, fullName, businessName, phone, cpfCnpj, specialty, avatarUrl, bannerUrl, fairIds } = payload;
    if (!email?.trim()) throw new Error('E-mail é obrigatório.');
    if (!fullName?.trim()) throw new Error('Nome é obrigatório.');

    const tempPassword = `Fc!${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

    // Verifica se já existe um parceiro com esse e-mail
    const { data: existingPartner } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, user_type')
      .eq('email', email.toLowerCase().trim())
      .maybeSingle();

    const SELLER_TYPES = ['vendor', 'atacadista', 'varejista'];
    let userId: string;
    let isExistingAuthUser = false;

    if (existingPartner) {
      if (SELLER_TYPES.includes(existingPartner.user_type)) {
        throw new Error('Este e-mail já está cadastrado como feirante no sistema.');
      }
      // Comprador/chef/etc → reutiliza o ID para upgrade de perfil
      userId = existingPartner.id;
      isExistingAuthUser = true;
    } else {
      // Novo usuário → cria conta de autenticação
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName, business_name: businessName, user_type: userType },
      });
      if (authError) throw new Error(authError.message);
      userId = authData.user.id;
    }

    const { error: partnerError } = await supabaseAdmin.from('mktplace_feira_partners').upsert({
      id: userId,
      email,
      full_name: fullName,
      business_name: businessName || null,
      phone: phone || null,
      cpf_cnpj: cpfCnpj || null,
      specialty: specialty || null,
      user_type: userType,
      status: 'pending',
      avatar_url: avatarUrl || null,
    }, { onConflict: 'id' });
    if (partnerError) {
      // Reverte a conta de auth apenas se foi criada agora (não para usuários existentes)
      if (!isExistingAuthUser) await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error(partnerError.message);
    }

    // O trigger trg_sync_partner_to_producer roda de forma síncrona junto com o
    // insert acima, então mktplace_feira_producers já existe neste ponto.
    if (bannerUrl) {
      await supabaseAdmin.from(getTableName('producers')).update({ banner_url: bannerUrl }).eq('id', userId);
    }

    // A conta e o parceiro já foram gravados com sucesso neste ponto — uma falha
    // ao criar o Ponto de Venda não deve desfazer o cadastro (o admin pode criar
    // o PDV depois pelo wizard existente); só reportamos o aviso.
    const { data: posData, error: posError } = await supabaseAdmin
      .from('mktplace_feira_pos')
      .insert({
        producer_id: userId,
        name: businessName || fullName,
        type: 'barraca',
        banner_url: bannerUrl || null,
        status: 'inactive',
      })
      .select('id')
      .single();

    let warning: string | undefined;
    if (posError) {
      warning = `Feirante criado, mas houve falha ao criar o Ponto de Venda: ${posError.message}. Crie o PDV manualmente pela edição do feirante.`;
    } else if (fairIds.length > 0 && posData?.id) {
      const { error: fairsError } = await supabaseAdmin.from('mktplace_feira_pos_fairs').insert(
        fairIds.map((fairId) => ({ pos_id: posData.id, fair_id: fairId }))
      );
      if (fairsError) warning = `Feirante e PDV criados, mas houve falha ao vincular as feiras: ${fairsError.message}`;
    }

    return { success: true, id: userId, email, tempPassword: isExistingAuthUser ? undefined : tempPassword, warning };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function createProducerProfileAction(userId: string, data: any) {
  try {
    const sessionUser = await requireUser();
    if (sessionUser.id !== userId) {
      throw new Error('Você não tem permissão para criar este perfil.');
    }
    const { email, name, phone, bancaName } = data;

    const { error } = await supabaseAdmin.from('mktplace_feira_producers').upsert({
      id: userId,
      email,
      full_name: name,
      phone,
      business_name: bancaName,
      stall_name: bancaName,
      user_type: 'vendor',
      status: 'pending'
    }, { onConflict: 'id' });

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Lista completa de feirantes (mktplace_feira_partners) para o Modo de
 * Implementação do admin. Antes rodava com supabaseAdmin direto num
 * componente 'use client' (implementacao/page.tsx) — o service-role key
 * nunca chega no navegador, então o bundle client-side caía pra chave anon
 * e ficava sujeito a RLS; além disso, expor supabaseAdmin no client é uma
 * porta pra qualquer query arbitrária com privilégio total.
 */
export async function fetchFeirantesForImplementacaoAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Dados básicos de um feirante para a tela de Menus/Catálogo do admin
 * (menus/page.tsx). Mesmo motivo do comentário acima: supabaseAdmin não
 * pode rodar em código client-side.
 */
export async function fetchFeiranteBasicInfoAction(id: string) {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, business_name, full_name, user_type, avatar_url')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Lista de feirantes com campos de risco/financeiro para o Dashboard de
 * Risco e Triagem (risco-aprovacao/page.tsx). Mesmo motivo: supabaseAdmin
 * não pode rodar em código client-side.
 */
export async function fetchPartnersRiskListAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, business_name, full_name, status, financial_status, risk_level, rejection_reason, created_at')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Atualização genérica de um parceiro (aprovar/reprovar/mudar nível de
 * risco) usada pelo Dashboard de Risco e Triagem. Recebe só os campos que
 * essa tela pode alterar — evita expor um "update genérico" livre.
 */
export async function updatePartnerRiskAction(id: string, updates: {
  status?: string;
  risk_level?: string;
  rejection_reason?: string;
}) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .update(updates)
      .eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Lista completa de feirantes (mktplace_feira_partners) para a tela de
 * Gestão de Feirantes (FeirantesClient.tsx). Esta tabela tem colunas
 * sensíveis (cpf_cnpj, pix_key, dados financeiros, signup_ip etc.) que não
 * devem transitar por uma query direta do client — mesmo que fosse com a
 * chave anon (RLS não é o único problema: o objetivo é nunca deixar esses
 * dados passarem pelo navegador fora de uma Server Action já gated por
 * requireAdmin).
 */
export async function fetchAdminFeirantesListAction() {
  try {
    await requireAdmin();
    const [{ data, error }, { data: producers }, { data: payouts }] = await Promise.all([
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
    if (error) throw new Error(error.message);

    const ratingMap = new Map<string, number>();
    (producers || []).forEach((pr: any) => ratingMap.set(pr.id, Number(pr.rating) || 5.0));

    const salesMap = new Map<string, { count: number; total: number }>();
    (payouts || []).forEach((pay: any) => {
      if (!pay.producer_id) return;
      const prev = salesMap.get(pay.producer_id) || { count: 0, total: 0 };
      salesMap.set(pay.producer_id, { count: prev.count + 1, total: prev.total + Number(pay.gross_amount || 0) });
    });

    const deduped = new Map<string, any>();
    for (const p of data || []) {
      const sInfo = salesMap.get(p.id);
      const enriched = {
        ...p,
        rating: ratingMap.get(p.id) ?? 5.0,
        sales_label: sInfo && sInfo.total > 0 ? `R$ ${sInfo.total.toFixed(0)} (${sInfo.count})` : 'R$ 0 (0)',
      };
      const bKey = (p.business_name || p.full_name || p.email || p.id || '').trim().toLowerCase();
      const existing = deduped.get(bKey);
      if (!existing) {
        deduped.set(bKey, enriched);
      } else {
        const scoreNew = (p.status === 'approved' ? 4 : 0) + (p.avatar_url ? 2 : 0) + (p.cpf_cnpj ? 1 : 0);
        const scoreOld = (existing.status === 'approved' ? 4 : 0) + (existing.avatar_url ? 2 : 0) + (existing.cpf_cnpj ? 1 : 0);
        if (scoreNew > scoreOld) deduped.set(bKey, enriched);
      }
    }

    return { success: true, data: Array.from(deduped.values()) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Detalhe de um feirante (inclui cpf_cnpj) para a página de perfil
 * (gestao/feirantes/[id]/page.tsx). Mesmo motivo do comentário acima.
 */
export async function fetchAdminFeiranteDetailAction(id: string) {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, email, full_name, phone, cpf_cnpj, business_name, specialty, user_type, status, avatar_url, created_at, is_sponsored')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchPublicFeirantesCatalogAction() {
  try {
    // "specialty" NÃO existe em mktplace_feira_producers (só stall_name,
    // bio, rating, banner_url, is_verified, status) — só existe em
    // mktplace_feira_partners. Selecionar essa coluna aqui derrubava a
    // query inteira (erro 42703 "column does not exist", ignorado sem
    // checar `error`), zerando a lista de feirantes públicos pra TODO
    // mundo, com ou sem filtro — não era um bug de filtro de cidade/dia.
    const { data: producers, error: producersError } = await supabaseAdmin
      .from(getTableName('producers'))
      .select('id, stall_name, banner_url')
      .eq('status', 'active');
    if (producersError) throw new Error(producersError.message);

    const producerIds = (producers || []).map((p: any) => p.id);

    // full_name/avatar_url/specialty reais do feirante moram em
    // mktplace_feira_partners (mesmo id do producer) — mktplace_feira_profiles
    // é a tabela de perfis do ADMIN, não é povoada no cadastro de feirante.
    const { data: profiles } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .select('id, full_name, avatar_url, specialty')
      .in('id', producerIds.length > 0 ? producerIds : ['']);

    const { data: fairsData } = await supabaseAdmin
      .from(getTableName('fairs'))
      .select('id, name, city, state, operating_days')
      .eq('is_active', true)
      .order('name');
      
    const { data: posFairs } = await supabaseAdmin
      .from(getTableName('pos_fairs'))
      .select('pos_id, fair_id');

    const { data: posRows } = await supabaseAdmin
      .from(getTableName('pos'))
      .select('id, producer_id, banner_url');

    return {
      success: true,
      producers,
      profiles,
      fairsData,
      posFairs,
      posRows
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Exclui um feirante (parceiro e usuário auth associado) via admin.
 */
export async function adminDeleteFeiranteAction(id: string) {
  try {
    const admin = await requireAdmin();
    if (!id) throw new Error('ID do feirante não fornecido.');

    // Remove first from auth.admin (which should cascade to tables if FKs are configured)
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);
    
    if (authError) {
       console.error("Auth delete error", authError);
    }
    
    // Explicitly delete from partners in case cascade is not set up
    const { error } = await supabaseAdmin
      .from('mktplace_feira_partners')
      .delete()
      .eq('id', id);
      
    if (error) throw new Error(error.message);

    await logAuditAction({
      user_id: admin.id,
      action: 'DELETE_FEIRANTE',
      module: 'GESTAO_FEIRANTES',
      details: { vendor_id: id },
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
