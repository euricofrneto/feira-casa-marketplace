'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { loginUrlForPath } from '@/lib/loginRoute';
import styles from './PortalSidebar.module.css';
import {
  LayoutDashboard,
  ShoppingBasket,
  ClipboardList,
  RefreshCcw,
  CreditCard,
  User,
  LogOut,
  BarChart3,
  Store,
  Package,
  Utensils,
  Heart,
  ShoppingBag,
  Megaphone,
  X,
  ChefHat,
  Info,
  Map,
  Truck,
  Network,
  HelpCircle,
} from 'lucide-react';

interface NavLink {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  moduleKey?: string; // matches key in module_visibility settings
  description?: string; // Tooltip explanation
  sublinks?: { href: string; label: string; moduleKey?: string; description?: string }[];
}

interface PortalSidebarProps {
  role: 'feirante' | 'chef' | 'admin' | 'logistica' | 'usuario';
  isOpen?: boolean;
  onClose?: () => void;
}

const ROLE_LABEL: Record<string, string> = {
  feirante: 'Feirante',
  chef: 'Chef',
  admin: 'Admin',
  logistica: 'Logística',
  usuario: 'Comprador',
};

const ALL_LINKS: Record<string, NavLink[]> = {
  feirante: [
    { href: '/portal/feirante',             label: 'Dashboard',           icon: LayoutDashboard, moduleKey: 'feirante_dashboard',  description: 'Visão geral das suas métricas e vendas diárias' },
    { href: '/portal/feirante/pos',          label: 'Pontos de Venda',     icon: Store,           moduleKey: 'feirante_pos',        description: 'Ponto de Venda (PDV) para registrar vendas presenciais' },
    { href: '/portal/feirante/products',     label: 'Meus Produtos',       icon: Package,         moduleKey: 'feirante_produtos',   description: 'Cadastre, edite e pause os produtos da sua banca' },
    { href: '/portal/feirante/pedidos',      label: 'Meus Pedidos',        icon: ClipboardList,   moduleKey: 'feirante_pedidos',    description: 'Acompanhe e gerencie os pedidos recebidos' },
    { href: '/portal/feirante/relatorio',    label: 'Financeiro e Saques',  icon: BarChart3,       moduleKey: 'feirante_relatorio',  description: 'Saldo, ganhos, histórico e solicitação de saques' },
    { href: '/portal/feirante/returns',      label: 'Devoluções',          icon: RefreshCcw,      moduleKey: 'feirante_devolucoes', description: 'Gerencie pedidos que foram retornados' },
    {
      href: '/portal/feirante/divulgar',
      label: 'Divulgar Loja',
      icon: Megaphone,
      moduleKey: 'feirante_divulgar',
      description: 'Impulsione suas vendas com pacotes de anúncios',
      sublinks: [
        { href: '/portal/feirante/divulgar/produtos', label: 'Divulgação de Produto', description: 'Destaque produtos específicos da sua loja' },
        { href: '/portal/feirante/divulgar/meus',     label: 'Meus Anúncios',         description: 'Gerencie suas campanhas ativas' },
        { href: '/portal/feirante/divulgar/criar',    label: 'Criar Anúncio',         description: 'Crie uma nova campanha de destaque' },
        { href: '/portal/feirante/divulgar/pacotes',  label: 'Pacotes e Preços',      description: 'Veja os planos para impulsionar a loja' },
      ],
    },
    { href: '/portal/feirante/subscription', label: 'Assinatura',          icon: CreditCard,      moduleKey: 'feirante_assinatura', description: 'Gerencie seu plano mensal de feirante' },
    { href: '/portal/feirante/perfil',       label: 'Meu Perfil',          icon: User,            moduleKey: 'feirante_perfil',     description: 'Altere seus dados pessoais e informações da loja' },
    { href: '/portal/feirante/ajuda',        label: 'Central de Ajuda',    icon: HelpCircle,      moduleKey: 'feirante_ajuda',      description: 'Dúvidas frequentes e contato com suporte' },
  ],
  usuario: [
    { href: '/account',               label: 'Início',              icon: LayoutDashboard, moduleKey: 'usuario_inicio',      description: 'Volte para a visão principal da sua conta' },
    { href: '/account/orders',        label: 'Meus Pedidos',        icon: ShoppingBag,     moduleKey: 'usuario_pedidos',     description: 'Acompanhe o status das suas compras' },
    { href: '/account/favorites',      label: 'Lista de Desejos',    icon: Heart,           moduleKey: 'usuario_favoritos',   description: 'Produtos e lojas que você salvou para depois' },
    { href: '/account/profile',         label: 'Meu Perfil',          icon: User,            moduleKey: 'usuario_perfil',      description: 'Edite seus dados e endereços de entrega' },
    { href: '/cadastro/feirante?view=login',  label: 'Seja um Feirante',    icon: Store,           moduleKey: 'usuario_virar_feirante',   description: 'Venda seus produtos' },
    { href: '/account/parceiro',   label: 'Seja nosso Parceiro', icon: Package,         moduleKey: 'usuario_parceiro_crm',     description: 'Seja um Fornecedor ou Franqueado' },
  ],
  chef: [
    {
      href: '#chef',
      label: 'Portal Chef / Restaurante',
      icon: ChefHat,
      description: 'Ferramentas de gestão para sua cozinha profissional',
      sublinks: [
        { href: '/portal/chef', label: 'Dashboard', moduleKey: 'chef_dashboard', description: 'Resumo das suas métricas como Chef' },
        { href: '/portal/chef/receitas', label: 'Receitas', moduleKey: 'chef_receitas', description: 'Gerencie e publique suas receitas' },
        { href: '/portal/chef/servicos', label: 'Minha Loja', moduleKey: 'chef_loja', description: 'Venda serviços gastronômicos e aulas' },
        { href: '/portal/chef/pedidos-b2b', label: 'Pedidos B2B', moduleKey: 'chef_pedidos', description: 'Controle de vendas por atacado' },
        { href: '/portal/chef/insumos', label: 'Insumos', moduleKey: 'chef_insumos', description: 'Gerencie seus ingredientes' },
        { href: '/portal/chef/restaurante/dashboard', label: 'Dashboard B2B', moduleKey: 'restaurante_dashboard', description: 'Resumo do seu Restaurante' },
        { href: '/portal/chef/restaurante/cardapio', label: 'Cardápio / Pratos', moduleKey: 'restaurante_cardapio', description: 'Cadastre os pratos do seu menu' },
        { href: '/portal/chef/restaurante/compras', label: 'Compras e Estoque', moduleKey: 'restaurante_compras', description: 'Controle seu estoque e compre de fornecedores' },
      ],
    },
    {
      href: '/portal/chef/divulgar',
      label: 'Divulgação',
      icon: Megaphone,
      moduleKey: 'chef_divulgar',
      description: 'Promova seu restaurante e seus pratos',
      sublinks: [
        { href: '/portal/chef/divulgar', label: 'Visão Geral', description: 'Métricas das suas campanhas' },
        { href: '/portal/chef/divulgar/destaques', label: 'Produtos em Destaque', moduleKey: 'chef_destaques', description: 'Dê visibilidade a pratos específicos' },
        { href: '/portal/chef/divulgar/promocoes', label: 'Promoção da Semana', moduleKey: 'chef_promocoes', description: 'Crie ofertas por tempo limitado' },
      ],
    },
  ],
  admin: [
    { href: '/portal/admin',                   label: 'Visão Geral',         icon: LayoutDashboard, description: 'Resumo central do painel administrativo' },
    { href: '/portal/admin/pedidos',           label: 'Pedidos',             icon: ClipboardList,   description: 'Acompanhe todos os pedidos da plataforma' },
    { href: '/portal/admin/users',             label: 'Usuários',            icon: User,            description: 'Gerencie todos os usuários e perfis' },
    { href: '/portal/admin/categorias',        label: 'Categorias',          icon: Package,         description: 'Gerencie as categorias de produtos' },
    { href: '/portal/admin/logistica',         label: 'Logística',           icon: RefreshCcw,      description: 'Monitore rotas e entregadores' },
    {
      href: '/portal/admin/financeiro',
      label: 'Financeiro & ERP',
      icon: CreditCard,
      description: 'Gestão de repasses, taxas e faturamento',
      sublinks: [
        { href: '/admin/financeiro/planos', label: 'Planos & Assinaturas', description: 'Configure os planos cobrados na plataforma' },
      ],
    },
    { href: '/admin/marketing/banners',         label: 'Marketing & Banners', icon: Megaphone,       description: 'Gerencie os banners da Home e anúncios' },
  ],
  logistica: [
    { href: '/portal/logistica',                 label: 'Visão Geral',         icon: LayoutDashboard, description: 'Resumo das operações de logística' },
    {
      href: '#rotas',
      label: 'Gerenciamento de Rota',
      icon: Map,
      description: 'Gestão e otimização de rotas',
      sublinks: [
        { href: '/portal/logistica/rotas',       label: 'Rotas de Entrega',    description: 'Acompanhe as rotas ativas', moduleKey: 'logistico_rotas' },
        { href: '/portal/logistica/rotas/nova',  label: 'Nova Rota',           description: 'Planeje uma nova rota' },
      ],
    },
    {
      href: '#entregas',
      label: 'Entregas',
      icon: Package,
      description: 'Gestão de pacotes e pedidos',
      sublinks: [
        { href: '/portal/logistica/pedidos',     label: 'Pedidos Pendentes',   description: 'Pedidos aguardando coleta/entrega', moduleKey: 'logistico_painel' },
        { href: '/portal/logistica/entregues',   label: 'Histórico',           description: 'Pedidos finalizados' },
      ],
    },
    {
      href: '#frota',
      label: 'Frota e Equipe',
      icon: Truck,
      description: 'Cadastro de veículos e condutores',
      sublinks: [
        { href: '/portal/logistica/entregadores',label: 'Condutores',          description: 'Gerencie a equipe de entregadores' },
        { href: '/portal/logistica/veiculos',    label: 'Veículos',            description: 'Gerencie carros, motos e caminhões' },
      ],
    },
    {
      href: '#faturamento',
      label: 'Faturamento',
      icon: CreditCard,
      description: 'Relatórios financeiros e repasses',
      sublinks: [
        { href: '/portal/logistica/faturamento/repasses', label: 'Repasses',   description: 'Repasses a motoristas' },
        { href: '/portal/logistica/faturamento/relatorios',label: 'Relatórios', description: 'Fechamentos mensais' },
      ],
    },
    {
      href: '#api',
      label: 'Integração & API',
      icon: Network,
      description: 'Integre o painel com seu sistema próprio',
      sublinks: [
        { href: '/portal/logistica/api',        label: 'Configurações', description: 'Webhooks e chaves de API' },
        { href: '/portal/logistica/api/docs',   label: 'Documentação',  description: 'Guia de integração e eventos' },
      ],
    },
  ],
};

