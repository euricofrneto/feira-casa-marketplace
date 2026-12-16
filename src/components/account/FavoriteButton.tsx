'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { useFavorites } from '@/hooks/useFavorites';

interface FavoriteButtonProps {
  kind: 'product' | 'producer';
  targetId: string;
  size?: number;
  className?: string;
  label?: string; // quando informado, mostra texto ao lado do coração
}

export default function FavoriteButton({ kind, targetId, size = 20, className, label }: FavoriteButtonProps) {
  const router = useRouter();
  const { isFavorite, toggle } = useFavorites();
  const active = isFavorite(kind, targetId);

  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await toggle(kind, targetId);
    // Sem sessão: leva para o login e volta para a mesma página.
    if (!res.ok && res.error?.includes('Não autorizado')) {
      router.push(`/logincliente?next=${encodeURIComponent(window.location.pathname)}`);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={active ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: active ? '#e53935' : undefined }}
    >
      <Heart size={size} fill={active ? 'currentColor' : 'none'} />
      {label && <span>{active ? 'Favoritado' : label}</span>}
    </button>
  );
}
