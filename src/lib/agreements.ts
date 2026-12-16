import { supabase } from '@/lib/supabase';

/**
 * Registra o aceite de Termos de Uso + Política de Privacidade e um log de
 * auditoria de cadastro. Chamado por todas as telas de signup, logo após a
 * criação bem-sucedida do usuário no Supabase Auth. Não bloqueia o cadastro
 * em caso de falha — apenas registra o aviso no console.
 */
export async function recordSignupAgreement(
  userId: string,
  role: string,
  extraDetails: Record<string, any> = {}
) {
  const userAgent = typeof window !== 'undefined' ? window.navigator.userAgent : '';

  try {
    await supabase.from('mktplace_feira_user_agreements').insert([
      { user_id: userId, agreement_type: 'terms_of_service', version: '1.0', user_agent: userAgent },
      { user_id: userId, agreement_type: 'privacy_policy', version: '1.0', user_agent: userAgent },
    ]);

    await supabase.from('mktplace_feira_system_logs').insert({
      user_id: userId,
      action: 'user_registered',
      entity_type: 'user',
      entity_id: userId,
      details: { role, ...extraDetails },
    });
  } catch (e) {
    console.warn('[agreements] falha ao registrar aceite de termos (não bloqueia o cadastro)', e);
  }
}