const PortalSidebar = ({ role, isOpen, onClose }: PortalSidebarProps) => {
  const pathname = usePathname();
  const [userName, setUserName] = useState('');
  const [isImpersonating, setIsImpersonating] = useState(false);
  // hidden_globally keys fetched from admin settings
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    setUserName(localStorage.getItem('user_name') || '');
    setIsImpersonating(localStorage.getItem('is_impersonating') === 'true');

    // Fetch module visibility from admin settings
    fetch('/api/module-visibility')
      .then(r => r.json())
      .then(json => {
        if (json.success && json.visibility) {
          setHiddenKeys(new Set(Object.keys(json.visibility)));
        }
      })
      .catch(() => {/* mantém tudo visível */});
  }, []);

  const initials = userName
    ? userName.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
    : '?';

  const handleLogout = async () => {
    localStorage.clear();
    document.cookie = 'feira_role=; path=/; max-age=0';
    sessionStorage.setItem('has_logged_out', 'true');
    await supabase.auth.signOut();

    // Pelo papel do menu (role) e, se for o do comprador, pela área atual.
    const byRole: Record<string, string> = {
      admin: '/admin/login', feirante: '/cadastro/feirante?view=login', chef: '/login/chef', logistica: '/login/delivery',
    };
    window.location.href = byRole[role] ?? loginUrlForPath(window.location.pathname);
  };

  const exitImpersonation = () => {
    localStorage.setItem('user_id',   localStorage.getItem('admin_real_id')   || '');
    localStorage.setItem('user_name', localStorage.getItem('admin_real_name') || '');
    localStorage.setItem('user_role', localStorage.getItem('admin_real_role') || 'admin');
    localStorage.removeItem('is_impersonating');
    localStorage.removeItem('admin_real_id');
    localStorage.removeItem('admin_real_name');
    localStorage.removeItem('admin_real_role');
    document.cookie = `feira_role=admin; path=/; max-age=86400`;
    window.location.href = '/admin/usuarios';
  };

  // Filter links: hide those whose moduleKey is in the hiddenKeys set
  // Also filter their sublinks
  const currentLinks = (ALL_LINKS[role] || [])
    .filter(link => !link.moduleKey || !hiddenKeys.has(link.moduleKey))
    .map(link => {
      if (link.sublinks) {
        return {
          ...link,
          sublinks: link.sublinks.filter(sub => !sub.moduleKey || !hiddenKeys.has(sub.moduleKey))
        };
      }
      return link;
    })
    .filter(link => {
      // Se for apenas um agrupador (href começa com #) e ficar sem sublinks após o filtro, ocultamos ele também
      if (link.href.startsWith('#') && (!link.sublinks || link.sublinks.length === 0)) {
        return false;
      }
      return true;
    });

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isOpen && onClose && (
        <div
          className="fixed inset-0 bg-black/40 z-[99] md:hidden"
          onClick={onClose}
        />
      )}
      <aside className={`${styles.sidebar} ${isOpen ? styles.sidebarOpen : ''}`}>
        {/* Mobile close button */}
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 md:hidden p-2 rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200 transition-colors"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        )}
        <Link href="/" className={styles.logo}>
          <img src="/api/assets/logo" alt="feira.casa" style={{ height: '32px', width: 'auto' }} />
        </Link>

        {isImpersonating && (
          <div className="mx-4 mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-center shadow-sm">
            <p className="text-xs font-black text-red-600 uppercase tracking-widest mb-1">Modo Implantação</p>
            <p className="text-[10px] text-red-500 font-medium mb-3">Você está operando como<br /><strong>{userName}</strong></p>
            <button
              onClick={exitImpersonation}
              className="w-full py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition-colors"
            >
              Sair da Implantação
            </button>
          </div>
        )}

        <nav className={styles.nav}>
          {currentLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href || link.sublinks?.some(sub => pathname === sub.href);

            return (
              <div key={link.href} className="flex flex-col mb-1">
                <Link
                  href={link.href}
                  className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''} group relative flex items-center justify-between w-full pr-3`}
                >
                  <div className="flex items-center gap-3">
                    <Icon size={20} className="shrink-0" />
                    <span className="truncate">{link.label}</span>
                  </div>
                  {link.description && (
                    <div className="relative flex items-center shrink-0">
                      <Info size={16} className="text-gray-400 group-hover:text-green-600 transition-colors" />
                      {/* Tooltip */}
                      <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 w-48 bg-gray-900 text-white text-xs font-medium rounded-lg py-2 px-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 shadow-xl border border-gray-700 pointer-events-none">
                        <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-[5px] border-transparent border-r-gray-900"></div>
                        {link.description}
                      </div>
                    </div>
                  )}
                </Link>

                {link.sublinks && (
                  <div className="flex flex-col gap-1 mt-1 pl-10 pr-2">
                    {link.sublinks.map((sub) => (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        className={`group relative flex items-center justify-between text-sm py-2 px-3 rounded-xl transition-colors font-medium ${
                          pathname === sub.href
                            ? 'bg-[#e8f0e9] text-[#0e6b17]'
                            : 'text-[#707a6f] hover:text-[#0e6b17] hover:bg-[#f6f8f5]'
                        }`}
                      >
                        <span className="truncate">{sub.label}</span>
                        {sub.description && (
                          <div className="relative flex items-center shrink-0 ml-2">
                            <Info size={14} className="text-gray-400 group-hover:text-green-600 transition-colors" />
                            {/* Tooltip */}
                            <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 w-48 bg-gray-900 text-white text-[11px] font-medium rounded-lg py-2 px-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 shadow-xl border border-gray-700 pointer-events-none">
                              <div className="absolute top-1/2 -left-1 -translate-y-1/2 border-[5px] border-transparent border-r-gray-900"></div>
                              {sub.description}
                            </div>
                          </div>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className={styles.footer}>
          <div className={styles.profile}>
            <div className={styles.avatar}>{initials}</div>
            <div className={styles.profileInfo}>
              <h4>{userName || 'Usuário'}</h4>
              <p>{ROLE_LABEL[role] || role}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className={styles.navLink}
            style={{ marginTop: '16px', color: '#ba1a1a', background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer' }}
          >
            <LogOut size={20} />
            Sair
          </button>
        </div>
      </aside>
    </>
  );
};

export default PortalSidebar;
