'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { ListPlus, Check, Plus, Loader2 } from 'lucide-react';
import {
  addShoppingListItemAction, createShoppingListAction, getMyShoppingListsAction,
} from '@/actions/account';

interface AddToListButtonProps {
  productId?: string;
  title: string;
  quantity?: number;
  className?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// "Adicionar à lista de compras": abre um seletor com as listas do comprador
// (ou cria uma nova) e grava o produto com a quantidade escolhida.
export default function AddToListButton({ productId, title, quantity = 1, className }: AddToListButtonProps) {
  const [open, setOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(true);
  const [lists, setLists] = useState<{ id: string; name: string; count: number }[]>([]);
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    setMessage(null);
    if (next) {
      startTransition(async () => {
        const res = await getMyShoppingListsAction();
        setLoggedIn(res.loggedIn);
        setLists(res.lists);
      });
    }
  };

  const saveItem = async (listId: string, listName: string) => {
    const res = await addShoppingListItemAction(listId, {
      productId: productId && UUID_RE.test(productId) ? productId : null,
      title,
      quantity,
    });
    setMessage(res.success
      ? { ok: true, text: `Adicionado a "${listName}".` }
      : { ok: false, text: res.error });
  };

  const addTo = (listId: string, listName: string) => startTransition(() => saveItem(listId, listName));

  const createAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim() || 'Minha lista';
    startTransition(async () => {
      const created = await createShoppingListAction(name);
      if (!created.success) { setMessage({ ok: false, text: created.error }); return; }
      setNewName('');
      setLists((prev) => [{ id: created.data, name, count: 0 }, ...prev]);
      await saveItem(created.data, name);
    });
  };

  return (
    <div style={{ position: 'relative' }}>
      <button type="button" onClick={toggleOpen} className={className} aria-expanded={open}>
        <ListPlus size={18} />
        Lista de compras
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Adicionar à lista de compras"
          style={{
            position: 'absolute', bottom: 'calc(100% + 8px)', left: 0, width: 280, zIndex: 20,
            background: 'white', border: '1px solid #e1e4e1', borderRadius: 16, padding: 14,
            boxShadow: '0 12px 32px rgba(0,0,0,0.14)', fontSize: 14,
          }}
        >
          {!loggedIn ? (
            <p style={{ margin: 0 }}>
              <Link
                href={`/logincliente?next=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/')}`}
                style={{ color: '#0b612e', fontWeight: 700 }}
              >
                Entre na sua conta
              </Link>{' '}para criar listas de compras.
            </p>
          ) : (
            <>
              <p style={{ margin: '0 0 8px', fontWeight: 700, color: '#1b1c19' }}>Adicionar a qual lista?</p>

              {pending && lists.length === 0 ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 8 }}>
                  <Loader2 size={18} className="animate-spin" />
                </div>
              ) : (
                <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 160, overflowY: 'auto' }}>
                  {lists.map((l) => (
                    <li key={l.id}>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => addTo(l.id, l.name)}
                        style={{ width: '100%', display: 'flex', justifyContent: 'space-between', padding: '8px 10px', border: 'none', background: 'transparent', borderRadius: 8, cursor: 'pointer', textAlign: 'left' }}
                      >
                        <span style={{ fontWeight: 600 }}>{l.name}</span>
                        <span style={{ color: '#9aa59d', fontSize: 12 }}>{l.count} {l.count === 1 ? 'item' : 'itens'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={createAndAdd} style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nova lista"
                  maxLength={80}
                  style={{ flex: 1, minWidth: 0, padding: '8px 10px', border: '1px solid #e1e4e1', borderRadius: 8 }}
                />
                <button
                  type="submit"
                  disabled={pending}
                  aria-label="Criar lista e adicionar"
                  style={{ padding: '0 10px', border: 'none', borderRadius: 8, background: '#eef7f2', color: '#125d30', cursor: 'pointer' }}
                >
                  <Plus size={16} />
                </button>
              </form>

              {message && (
                <p
                  role="status"
                  style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 700, color: message.ok ? '#0b612e' : '#ba1a1a', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  {message.ok && <Check size={14} />} {message.text}
                  {message.ok && <Link href="/account/lists" style={{ marginLeft: 'auto', textDecoration: 'underline' }}>Ver listas</Link>}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
