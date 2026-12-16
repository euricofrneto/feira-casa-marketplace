'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './Footer.module.css';
import { 
  MessageCircle, 
  Send,
  ShieldCheck,
  Heart
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// ÍCONE INSTAGRAM (customizado, não existe no lucide-react)
// ─────────────────────────────────────────────────────────────────────────────
const InstagramIcon = ({ size = 20, color = 'currentColor', ...props }: { size?: number; color?: string; [key: string]: any }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5"></rect>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"></line>
  </svg>
);

// ─────────────────────────────────────────────────────────────────────────────
// FOOTER
// ─────────────────────────────────────────────────────────────────────────────
const Footer = () => {
  const [social, setSocial] = useState({
    instagram: '#',
    whatsapp: '#',
    telegram: '#',
  });
  const [footerTexts, setFooterTexts] = useState({
    copyright: '© 2024 feira.casa - Cultivando conexões reais.',
    tagline: 'Levando o frescor das melhores feiras livres diretamente para sua casa, apoiando produtores locais.',
    madeby: 'Antigravity',
  });

  useEffect(() => {
    fetch('/api/site-settings')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data) {
          setSocial({
            instagram: json.data.social_instagram || '#',
            whatsapp: json.data.social_whatsapp || '#',
            telegram: json.data.social_telegram || '#',
          });
          setFooterTexts({
            copyright: json.data.footer_copyright || '© 2024 feira.casa - Cultivando conexões reais.',
            tagline: json.data.footer_tagline || 'Levando o frescor das melhores feiras livres diretamente para sua casa, apoiando produtores locais.',
            madeby: json.data.footer_made_by || 'Antigravity',
          });
        }
      })
      .catch(() => {
        /* silently fail — mantém defaults */
      });
  }, []);

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.grid}>
          {/* Brand and Mission */}
          <div className={styles.brandCol}>
            <Link href="/" className={styles.logo}>
              <img src="/api/assets/logo" alt="Feira.Casa" style={{ height: '32px', width: 'auto' }} />
            </Link>
            <p className={styles.description}>{footerTexts.tagline}</p>
          </div>

          {/* Quick Links */}
          <div className={styles.linksCol}>
            <h4>Categorias</h4>
            <ul>
              <li><Link href="/search?category=frutas">Frutas</Link></li>
              <li><Link href="/search?category=legumes">Legumes</Link></li>
              <li><Link href="/search?category=verduras">Verduras</Link></li>
              <li><Link href="/search?category=organicos">Orgânicos</Link></li>
            </ul>
          </div>

          <div className={styles.linksCol}>
            <h4>Institucional</h4>
            <ul>
              <li><Link href="/sobre">Sobre nós</Link></li>
              <li><Link href="/como-funciona">Como funciona</Link></li>
              <li><Link href="/produtores">Produtores</Link></li>
              <li><Link href="/signup/franchise">Seja um Franqueado</Link></li>
              <li><Link href="/contato">Contato</Link></li>
              <li><Link href="/termos-de-uso">Termos de Uso</Link></li>
              <li><Link href="/politica-de-privacidade">Privacidade</Link></li>
            </ul>
          </div>

          {/* Social — URLs carregadas do admin */}
          <div className={styles.socialCol}>
            <h4>Redes Sociais</h4>
            <div className={styles.socialIcons}>
              <Link
                href={social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                title="Instagram"
              >
                <InstagramIcon size={20} />
              </Link>
              <Link
                href={social.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                title="WhatsApp"
              >
                <MessageCircle size={20} />
              </Link>
              <Link
                href={social.telegram}
                target="_blank"
                rel="noopener noreferrer"
                title="Telegram"
              >
                <Send size={20} />
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.bottom}>
          <p className={styles.copyright}>{footerTexts.copyright}</p>
          <div className={styles.bottomActions}>
            <p className={styles.madeWith}>
              Feito com <Heart size={14} fill="#e11d48" color="#e11d48" /> por {footerTexts.madeby}
            </p>
            {/* Botão de Escudo para Acesso Admin */}
            <div className={styles.adminWrapper}>
              <Link href="/admin" className={styles.adminAccess} title="Acesso Administrativo">
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>security</span>
              </Link>
              <span className={styles.adminTooltip}>Admin</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
