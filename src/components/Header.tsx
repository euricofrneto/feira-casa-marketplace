'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styles from './Header.module.css';
import { 
  Search, 
  MapPin, 
  User, 
  ShoppingBasket, 
  ChevronDown,
  LayoutDashboard,
  LogOut,
  ShoppingBag,
  Settings,
  Store,
  ChefHat,
  Loader2,
  LocateFixed,
  Menu,
  Heart,
  ListChecks,
  Trash2,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import MobileMenu from './MobileMenu';
import { supabase } from '@/lib/supabase';

// ─────────────────────────────────────────────────────────────────────────────
// TIPOS
// ─────────────────────────────────────────────────────────────────────────────
interface RegionState {
  label: string;     // ex: "São Paulo"
  radius: number;    // km
  lat?: number;
  lng?: number;
  loading: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// REVERSE GEOCODE — converte lat/lng em nome da cidade (API gratuita)
// ─────────────────────────────────────────────────────────────────────────────
async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=pt-BR`,
      { headers: { 'User-Agent': 'feira.casa/1.0' } }
    );
    const data = await res.json();
    return (
      data?.address?.city ||
      data?.address?.town ||
      data?.address?.village ||
      data?.address?.county ||
      'Minha Região'
    );
  } catch {
    return 'Minha Região';
  }
}

const Header = () => {
  const router = useRouter();
  const [isLogged, setIsLogged] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showCart, setShowCart] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const cartCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { items, totalItems, subtotal, removeFromCart } = useCart();
  const [hoveredCartItem, setHoveredCartItem] = useState<string | null>(null);

  const handleCartEnter = () => {
    if (cartCloseTimer.current) clearTimeout(cartCloseTimer.current);
    setShowCart(true);
  };
  const handleCartLeave = () => {
    cartCloseTimer.current = setTimeout(() => setShowCart(false), 200);
  };

  // Região / raio
  const [region, setRegion] = useState<RegionState>({
    label: 'Sua Região',
    radius: 15,
    loading: false,
  });

  // ── Visibilidade do Header ─────────────────────────────────────────────────
  const [headerVis, setHeaderVis] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch('/api/module-visibility')
      .then(r => r.json())
      .then(json => { if (json.success) setHeaderVis(json.visibility); })
      .catch(() => {/* mantém tudo visível em caso de erro */});
  }, []);

  const show = (key: string) => !headerVis[key];

  // ── Inicialização ──────────────────────────────────────────────────────────
  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      const cookies = document.cookie.split(';').map(c => c.trim());
      const feiraRoleCookie = cookies.find(c => c.startsWith('feira_role='));
      const roleFromCookie = feiraRoleCookie ? feiraRoleCookie.split('=')[1] : null;

      if (session) {
        const role = localStorage.getItem('user_role');
        
        // Se o localStorage diz admin mas não tem o cookie, é uma sessão fantasma de admin
        if (role === 'admin' && roleFromCookie !== 'admin') {
          setIsLogged(false);
          setUserRole(null);
          localStorage.removeItem('user_role');
          await supabase.auth.signOut();
        } else {
          setIsLogged(true);
          setUserRole(role || 'cliente');
        }
      } else {
        setIsLogged(false);
        setUserRole(null);
        localStorage.removeItem('user_role');
      }
    };
    checkAuth();

    // Verificar se já existe região salva no localStorage
    const savedRegion = localStorage.getItem('feira_region');
    if (savedRegion) {
      try {
        const parsed = JSON.parse(savedRegion);
        setRegion((prev) => ({ ...prev, ...parsed, loading: false }));
      } catch {
        // ignore
      }
    } else {
      // Auto-detect location on first load if not set (User requested this feature)
      const hasAsked = sessionStorage.getItem('has_asked_location');
      if (!hasAsked && navigator.geolocation) {
        sessionStorage.setItem('has_asked_location', 'true');
        setRegion((prev) => ({ ...prev, loading: true }));
        const loadingTimeout = setTimeout(() => setRegion(prev => ({ ...prev, loading: false })), 15000);
        fetch('/api/region-radius', { signal: AbortSignal.timeout(5000) }).then(r => r.json()).then(json => {
          const adminRadius = json.success ? json.radius : 15;
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              clearTimeout(loadingTimeout);
              const { latitude: lat, longitude: lng } = pos.coords;
              const cityName = await reverseGeocode(lat, lng);
              const newRegion = { label: cityName, radius: adminRadius, lat, lng, loading: false };
              setRegion(newRegion);
              localStorage.setItem('feira_region', JSON.stringify({ label: cityName, radius: adminRadius, lat, lng }));
            },
            () => { clearTimeout(loadingTimeout); setRegion(prev => ({ ...prev, loading: false })); },
            { timeout: 10000, enableHighAccuracy: false }
          );
        }).catch(() => { clearTimeout(loadingTimeout); setRegion(prev => ({ ...prev, loading: false })); });
      }
    }
  }, []);

  // ── Auth helpers ───────────────────────────────────────────────────────────
  const handleLogout = async () => {
    localStorage.clear();
    sessionStorage.setItem('has_logged_out', 'true');
    document.cookie = 'feira_role=; path=/; max-age=0';
    await supabase.auth.signOut();
    setIsLogged(false);
    setUserRole(null);
    router.push('/login');
  };

  const getDropdownMenu = () => {
    switch (userRole) {
      case 'feirante':
        return {
          title: 'Portal do Feirante',
          links: [
            { label: 'Painel de Vendas', icon: LayoutDashboard, path: '/portal/feirante' },
            { label: 'Perfil da Banca', icon: User, path: '/portal/feirante/perfil' },
            { label: 'Meus Pedidos', icon: ShoppingBag, path: '/orders' },
          ]
        };
      case 'chef':
      case 'restaurante':
        return {
          title: 'Portal do Restaurante & Chef',
          links: [
            { label: 'Painel do Chef', icon: ChefHat, path: '/portal/chef' },
            { label: 'Meus Pedidos', icon: ShoppingBag, path: '/portal/chef/pedidos' },
            { label: 'Configurações', icon: Settings, path: '/portal/chef/perfil' },
          ]
        };
      case 'comprador':
      case 'b2b':
        return {
          title: 'Portal do Comprador',
          links: [
            { label: 'Painel B2B', icon: ShoppingBag, path: '/portal/comprador' },
            { label: 'Pedidos Atacado', icon: ShoppingBag, path: '/portal/comprador/pedidos' },
            { label: 'Configurações', icon: Settings, path: '/portal/comprador/perfil' },
          ]
        };
      case 'admin':
        return {
          title: 'Administrador',
          links: [
            { label: 'Painel Admin', icon: LayoutDashboard, path: '/admin' },
            { label: 'Portal Feirante', icon: Store, path: '/portal/feirante' },
            { label: 'Portal Chef', icon: ChefHat, path: '/portal/chef' },
            { label: 'Portal Logística', icon: LocateFixed, path: '/portal/logistica/rotas' },
            { label: 'Painel do Comprador', icon: User, path: '/account' },
            { label: 'Configurações', icon: Settings, path: '/admin/configuracoes' },
          ]
        };
      default: // Cliente B2C
        return {
          title: 'Meu Perfil',
          links: [
            { label: 'Meu Painel', icon: LayoutDashboard, path: '/account' },
            { label: 'Meus Pedidos', icon: ShoppingBag, path: '/account/orders' },
            { label: 'Favoritos', icon: Heart, path: '/account/favorites' },
            { label: 'Lista de Compras', icon: ListChecks, path: '/account/lists' },
            { label: 'Meu Perfil', icon: User, path: '/account/profile' },
            { label: 'Configurações', icon: Settings, path: '/settings' },
          ]
        };
    }
  };

  const menuInfo = getDropdownMenu();

  // ── Geolocalização ─────────────────────────────────────────────────────────
  const handleRegionClick = async () => {
    if (region.loading) return;

    // Se já tem posição, vai direto para /feiras
    if (region.lat && region.lng) {
      router.push(`/feiras?lat=${region.lat}&lng=${region.lng}&radius=${region.radius}`);
      return;
    }

    if (!navigator.geolocation) {
      alert('Seu navegador não suporta geolocalização.');
      return;
    }

    setRegion((prev) => ({ ...prev, loading: true }));

    try {
      // 1. Buscar raio configurado pelo admin
      let adminRadius = 15;
      try {
        const res = await fetch('/api/region-radius', { signal: AbortSignal.timeout(5000) });
        const json = await res.json();
        if (json.success) adminRadius = json.radius;
      } catch {
        // usa default
      }

      // 2. Pedir geolocalização
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;

          // 3. Reverse geocode para nome da cidade
          const cityName = await reverseGeocode(lat, lng);

          const newRegion: RegionState = {
            label: cityName,
            radius: adminRadius,
            lat,
            lng,
            loading: false,
          };

          setRegion(newRegion);

          // Persiste no localStorage
          localStorage.setItem('feira_region', JSON.stringify({
            label: cityName,
            radius: adminRadius,
            lat,
            lng,
          }));

          // Navega para /feiras com parâmetros
          router.push(`/feiras?lat=${lat}&lng=${lng}&radius=${adminRadius}`);
        },
        (err) => {
          console.warn('[Header] Geolocalização negada:', err.message);
          setRegion((prev) => ({ ...prev, loading: false }));
          // Mesmo sem localização, leva para a lista de feiras
          router.push('/feiras');
        },
        { timeout: 10000, enableHighAccuracy: false }
      );
    } catch {
      setRegion((prev) => ({ ...prev, loading: false }));
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <header className={styles.header}>
      {/* Top Bar */}
      <div className={styles.topBar}>
        <div className={styles.topBarContainer}>
          <div className={styles.topBarLeft}>
            {show('header_sobre')     && <Link href="/sobre">Sobre nós</Link>}
            {show('header_contato')   && <Link href="/contato">Contato</Link>}
            {show('header_feiras')    && <Link href="/feiras">Feiras</Link>}
            {show('header_feirantes') && <Link href="/feirantes">Feirantes</Link>}
          </div>
          <div className={styles.topBarRight}>
            {show('header_feirante_cta') && <Link href="/cadastro/feirante?view=login">Seja um Feirante</Link>}
            {show('header_chef_cta')     && <Link href="/cadastro/chef">Restaurantes &amp; Chefs</Link>}
            {show('header_b2b_cta')      && <Link href="/cadastro/b2b">Comprador Atacadista</Link>}
          </div>
        </div>
      </div>

      <div className={styles.container}>
        {/* Hamburger Menu (Mobile) */}
        <button 
          className={styles.hamburgerBtn}
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Abrir menu"
        >
          <Menu size={24} />
        </button>

        {/* Logo */}
        <Link href="/" className={styles.logo}>
          <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '40px', width: 'auto' }} />
        </Link>

        {/* Search Bar */}
        <div className={styles.searchBar}>
          <Search size={20} />
          <input 
            type="text" 
            placeholder="O que você quer colher hoje?" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
              }
            }}
          />
        </div>

        {/* Actions */}
        <div className={styles.actions}>
          {/* Botão Sua Região — com geolocalização */}
          <button
            className={styles.locationBtn}
            onClick={handleRegionClick}
            title={region.lat ? `${region.label} · ${region.radius} km` : 'Detectar minha região'}
          >
            {region.loading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : region.lat ? (
              <LocateFixed size={18} />
            ) : (
              <MapPin size={18} />
            )}
            <span>
              {region.loading
                ? 'Localizando...'
                : region.lat
                ? `${region.label} · ${region.radius}km`
                : region.label}
            </span>
          </button>

          {/* User Profile / Login */}
          <div 
            className={styles.userSection}
            onMouseEnter={() => setShowMenu(true)}
            onMouseLeave={() => setShowMenu(false)}
          >
            {isLogged ? (
              <div className={styles.userIconActive}>
                <User size={22} />
                <ChevronDown size={14} className={showMenu ? styles.rotate : ''} />
                
                {/* Dropdown Menu */}
                {showMenu && (
                  <div className={styles.dropdown}>
                    <div className={styles.dropdownHeader}>
                      <p className={styles.welcome}>Olá, Bem-vindo!</p>
                      <p className={styles.roleName}>{menuInfo.title}</p>
                    </div>
                    
                    <div className={styles.dropdownDivider} />
                    
                    {menuInfo.links.map((link, idx) => (
                      <Link key={idx} href={link.path} className={styles.dropdownItem}>
                        <link.icon size={18} />
                        <span>{link.label}</span>
                      </Link>
                    ))}

                    <div className={styles.dropdownDivider} />

                    <button onClick={handleLogout} className={`${styles.dropdownItem} ${styles.logout}`}>
                      <LogOut size={18} />
                      <span>Sair da Conta</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/logincliente" className={styles.loginBtn}>
                <User size={22} />
                <ChevronDown size={14} />
              </Link>
            )}
          </div>

          <div
            className={styles.cartContainer}
            onMouseEnter={handleCartEnter}
            onMouseLeave={handleCartLeave}
            style={{ position: 'relative' }}
          >
            <Link href="/cart" className={styles.cartBtn}>
              <ShoppingBasket size={22} />
              {totalItems > 0 && <span className={styles.cartCount}>{totalItems}</span>}
            </Link>

            {/* Cart Hover Dropdown */}
            {showCart && (
              <div
                className={styles.cartDropdown}
                onMouseEnter={handleCartEnter}
                onMouseLeave={handleCartLeave}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  width: '320px',
                  backgroundColor: 'white',
                  borderRadius: '16px',
                  boxShadow: '0 10px 40px rgba(0,0,0,0.1)',
                  padding: '20px',
                  zIndex: 50,
                }}
              >
                {items.length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#888', padding: '20px 0', fontSize: '14px' }}>Seu carrinho está vazio</div>
                ) : (
                  <>
                    <div style={{ maxHeight: '250px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {items.map(item => (
                        <div
                          key={item.id}
                          onMouseEnter={() => setHoveredCartItem(item.id)}
                          onMouseLeave={() => setHoveredCartItem(null)}
                          style={{ display: 'flex', gap: '12px', alignItems: 'center', position: 'relative' }}
                        >
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.title} style={{ width: '48px', height: '48px', objectFit: 'contain', borderRadius: '8px', background: '#f5f5f5', flexShrink: 0 }} />
                          ) : (
                            <div style={{ width: '48px', height: '48px', borderRadius: '8px', background: '#f5f5f5', flexShrink: 0 }} />
                          )}
                          <div style={{ flex: 1, overflow: 'hidden' }}>
                            <h4 style={{ fontSize: '14px', margin: '0 0 4px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</h4>
                            <p style={{ fontSize: '12px', color: '#666', margin: 0 }}>{item.quantity}x {item.unit} - R$ {item.price.toFixed(2)}</p>
                          </div>
                          {hoveredCartItem === item.id && (
                            <button
                              onClick={() => removeFromCart(item.id)}
                              style={{ flexShrink: 0, background: '#fee2e2', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}
                              title="Remover do carrinho"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div style={{ borderTop: '1px solid #f5f5f5', marginTop: '16px', paddingTop: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', fontSize: '14px', fontWeight: 700 }}>
                        <span>Subtotal:</span>
                        <span>R$ {subtotal.toFixed(2)}</span>
                      </div>
                      <Link href="/cart" style={{ display: 'block', width: '100%', textAlign: 'center', backgroundColor: 'var(--color-primary, #0e6b17)', color: 'white', padding: '12px', borderRadius: '12px', fontWeight: 600, fontSize: '14px', textDecoration: 'none' }}>
                        Finalizar Compra
                      </Link>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <MobileMenu 
        isOpen={isMobileMenuOpen} 
        onClose={() => setIsMobileMenuOpen(false)} 
        isLogged={isLogged} 
      />
    </header>
  );
};

export default Header;

