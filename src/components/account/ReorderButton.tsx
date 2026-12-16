'use client';

import React, { useTransition } from 'react';
import Link from 'next/link';
import { RefreshCw, Loader2, ShoppingBasket } from 'lucide-react';
import { getReorderItemsAction } from '@/actions/account';
import { useAddItemsToCart } from '@/hooks/useAddItemsToCart';

interface ReorderButtonProps {
  orderId: string;
  label?: string;
  variant?: 'primary' | 'ghost';
}

// "Repetir pedido": busca os itens com preço/disponibilidade de hoje e põe no carrinho.
export default function ReorderButton({ orderId, label = 'Repetir pedido', variant = 'ghost' }: ReorderButtonProps) {
  const [pending, startTransition] = useTransition();
  const { addAll, done, conflictModal, dismiss } = useAddItemsToCart();

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    startTransition(async () => addAll(await getReorderItemsAction(orderId)));
  };

  const base = 'inline-flex items-center gap-2 rounded-xl font-black text-xs uppercase tracking-wider transition-colors disabled:opacity-60';
  const style = variant === 'primary'
    ? 'px-5 py-3 bg-green-700 text-white hover:bg-green-800'
    : 'px-3 py-2 bg-green-50 text-green-700 hover:bg-green-100';

  return (
    <div className="inline-flex flex-col items-start gap-2">
      <button type="button" onClick={onClick} disabled={pending} className={`${base} ${style}`}>
        {pending ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
        {label}
      </button>

      {done && (
        <div className="text-xs font-medium text-gray-600 bg-gray-50 border border-gray-100 rounded-xl p-3 max-w-xs" role="status">
          {done.added > 0 && (
            <p className="font-black text-green-700 mb-1">
              {done.added} {done.added === 1 ? 'item adicionado' : 'itens adicionados'} ao carrinho.
            </p>
          )}
          {done.skipped.length > 0 && (
            <>
              <p className="font-bold text-amber-700">Não foi possível adicionar:</p>
              <ul className="list-disc pl-4 mb-1">
                {done.skipped.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </>
          )}
          <div className="flex items-center gap-3 mt-1">
            {done.added > 0 && (
              <Link href="/cart" className="inline-flex items-center gap-1 font-black text-green-700 hover:underline">
                <ShoppingBasket size={12} /> Ir ao carrinho
              </Link>
            )}
            <button type="button" onClick={dismiss} className="text-gray-400 hover:text-gray-600">Fechar</button>
          </div>
        </div>
      )}

      {conflictModal}
    </div>
  );
}
