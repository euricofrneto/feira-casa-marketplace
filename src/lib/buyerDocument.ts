import 'server-only';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { getTableName } from '@/lib/supabase';
import { validateCPF, validateCNPJ } from '@/lib/validations';

// Documento fiscal do comprador, obrigatório para emitir a nota fiscal:
//   - pessoa física (B2C): CPF, em mktplace_feira_userb2c.cpf
//   - comprador B2B: CNPJ, em mktplace_feira_partners.cpf_cnpj
//     (o cadastro B2B só guarda o CNPJ nos metadados do login; usamos como
//     reserva até o comprador confirmar o documento no checkout).

export type DocumentKind = 'cpf' | 'cnpj';

export interface BuyerDocument {
  kind: DocumentKind;
  value: string | null;
  valid: boolean;
}

const B2B_TYPES = ['b2b', 'atacadista'];

const digitsOf = (v: unknown) => String(v ?? '').replace(/\D/g, '');

function isValidFor(kind: DocumentKind, raw: unknown) {
  const d = digitsOf(raw);
  return kind === 'cpf' ? validateCPF(d) : validateCNPJ(d);
}

export function formatDocument(kind: DocumentKind, digits: string) {
  return kind === 'cpf'
    ? digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
    : digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

async function loadBuyer(userId: string) {
  const [partnerRes, authRes, b2cRes] = await Promise.all([
    supabaseAdmin.from(getTableName('partners')).select('user_type, cpf_cnpj').eq('id', userId).maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId),
    supabaseAdmin.from(getTableName('userb2c')).select('cpf').eq('id', userId).maybeSingle(),
  ]);
  const meta = (authRes.data?.user?.user_metadata ?? {}) as Record<string, any>;
  const partner = partnerRes.data;
  const isB2B = B2B_TYPES.includes(partner?.user_type) || B2B_TYPES.includes(meta.user_type);
  return { partner, meta, b2cCpf: b2cRes.data?.cpf ?? null, isB2B, email: authRes.data?.user?.email ?? null };
}

export async function getBuyerDocument(userId: string): Promise<BuyerDocument> {
  const { partner, meta, b2cCpf, isB2B } = await loadBuyer(userId);

  if (isB2B) {
    // O documento salvo no parceiro vale mais que o do cadastro; se o salvo for
    // inválido, tenta o do cadastro antes de pedir de novo.
    const candidates = [partner?.cpf_cnpj, meta.cnpj].filter(Boolean);
    const valid = candidates.find((c) => isValidFor('cnpj', c));
    return { kind: 'cnpj', value: valid ? String(valid) : null, valid: !!valid };
  }

  return { kind: 'cpf', value: b2cCpf, valid: !!b2cCpf && isValidFor('cpf', b2cCpf) };
}

export async function saveBuyerDocument(
  userId: string,
  raw: string,
): Promise<{ success: boolean; kind: DocumentKind; error?: string }> {
  const buyer = await loadBuyer(userId);
  const kind: DocumentKind = buyer.isB2B ? 'cnpj' : 'cpf';
  const digits = digitsOf(raw);

  if (!isValidFor(kind, digits)) {
    return {
      success: false,
      kind,
      error: kind === 'cpf' ? 'CPF inválido. Confira os 11 dígitos.' : 'CNPJ inválido. Confira os 14 dígitos.',
    };
  }
  const formatted = formatDocument(kind, digits);
  const now = new Date().toISOString();

  if (kind === 'cpf') {
    const { data, error } = await supabaseAdmin
      .from(getTableName('userb2c'))
      .update({ cpf: formatted, updated_at: now })
      .eq('id', userId)
      .select('id');
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return { success: false, kind, error: 'Perfil de comprador não encontrado.' };
    return { success: true, kind };
  }

  // B2B: atualiza o parceiro; se ainda não existe, cria o registro mínimo
  // (user_type 'b2b'; o status segue o padrão da tabela, 'pending').
  if (buyer.partner) {
    const { error } = await supabaseAdmin
      .from(getTableName('partners'))
      .update({ cpf_cnpj: formatted, updated_at: now })
      .eq('id', userId);
    if (error) throw new Error(error.message);
  } else {
    if (!buyer.email) return { success: false, kind, error: 'Conta sem e-mail; não foi possível salvar o CNPJ.' };
    const { error } = await supabaseAdmin.from(getTableName('partners')).insert({
      id: userId,
      email: buyer.email,
      full_name: buyer.meta.full_name ?? null,
      phone: buyer.meta.phone ?? null,
      business_name: buyer.meta.company_name ?? null,
      user_type: 'b2b',
      cpf_cnpj: formatted,
    });
    if (error) throw new Error(error.message);
  }
  return { success: true, kind };
}
