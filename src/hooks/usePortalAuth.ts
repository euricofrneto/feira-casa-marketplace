'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export type PortalRole = 'feirante' | 'chef' | 'usuario';

// O login grava o papel de formas diferentes (vendor/feirante, b2c/usuario).
const ROLE_ALIASES: Record<string, PortalRole | 'admin'> = {
  feirante: 'feirante',
  vendor: 'feirante',
  chef: 'chef',
  usuario: 'usuario',
  b2c: 'usuario',
  admin: 'admin',
};

const PORTAL_HOME: Record<PortalRole, string> = {
  feirante: '/portal/feirante',
  chef: '/portal/chef',
  usuario: '/account',
};

const PORTAL_LOGIN = '/logincliente';

function readRoleCookie(): PortalRole | 'admin' | null {
  const match = document.cookie.match(/(?:^|;\s*)feira_role=([^;]*)/);
  if (!match) return null;
  return ROLE_ALIASES[decodeURIComponent(match[1])] ?? null;
}

/**
 * Guarda de auth compartilhada pelos layouts de /portal/*.
 * Confere a sessão Supabase e o papel (cookie `feira_role`, o mesmo que o
 * proxy.ts usa) e redireciona antes de renderizar o portal errado.
 * Não é fronteira de segurança — os dados continuam protegidos por RLS e
 * pelas server actions; isto só evita mostrar a tela do portal errado.
 * Admin pode entrar em qualquer portal (fluxo de implementação/personificação).
 */
export function usePortalAuth(expectedRole: PortalRole) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled) return;

      if (!user) {
        router.replace(`${PORTAL_LOGIN}?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      const role = readRoleCookie();
      if (role && role !== 'admin' && role !== expectedRole) {
        router.replace(PORTAL_HOME[role]);
        return;
      }

      setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [expectedRole, router]);

  return { ready };
}
