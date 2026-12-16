'use client';

import { usePathname } from 'next/navigation';
import styles from './BottomNav.module.css';

// Reserva o espaço que o BottomNav (fixed) ocupa, para que ele não fique
// sobrepondo o final do conteúdo da página. Sem isso, o último card/botão de
// cada tela ficava escondido atrás do menu inferior no mobile. Segue
// exatamente a mesma regra de visibilidade do BottomNav (oculto em /admin e
// em telas >= 900px) para não sobrar espaço em branco onde o menu não existe.
export default function BottomNavSpacer() {
  const pathname = usePathname();

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  return <div className={styles.bottomNavSpacer} />;
}
