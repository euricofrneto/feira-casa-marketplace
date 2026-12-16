'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminDashboardPage() {
  const router = useRouter();

  // /admin redirects to the real overview page
  useEffect(() => {
    router.replace('/admin/overview');
  }, [router]);

  return null;
}
