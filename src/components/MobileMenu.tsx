'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { X, Store, ChefHat, Briefcase, Info, Mail, LayoutDashboard, MapPin, Users } from 'lucide-react';
import styles from './MobileMenu.module.css';

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
  isLogged: boolean;
}

export default function MobileMenu({ isOpen, onClose, isLogged }: MobileMenuProps) {
  // Prevent body scroll when menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <>
      {/* Overlay */}
      <div 
        className={`${styles.overlay} ${isOpen ? styles.overlayOpen : ''}`} 
        onClick={onClose}
      />

      {/* Drawer */}
      <div className={`${styles.drawer} ${isOpen ? styles.drawerOpen : ''}`}>
        <div className={styles.header}>
          <img src="/api/assets/logo" alt="Feira.Casa" className={styles.logo} />
          <button onClick={onClose} className={styles.closeBtn}>
            <X size={24} />
          </button>
        </div>

        <div className={styles.content}>
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Explorar</div>
            <Link href="/feiras" className={styles.link} onClick={onClose}>
              <MapPin size={20} />
              Feiras
            </Link>
            <Link href="/feirantes" className={styles.link} onClick={onClose}>
              <Users size={20} />
              Feirantes
            </Link>
          </div>

          <div className={styles.divider} />

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Vender na Feira</div>
            <Link href="/cadastro/feirante?view=login" className={styles.link} onClick={onClose}>
              <Store size={20} />
              Seja um Feirante
            </Link>
          </div>

          <div className={styles.divider} />

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Institucional</div>
            <Link href="/sobre" className={styles.link} onClick={onClose}>
              <Info size={20} />
              Sobre nós
            </Link>
            <Link href="/contato" className={styles.link} onClick={onClose}>
              <Mail size={20} />
              Contato
            </Link>
          </div>

          {isLogged && (
            <>
              <div className={styles.divider} />
              <div className={styles.section}>
                <div className={styles.sectionTitle}>Minha Conta</div>
                <Link href="/account/profile" className={styles.link} onClick={onClose}>
                  <LayoutDashboard size={20} />
                  Acessar Painel
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
