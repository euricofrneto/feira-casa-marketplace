'use client';

import React, { useState } from 'react';
import FairConflictModal from '@/components/FairConflictModal';
import { useCart } from '@/context/CartContext';
import { findConflictingCep, normalizeCep } from '@/lib/cartFairGuard';
import type { ReorderCartItem, ReorderResult } from '@/actions/account';

// Coloca vários itens (repetir pedido / lista de compras) no carrinho
// respeitando a trava de "feira diferente" (um frete por pedido), igual ao
// ProductCard: se o carrinho atual é de outra feira, pergunta antes de trocar.
export function useAddItemsToCart() {
  const { items, addToCart, clearCart } = useCart();
  const [pending, setPending] = useState<ReorderCartItem[] | null>(null);
  const [done, setDone] = useState<{ added: number; skipped: string[] } | null>(null);

  const commit = (toAdd: ReorderCartItem[], skipped: string[]) => {
    toAdd.forEach((i) => addToCart(i));
    setDone({ added: toAdd.length, skipped });
  };

  const addAll = (result: ReorderResult) => {
    setDone(null);
    if (!result.success) {
      setDone({ added: 0, skipped: [result.error || 'Não foi possível montar o carrinho.'] });
      return;
    }
    if (result.items.length === 0) {
      setDone({ added: 0, skipped: result.skipped });
      return;
    }
    // Todos os itens de um pedido vêm da mesma feira; basta checar o primeiro.
    if (findConflictingCep(items, result.items[0].cep)) {
      setPending(result.items);
      setDone({ added: 0, skipped: result.skipped });
      return;
    }
    commit(result.items, result.skipped);
  };

  const conflictModal = pending ? (
    <FairConflictModal
      conflictingItems={items.filter((i) => normalizeCep(i.cep) !== normalizeCep(pending[0].cep))}
      onCancel={() => { setPending(null); setDone(null); }}
      onReplace={() => {
        clearCart();
        commit(pending, done?.skipped ?? []);
        setPending(null);
      }}
    />
  ) : null;

  return { addAll, done, conflictModal, dismiss: () => setDone(null) };
}
