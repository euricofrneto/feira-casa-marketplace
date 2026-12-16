'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Leaf, Heart, Check } from 'lucide-react';
import styles from './ProductCard.module.css';
import VendorSelectorModal from './VendorSelectorModal';
import FairConflictModal from './FairConflictModal';
import { useCart, type CartItem } from '@/context/CartContext';
import { findConflictingCep, normalizeCep } from '@/lib/cartFairGuard';
import { useFavorites } from '@/hooks/useFavorites';

interface ProductCardProps {
  id: string;
  title: string;
  price: number;
  oldPrice?: number;
  unit: string;
  imageUrl: string;
  isOrganic?: boolean;
  producer?: string;
  tags?: string[];
  vendors?: any[];
  isVariable?: boolean;
  variations?: any[];
  fairName?: string;
  producerId?: string; // id real do produtor — habilita a trava de CEP
  cep?: string | null; // CEP do PDV do produtor
  description?: string;
}

export function ProductCard({
  id,
  title,
  price,
  oldPrice,
  unit,
  imageUrl,
  isOrganic,
  producer,
  tags,
  vendors,
  isVariable,
  variations,
  fairName,
  producerId,
  cep,
  description,
}: ProductCardProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const router = useRouter();
  const { isFavorite: isFav, toggle: toggleFavorite } = useFavorites();
  const isFavorite = isFav('product', id);
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [pendingItem, setPendingItem] = useState<Omit<CartItem, 'id'> | null>(null);
  const { items, addToCart, clearCart } = useCart();

  const validPrice = typeof price === 'number' ? price : 0;

  // Use provided vendors or fallback to the single producer of the product
  const activeVendors = vendors && vendors.length > 0 ? vendors : [
    {
      id: producerId || id, // Usa o id real do produtor quando disponível — antes sempre caía no id do produto
      name: producer || 'Feirante Local',
      rating: 5.0,
      price: validPrice,
      unit: unit,
      fair: fairName || 'Feira',
      stock: 'Disponível',
      lat: undefined,
      lng: undefined,
      tags: isOrganic ? [{ label: 'Orgânico', icon: 'leaf' as const }] : []
    }
  ];

  const showFallback = !imageUrl || imgError;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const vendor = activeVendors[0];
    const newItem: Omit<CartItem, 'id'> = {
      productId: id,
      vendorId: vendor.id,
      producerId: producerId || vendor.id,
      cep,
      title,
      price: validPrice,
      unit,
      quantity: 1,
      imageUrl,
      producer: producer || vendor.name,
    };

    const conflict = findConflictingCep(items, cep);
    if (conflict) {
      setPendingItem(newItem);
      return;
    }

    addToCart(newItem);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <>
      <div
        className={styles.productCard}
        onClick={() => setIsModalOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setIsModalOpen(true); }}
      >
        <div className={styles.imageContainer}>
          {!showFallback ? (
            <img
              src={imageUrl}
              alt={title}
              className={styles.image}
              onError={() => setImgError(true)}
            />
          ) : null}
          {showFallback && (
            <div
              style={{
                display: 'flex',
                width: '100%',
                height: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #e8f5e2 0%, #c8e6c0 100%)',
                fontSize: '32px',
              }}
            >
              🥬
            </div>
          )}
          {isOrganic && (
            <span className={styles.organicBadge}>
              <Leaf size={12} /> Orgânico
            </span>
          )}
          {tags && tags.length > 0 && (
            <span className={styles.tag}>{tags[0]}</span>
          )}
          <button 
            className={`${styles.favoriteBtn} ${isFavorite ? styles.isFavorite : ''}`}
            onClick={async (e) => {
              e.preventDefault(); e.stopPropagation();
              const res = await toggleFavorite('product', id);
              if (!res.ok && res.error?.includes('Não autorizado')) {
                router.push(`/logincliente?next=${encodeURIComponent(window.location.pathname)}`);
              }
            }}
            aria-label="Adicionar aos favoritos"
          >
            <Heart size={18} className={isFavorite ? styles.heartFilled : ''} />
          </button>
        </div>
        
        <div className={styles.info}>
          <p className={styles.producer}>
            {producer || 'Produtor Local'}
            {fairName && <span className={styles.fairName}> • {fairName}</span>}
          </p>
          <h3 className={styles.title}>
            <Link href={`/produto/${id}`} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit', textDecoration: 'none' }}>
              {title}
            </Link>
          </h3>
          
          <div className={styles.priceRow}>
            <div className={styles.priceContainer}>
              <span className={styles.unit}>{isVariable ? 'a partir de' : `por ${unit}`}</span>
              <div className={styles.priceValue}>
                <span>R$</span> {typeof price === 'number' && price > 0 ? price.toFixed(2) : isVariable ? '—' : '0.00'}
              </div>
            </div>
            <button
              className={styles.btnAdd}
              onClick={handleQuickAdd}
              aria-label="Adicionar rápido ao carrinho"
            >
              {justAdded ? <Check size={22} strokeWidth={3} /> : <ShoppingCart size={22} strokeWidth={2.5} />}
            </button>
          </div>
        </div>
      </div>

      <VendorSelectorModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        productName={title}
        productImage={imageUrl}
        productDescription={description || 'Descrição não informada pelo feirante.'}
        vendors={activeVendors}
        isDirectVendor={activeVendors.length === 1}
        isVariable={isVariable}
        variations={variations}
        productId={id}
        fairGuardCep={cep}
      />

      {pendingItem && (
        <FairConflictModal
          conflictingItems={items.filter((i) => normalizeCep(i.cep) !== normalizeCep(pendingItem.cep))}
          onCancel={() => setPendingItem(null)}
          onReplace={() => {
            clearCart();
            addToCart(pendingItem);
            setPendingItem(null);
            setJustAdded(true);
            setTimeout(() => setJustAdded(false), 1200);
          }}
        />
      )}
    </>
  );
}

export default ProductCard;
