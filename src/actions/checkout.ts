'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import type { FreightZoneData } from '@/lib/freight';
import { timeSlotsForRange } from '@/lib/schedule';

// ─── Endereço padrão ──────────────────────────────────────────────────────

export async function fetchDefaultAddressAction(userId: string) {
  try {
    const { data: addresses } = await supabaseAdmin
      .from('mktplace_feira_user_addresses')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .limit(1);
    return { success: true, address: addresses?.[0] || null };
  } catch (error: any) {
    return { success: false, error: error.message, address: null };
  }
}

export async function saveAddressAction(payload: {
  userId: string;
  label: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  isDefault: boolean;
}) {
  try {
    const row = {
      user_id: payload.userId,
      label: payload.label,
      street: payload.street,
      number: payload.number,
      complement: payload.complement,
      neighborhood: payload.neighborhood,
      city: payload.city,
      state: payload.state,
      zip_code: payload.zipCode,
      is_default: payload.isDefault,
    };

    if (payload.isDefault) {
      await supabaseAdmin.from('mktplace_feira_user_addresses').update({ is_default: false }).eq('user_id', payload.userId);
    }

    const { data: existing } = await supabaseAdmin
      .from('mktplace_feira_user_addresses')
      .select('id')
      .eq('user_id', payload.userId)
      .eq('zip_code', payload.zipCode)
      .eq('number', payload.number)
      .maybeSingle();

    if (existing) {
      await supabaseAdmin.from('mktplace_feira_user_addresses').update(row).eq('id', existing.id);
    } else {
      await supabaseAdmin.from('mktplace_feira_user_addresses').insert(row);
    }
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

// ─── Frete (dados de zona reais — Gestão de Rotas) ────────────────────────

export async function fetchZoneFreightDataAction(city: string, state?: string): Promise<FreightZoneData | null> {
  if (!city) return null;

  const zoneQuery = supabaseAdmin.from('mktplace_feira_delivery_zones').select('tipos_frete').ilike('cidade', city);
  const configQuery = supabaseAdmin.from('mktplace_feira_logistics_configs').select('freight_config, distance_tiers, weekend_tax, rain_tax').ilike('cidade', city);

  const [{ data: zones }, { data: configs }] = await Promise.all([
    state ? zoneQuery.ilike('estado', state).limit(1) : zoneQuery.limit(1),
    state ? configQuery.ilike('estado', state).limit(1) : configQuery.limit(1),
  ]);

  const zone = zones?.[0];
  const config = configs?.[0];
  if (!zone && !config) return null;

  return {
    tiposFrete: zone?.tipos_frete || [],
    freightConfig: config?.freight_config || {},
    distanceTiers: config?.distance_tiers || [],
    weekendTaxPct: Number(config?.weekend_tax) || 0,
    rainTaxPct: Number(config?.rain_tax) || 0,
  };
}

// ─── Janela de horário (loja física ou banca/feira) ───────────────────────

const dayMap: Record<string, number> = {
  domingo: 0, segunda: 1, terca: 2, 'terça': 2,
  quarta: 3, quinta: 4, sexta: 5, sabado: 6, 'sábado': 6,
};

function buildDatesFromSchedule(schedule: Record<string, any>) {
  const dates: { label: string; date: string; dayKey: string }[] = [];
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  Object.keys(schedule).forEach((diaKey) => {
    const targetDay = dayMap[diaKey.toLowerCase()];
    if (targetDay === undefined) return;

    const d = new Date(hoje);
    d.setDate(hoje.getDate() + ((targetDay + 7 - hoje.getDay()) % 7));
    if (d < hoje) d.setDate(d.getDate() + 7);

    dates.push({ label: `${diaKey.charAt(0).toUpperCase() + diaKey.slice(1)}, ${d.toLocaleDateString('pt-BR')}`, date: d.toISOString().split('T')[0], dayKey: diaKey });

    const nextWk = new Date(d);
    nextWk.setDate(d.getDate() + 7);
    dates.push({ label: `${diaKey.charAt(0).toUpperCase() + diaKey.slice(1)} (Próx. Sem.), ${nextWk.toLocaleDateString('pt-BR')}`, date: nextWk.toISOString().split('T')[0], dayKey: diaKey });
  });

  return dates.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

type DaySchedule = { range: string; intervalMin?: number };

function buildTimeSlotsFromSchedule(schedule: Record<string, DaySchedule>): string[] {
  const first = Object.values(schedule)[0];
  if (!first) return timeSlotsForRange(null);
  return timeSlotsForRange(first.range, first.intervalMin);
}

const NO_SCHEDULE = { dates: [{ label: 'Nenhuma data encontrada', date: '', dayKey: '' }], times: ['Nenhum horário'], schedule: {} as Record<string, DaySchedule> };

export type CheckoutCartItem = { producerId?: string; vendorId?: string; title: string; producer: string };

export async function fetchCheckoutScheduleAction(items: CheckoutCartItem[]) {
  try {
    let producerId: string | null = null;

    for (const item of items) {
      if (item.producerId) { producerId = item.producerId; break; }
    }

    if (!producerId) {
      for (const item of items) {
        if (!item.vendorId) continue;
        const { data } = await supabaseAdmin.from(getTableName('products')).select('producer_id').eq('id', item.vendorId).single();
        if (data?.producer_id) { producerId = data.producer_id; break; }
      }
    }

    if (!producerId) {
      for (const item of items) {
        if (!item.title) continue;
        const { data } = await supabaseAdmin.from(getTableName('products')).select('producer_id').eq('title', item.title).limit(1).maybeSingle();
        if (data?.producer_id) { producerId = data.producer_id; break; }
      }
    }

    if (!producerId) {
      const debugReason = `Nenhum item do carrinho bateu com um produto real (tentado por producerId, depois por vendorId, depois por título). Itens recebidos: ${JSON.stringify(items)}`;
      console.warn('[checkout]', debugReason);
      return { success: true, storeName: items[0]?.producer || '', isLojaFisica: false, posLat: null, posLng: null, posCity: '', posState: '', posAddress: '', debugReason, ...NO_SCHEDULE };
    }

    const { data: posRows } = await supabaseAdmin.from('mktplace_feira_pos').select('*').eq('producer_id', producerId);
    const lojaFisica = (posRows || []).find((p: any) => p.type === 'loja_fisica' && p.lat != null);
    const barraca = (posRows || []).find((p: any) => p.type === 'barraca');

    if (lojaFisica) {
      const hasSchedule = lojaFisica.schedule && Object.keys(lojaFisica.schedule).length > 0;
      const lojaSchedule: Record<string, DaySchedule> = hasSchedule
        ? Object.fromEntries(Object.entries(lojaFisica.schedule as Record<string, string>).map(([day, range]) => [day, { range }]))
        : NO_SCHEDULE.schedule;
      return {
        success: true,
        storeName: lojaFisica.name || items[0]?.producer || '',
        isLojaFisica: true,
        posLat: lojaFisica.lat,
        posLng: lojaFisica.lng,
        posCity: lojaFisica.city || '',
        posState: lojaFisica.state || '',
        posAddress: '',
        debugReason: hasSchedule ? null : `producerId=${producerId}, loja física "${lojaFisica.name}" (id=${lojaFisica.id}) encontrada, mas a coluna "schedule" dela está vazia.`,
        dates: hasSchedule ? buildDatesFromSchedule(lojaSchedule) : NO_SCHEDULE.dates,
        times: hasSchedule ? buildTimeSlotsFromSchedule(lojaSchedule) : NO_SCHEDULE.times,
        schedule: lojaSchedule,
      };
    }

    if (barraca) {
      const storeName = barraca.name || items[0]?.producer || '';
      const { data: posFairs } = await supabaseAdmin.from('mktplace_feira_pos_fairs').select('fair_id').eq('pos_id', barraca.id);
      const fairIds = [...new Set((posFairs || []).map((r: any) => r.fair_id))];

      if (fairIds.length > 0) {
        const { data: fairs } = await supabaseAdmin
          .from(getTableName('fairs'))
          .select('operating_days, operating_hours, city, state, address, neighborhood')
          .in('id', fairIds);

        let posCity = '';
        let posState = '';
        let posAddress = '';
        if (fairs && fairs.length > 0) {
          posCity = fairs[0].city || '';
          posState = fairs[0].state || '';
          posAddress = [fairs[0].address, fairs[0].neighborhood, fairs[0].city, fairs[0].state].filter(Boolean).join(', ');
        }

        const mergedSchedule: Record<string, DaySchedule> = {};
        for (const f of fairs || []) {
          if (!f.operating_days || !f.operating_hours) continue;
          const hoursByDay = typeof f.operating_hours === 'string' ? JSON.parse(f.operating_hours) : f.operating_hours;

          let windowsByDay = new Map<string, any>();
          if (f.city && f.state) {
            const { data: zones } = await supabaseAdmin.from('mktplace_feira_delivery_zones').select('id').eq('cidade', f.city).eq('estado', f.state).limit(1);
            const zoneId = zones?.[0]?.id;
            if (zoneId) {
              const { data: dws } = await supabaseAdmin.from('mktplace_feira_zone_delivery_windows').select('window_day, window_start, window_end, interval_min').eq('zone_id', zoneId);
              windowsByDay = new Map((dws || []).map((dw: any) => [dw.window_day, dw]));
            }
          }

          (f.operating_days as string[]).forEach((day) => {
            const h = hoursByDay[day];
            if (!h?.start || !h?.end) return;
            const dw = windowsByDay.get(day);
            const start = dw?.window_start || h.windowStart || h.start;
            const end = dw?.window_end || h.windowEnd || h.end;
            const intervalMin = dw?.interval_min ?? h.intervalMin ?? undefined;
            mergedSchedule[day] = { range: `${start}-${end}`, intervalMin };
          });
        }

        if (Object.keys(mergedSchedule).length > 0) {
          return {
            success: true,
            storeName,
            isLojaFisica: false,
            posLat: null,
            posLng: null,
            posCity,
            posState,
            posAddress,
            debugReason: null,
            dates: buildDatesFromSchedule(mergedSchedule),
            times: buildTimeSlotsFromSchedule(mergedSchedule),
            schedule: mergedSchedule,
          };
        }

        const debugReason = `producerId=${producerId}, barraca "${storeName}" (id=${barraca.id}) vinculada a ${fairIds.length} feira(s) (${fairIds.join(', ')}), mas nenhuma delas tem operating_days/operating_hours preenchido com dia válido. Feiras encontradas: ${JSON.stringify(fairs)}`;
        console.warn('[checkout]', debugReason);
        return { success: true, storeName, isLojaFisica: false, posLat: null, posLng: null, posCity, posState, posAddress, debugReason, ...NO_SCHEDULE };
      }

      const debugReason = `producerId=${producerId}, barraca "${storeName}" (id=${barraca.id}) encontrada, mas não está vinculada a nenhuma feira em mktplace_feira_pos_fairs.`;
      console.warn('[checkout]', debugReason);
      return { success: true, storeName, isLojaFisica: false, posLat: null, posLng: null, posCity: '', posState: '', posAddress: '', debugReason, ...NO_SCHEDULE };
    }

    const debugReason = `producerId=${producerId} resolvido, mas não tem nenhum PDV do tipo "loja_fisica" (com lat preenchido) nem "barraca" em mktplace_feira_pos. PDVs encontrados: ${JSON.stringify(posRows)}`;
    console.warn('[checkout]', debugReason);
    return { success: true, storeName: items[0]?.producer || '', isLojaFisica: false, posLat: null, posLng: null, posCity: '', posState: '', posAddress: '', debugReason, ...NO_SCHEDULE };
  } catch (error: any) {
    return { success: false, error: error.message, storeName: '', isLojaFisica: false, posLat: null, posLng: null, posCity: '', posState: '', posAddress: '', debugReason: `Erro: ${error.message}`, ...NO_SCHEDULE };
  }
}
