'use server';
import 'server-only';

import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireAdmin } from '@/lib/auth';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import { z } from 'zod';

const testMercadoPagoTransactionSchema = z.object({
  secretKey: z.string().trim().min(1, 'A chave secreta (Secret Key) não pode estar vazia.'),
  payerEmail: z.string().trim().email('Informe um e-mail válido para o pagador de teste.'),
});

// Table name directly since it doesn't use the dynamic prefix for this specific system table
const TABLE_NAME = 'mktplace_feira_payment_gateways';

export async function fetchGatewaysAction() {
  try {
    await requireAdmin();
    const { data, error } = await supabaseAdmin
      .from(TABLE_NAME)
      .select('*')
      .order('created_at', { ascending: true });

    if (error) throw error;
    
    return { success: true, data: data || [] };
  } catch (err: any) {
    return { success: false, error: err.message, data: [] };
  }
}

export async function toggleGatewayAction(id: string, isActive: boolean) {
  try {
    await requireAdmin();
    const { error } = await supabaseAdmin
      .from(TABLE_NAME)
      .update({ is_active: isActive })
      .eq('id', id);

    if (error) throw error;

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateGatewayCredentialsAction(
  id: string,
  credentials: {
    public_key?: string;
    secret_key?: string;
    webhook_secret?: string;
    purpose?: string;
  }
) {
  try {
    await requireAdmin();
    // Apenas atualizar os campos que foram enviados
    const updates: any = { updated_at: new Date().toISOString() };
    if (credentials.public_key !== undefined) updates.public_key = credentials.public_key;
    if (credentials.secret_key !== undefined) updates.secret_key = credentials.secret_key;
    if (credentials.webhook_secret !== undefined) updates.webhook_secret = credentials.webhook_secret;
    if (credentials.purpose !== undefined) updates.purpose = credentials.purpose;

    const { error } = await supabaseAdmin
      .from(TABLE_NAME)
      .update(updates)
      .eq('id', id);

    if (error) throw error;

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function testGatewayCredentialsAction(
  gatewayName: string,
  secretKey: string,
  isSandbox: boolean = true
) {
  try {
    await requireAdmin();
    if (!secretKey || secretKey.trim() === '') {
      return { success: false, error: 'A chave secreta (Secret Key) não pode estar vazia.' };
    }

    if (gatewayName === 'mercadopago') {
      // Test Mercado Pago API
      const response = await fetch('https://api.mercadopago.com/users/me', {
        headers: { Authorization: `Bearer ${secretKey}` }
      });
      if (response.ok) {
        return { success: true, message: 'Conexão com Mercado Pago estabelecida com sucesso!' };
      } else {
        const errorData = await response.json();
        return { success: false, error: `Falha no Mercado Pago: ${errorData.message || 'Token inválido ou expirado'}` };
      }
    } 
    
    else if (gatewayName === 'asaas') {
      // Test Asaas API
      const baseUrl = isSandbox ? 'https://sandbox.asaas.com/api/v3' : 'https://api.asaas.com/v3';
      const response = await fetch(`${baseUrl}/finance/balance`, {
        headers: { access_token: secretKey }
      });
      if (response.ok) {
        return { success: true, message: 'Conexão com Asaas estabelecida com sucesso!' };
      } else {
        return { success: false, error: 'Falha no Asaas: Access Token inválido ou sem permissão.' };
      }
    }
    
    else if (gatewayName === 'stripe') {
      // Test Stripe API
      const response = await fetch('https://api.stripe.com/v1/balance', {
        headers: { Authorization: `Bearer ${secretKey}` }
      });
      if (response.ok) {
        return { success: true, message: 'Conexão com Stripe estabelecida com sucesso!' };
      } else {
        return { success: false, error: 'Falha no Stripe: Secret Key inválida.' };
      }
    }
    
    else if (gatewayName === 'pagseguro') {
      // Test PagSeguro API
      const baseUrl = isSandbox ? 'https://sandbox.api.pagseguro.com' : 'https://api.pagseguro.com';
      const response = await fetch(`${baseUrl}/orders?page=1&size=1`, {
        headers: { Authorization: `Bearer ${secretKey}` }
      });
      if (response.ok || response.status === 404 || response.status === 400) {
        // Status 400/404 can mean valid token but no data or bad format, but not 401 Unauthorized
        return { success: true, message: 'Conexão com PagSeguro aparenta estar correta.' };
      } else if (response.status === 401) {
        return { success: false, error: 'Falha no PagSeguro: Token não autorizado.' };
      } else {
        return { success: false, error: `Falha no PagSeguro: HTTP ${response.status}` };
      }
    }
    
    else {
      // Outros provedores (Abacate Pay, Dom Pagamentos, etc) ainda não têm um
      // endpoint de teste real implementado. Não afirmamos sucesso sem
      // validar de fato — isso enganaria o admin fazendo-o achar que a chave
      // foi checada quando não foi.
      return {
        success: false,
        error: 'Teste em tempo real ainda não implementado para este gateway. A chave foi salva, mas não foi validada — confirme manualmente com o provedor.'
      };
    }
  } catch (err: any) {
    return { success: false, error: `Erro na tentativa de conexão: ${err.message}` };
  }
}

/**
 * Cria uma transação Pix real de R$ 7,00 no Mercado Pago usando a secret_key
 * informada, para confirmar que uma cobrança de fato chega até a conta do
 * provedor (e não apenas que a chave é válida, como testGatewayCredentialsAction).
 *
 * O e-mail do pagador precisa ser uma conta de teste ("test user") cadastrada
 * no mesmo aplicativo Mercado Pago quando a secret_key for de sandbox
 * (prefixo TEST-) — contas reais são rejeitadas com "Payer email forbidden".
 */
export async function testMercadoPagoTransactionAction(secretKey: string, payerEmail: string) {
  try {
    await requireAdmin();
    const parsed = testMercadoPagoTransactionSchema.safeParse({ secretKey, payerEmail });
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Dados inválidos.' };
    }

    const client = new MercadoPagoConfig({ accessToken: parsed.data.secretKey });
    const payment = new Payment(client);

    const result = await payment.create({
      body: {
        transaction_amount: 7,
        description: 'Teste de transação - Feira.Casa (admin)',
        payment_method_id: 'pix',
        payer: { email: parsed.data.payerEmail },
        external_reference: `admin-test-${Date.now()}`,
      },
    });

    return {
      success: true,
      paymentId: result.id,
      status: result.status,
      statusDetail: result.status_detail,
      qrCode: result.point_of_interaction?.transaction_data?.qr_code || null,
    };
  } catch (err: any) {
    const detail = err?.cause?.[0]?.description || err?.message || 'Erro desconhecido';
    return { success: false, error: `Falha ao criar transação de teste: ${detail}` };
  }
}
