'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  DollarSign,
  Globe,
  Puzzle,
  Mail,
  Store,
  Scale,
  Loader2,
  RefreshCw,
  ChevronRight,
  Settings,
  CheckCircle,
  AlertCircle,
  Info,
  Users,
  Database,
  FileText,
} from 'lucide-react';
import { fetchSiteSettingsAction } from '@/actions/admin_misc';

interface SystemStatus {
  version: string;
  lastDeploy: string;
  activeModules: number;
}

const SETTING_CARDS = [
  {
    href: '/admin/configuracoes/financeiro',
    icon: DollarSign,
    iconBg: 'bg-green-50',
    iconColor: 'text-green-700',
    title: 'Financeiro',
    description: 'Taxas de comissão, gateway de pagamento, planos de assinatura e regras de repasse.',
  },
  {
    href: '/admin/configuracoes/site',
    icon: Globe,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-700',
    title: 'Site',
    description: 'Textos institucionais, links do header, redes sociais, contato e raio de cobertura.',
  },
  {
    href: '/admin/configuracoes/modulos',
    icon: Puzzle,
    iconBg: 'bg-purple-50',
    iconColor: 'text-purple-700',
    title: 'Módulos',
    description: 'Ative ou desative funcionalidades da plataforma como entregas, avaliações e cupons.',
  },
  {
    href: '/admin/configuracoes/juridico',
    icon: Scale,
    iconBg: 'bg-indigo-50',
    iconColor: 'text-indigo-700',
    title: 'Jurídico',
    description: 'Termos de Uso, Política de Privacidade e consentimentos legais.',
  },
  {
    href: '/admin/configuracoes/smtp',
    icon: Mail,
    iconBg: 'bg-orange-50',
    iconColor: 'text-orange-700',
    title: 'SMTP',
    description: 'Configurações de servidor de e-mail para envio de notificações e transacionais.',
  },
  {
    href: '/admin/configuracoes/loja',
    icon: Store,
    iconBg: 'bg-teal-50',
    iconColor: 'text-teal-700',
    title: 'Loja',
    description: 'Paginação de produtos, layout da vitrine e configurações de exibição nas lojas dos feirantes.',
  },
  {
    href: '/admin/configuracoes/equipe',
    icon: Users,
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-700',
    title: 'Equipe & Acessos',
    description: 'Convidar administradores, moderadores e gerenciar permissões da equipe interna.',
  },
  {
    href: '/admin/configuracoes/importar-wordpress',
    icon: Database,
    iconBg: 'bg-cyan-50',
    iconColor: 'text-cyan-700',
    title: 'Importar do WordPress',
    description: 'Traz feirantes (Dokan) e produtos (WooCommerce) do site WordPress pra dentro do Feira.Casa.',
  },
  {
    href: '/admin/configuracoes/contratos',
    icon: FileText,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-700',
    title: 'Contratos',
    description: 'Ativar ou desativar o gate de assinatura de contrato por tipo de portal (feirante, chef, franqueado, atacadista).',
  },
];

export default function AdminConfiguracoesPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchSiteSettingsAction();

      if (!result.success) throw new Error(result.error || 'Erro ao carregar configurações.');
      const data = result.data;

      const settings: Record<string, string> = {};
      (data || []).forEach((row: { key: string; value: string }) => {
        settings[row.key] = row.value;
      });

      const activeModules = Object.entries(settings).filter(
        ([, v]) => v === 'true' || v === '1' || v === 'enabled'
      ).length;

      setStatus({
        version: settings['app_version'] || 'v1.0.0',
        lastDeploy: settings['last_deploy'] || '2025-05-20T10:00:00Z',
        activeModules,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-8">

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Configurações</h2>
        <p className="text-sm text-gray-500 mt-1">
          Gerencie as configurações globais da plataforma Feira.Casa.
        </p>
      </div>

      {/* System Status Bar */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        {loading ? (
          <div className="flex items-center gap-3 text-gray-500">
            <Loader2 size={18} className="animate-spin text-green-700" />
            <span className="text-sm">Carregando status do sistema...</span>
          </div>
        ) : error ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle size={18} />
              <span className="text-sm font-medium">{error}</span>
            </div>
            <button
              onClick={fetchStatus}
              className="flex items-center gap-2 text-sm text-green-700 font-semibold hover:text-green-900 transition-colors"
            >
              <RefreshCw size={15} />
              Tentar novamente
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2 text-gray-700">
              <CheckCircle size={16} className="text-green-600" />
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Versão</span>
              <span className="text-sm font-bold text-gray-900">{status?.version}</span>
            </div>
            <div className="hidden sm:block w-px h-5 bg-gray-200" />
            <div className="flex items-center gap-2 text-gray-700">
              <Info size={16} className="text-blue-500" />
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Último deploy</span>
              <span className="text-sm font-bold text-gray-900">{formatDate(status?.lastDeploy || '')}</span>
            </div>
            <div className="hidden sm:block w-px h-5 bg-gray-200" />
            <div className="flex items-center gap-2 text-gray-700">
              <Settings size={16} className="text-purple-500" />
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Módulos ativos</span>
              <span className="text-sm font-bold text-gray-900">{status?.activeModules ?? 0}</span>
            </div>
          </div>
        )}
      </div>

      {/* Settings Category Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {SETTING_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.href}
              className="bg-white rounded-2xl border border-gray-100 p-6 flex flex-col gap-4 hover:border-green-200 hover:shadow-sm transition-all group"
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${card.iconBg}`}>
                <Icon size={22} className={card.iconColor} />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-gray-900 group-hover:text-green-800 transition-colors">
                  {card.title}
                </h3>
                <p className="text-sm text-gray-500 mt-1 leading-relaxed">{card.description}</p>
              </div>
              <Link
                href={card.href}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-700 hover:text-green-900 transition-colors mt-auto"
              >
                Configurar
                <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          );
        })}
      </div>

    </div>
  );
}
