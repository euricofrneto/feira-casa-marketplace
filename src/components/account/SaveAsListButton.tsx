'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ListPlus, Loader2 } from 'lucide-react';
import { createListFromOrderAction } from '@/actions/account';

// Cria uma lista de compras com os itens deste pedido e abre /account/lists.
export default function SaveAsListButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');

  const onClick = () =>
    startTransition(async () => {
      const res = await createListFromOrderAction(orderId);
      if (res.success) router.push('/account/lists');
      else setError(res.error);
    });

  return (
    <div className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gray-100 text-gray-700 font-black text-xs uppercase tracking-wider hover:bg-gray-200 disabled:opacity-60"
      >
        {pending ? <Loader2 size={14} className="animate-spin" /> : <ListPlus size={14} />}
        Salvar como lista
      </button>
      {error && <span className="text-xs font-bold text-red-600">{error}</span>}
    </div>
  );
}
