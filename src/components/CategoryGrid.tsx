'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './CategoryGrid.module.css';
import Link from 'next/link';
import { fetchCategoriesAction } from '@/actions/storefront';

type Category = { id: string; name: string; slug: string; icon: string | null; };

const PALETTE = [
  { bg: 'rgba(252,108,41,0.1)', color: '#fc6c29' },
  { bg: 'rgba(251,188,4,0.1)', color: '#fbbc04' },
  { bg: 'rgba(14,107,23,0.1)', color: '#0e6b17' },
  { bg: 'rgba(74,161,93,0.1)', color: '#4aa15d' },
  { bg: 'rgba(121,85,72,0.1)', color: '#795548' },
  { bg: 'rgba(186,26,26,0.1)', color: '#ba1a1a' },
  { bg: 'rgba(18,93,48,0.1)', color: '#125d30' },
  { bg: 'rgba(33,33,33,0.1)', color: '#212121' },
];

const AUTO_SCROLL_MS = 2800;
const TABLET_BREAKPOINT = 1024;

const CategoryGrid = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isCompact, setIsCompact] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const resumeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchCategoriesAction().then((res) => { if (res.success) setCategories(res.data); });
  }, []);

  // Detecta mobile/tablet para ativar a rotação automática
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${TABLET_BREAKPOINT}px)`);
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Rotação automática — avança um "item" por vez e volta ao início ao chegar no fim
  useEffect(() => {
    if (!isCompact || isPaused || categories.length === 0) return;
    const el = containerRef.current;
    if (!el) return;

    const timer = setInterval(() => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;

      const step = el.clientWidth * 0.5;
      const atEnd = el.scrollLeft >= maxScroll - 4;

      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + step, behavior: 'smooth' });
    }, AUTO_SCROLL_MS);

    return () => clearInterval(timer);
  }, [isCompact, isPaused, categories.length]);

  // Pausa a rotação quando o usuário interage manualmente, retomando após um tempo parado
  const pauseAutoScroll = () => {
    setIsPaused(true);
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
    resumeTimeoutRef.current = setTimeout(() => setIsPaused(false), AUTO_SCROLL_MS * 2);
  };

  useEffect(() => () => {
    if (resumeTimeoutRef.current) clearTimeout(resumeTimeoutRef.current);
  }, []);

  if (!categories.length) return null;

  return (
    <div
      ref={containerRef}
      className={styles.container}
      onTouchStart={pauseAutoScroll}
      onPointerDown={pauseAutoScroll}
      onWheel={pauseAutoScroll}
    >
      {categories.map((cat, i) => {
        const { bg, color } = PALETTE[i % PALETTE.length];
        return (
          <Link href={`/search?category=${cat.slug}`} key={cat.id} className={styles.item}>
            <div className={styles.iconWrapper} style={{ backgroundColor: bg }}>
              {cat.icon ? (
                <span style={{ fontSize: 32, lineHeight: 1 }}>{cat.icon}</span>
              ) : (
                <span style={{ fontSize: 28, lineHeight: 1, color }}>📦</span>
              )}
            </div>
            <span className={styles.name}>{cat.name}</span>
          </Link>
        );
      })}
    </div>
  );
};

export default CategoryGrid;
