import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

// Modules that are hidden by default (WIP) even if not yet saved to the DB.
// Add new WIP module keys here when created.
const WIP_DEFAULTS: Record<string, true> = {
  feirante_relatorio:          true,
  feirante_pos:                true,
  feirante_devolucoes:         true,
  feirante_divulgar:           true,
  feirante_assinatura:         true,
  usuario_pedidos:             true,
  usuario_favoritos:           true,
  usuario_virar_fornecedor:    true,
  chef_dashboard:              true,
  chef_receitas:               true,
  chef_pedidos:                true,
  restaurante_dashboard:       true,
  restaurante_cardapio:        true,
  restaurante_compras:         true,
  logistico_painel:            true,
  logistico_rotas:             true,
  logistico_faturamento:       true,
  parceiro_painel:             true,
  parceiro_relatorios:         true,
};

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('mktplace_feira_admin_settings')
      .select('value')
      .eq('key', 'module_visibility')
      .maybeSingle();

    if (error) throw error;

    const raw = (data?.value ?? {}) as Record<string, { hidden_globally: boolean }>;

    // Start with WIP defaults (all hidden), then apply explicit DB overrides
    const flat: Record<string, boolean> = { ...WIP_DEFAULTS };

    Object.entries(raw).forEach(([k, v]) => {
      if (v?.hidden_globally) {
        flat[k] = true;
      } else {
        // Explicitly set to visible in the admin — override the WIP default
        delete flat[k];
      }
    });

    return NextResponse.json({ success: true, visibility: flat });
  } catch (err: any) {
    return NextResponse.json({ success: false, visibility: WIP_DEFAULTS, error: err.message });
  }
}
