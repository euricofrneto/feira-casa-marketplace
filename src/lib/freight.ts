// Função pura (sem I/O) — pode ser importada tanto do servidor quanto do
// navegador. A busca dos dados da zona (`fetchZoneFreightDataAction`) mora
// em src/actions/checkout.ts, que fala com o Supabase com supabaseAdmin.
// Faixa da tabela de preços. O formato antigo guardava só { min, max, value, fee };
// o editor atual (NovaZonaModal) grava os campos completos abaixo. As duas formas
// existem no banco, então tudo que lê faixas passa por normalizeDistanceTiers.
export type DistanceTier = {
  condition?: 'Distance' | 'Weight' | 'Total' | 'Item Count' | string;
  min: number;
  max: number;
  baseCost?: number;        // preço da faixa (antigo: value)
  costPerDistance?: number; // R$ por km acima do mínimo da faixa (só quando unit = Distance)
  unit?: string;            // 'Distance' | 'Minute'
  handlingFee?: number;     // taxa de manuseio somada ao frete (antigo: fee)
  multiplyQty?: boolean;
  breakAfter?: boolean;
  abort?: boolean;          // se a faixa casar, não entrega
  // legado
  value?: number;
  fee?: number;
};

export type FreightZoneData = {
  tiposFrete: string[];
  // adminFee: taxa administrativa por entrega cobrada pela empresa de delivery (custo nosso),
  // repassada ao cliente dentro do frete para a entrega não dar prejuízo.
  freightConfig: { fixedFreightValue?: number; freeAbove?: number; adminFee?: number; rainActive?: boolean };
  rainTaxPct?: number;    // adicional (%) quando está chovendo (rainActive ligado pelo admin)
  distanceTiers: DistanceTier[];
  weekendTaxPct?: number; // adicional (%) sobre o frete em entregas de sábado/domingo
};

// Tabela padrão de frete por distância (a mesma de Rio Verde, a que está em uso). O base cost
// já inclui R$ 1,90 da taxa administrativa cobrada pela empresa de delivery por entrega.
// É o ponto de partida do editor quando uma cidade ativa "distância" e ainda não
// tem tabela salva; o admin ajusta e salva por cidade.
export const DEFAULT_DISTANCE_TIERS: DistanceTier[] = [
  { condition: 'Distance', min: 0, max: 2, baseCost: 13.01, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 2.5, breakAfter: false, abort: false },
  { condition: 'Distance', min: 2, max: 3, baseCost: 13.76, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 2.5, breakAfter: false, abort: false },
  { condition: 'Distance', min: 3, max: 4, baseCost: 15.2, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 2.5, breakAfter: false, abort: false },
  { condition: 'Distance', min: 4, max: 6, baseCost: 16.65, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 2.5, breakAfter: false, abort: false },
  { condition: 'Distance', min: 6, max: 7, baseCost: 18.53, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 3, breakAfter: false, abort: false },
  { condition: 'Distance', min: 7, max: 9, baseCost: 22.25, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 3, breakAfter: false, abort: false },
  { condition: 'Distance', min: 9, max: 12, baseCost: 27.75, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 4, breakAfter: false, abort: false },
  { condition: 'Distance', min: 12, max: 15, baseCost: 34.19, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 4, breakAfter: false, abort: false },
  { condition: 'Distance', min: 15, max: 18, baseCost: 41.75, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 5, breakAfter: false, abort: false },
  { condition: 'Distance', min: 18, max: 21, baseCost: 48.46, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 7, breakAfter: false, abort: false },
  { condition: 'Distance', min: 21, max: 24, baseCost: 55.5, costPerDistance: 0, unit: 'Distance', multiplyQty: false, handlingFee: 7, breakAfter: false, abort: false },
];

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** Converte faixas no formato antigo ou novo para o formato completo. */
export function normalizeDistanceTiers(raw: unknown): DistanceTier[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((t: any) => ({
    condition: t.condition ?? 'Distance',
    min: num(t.min),
    max: num(t.max),
    baseCost: num(t.baseCost ?? t.value),
    costPerDistance: num(t.costPerDistance),
    unit: t.unit ?? 'Distance',
    handlingFee: num(t.handlingFee ?? t.fee),
    multiplyQty: !!t.multiplyQty,
    breakAfter: !!t.breakAfter,
    abort: !!t.abort,
  }));
}

function tierPrice(t: DistanceTier, distanceKm: number | undefined): number {
  const perKm = t.unit === 'Distance' && distanceKm != null ? num(t.costPerDistance) * Math.max(0, distanceKm - t.min) : 0;
  return num(t.baseCost ?? t.value) + perKm + num(t.handlingFee ?? t.fee);
}

export function computeFreight(
  zone: FreightZoneData,
  opts: { distanceKm?: number; subtotal: number }
): number | null {
  const { freeAbove, fixedFreightValue } = zone.freightConfig;
  const adminFee = Math.max(0, num(zone.freightConfig.adminFee));
  if (freeAbove && freeAbove > 0 && opts.subtotal >= freeAbove) return 0;

  if (zone.tiposFrete.includes('distancia') && zone.distanceTiers.length > 0) {
    // A tabela define a condição de cada faixa: distância em km ou valor do pedido.
    // Peso e quantidade de itens não são avaliados aqui (o checkout não os envia).
    const tiers = normalizeDistanceTiers(zone.distanceTiers);
    const tier = tiers.find((t) => {
      if (t.condition === 'Total') return opts.subtotal >= t.min && opts.subtotal <= t.max;
      if (t.condition === 'Distance') return opts.distanceKm != null && opts.distanceKm >= t.min && opts.distanceKm <= t.max;
      return false;
    });
    if (tier) return tier.abort ? null : tierPrice(tier, opts.distanceKm) + adminFee;
  }

  if (zone.tiposFrete.includes('fixo') && fixedFreightValue != null) {
    return fixedFreightValue + adminFee;
  }

  return null;
}
