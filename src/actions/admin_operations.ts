'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin, requireUser } from '@/lib/auth';

// ─── Couriers (Entregadores) ──────────────────────────────────────────────────

export async function fetchCouriersAction(cidade?: string) {
  try {
    await requireAdmin();
    let query = supabaseAdmin
      .from('mktplace_feira_couriers')
      .select('*')
      .order('created_at', { ascending: false });

    if (cidade && cidade.trim() && cidade !== 'Todas') {
      query = query.ilike('cidade', cidade.trim());
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveCourierAction(courier: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, sendInvite, ...rest } = courier;

    let deliveryZoneId = rest.delivery_zone_id || null;
    if (!deliveryZoneId && rest.cidade) {
      const { data: z } = await supabaseAdmin
        .from('mktplace_feira_delivery_zones')
        .select('id')
        .ilike('cidade', rest.cidade.trim())
        .maybeSingle();
      if (z?.id) deliveryZoneId = z.id;
    }

    let userId = rest.user_id || undefined;
    let inviteSent = false;

    if (sendInvite && rest.email?.trim()) {
      const cleanEmail = rest.email.trim().toLowerCase();
      const { data: inviteData, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        cleanEmail,
        {
          data: {
            full_name: rest.nome,
            user_type: 'courier',
            user_role: 'courier',
          },
        }
      );
      if (!inviteErr && inviteData?.user?.id) {
        userId = inviteData.user.id;
        inviteSent = true;
        await supabaseAdmin.from('mktplace_feira_profiles').upsert(
          {
            id: userId,
            email: cleanEmail,
            full_name: rest.nome,
            user_type: 'courier' as any,
          },
          { onConflict: 'id' }
        );
      }
    }

    const payload: Record<string, any> = {
      nome: rest.nome,
      telefone: rest.telefone ?? null,
      email: rest.email ?? null,
      veiculo: rest.veiculo ?? null,
      cidade: rest.cidade || 'Brasília',
      estado: (rest.estado || 'DF').toUpperCase(),
      delivery_zone_id: deliveryZoneId,
      status: rest.status || 'ativo',
      ...(userId ? { user_id: userId } : {}),
      updated_at: new Date().toISOString(),
    };

    const query = id
      ? supabaseAdmin.from('mktplace_feira_couriers').update(payload).eq('id', id).select().single()
      : supabaseAdmin.from('mktplace_feira_couriers').insert(payload).select().single();

    const { data: savedCourier, error } = await query;
    if (error) throw new Error(error.message);

    // Sincronizar também em mktplace_feira_logistics_drivers (Épico 3)
    if (savedCourier?.id) {
      const { data: existingDriver } = await supabaseAdmin
        .from('mktplace_feira_logistics_drivers')
        .select('id')
        .eq('courier_id', savedCourier.id)
        .maybeSingle();

      const driverPayload = {
        courier_id: savedCourier.id,
        user_id: savedCourier.user_id || null,
        delivery_zone_id: savedCourier.delivery_zone_id || null,
        name: savedCourier.nome,
        phone: savedCourier.telefone,
        city: savedCourier.cidade,
        state: savedCourier.estado,
        status: savedCourier.status,
        updated_at: new Date().toISOString(),
      };

      if (existingDriver?.id) {
        await supabaseAdmin
          .from('mktplace_feira_logistics_drivers')
          .update(driverPayload)
          .eq('id', existingDriver.id);
      } else {
        await supabaseAdmin
          .from('mktplace_feira_logistics_drivers')
          .insert(driverPayload);
      }
    }

    return { success: true, inviteSent, data: savedCourier };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCourierAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_couriers').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Épico 3: Rotas Diárias e Payouts ─────────────────────────────────────────

export async function fetchDailyRoutesAction(city?: string) {
  try {
    await requireAdmin();
    let query = supabaseAdmin
      .from('mktplace_feira_logistics_routes')
      .select('*, stops:mktplace_feira_logistics_route_stops(*)')
      .order('route_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(20);

    if (city && city !== 'Todas') {
      query = query.ilike('city', city);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function generateDailyRouteAction(city: string, state: string = 'DF', courierId?: string) {
  try {
    await requireAdmin();

    const { data: zone } = await supabaseAdmin
      .from('mktplace_feira_delivery_zones')
      .select('id, cidade, estado')
      .ilike('cidade', city)
      .maybeSingle();

    const { data: orders, error: ordErr } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, customer_name, delivery_address, status, total')
      .in('status', ['pago', 'confirmado', 'preparando', 'pronto', 'saiu_para_entrega'])
      .order('created_at', { ascending: true })
      .limit(30);

    if (ordErr) throw new Error(ordErr.message);

    const cityOrders = (orders || []).filter((o: any) => {
      if (!o.delivery_address) return true;
      const addrStr = typeof o.delivery_address === 'string'
        ? o.delivery_address
        : JSON.stringify(o.delivery_address);
      return !city || addrStr.toLowerCase().includes(city.toLowerCase()) || city.toLowerCase() === 'brasília';
    });

    const { data: route, error: routeErr } = await supabaseAdmin
      .from('mktplace_feira_logistics_routes')
      .insert({
        delivery_zone_id: zone?.id || null,
        courier_id: courierId || null,
        city: zone?.cidade || city || 'Brasília',
        state: zone?.estado || state || 'DF',
        route_date: new Date().toISOString().slice(0, 10),
        status: cityOrders.length > 0 ? 'em_andamento' : 'planejada',
        total_stops: cityOrders.length,
        completed_stops: 0,
        total_distance_km: Number((cityOrders.length * 2.4).toFixed(1)),
      })
      .select()
      .single();

    if (routeErr) throw new Error(routeErr.message);

    if (cityOrders.length > 0 && route?.id) {
      const stopsToInsert = cityOrders.map((o: any, idx: number) => {
        let addrText = 'Endereço do pedido';
        if (typeof o.delivery_address === 'string') {
          addrText = o.delivery_address;
        } else if (o.delivery_address && typeof o.delivery_address === 'object') {
          const a = o.delivery_address;
          addrText = [a.street || a.logradouro, a.number || a.numero, a.neighborhood || a.bairro, a.city || a.cidade]
            .filter(Boolean)
            .join(', ') || 'Endereço cadastrado';
        }
        return {
          route_id: route.id,
          order_id: o.id,
          stop_order: idx + 1,
          customer_name: o.customer_name || `Pedido ${o.order_number || o.id.slice(0, 6)}`,
          address: addrText,
          status: o.status === 'entregue' ? 'concluida' : 'pendente',
        };
      });

      await supabaseAdmin.from('mktplace_feira_logistics_route_stops').insert(stopsToInsert);
    }

    return { success: true, data: route, stopsCount: cityOrders.length };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function fetchLogisticsPayoutsAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_logistics_payouts')
      .select('*, courier:mktplace_feira_couriers(id, nome, cidade, estado, telefone)')
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function generateWeeklyPayoutsAction(ratePerDelivery: number = 12) {
  try {
    await requireAdmin();
    const { data: couriers, error } = await supabaseAdmin
      .from('mktplace_feira_couriers')
      .select('*')
      .neq('status', 'inativo');

    if (error) throw new Error(error.message);

    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

    let created = 0;
    for (const c of couriers || []) {
      const deliveries = Number(c.entregas_realizadas) || 0;
      if (deliveries <= 0) continue;
      const totalAmount = Number((deliveries * ratePerDelivery).toFixed(2));

      const { error: insErr } = await supabaseAdmin
        .from('mktplace_feira_logistics_payouts')
        .insert({
          courier_id: c.id,
          period_start: weekAgo,
          period_end: today,
          deliveries_count: deliveries,
          rate_per_delivery: ratePerDelivery,
          total_amount: totalAmount,
          status: 'pendente',
        });
      if (!insErr) created++;
    }

    return { success: true, created };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function markPayoutPaidAction(payoutId: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from('mktplace_feira_logistics_payouts')
      .update({
        status: 'pago',
        paid_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payoutId);

    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Épico 1: Painel do Entregador (/entregador) ──────────────────────────────

export async function fetchCourierPortalDataAction() {
  try {
    let user: any = null;
    try {
      user = await requireUser();
    } catch {
      // Permite visualização de demonstração caso acessado em homologação
    }

    let courier: any = null;
    if (user?.id) {
      const { data: byUser } = await supabaseAdmin
        .from('mktplace_feira_couriers')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle();
      courier = byUser;

      if (!courier && user.email) {
        const { data: byEmail } = await supabaseAdmin
          .from('mktplace_feira_couriers')
          .select('*')
          .ilike('email', user.email)
          .maybeSingle();
        courier = byEmail;
      }
    }

    if (!courier) {
      const { data: firstActive } = await supabaseAdmin
        .from('mktplace_feira_couriers')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      courier = firstActive;
    }

    const { data: orders } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .select('id, order_number, customer_name, customer_phone, delivery_address, total, delivery_cost, status, created_at, items:mktplace_feira_order_items(product_title, quantity)')
      .in('status', ['pago', 'confirmado', 'preparando', 'pronto', 'saiu_para_entrega', 'entregue'])
      .order('created_at', { ascending: false })
      .limit(25);

    let payouts: any[] = [];
    if (courier?.id) {
      const { data: pData } = await supabaseAdmin
        .from('mktplace_feira_logistics_payouts')
        .select('*')
        .eq('courier_id', courier.id)
        .order('created_at', { ascending: false });
      payouts = pData || [];
    }

    return {
      success: true,
      courier,
      orders: orders || [],
      payouts,
    };
  } catch (error: any) {
    return { success: false, error: error.message, courier: null, orders: [], payouts: [] };
  }
}

export async function updateCourierDeliveryStatusAction(
  orderId: string,
  newStatus: 'saiu_para_entrega' | 'entregue',
  courierId?: string
) {
  try {
    const { error } = await supabaseAdmin
      .from('mktplace_feira_user_orders')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);

    if (error) throw new Error(error.message);

    // Atualizar parada de rota vinculada, se houver
    await supabaseAdmin
      .from('mktplace_feira_logistics_route_stops')
      .update({
        status: newStatus === 'entregue' ? 'concluida' : 'em_rota',
        ...(newStatus === 'entregue' ? { completed_at: new Date().toISOString() } : {}),
      })
      .eq('order_id', orderId);

    // Se entregue e houver courierId, incrementa contador do entregador
    if (newStatus === 'entregue' && courierId) {
      const { data: c } = await supabaseAdmin
        .from('mktplace_feira_couriers')
        .select('entregas_realizadas, ganhos_mes')
        .eq('id', courierId)
        .maybeSingle();
      if (c) {
        await supabaseAdmin
          .from('mktplace_feira_couriers')
          .update({
            status: 'ativo',
            entregas_realizadas: (Number(c.entregas_realizadas) || 0) + 1,
            ganhos_mes: Number(((Number(c.ganhos_mes) || 0) + 12).toFixed(2)),
            updated_at: new Date().toISOString(),
          })
          .eq('id', courierId);
      }
    } else if (newStatus === 'saiu_para_entrega' && courierId) {
      await supabaseAdmin
        .from('mktplace_feira_couriers')
        .update({ status: 'em_entrega', updated_at: new Date().toISOString() })
        .eq('id', courierId);
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Cost Centers (Centros de Custo) ──────────────────────────────────────────

export async function fetchCostCentersAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_cost_centers')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveCostCenterAction(costCenter: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = costCenter;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    const query = id
      ? supabaseAdmin.from('mktplace_feira_cost_centers').update(payload).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_cost_centers').insert(payload);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteCostCenterAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_cost_centers').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Implementation Templates (Modelos de Implantação) ────────────────────────

export async function fetchImplTemplatesAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_impl_templates')
      .select('*')
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return { success: true, data: data || [] };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
}

export async function saveImplTemplateAction(template: Record<string, any>) {
  try {
    await requireAdmin();
    const { id, ...rest } = template;
    const query = id
      ? supabaseAdmin.from('mktplace_feira_impl_templates').update(rest).eq('id', id)
      : supabaseAdmin.from('mktplace_feira_impl_templates').insert(rest);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteImplTemplateAction(id: string) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin.from('mktplace_feira_impl_templates').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
