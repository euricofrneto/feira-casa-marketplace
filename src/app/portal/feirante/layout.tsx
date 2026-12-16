'use client';

import React, { useState, useEffect } from 'react';
import PortalSidebar from '@/components/PortalSidebar';
import { Bell, Search, HelpCircle, Home, LogOut, Menu } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import PortalTopbar from '@/components/PortalTopbar';
import { usePortalAuth } from '@/hooks/usePortalAuth';
import AlertToastListener from '@/components/AlertToastListener';
import { checkContractGateAction } from '@/actions/feirante_contracts';

export default function FeiranteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  // Só redireciona; não esconde o conteúdo, para o HTML do SSR aparecer já na primeira resposta.
  usePortalAuth('feirante');

  // Gate: só redireciona se houver contrato publicado E feirante ainda não assinou
  useEffect(() => {
    if (pathname === '/portal/feirante/contrato') return;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      checkContractGateAction(user.id).then(({ gated }) => {
        if (gated) router.replace('/portal/feirante/contrato');
      });
    });
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-[#f8f9f8]">
      <PortalSidebar role="feirante" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col md:ml-[280px] min-w-0">
        {/* Topbar */}
        <PortalTopbar setSidebarOpen={setSidebarOpen} />

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      <AlertToastListener />
    </div>
  );
}
