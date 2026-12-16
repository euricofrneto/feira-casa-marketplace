'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  getMyFavoriteIdsAction,
  toggleFavoriteProductAction,
  toggleFavoriteProducerAction,
} from '@/actions/account';

// Estado de favoritos compartilhado por todos os corações da página (cards,
// página de produto, página do feirante). Os ids vêm de UMA chamada à server
// action; cada toggle é otimista e reverte se o servidor recusar.

type Kind = 'product' | 'producer';

interface Snapshot {
  loaded: boolean;
  products: ReadonlySet<string>;
  producers: ReadonlySet<string>;
}

let snapshot: Snapshot = { loaded: false, products: new Set(), producers: new Set() };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(next: Snapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

function ensureLoaded() {
  if (snapshot.loaded || loading) return;
  loading = getMyFavoriteIdsAction()
    .then((ids) => emit({ loaded: true, products: new Set(ids.products), producers: new Set(ids.producers) }))
    .catch(() => emit({ ...snapshot, loaded: true }))
    .finally(() => { loading = null; });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

const getSnapshot = () => snapshot;

export function useFavorites() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => { ensureLoaded(); }, []);

  const isFavorite = useCallback(
    (kind: Kind, id: string) => (kind === 'product' ? state.products : state.producers).has(id),
    [state],
  );

  // Devolve false (e desfaz) se o servidor recusou — normalmente "sem sessão".
  const toggle = useCallback(async (kind: Kind, id: string): Promise<{ ok: boolean; error?: string }> => {
    const key = kind === 'product' ? 'products' : 'producers';
    const before = snapshot[key];
    const next = new Set(before);
    if (next.has(id)) next.delete(id); else next.add(id);
    emit({ ...snapshot, [key]: next });

    const res = kind === 'product' ? await toggleFavoriteProductAction(id) : await toggleFavoriteProducerAction(id);
    if (!res.success) {
      emit({ ...snapshot, [key]: before });
      return { ok: false, error: res.error };
    }
    return { ok: true };
  }, []);

  return { isFavorite, toggle, loaded: state.loaded };
}
