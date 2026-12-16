import 'server-only';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import { supabaseAdmin } from './supabaseAdmin';
import { fetchCredential } from './database';

// Resolves the access token: a tela Admin → Financeiro → Gateways é onde o
// admin de fato cadastra isso hoje (tabela mktplace_feira_payment_gateways,
// coluna secret_key) — prioridade sobre mktplace_credentials/env var, que
// são um caminho legado mantido só como fallback de bootstrap.
async function resolveAccessToken(): Promise<string> {
  const { data: gateway } = await supabaseAdmin
    .from('mktplace_feira_payment_gateways')
    .select('secret_key')
    .eq('name', 'mercadopago')
    .eq('is_active', true)
    .in('purpose', ['sales', 'both'])
    .limit(1)
    .maybeSingle();

  const fromDb = await fetchCredential('mercadopago_access_token');
  const token = gateway?.secret_key || fromDb || '';
  if (!token) throw new Error('Credencial Mercado Pago não configurada. Acesse Admin → Financeiro → Gateways.');
  return token;
}

export async function getMPPayment(): Promise<Payment> {
  const accessToken = await resolveAccessToken();
  const client = new MercadoPagoConfig({ accessToken });
  return new Payment(client);
}

export async function isSandbox(): Promise<boolean> {
  const token = await resolveAccessToken().catch(() => '');
  return token.startsWith('TEST-');
}
