'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { Plus, Trash2, ShoppingBasket, Loader2, ListChecks } from 'lucide-react';
import {
  createShoppingListAction, deleteShoppingListAction, addShoppingListItemAction,
  toggleShoppingListItemAction, removeShoppingListItemAction, searchCatalogAction,
  getListCartItemsAction,
} from '@/actions/account';
import { useAddItemsToCart } from '@/hooks/useAddItemsToCart';
import type { ShoppingList } from '@/lib/accountData';

// Dados vêm do servidor (props); toda alteração chama uma server action, que
// revalida /account/lists e recarrega a lista sozinha.

function ListCard({ list }: { list: ShoppingList }) {
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<{ id: string; title: string; unit: string }[]>([]);
  const [error, setError] = useState('');
  const { addAll, done, conflictModal, dismiss } = useAddItemsToCart();

  const act = (fn: () => Promise<{ success: boolean; error?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      setError(res.success ? '' : res.error || 'Erro ao salvar.');
    });

  const onType = async (value: string) => {
    setText(value);
    const res = await searchCatalogAction(value);
    setSuggestions(res.data);
  };

  const add = (productId?: string, title?: string) => {
    const name = (title ?? text).trim();
    if (!name) return;
    setText('');
    setSuggestions([]);
    act(() => addShoppingListItemAction(list.id, { productId, title: name }));
  };

  const pendingCount = list.items.filter((i) => !i.checked).length;

  return (
    <section className="content-card" style={{ padding: 24 }}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="text-lg font-black text-gray-900 truncate">{list.name}</h3>
          <p className="text-xs text-gray-400 font-medium">
            {pendingCount} {pendingCount === 1 ? 'item pendente' : 'itens pendentes'} · {list.items.length} no total
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={pending || pendingCount === 0}
            onClick={() => startTransition(async () => addAll(await getListCartItemsAction(list.id)))}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-green-700 text-white text-xs font-black uppercase tracking-wider hover:bg-green-800 disabled:opacity-50"
          >
            <ShoppingBasket size={14} /> Colocar no carrinho
          </button>
          <button
            type="button"
            aria-label="Excluir lista"
            disabled={pending}
            onClick={() => { if (confirm(`Excluir a lista "${list.name}"?`)) act(() => deleteShoppingListAction(list.id)); }}
            className="p-2 rounded-xl text-gray-400 hover:text-red-600 hover:bg-red-50"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {list.items.length === 0 ? (
        <p className="text-sm text-gray-400 font-medium mb-4">Lista vazia. Adicione o primeiro item abaixo.</p>
      ) : (
        <ul className="divide-y divide-gray-100 mb-4">
          {list.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2.5">
              <input
                type="checkbox"
                checked={item.checked}
                disabled={pending}
                onChange={(e) => act(() => toggleShoppingListItemAction(item.id, e.target.checked))}
                className="w-4 h-4 accent-green-700"
                aria-label={`Marcar ${item.title}`}
              />
              <span className={`flex-1 text-sm font-medium ${item.checked ? 'line-through text-gray-300' : 'text-gray-800'}`}>
                {item.title}
              </span>
              {!item.productId && (
                <span className="text-[10px] font-bold uppercase text-gray-300">texto livre</span>
              )}
              <span className="text-xs font-black text-gray-400">{item.quantity}x</span>
              <button
                type="button"
                aria-label={`Remover ${item.title}`}
                disabled={pending}
                onClick={() => act(() => removeShoppingListItemAction(item.id))}
                className="text-gray-300 hover:text-red-500"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        <form
          onSubmit={(e) => { e.preventDefault(); add(); }}
          className="flex items-center gap-2"
        >
          <input
            value={text}
            onChange={(e) => onType(e.target.value)}
            placeholder="Adicionar item (ex.: tomate, ovos caipira)"
            maxLength={120}
            className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-green-600"
          />
          <button
            type="submit"
            disabled={pending || !text.trim()}
            className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-green-50 text-green-700 text-xs font-black uppercase tracking-wider hover:bg-green-100 disabled:opacity-50"
          >
            {pending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Adicionar
          </button>
        </form>

        {suggestions.length > 0 && (
          <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-gray-100 rounded-xl shadow-lg overflow-hidden">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => add(s.id, s.title)}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-green-50 flex justify-between"
                >
                  <span className="font-medium text-gray-800">{s.title}</span>
                  <span className="text-xs text-gray-400">{s.unit}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="text-xs font-bold text-red-600 mt-3">{error}</p>}

      {done && (
        <div className="text-xs font-medium text-gray-600 bg-gray-50 border border-gray-100 rounded-xl p-3 mt-4" role="status">
          {done.added > 0 && (
            <p className="font-black text-green-700 mb-1">
              {done.added} {done.added === 1 ? 'item adicionado' : 'itens adicionados'} ao carrinho.{' '}
              <Link href="/cart" className="underline">Ir ao carrinho</Link>
            </p>
          )}
          {done.skipped.length > 0 && (
            <ul className="list-disc pl-4 text-amber-700">
              {done.skipped.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          )}
          <button type="button" onClick={dismiss} className="text-gray-400 hover:text-gray-600 mt-1">Fechar</button>
        </div>
      )}

      {conflictModal}
    </section>
  );
}

export default function ShoppingListsClient({ lists }: { lists: ShoppingList[] }) {
  const [name, setName] = useState('');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createShoppingListAction(name);
      if (res.success) { setName(''); setError(''); } else setError(res.error);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={create} className="content-card flex items-center gap-3" style={{ padding: 20 }}>
        <ListChecks size={20} className="text-green-700 shrink-0" />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome da nova lista (ex.: Feira de sábado)"
          maxLength={80}
          className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-green-600"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-green-700 text-white text-xs font-black uppercase tracking-wider hover:bg-green-800 disabled:opacity-50"
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Criar lista
        </button>
      </form>
      {error && <p className="text-xs font-bold text-red-600 -mt-3">{error}</p>}

      {lists.length === 0 ? (
        <div className="content-card text-center" style={{ padding: 48 }}>
          <ListChecks size={36} className="text-gray-200 mx-auto mb-3" />
          <p className="text-sm font-black text-gray-400 uppercase tracking-widest">Nenhuma lista ainda</p>
          <p className="text-xs text-gray-400 mt-1">Crie uma lista para organizar suas compras da semana.</p>
        </div>
      ) : (
        lists.map((l) => <ListCard key={l.id} list={l} />)
      )}
    </div>
  );
}
