'use client';

import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export default function SupabaseSessionSync() {
  useEffect(() => {
    const setCookie = (session: { access_token: string } | null) => {
      if (session) {
        document.cookie = `sb-access-token=${session.access_token}; path=/; max-age=86400; SameSite=Lax`;
      } else {
        document.cookie = `sb-access-token=; path=/; max-age=0; SameSite=Lax`;
      }
    };

    // onAuthStateChange só dispara de forma assíncrona (às vezes depois do
    // useEffect de dados da própria página já ter rodado, causando "Não
    // autorizado" em Server Actions logo após um F5). getSession() resolve a
    // sessão já cacheada quase na hora, então setamos o cookie com ela
    // imediatamente, sem esperar o evento.
    supabase.auth.getSession().then(({ data: { session } }) => setCookie(session));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setCookie(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return null;
}
