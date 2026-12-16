'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import TabEmailSmtp from '@/app/admin/marketing/comunicacao/components/TabEmailSmtp';

export default function SmtpSettingsPage() {
  return (
    <div className="space-y-6">
      <Link
        href="/admin/configuracoes"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-800 transition-colors"
      >
        <ArrowLeft size={15} />
        Voltar para Configurações
      </Link>
      <TabEmailSmtp />
    </div>
  );
}
