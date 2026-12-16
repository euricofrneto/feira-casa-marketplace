import type { CartItem } from '@/context/CartContext';

export function normalizeCep(cep?: string | null): string | null {
  if (!cep) return null;
  const digits = cep.replace(/\D/g, '');
  return digits || null;
}

// Retorna o CEP (normalizado) do item conflitante já no carrinho, ou null se
// não há conflito (carrinho vazio, mesmo CEP, ou CEP do novo item desconhecido
// — sem CEP cadastrado no PDV não dá pra comparar, então não bloqueia).
export function findConflictingCep(items: CartItem[], newCep?: string | null): string | null {
  const normalized = normalizeCep(newCep);
  if (!normalized) return null;
  for (const item of items) {
    const itemCep = normalizeCep(item.cep);
    if (itemCep && itemCep !== normalized) return itemCep;
  }
  return null;
}
