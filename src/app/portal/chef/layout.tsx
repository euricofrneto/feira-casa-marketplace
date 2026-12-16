'use client';

import React, { useState, useEffect } from 'react';
import PortalSidebar from '@/components/PortalSidebar';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import PortalTopbar from '@/components/PortalTopbar';
import { usePortalAuth } from '@/hooks/usePortalAuth';
import { checkContractSignedAction } from '@/actions/feirante_contracts';

export default function ChefLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  usePortalAuth('chef');

  // Gate: chef precisa ter assinado o contrato vigente
  useEffect(() => {
    if (pathname === '/portal/chef/contrato') return;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      checkContractSignedAction(user.id, 'chef').then(({ signed }) => {
        if (!signed) router.replace('/portal/chef/contrato');
      });
    });
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-[#f8f9f8]">
      <PortalSidebar role="chef" isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col md:ml-[280px]">
        <PortalTopbar setSidebarOpen={setSidebarOpen} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
