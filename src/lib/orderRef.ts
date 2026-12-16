import 'server-only';
import crypto from 'crypto';

// Código público do pedido (o que o cliente vê nas telas de Pix, confirmação
// e em /account): "FC-" + 12 caracteres. Não pode ser o order_number
// ("001-1" ou "ORD-20261013-0006"), que expõe quantas vendas a loja/feirante
// fecha. É derivado do UUID do pedido por HMAC-SHA256, então é estável (a
// mesma tela sempre mostra o mesmo código, sem coluna nova) e não dá para
// voltar ao UUID. É só de exibição: nenhuma busca de pedido usa este código —
// as telas e APIs usam order_id e checam o dono pela sessão.
const KEY = crypto
  .createHash('sha256')
  .update(process.env.SUPABASE_SERVICE_ROLE_KEY || 'feiracasa-order-ref-fallback-key')
  .digest();

// Crockford base32: sem I, L, O, U — não confunde 0/O nem 1/I/L quando o
// cliente lê ou dita o código.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 12;

export function orderPublicCode(orderId: string): string {
  const digest = crypto.createHmac('sha256', KEY).update(orderId).digest();
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += ALPHABET[digest[i] % 32];
  }
  return `FC-${code}`;
}
