'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase, getTableName } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n/client';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  LayoutDashboard,
  Users,
  Store,
  Handshake,
  Truck,
  Megaphone,
  CreditCard,
  Settings,
  Search,
  Bell,
  HelpCircle,
  LayoutGrid,
  BarChart3,
  LogOut,
  LogIn,
  FileText,
  DollarSign,
  MapPin,
  ChevronDown,
  ChevronRight,
  User as UserIcon,
  Plus,
  ShoppingBag,
  History,
  UserCheck,
  Activity,
  Navigation,
  ShieldCheck,
  Tags,
  Layers,
  PieChart,
  LineChart,
  Boxes,
  Image,
  Gift,
  Mail,
  Receipt,
  BookOpen,
  TrendingUp,
  Target,
  ChefHat,
  Lightbulb,
  Zap,
  Globe,
  MessageSquare,
  Menu,
  Package,
  Inbox,
  Stethoscope,
  Kanban,
  ClipboardList,
} from 'lucide-react';
import { checkProjectAccessAction } from '@/actions/project_management';
import { fetchAdminNotificationsAction, type AdminNotification } from '@/actions/admin_misc';
import AdminAgentChat from '@/components/admin/AdminAgentChat';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { dictionary } = useI18n();
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [openNestedSubmenu, setOpenNestedSubmenu] = useState<string | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [showFullNotifications, setShowFullNotifications] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [canSeeProjectManagement, setCanSeeProjectManagement] = useState(false);
  // Avatar/nome exibidos no rodapé da sidebar e no dropdown do topo — antes
  // eram um placeholder fixo (pravatar.cc) que nunca refletia a foto/nome
  // real salvos em /admin/perfil, mesmo depois de trocar a foto.
  const [adminAvatarUrl, setAdminAvatarUrl] = useState<string>('https://i.pravatar.cc/150?u=admin');
  const [adminName, setAdminName] = useState<string>('Admin Central');
  const [adminEmail, setAdminEmail] = useState<string>('admin@feira.casa');

  React.useEffect(() => {
    checkProjectAccessAction().then((res) => setCanSeeProjectManagement(res.allowed)).catch(() => {});
  }, []);

  const loadAdminProfile = React.useCallback(async () => {
    try {
      // requireAdmin() no route é baseado em cookie de sessão (Supabase
      // Auth) — os headers x-user-id/x-user-email que /admin/perfil manda
      // não são lidos pela rota, então não precisam ser replicados aqui.
      const res = await fetch('/api/admin-profile');
      const json = await res.json();
      if (json.success) {
        if (json.data.admin_avatar_url) setAdminAvatarUrl(json.data.admin_avatar_url);
        if (json.data.admin_nome) setAdminName(json.data.admin_nome);
        if (json.data.admin_email) setAdminEmail(json.data.admin_email);
      }
    } catch {}
  }, []);

  React.useEffect(() => {
    loadAdminProfile();
    // /admin/perfil dispara esse evento ao salvar — o layout continua
    // montado entre navegações (App Router não remonta o layout), então sem
    // isso o avatar/nome só atualizariam num F5.
    window.addEventListener('admin-profile-updated', loadAdminProfile);
    return () => window.removeEventListener('admin-profile-updated', loadAdminProfile);
  }, [loadAdminProfile]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    setIsSidebarOpen(mq.matches);
    const handleChange = (e: MediaQueryListEvent) => setIsSidebarOpen(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const closeSidebarOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const handleLogout = async () => {
    localStorage.clear();
    document.cookie = 'feira_role=; path=/; max-age=0';
    sessionStorage.setItem('has_logged_out', 'true');
    await supabase.auth.signOut();
    window.location.href = '/admin/login';
  };

  // Antes era um array fixo no código (sempre as mesmas 4 notificações
  // fake, nunca atualizava). Agora é calculado ao vivo a partir de dado
  // real (feirantes pendentes, estoque baixo, integrações de frete sem
  // parceiro ativo) — ver fetchAdminNotificationsAction em admin_misc.ts.
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<AdminNotification | null>(null);

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    try {
      const res = await fetchAdminNotificationsAction();
      if (res.success) setNotifications(res.data);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  interface MenuLink {
    title: string;
    icon: React.ElementType;
    href?: string;
    submenu?: MenuLink[];
  }

  const menuItems: MenuLink[] = [
    {
      title: dictionary.admin.overview,
      icon: LayoutDashboard,
      href: '/admin/overview',
      submenu: [
        { title: 'Overview Global', href: '/admin/overview', icon: LayoutGrid },
        { title: 'Painel de Pedidos', href: '/admin/pedidos', icon: ClipboardList },
        { title: 'Automações WhatsApp', href: '/admin/marketing/whatsapp/automacoes', icon: Zap },
        { title: 'Relatórios Financeiros', href: '/admin/relatorios/contador', icon: PieChart },
      ]
    },
    { 
      title: dictionary.admin.users, 
      icon: Users, 
      href: '/admin/usuarios',
      submenu: [
        { title: 'Diretório de Usuários', href: '/admin/usuarios', icon: Users },
        { title: 'Gestão de Permissões', href: '/admin/usuarios/permissoes', icon: ShieldCheck },
        { title: 'Perfis de Acesso', href: '/admin/usuarios/perfis', icon: UserCheck },
        { title: 'Modo Implantação', href: '/admin/usuarios/implementacao', icon: LogIn },
        { title: 'Logs de Auditoria', href: '/admin/usuarios/logs', icon: History },
      ]
    },
    { 
      title: dictionary.admin.vendors, 
      icon: Store, 
      href: '/admin/gestao/feirantes',
      submenu: [
        { title: 'Diretório de Feirantes', href: '/admin/gestao/feirantes', icon: Store },
        { title: 'Catálogo Master', href: '/admin/gestao/produtos', icon: FileText },
        { title: 'Categorias & Tags', href: '/admin/gestao/produtos/categorias', icon: Tags },
        { title: 'Gestão de Assinaturas', href: '/admin/gestao/feirantes/assinaturas', icon: UserCheck },
        { title: 'Gestão de Devoluções', href: '/admin/gestao/feirantes/devolucoes', icon: History },
        { title: 'Modo de Implementação', href: '/admin/gestao/feirantes/implementacao', icon: LogIn },
        { title: 'Configurações', href: '/admin/gestao/feirantes/configuracoes', icon: Settings },
      ]
    },
    {
      title: dictionary.admin.franchisees,
      icon: MapPin,
      href: '/admin/franqueados',
      submenu: [
        { title: 'Diretório de Franqueados', href: '/admin/franqueados', icon: Users },
        { title: 'Aprovação de Franquias', href: '/admin/franqueados/aprovacao', icon: UserCheck },
        { title: 'Métricas Regionais', href: '/admin/franqueados/metricas', icon: BarChart3 },
        { title: 'Perfil de Acesso', href: '/admin/perfis/franqueado-delivery', icon: ShieldCheck },
      ]
    },
    {
      title: 'B2B & Atacado',
      icon: Handshake,
      href: '/admin/b2b',
      submenu: [
        { title: 'Visão Geral B2B', href: '/admin/b2b', icon: Handshake },
        { title: 'Aprovação de Crédito', href: '/admin/b2b/credito', icon: DollarSign },
      ]
    },
    {
      title: dictionary.admin.logistics,
      icon: Truck,
      href: '/admin/logistica',
      submenu: [
        { title: 'Monitoramento Global', href: '/admin/logistica', icon: Activity },
        { title: 'Fornecedores Logísticos', href: '/admin/logistica/fornecedores', icon: Truck },
        { title: 'Performance & Métricas', href: '/admin/logistica/metricas', icon: BarChart3 },
        { title: 'Hub de Integrações', href: '/admin/logistica/integracoes', icon: Zap },
        { title: 'Gestão de Rotas', href: '/admin/logistica/rotas', icon: Navigation },
        { title: 'Tags e Categorias', href: '/admin/logistica/tags', icon: Tags },
        { title: 'Acompanhamento de Pedidos', href: '/admin/logistica/pedidos', icon: Package },
      ]
    },
    {
      title: dictionary.admin.marketing,
      icon: Megaphone,
      href: '/admin/marketing',
      submenu: [
        { title: 'Visão Geral', href: '/admin/marketing', icon: Megaphone },
        { title: 'Banners & Mídia', href: '/admin/marketing/banners', icon: Image },
        { title: 'Promoções', href: '/admin/marketing/promocoes', icon: Gift },
      ]
    },
    {
      title: 'Comunicação',
      icon: Mail,
      href: '/admin/marketing/comunicacao',
      submenu: [
        { title: 'Visão Geral', href: '/admin/marketing/comunicacao', icon: Mail },
        {
          title: 'WhatsApp',
          icon: MessageSquare,
          submenu: [
            { title: 'Automações de Marketing', href: '/admin/marketing/whatsapp/automacoes', icon: Zap },
            { title: 'Grupos', href: '/admin/marketing/whatsapp/grupos', icon: Users },
            { title: 'Configuração', href: '/admin/marketing/whatsapp/configuracao', icon: Settings },
            { title: 'Insights', href: '/admin/marketing/whatsapp/insights', icon: BarChart3 },
          ],
        },
      ]
    },
    {
      title: 'Caixa de Entrada',
      icon: Inbox,
      href: '/admin/caixa-de-entrada',
    },
    ...(canSeeProjectManagement ? [{
      title: 'Gestão de Projeto',
      icon: Kanban,
      href: '/admin/gestao-projeto',
    }] : []),
    {
      title: 'BIM — Business Intelligence',
      icon: LineChart,
      href: '/admin/bim',
      submenu: [
        { title: 'Visão Geral', href: '/admin/bim', icon: LineChart },
        { title: 'Público', href: '/admin/bim/publico', icon: Users },
        { title: 'Indicadores', href: '/admin/bim/indicadores', icon: TrendingUp },
        { title: 'Central de Automações', href: '/admin/bim/automacoes', icon: Zap },
        { title: 'Relatórios', href: '/admin/bim/relatorios', icon: FileText },
        { title: 'Configurações de Tracking', href: '/admin/bim/configuracoes', icon: Settings },
      ]
    },
    {
      title: dictionary.admin.finance,
      icon: DollarSign,
      href: '/admin/financeiro',
      submenu: [
        { title: 'Dashboard Financeiro', href: '/admin/financeiro', icon: BarChart3 },
        { title: 'Contas a Pagar/Receber', href: '/admin/financeiro/contas', icon: Receipt },
        { title: 'Repasses a Feirantes', href: '/admin/financeiro/repasses', icon: DollarSign },
        { title: 'Centro de Custos', href: '/admin/financeiro/gastos', icon: PieChart },
        { title: 'Contabilidade', href: '/admin/financeiro/contabil', icon: BookOpen },
        { title: 'DRE & Balanço', href: '/admin/financeiro/dre', icon: TrendingUp },
        { title: 'Gateways de Pagamento', href: '/admin/financeiro/gateways', icon: Zap },
        { title: 'Planos & Assinaturas', href: '/admin/financeiro/planos', icon: CreditCard },
        { title: 'Notas Fiscais', href: '/admin/notas-fiscais', icon: FileText },
      ]
    },
    {
      title: 'Chef Gourmet',
      icon: ChefHat,
      href: '/admin/chef-gourmet',
      submenu: [
        { title: 'Painel do Chef', href: '/admin/chef-gourmet', icon: ChefHat },
        { title: 'Gestão de Menus', href: '/admin/chef-gourmet/menus', icon: BookOpen },
        { title: 'Pedidos', href: '/admin/chef-gourmet/pedidos', icon: Package },
      ]
    },
    {
      title: dictionary.admin.crm,
      icon: Target,
      href: '/admin/crm',
      submenu: [
        { title: 'Pipeline de Leads', href: '/admin/crm', icon: Target },
        { title: 'Prospecção Feirantes', href: '/admin/crm/feirantes', icon: Store },
        { title: 'Prospecção Restaurantes', href: '/admin/crm/restaurantes', icon: ChefHat },
        { title: 'Franqueados Full', href: '/admin/crm/franqueados', icon: MapPin },
        { title: 'Delivery Partners', href: '/admin/crm/delivery', icon: Truck },
        { title: 'Insiders & Insights', href: '/admin/crm/insiders', icon: Lightbulb },
      ]
    },
    {
      title: dictionary.admin.system_settings,
      icon: Settings,
      href: '/admin/configuracoes',
      submenu: [
        { title: 'Master Admin', href: '/admin/configuracoes', icon: Settings },
        { title: 'Financeiro & Repasses', href: '/admin/configuracoes/financeiro', icon: DollarSign },
        { title: 'Configurações do Site', href: '/admin/configuracoes/site', icon: Globe },
        { title: 'SEO & Busca de IA', href: '/admin/configuracoes/seo', icon: Search },
        { title: 'Módulos & Visibilidade', href: '/admin/configuracoes/modulos', icon: Layers },
        { title: 'Documentação', href: '/admin/configuracoes/documentacao', icon: BookOpen },
        { title: 'Auditoria do Sistema', href: '/admin/configuracoes/auditoria', icon: Stethoscope },
      ]
    },
  ];

  const toggleSubmenu = (title: string) => {
    setOpenSubmenu(openSubmenu === title ? null : title);
  };

  const toggleNestedSubmenu = (title: string) => {
    setOpenNestedSubmenu(openNestedSubmenu === title ? null : title);
  };

  const containsActivePath = (items: MenuLink[] | undefined): boolean =>
    !!items?.some(sub => pathname === sub.href || containsActivePath(sub.submenu));

  React.useEffect(() => {
    menuItems.forEach(item => {
      if (containsActivePath(item.submenu)) {
        setOpenSubmenu(item.title);
      }
      item.submenu?.forEach(sub => {
        if (sub.submenu && containsActivePath(sub.submenu)) {
          setOpenNestedSubmenu(sub.title);
        }
      });
    });
  }, [pathname]);

  // Rede de segurança: se o usuário logado ainda tem uma senha temporária
  // pendente (must_change_password), força a troca antes de liberar qualquer
  // outra tela do admin — cobre o caso de ele acessar /admin direto por um
  // link salvo, sem passar pelo redirecionamento feito no login.
  React.useEffect(() => {
    if (pathname === '/admin/login' || pathname === '/admin/trocar-senha') return;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      let query = supabase.from(getTableName('admins')).select('must_change_password');
      if (session.user.email) {
        query = query.or(`id.eq.${session.user.id},email.eq.${session.user.email}`);
      } else {
        query = query.eq('id', session.user.id);
      }
      const { data: adminRecords } = await query.limit(1);
      const adminRecord = adminRecords?.[0];
      if (adminRecord?.must_change_password) router.replace('/admin/trocar-senha');
    })();
  }, [pathname, router]);

  if (pathname === '/admin/login' || pathname === '/admin/trocar-senha') {
    return <>{children}</>;
  }

  return (
    <div className="flex h-screen bg-[#f8f9f8] dark:bg-black font-sans selection:bg-green-100 selection:text-green-900 isolate">
      
      {/* Mobile Sidebar Backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden animate-in fade-in"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 flex flex-col z-50 transition-all duration-300 fixed md:relative inset-y-0 left-0 h-full ${isSidebarOpen ? 'translate-x-0 w-[280px] md:w-72' : '-translate-x-full md:translate-x-0 md:w-20'}`}>
        {/* Branding */}
        <div className="p-6 border-b border-gray-50 dark:border-gray-800 flex flex-col items-center justify-center">
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
          {isSidebarOpen && <p className="text-[10px] font-bold text-gray-400 mt-2 uppercase tracking-widest text-center w-full">Painel Administrativo</p>}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 space-y-1 overflow-y-auto custom-scrollbar pb-8">
          {menuItems.map((item) => {
            const hasSubmenu = item.submenu && item.submenu.length > 0;
            const isSubmenuOpen = openSubmenu === item.title;
            const isActive = pathname === item.href || containsActivePath(item.submenu);

            if (hasSubmenu) {
              return (
                <div key={item.title} className="space-y-1">
                  <button 
                    onClick={() => {
                      if (!isSidebarOpen) setIsSidebarOpen(true);
                      toggleSubmenu(item.title);
                      if (item.href && pathname !== item.href) {
                        router.push(item.href);
                      }
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all group ${
                      isActive 
                        ? 'bg-green-700 text-white shadow-lg shadow-green-900/20' 
                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                    } ${!isSidebarOpen ? 'justify-center px-0' : ''}`}
                    title={!isSidebarOpen ? item.title : undefined}
                  >
                    <item.icon size={20} className={`shrink-0 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-gray-600'}`} />
                    {isSidebarOpen && <span className={`flex-1 text-left text-sm ${isActive ? 'font-black' : 'font-bold'}`}>{item.title}</span>}
                    {isSidebarOpen && <ChevronDown size={14} className={`shrink-0 ml-auto transition-transform ${isSubmenuOpen ? 'rotate-180' : ''}`} />}
                  </button>
                  
                  {isSidebarOpen && isSubmenuOpen && (
                    <div className="pl-6 space-y-1 animate-in slide-in-from-top-2 duration-200">
                      {item.submenu?.map((sub) => {
                        const hasNested = sub.submenu && sub.submenu.length > 0;
                        const isNestedOpen = openNestedSubmenu === sub.title;
                        const isSubActive = pathname === sub.href || containsActivePath(sub.submenu);

                        if (hasNested) {
                          return (
                            <div key={sub.title} className="space-y-1">
                              <button
                                onClick={() => toggleNestedSubmenu(sub.title)}
                                className={`w-full flex items-center gap-3 px-4 py-2 text-sm font-bold transition-all rounded-xl ${
                                  isSubActive
                                    ? 'bg-green-50 text-green-700 shadow-sm shadow-green-900/5'
                                    : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'
                                }`}
                              >
                                {sub.icon && <sub.icon size={16} className={`shrink-0 ${isSubActive ? 'text-green-700' : 'text-gray-400'}`} />}
                                <span className="flex-1 text-left">{sub.title}</span>
                                <ChevronDown size={12} className={`shrink-0 transition-transform ${isNestedOpen ? 'rotate-180' : ''}`} />
                              </button>
                              {isNestedOpen && (
                                <div className="pl-5 space-y-1 animate-in slide-in-from-top-2 duration-200">
                                  {sub.submenu?.map((leaf) => {
                                    const isLeafActive = pathname === leaf.href;
                                    return (
                                      <Link
                                        key={leaf.title}
                                        href={leaf.href ?? '#'}
                                        onClick={closeSidebarOnMobile}
                                        className={`flex items-center gap-3 px-4 py-2 text-sm font-bold transition-all rounded-xl ${
                                          isLeafActive
                                            ? 'bg-green-50 text-green-700 shadow-sm shadow-green-900/5'
                                            : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'
                                        }`}
                                      >
                                        {leaf.icon && <leaf.icon size={15} className={`shrink-0 ${isLeafActive ? 'text-green-700' : 'text-gray-400'}`} />}
                                        <span className="flex-1 text-left">{leaf.title}</span>
                                      </Link>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        }

                        return (
                          <Link
                            key={sub.title}
                            href={sub.href ?? '#'}
                            onClick={closeSidebarOnMobile}
                            className={`flex items-center gap-3 px-4 py-2 text-sm font-bold transition-all rounded-xl ${
                              isSubActive
                                ? 'bg-green-50 text-green-700 shadow-sm shadow-green-900/5'
                                : 'text-gray-400 hover:text-gray-900 hover:bg-gray-50'
                            }`}
                          >
                            {sub.icon && <sub.icon size={16} className={`shrink-0 ${isSubActive ? 'text-green-700' : 'text-gray-400'}`} />}
                            <span className="flex-1 text-left">{sub.title}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.title}
                href={item.href ?? '#'}
                onClick={closeSidebarOnMobile}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all group ${
                  isActive
                    ? 'bg-green-700 text-white shadow-lg shadow-green-900/20'
                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                } ${!isSidebarOpen ? 'justify-center px-0' : ''}`}
                title={!isSidebarOpen ? item.title : undefined}
              >
                <item.icon size={20} className={`shrink-0 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-gray-600'}`} />
                {isSidebarOpen && <span className={`flex-1 text-left text-sm ${isActive ? 'font-black' : 'font-bold'}`}>{item.title}</span>}
                {isSidebarOpen && !isActive && <ChevronRight size={14} className="shrink-0 ml-auto opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-gray-50 dark:border-gray-800 flex flex-col gap-2">
          {/* User Info */}
          <div className={`flex items-center gap-3 px-2 py-2 mb-2 ${!isSidebarOpen ? 'justify-center px-0' : ''}`}>
            <div className="w-10 h-10 rounded-2xl bg-green-50 flex items-center justify-center text-green-700 border border-green-100 shrink-0 overflow-hidden" title={!isSidebarOpen ? adminName : undefined}>
              <img src={adminAvatarUrl} className="w-full h-full object-cover" />
            </div>
            {isSidebarOpen && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black text-gray-900 dark:text-white truncate">{adminName}</p>
                <p className="text-[10px] font-black text-green-700 uppercase tracking-widest truncate">{adminEmail}</p>
              </div>
            )}
          </div>
          
          <button onClick={handleLogout} className={`w-full flex items-center gap-3 px-4 py-3 text-gray-500 hover:bg-red-50 hover:text-red-600 rounded-2xl transition-all group ${!isSidebarOpen ? 'justify-center px-0' : ''}`} title={!isSidebarOpen ? dictionary.common.logout : undefined}>
            <LogOut size={20} className="group-hover:text-red-600 shrink-0" />
            {isSidebarOpen && <span className="text-sm font-bold">{dictionary.common.logout}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Topbar */}
        <header className="h-20 bg-white/80 dark:bg-black/80 backdrop-blur-md border-b border-gray-100 dark:border-gray-800 flex items-center justify-between px-4 md:px-8 z-40 shrink-0">
          <div className="flex-1 flex items-center gap-2 md:gap-4 mr-2 md:mr-0 min-w-0">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 shrink-0 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl transition-all text-gray-500 hover:text-gray-900"
              title={isSidebarOpen ? "Recolher menu" : "Expandir menu"}
            >
              <Menu size={24} />
            </button>
            <div className="relative w-full flex-1" style={{ maxWidth: '600px' }}>
              <Search size={20} className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-green-700 transition-colors" />
              <input 
                type="text" 
                placeholder="Buscar..." 
                className="w-full pl-10 md:pl-12 pr-4 py-2.5 md:py-3 bg-white border border-gray-100 rounded-[24px] outline-none font-bold text-sm shadow-sm focus:border-green-600/30 transition-all min-w-0"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-6 shrink-0">
            <div className="hidden md:block">
              <LanguageSwitcher />
            </div>

            <div className="flex items-center gap-0 md:gap-2 relative">
              <Link href="/" className="p-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl transition-all text-gray-500 hover:text-gray-900" title='Ir para Home do Site'>
                <LayoutGrid size={20} />
              </Link>
              
              {/* Notifications */}
              <div className="relative">
                <button
                  onClick={() => setActiveDropdown(activeDropdown === 'notifications' ? null : 'notifications')}
                  className="p-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl transition-all text-gray-500 hover:text-gray-900 relative"
                >
                  <Bell size={20} />
                  {notifications.length > 0 && (
                    <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></span>
                  )}
                </button>

                {activeDropdown === 'notifications' && (
                  <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    <div className="p-4 border-b border-gray-50 dark:border-gray-800 flex justify-between items-center">
                      <h4 className="font-black text-sm text-gray-900 dark:text-white">Notificações</h4>
                      <span className="text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-full uppercase">
                        {notifLoading ? '...' : `${notifications.length} ${notifications.length === 1 ? 'Pendência' : 'Pendências'}`}
                      </span>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto">
                      {!notifLoading && notifications.length === 0 && (
                        <div className="p-6 text-center">
                          <p className="text-xs font-bold text-gray-400">Tudo em dia — nenhuma pendência agora.</p>
                        </div>
                      )}
                      {notifications.map(n => (
                        <button
                          key={n.id}
                          onClick={() => { setSelectedNotification(n); setActiveDropdown(null); }}
                          className="w-full text-left block p-4 hover:bg-gray-50 dark:hover:bg-gray-800 border-b border-gray-50 dark:border-gray-800 cursor-pointer transition-colors"
                        >
                          <div className="flex gap-3">
                            <div className={`w-2 h-2 rounded-full mt-1.5 ${n.type === 'error' ? 'bg-red-500' : n.type === 'warning' ? 'bg-orange-500' : n.type === 'success' ? 'bg-green-500' : 'bg-blue-500'}`} />
                            <div>
                              <p className="text-sm font-bold text-gray-900 dark:text-white">{n.title}</p>
                              <p className="text-xs text-gray-400 mt-0.5 font-medium line-clamp-2">{n.message}</p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        setShowFullNotifications(true);
                        setActiveDropdown(null);
                      }}
                      className="w-full py-3 text-xs font-bold text-gray-400 hover:text-gray-900 hover:bg-gray-50 transition-all"
                    >
                      Ver todas as notificações
                    </button>
                  </div>
                )}
              </div>

              {/* Help */}
              <div className="relative">
                <button 
                  onClick={() => setActiveDropdown(activeDropdown === 'help' ? null : 'help')}
                  className="p-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl transition-all text-gray-500 hover:text-gray-900"
                >
                  <HelpCircle size={20} />
                </button>
                {activeDropdown === 'help' && (
                  <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    <div className="p-4 border-b border-gray-50 dark:border-gray-800">
                      <h4 className="font-black text-sm text-gray-900 dark:text-white">Central de Ajuda</h4>
                    </div>
                    <div className="p-2">
                      <a href="/admin/configuracoes/documentacao" className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all">
                        <FileText size={18} /> Documentação
                      </a>
                      <a href="https://wa.me/5561996119221?text=Olá,%20preciso%20de%20suporte%20no%20Feira.Casa" target="_blank" rel="noopener noreferrer" className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all">
                        <Users size={18} /> Suporte via WhatsApp
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
            
            <div className="h-8 w-[1px] bg-gray-100 dark:bg-gray-800 mx-2"></div>
            
            {/* User Profile Dropdown */}
            <div className="relative hidden md:block">
              <div 
                onClick={() => setActiveDropdown(activeDropdown === 'profile' ? null : 'profile')}
                className="flex items-center gap-4 pl-2 cursor-pointer group"
              >
                <div className="text-right">
                  <p className="text-sm font-black text-gray-900 dark:text-white leading-none mb-1">{adminName}</p>
                  <p className="text-[10px] font-black text-green-700 uppercase tracking-widest">Logado agora</p>
                </div>
                <div className="w-10 h-10 rounded-2xl bg-green-50 flex items-center justify-center text-green-700 font-black border border-green-100 group-hover:border-green-600 transition-all shadow-sm overflow-hidden">
                  <img src={adminAvatarUrl} className="w-full h-full object-cover" />
                </div>
              </div>

              {activeDropdown === 'profile' && (
                <div className="absolute right-0 mt-4 w-64 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-800 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                  <div className="p-5 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-800">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">Conta Administrador</p>
                    <p className="text-sm font-black text-gray-900 dark:text-white">{adminEmail}</p>
                  </div>
                  <div className="p-2">
                    <Link href="/admin/perfil" className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all">
                      <UserIcon size={18} /> Meu Perfil
                    </Link>
                    <Link href="/admin/configuracoes" className="flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all">
                      <Settings size={18} /> Configurações do Sistema
                    </Link>
                    <div className="h-[1px] bg-gray-50 dark:bg-gray-800 my-2 mx-4"></div>
                    <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-red-500 hover:bg-red-50 rounded-xl transition-all">
                      <LogOut size={18} /> Sair do Painel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        {/* min-w-0 + overflow-x-hidden: sem isso, qualquer página com um
            título/linha de botões fixos em pixels (comum em quase toda tela
            admin, ex: text-[48px]) empurra a largura do conteúdo pra além do
            viewport no celular — o texto fica cortado na borda em vez de
            quebrar linha. Isso contém o estouro em toda página de uma vez;
            não deixa cada título com o tamanho ideal pra mobile (isso ainda
            precisa de ajuste tela a tela), mas nenhuma tela mais quebra o
            layout horizontalmente. */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden bg-[#f8f9f8] flex flex-col min-w-0">
          <div className="w-full h-full flex-1 min-w-0 p-4 sm:p-6 md:p-8 lg:p-10">
            {children}
          </div>
        </main>
      </div>

      {/* Full Notifications Inbox Modal */}
      {showFullNotifications && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 md:p-20">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowFullNotifications(false)} />
          
          <div className="relative w-full h-full sm:w-[90vw] sm:max-w-[1800px] sm:h-[90vh] bg-white dark:bg-gray-900 rounded-none sm:rounded-[32px] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-300 border border-gray-100 dark:border-gray-800">
            {/* Modal Header */}
            <header className="h-20 border-b border-gray-50 dark:border-gray-800 flex items-center justify-between px-8 bg-gray-50/50 dark:bg-gray-800/20">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-green-700 rounded-xl flex items-center justify-center text-white">
                  <Bell size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-black text-gray-900 dark:text-white">Central de Pendências</h2>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Itens que precisam da sua atenção agora</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadNotifications}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-400 hover:text-gray-900 transition-all"
                  title="Atualizar"
                >
                  <History size={18} className={notifLoading ? 'animate-spin' : ''} />
                </button>
                <button
                  onClick={() => setShowFullNotifications(false)}
                  className="w-10 h-10 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center justify-center text-gray-400 hover:text-gray-900 transition-all"
                >
                  <Plus size={24} className="rotate-45" />
                </button>
              </div>
            </header>

            {/* Inbox Body — cada item aqui é calculado ao vivo (feirantes
                pendentes, estoque baixo, integração de frete faltando), não
                uma linha numa tabela; por isso não tem "marcar como lida" /
                "arquivar" / "excluir" — resolver a pendência de verdade
                (aprovar o feirante, repor o estoque, configurar o parceiro)
                é o que faz o item sumir daqui na próxima atualização. */}
            <div className="flex-1 overflow-y-auto">
              {!notifLoading && notifications.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-300">
                  <ShieldCheck size={48} />
                  <p className="text-sm font-bold text-gray-400">Tudo em dia — nenhuma pendência agora.</p>
                </div>
              )}
              {notifications.map((n) => (
                <button
                  key={n.id}
                  onClick={() => setSelectedNotification(n)}
                  className="w-full text-left group flex items-center gap-4 p-6 border-b border-gray-50 dark:border-gray-800 hover:bg-green-50/30 dark:hover:bg-green-900/10 transition-all cursor-pointer"
                >
                  <div className={`w-3 h-3 rounded-full shrink-0 ${
                    n.type === 'error' ? 'bg-red-500' : n.type === 'warning' ? 'bg-orange-500' : n.type === 'success' ? 'bg-green-700' : 'bg-blue-500'
                  }`} />

                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-black text-gray-900 truncate">{n.title}</h3>
                    <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">{n.message}</p>
                  </div>

                  <ChevronRight size={18} className="text-gray-300 group-hover:text-green-700 transition-colors shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Detail modal de UMA notificação — aberto a partir do dropdown ou da
          Central de Pendências. Clicar num item nunca navega direto; o
          "Abrir" aqui dentro é que leva pro link.
          createPortal pro document.body: renderizado dentro da árvore normal
          isso ficava com a largura colapsada (~w-3, só o tamanho da bolinha
          de status) — algum ancestral (sidebar com translate-x, conteúdo com
          animate-in) estava virando containing block de position:fixed e
          espremendo o modal. Mesmo padrão já usado em NovaZonaModal.tsx. */}
      {selectedNotification && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" onClick={() => setSelectedNotification(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-gray-900 rounded-[28px] w-[90vw] max-w-2xl shadow-2xl p-8 space-y-5 animate-in fade-in zoom-in-95 duration-200"
          >
            <div className="flex items-start gap-4">
              <div className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                selectedNotification.type === 'error' ? 'bg-red-500' : selectedNotification.type === 'warning' ? 'bg-orange-500' : selectedNotification.type === 'success' ? 'bg-green-700' : 'bg-blue-500'
              }`} />
              <h3 className="text-lg font-black text-gray-900 dark:text-white leading-snug">{selectedNotification.title}</h3>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed pl-7">{selectedNotification.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedNotification(null)}
                className="px-5 py-2.5 rounded-xl font-bold text-sm text-gray-500 hover:bg-gray-100 transition-all"
              >
                Fechar
              </button>
              <button
                onClick={() => {
                  const href = selectedNotification.href;
                  setSelectedNotification(null);
                  setShowFullNotifications(false);
                  router.push(href);
                }}
                className="px-5 py-2.5 rounded-xl font-bold text-sm bg-green-700 text-white hover:bg-green-800 transition-all flex items-center gap-2"
              >
                Abrir <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <AdminAgentChat visible={canSeeProjectManagement} />
    </div>
  );
}
