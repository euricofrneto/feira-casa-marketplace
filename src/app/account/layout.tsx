'use client';

import { useState, useEffect, useRef } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { User, MapPin, CreditCard, Package, LogOut, Settings, Camera, Tag, LayoutDashboard, Heart, ListChecks, Handshake, Store, Loader2, HelpCircle } from 'lucide-react';
import { supabase, getTableName } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n/client';
import { updateMyAvatarAction } from '@/actions/account';

// Recorta o centro em quadrado e reduz para 512px (JPEG): foto de celular de
// vários MB vira ~60 KB antes de subir, e o servidor ainda valida o arquivo.
async function prepareAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(512, side);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu processar a imagem.');
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

const AccountLayout = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { dictionary } = useI18n();
  const [profile, setProfile] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) { router.push('/logincliente'); return; }
      const user = data.session.user;
      
      const role = localStorage.getItem('user_role');
      const tableName = role === 'b2c' ? 'userb2c' : 'profiles';

      const { data: prof } = await supabase
        .from(getTableName(tableName))
        .select('*')
        .eq('id', user.id)
        .single();

      if (prof) {
        setProfile(prof);
      }
    });
  }, [router]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    if (!file.type.startsWith('image/')) { setAvatarError('Escolha um arquivo de imagem.'); return; }
    if (file.size > 15 * 1024 * 1024) { setAvatarError('A imagem é muito grande (máx. 15 MB).'); return; }

    setUploading(true);
    setAvatarError('');
    try {
      const res = await updateMyAvatarAction(await prepareAvatar(file));
      if (res.success && res.url) setProfile((p: any) => ({ ...p, avatar_url: res.url }));
      else setAvatarError(res.error || 'Não foi possível enviar a foto.');
    } catch {
      setAvatarError('Não foi possível ler essa imagem. Tente outra (JPG, PNG ou WebP).');
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/logincliente');
  };

  return (
    <div className="account-page">
      <Header />
      
      <main className="container">
        <div className="profile-layout">
          <aside className="profile-sidebar">
            <div className="user-card">
              <div className="avatar-wrapper">
                <div className="avatar" style={{ overflow: 'hidden' }}>
                  {profile?.avatar_url ? (
                    <img src={profile.avatar_url} alt="Foto de perfil" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    profile?.full_name?.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase() || 'U'
                  )}
                </div>
                <button
                  type="button"
                  className="edit-avatar"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  aria-label="Alterar foto de perfil"
                  title="Alterar foto de perfil"
                >
                  {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  style={{ display: 'none' }}
                />
              </div>
              {avatarError && <p role="alert" style={{ color: '#ba1a1a', fontWeight: 700, margin: '0 0 8px' }}>{avatarError}</p>}
              <h3>{profile?.full_name || 'Usuário'}</h3>
              <p>Membro desde {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : '---'}</p>
            </div>

            <nav className="side-nav">
              <Link href="/account" className={pathname === '/account' ? 'active' : ''}>
                <LayoutDashboard size={18} /> Início
              </Link>
              <Link href="/account/orders" className={pathname.startsWith('/account/orders') ? 'active' : ''}>
                <Package size={18} /> Meus Pedidos
              </Link>
              <Link href="/account/favorites" className={pathname.startsWith('/account/favorites') ? 'active' : ''}>
                <Heart size={18} /> Favoritos
              </Link>
              <Link href="/account/lists" className={pathname.startsWith('/account/lists') ? 'active' : ''}>
                <ListChecks size={18} /> Lista de Compras
              </Link>
              <Link href="/account/profile" className={pathname === '/account/profile' || pathname === '/profile' ? 'active' : ''}>
                <User size={18} /> {dictionary?.common?.profile || 'Meu Perfil'}
              </Link>
              <Link href="/account/addresses" className={pathname === '/account/addresses' ? 'active' : ''}>
                <MapPin size={18} /> Meus Endereços
              </Link>
              <Link href="/account/wallet" className={pathname === '/account/wallet' ? 'active' : ''}>
                <CreditCard size={18} /> Pagamentos
              </Link>
              <Link href="/account/coupons" className={pathname === '/account/coupons' ? 'active' : ''}>
                <Tag size={18} /> Meus Cupons
              </Link>
              <Link href="/account/settings" className={pathname === '/account/settings' ? 'active' : ''}>
                <Settings size={18} /> Configurações
              </Link>
              <Link href="/account/ajuda" className={pathname === '/account/ajuda' ? 'active' : ''}>
                <HelpCircle size={18} /> Central de Ajuda
              </Link>
              <Link href="/cadastro/feirante?view=login">
                <Store size={18} /> Seja um Feirante
              </Link>
              <Link href="/account/parceiro" className={pathname === '/account/parceiro' ? 'active' : ''}>
                <Handshake size={18} /> Seja nosso Parceiro
              </Link>
              <button onClick={handleLogout} className="logout-btn">
                <LogOut size={18} /> Sair
              </button>
            </nav>
          </aside>

          <div className="profile-content">
            {children}
          </div>
        </div>
      </main>

      <Footer />

      <style jsx global>{`
        .account-page { background: #f8f9f8; min-height: 100vh; }
        .account-page .container { max-width: 1200px; margin: 0 auto; padding: 40px 20px; }
        
        .profile-layout { display: grid; grid-template-columns: 280px 1fr; gap: 40px; }
        
        .profile-sidebar { display: flex; flex-direction: column; gap: 32px; }
        .user-card { 
          background: white; 
          padding: 32px; 
          border-radius: 24px; 
          text-align: center;
          box-shadow: 0 4px 20px rgba(0,0,0,0.05);
        }
        .avatar-wrapper { position: relative; width: 80px; height: 80px; margin: 0 auto 16px; }
        .avatar { 
          width: 100%; height: 100%; background: #eef7f2; color: #125d30;
          border-radius: 50%; display: flex; align-items: center; justify-content: center;
          font-size: 24px; font-weight: 800;
        }
        .edit-avatar {
          position: absolute; bottom: 0; right: 0; background: #1b1c19;
          color: white; border: none; width: 28px; height: 28px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center; cursor: pointer;
        }
        .user-card h3 { font-size: 18px; margin-bottom: 4px; color: #1b1c19; }
        .user-card p { font-size: 13px; color: #707a6b; }

        .side-nav { background: white; padding: 12px; border-radius: 24px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); display: flex; flex-direction: column; gap: 4px; }
        .side-nav a, .side-nav button.logout-btn {
          display: flex; align-items: center; gap: 12px; padding: 14px 16px;
          border-radius: 12px; text-decoration: none; color: #40493c; font-weight: 600;
          transition: all 0.2s; font-size: 15px; border: none; background: transparent; cursor: pointer; width: 100%;
        }
        .side-nav a.active { background: #eef7f2; color: #125d30; }
        .side-nav a:hover:not(.active) { background: #fcfbf7; }
        .side-nav button.logout-btn { color: #ba1a1a; margin-top: 16px; }
        .side-nav button.logout-btn:hover { background: #fff5f5; }

        .profile-content { display: flex; flex-direction: column; gap: 32px; min-width: 0; }
        .content-card { background: white; padding: 32px; border-radius: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); }
        .card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; }
        .card-header h2 { font-size: 20px; color: #1b1c19; margin: 0; }
        
        .edit-btn { background: #eef7f2; color: #125d30; border: none; padding: 8px 20px; border-radius: 100px; font-weight: 700; cursor: pointer; transition: all 0.2s; }
        .edit-btn:hover { background: #d9ecd9; }
        
        @media (max-width: 900px) {
          .profile-layout { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
};

export default AccountLayout;
