'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShoppingCart, Leaf, Store, Check, ImageOff } from 'lucide-react';
import FavoriteButton from '@/components/account/FavoriteButton';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ProductCard from '@/components/ProductCard';
import VendorSelectorModal from '@/components/VendorSelectorModal';
import FairConflictModal from '@/components/FairConflictModal';
import { useCart, type CartItem } from '@/context/CartContext';
import { findConflictingCep, normalizeCep } from '@/lib/cartFairGuard';
import { gtmViewItem, gtmAddToCart, trackLocal } from '@/lib/gtm';

function slugify(str: string) {
  if (!str) return 'feirante';
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
    .replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
}

interface ProductPageClientProps {
  product: any;
  cep: string | null;
  related: any[];
}

export default function ProductPageClient({ product, cep, related }: ProductPageClientProps) {
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    const item = {
      item_id: product.id,
      item_name: product.title,
      item_brand: product.producer?.stall_name,
      item_category: product.category?.name,
      price: product.promotion_price ?? product.price ?? 0,
      quantity: 1,
    };
    gtmViewItem(item);
    trackLocal({
      event_type: 'view_item',
      product_id: product.id,
      product_name: product.title,
      producer_id: product.producer_id,
      quantity: 1,
      price: product.promotion_price ?? product.price ?? 0,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingItem, setPendingItem] = useState<Omit<CartItem, 'id'> | null>(null);
  const { items, addToCart, clearCart } = useCart();

  const price: number = product.promotion_price ?? product.price;
  const oldPrice: number | undefined = product.promotion_price ? product.price : undefined;
  const producerName: string = product.producer?.stall_name || 'Feirante Local';
  const categoryName: string | undefined = product.category?.name;
  const imageUrl: string = product.image_url || '';

  // Mesmo formato de vendor que o ProductCard monta para um produto de feirante único.
  const vendors = [{
    id: product.producer_id,
    name: producerName,
    rating: 5.0,
    price,
    unit: product.unit,
    fair: 'Feira',
    stock: 'Disponível',
    tags: product.is_organic ? [{ label: 'Orgânico', icon: 'leaf' as const }] : [],
  }];

  const flashAdded = () => {
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const handleAdd = () => {
    // Produto com variações: a escolha da variação fica no modal já existente.
    if (product.is_variable) {
      setIsModalOpen(true);
      return;
    }
    const newItem: Omit<CartItem, 'id'> = {
      productId: product.id,
      vendorId: product.producer_id,
      producerId: product.producer_id,
      cep,
      title: product.title,
      price,
      unit: product.unit,
      quantity,
      imageUrl,
      producer: producerName,
    };
    if (findConflictingCep(items, cep)) {
      setPendingItem(newItem);
      return;
    }
    addToCart(newItem);
    flashAdded();
    const gtmItem = { item_id: product.id, item_name: product.title, item_brand: producerName, item_category: product.category?.name, price, quantity };
    gtmAddToCart(gtmItem);
    trackLocal({ event_type: 'add_to_cart', product_id: product.id, product_name: product.title, producer_id: product.producer_id, quantity, price });
  };

  return (
    <div className="product-page">
      <Header />

      <main className="container">
        <div className="breadcrumb">
          <Link href="/">Home</Link>
          {categoryName && <> / {categoryName}</>} / {product.title}
        </div>

        <section className="product-main">
          <div className="product-gallery">
            <div className="main-image">
              {imageUrl ? (
                <img src={imageUrl} alt={product.title} />
              ) : (
                <div className="no-image"><ImageOff size={48} /></div>
              )}
              {product.is_organic && <span className="organic-seal"><Leaf size={16} /> Orgânico</span>}
            </div>
          </div>

          <div className="product-details">
            <div className="header-info">
              <div className="producer-badge">
                <Link href={`/feirantes/${slugify(producerName)}`}>
                  <Store size={14} /> {producerName}
                </Link>
                <FavoriteButton kind="producer" targetId={product.producer_id} size={14} label="Favoritar feirante" />
              </div>
              <h1>{product.title}</h1>
              <p className="price-tag">
                <span className="currency">R$</span>
                <span className="value">{price.toFixed(2)}</span>
                <span className="unit">/{product.unit}</span>
                {oldPrice && <span className="old-price">R$ {oldPrice.toFixed(2)}</span>}
              </p>
            </div>

            <p className="description">{product.description || 'Descrição não informada pelo feirante.'}</p>

            <div className="purchase-actions">
              {!product.is_variable && (
                <div className="quantity-selector">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
                  <span>{quantity}</span>
                  <button onClick={() => setQuantity(quantity + 1)}>+</button>
                </div>
              )}
              <button className="add-to-cart-btn" onClick={handleAdd}>
                {justAdded ? <Check size={20} /> : <ShoppingCart size={20} />}
                {justAdded ? ' Adicionado' : product.is_variable ? ' Escolher opção' : ' Adicionar ao Carrinho'}
              </button>
              <FavoriteButton kind="product" targetId={product.id} className="wishlist-btn" />
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="related-section">
            <h2>Você também pode gostar</h2>
            <div className="related-grid">
              {related.map((p) => (
                <ProductCard
                  key={p.id}
                  id={p.id}
                  title={p.title}
                  price={p.promotion_price ?? p.price}
                  oldPrice={p.promotion_price ? p.price : undefined}
                  unit={p.unit}
                  imageUrl={p.image_url || ''}
                  isOrganic={p.is_organic}
                  producer={p.producer?.stall_name}
                  producerId={p.producer_id}
                  description={p.description}
                />
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />

      <VendorSelectorModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        productName={product.title}
        productImage={imageUrl}
        productDescription={product.description || 'Descrição não informada pelo feirante.'}
        vendors={vendors}
        isDirectVendor
        isVariable={product.is_variable}
        variations={product.variations}
        productId={product.id}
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
            flashAdded();
          }}
        />
      )}

      <style jsx>{`
        .old-price { margin-left: 10px; color: #999; text-decoration: line-through; font-size: 16px; }
        .producer-badge a { display: inline-flex; align-items: center; gap: 6px; color: inherit; text-decoration: none; font-weight: 600; }
        .no-image { width: 100%; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; background: #f3f4f3; color: #9aa59d; border-radius: 24px; }
        .product-page {
          background: var(--bg-main);
          min-height: 100vh;
        }
        .container {
          max-width: 1200px;
          margin: 0 auto;
          padding: 40px 20px;
        }
        .breadcrumb {
          font-size: 13px;
          color: #888;
          margin-bottom: 24px;
        }
        .product-main {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 60px;
          margin-bottom: 80px;
          background: white;
          padding: 40px;
          border-radius: 32px;
          box-shadow: var(--shadow-sm);
        }
        .product-gallery {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .main-image {
          position: relative;
          background: #f9f9f9;
          border-radius: 24px;
          aspect-ratio: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .main-image img {
          width: 80%;
          object-fit: contain;
        }
        .organic-seal {
          position: absolute;
          top: 20px;
          left: 20px;
          background: var(--leaf-green);
          color: white;
          padding: 8px 16px;
          border-radius: 12px;
          font-weight: 700;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .thumbnails {
          display: flex;
          gap: 12px;
        }
        .thumb {
          width: 80px;
          height: 80px;
          border-radius: 12px;
          border: 2px solid transparent;
          cursor: pointer;
          overflow: hidden;
          background: #f9f9f9;
        }
        .thumb.active {
          border-color: var(--leaf-green);
        }
        .thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .producer-badge {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
        }
        .producer-badge img {
          width: 32px;
          height: 32px;
          border-radius: 50%;
        }
        .producer-badge span {
          font-weight: 600;
          color: #555;
        }
        .rating {
          background: #fff4e5;
          color: #904d00;
          padding: 2px 8px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        h1 {
          font-size: 36px;
          color: var(--text-main);
          margin-bottom: 12px;
        }
        .price-tag {
          margin-bottom: 24px;
        }
        .currency {
          font-size: 18px;
          color: var(--market-orange);
          font-weight: 700;
        }
        .value {
          font-size: 40px;
          font-weight: 800;
          color: var(--text-main);
        }
        .unit {
          font-size: 18px;
          color: #666;
          font-weight: 500;
        }
        .description {
          font-size: 16px;
          line-height: 1.6;
          color: #555;
          margin-bottom: 32px;
        }
        .purchase-actions {
          display: flex;
          gap: 16px;
          margin-bottom: 40px;
        }
        .quantity-selector {
          display: flex;
          align-items: center;
          background: #f5f5f5;
          border-radius: 16px;
          padding: 8px;
        }
        .quantity-selector button {
          width: 40px;
          height: 40px;
          border: none;
          background: white;
          border-radius: 12px;
          font-size: 20px;
          font-weight: 600;
          cursor: pointer;
        }
        .quantity-selector span {
          width: 40px;
          text-align: center;
          font-weight: 700;
        }
        .add-to-cart-btn {
          flex: 1;
          background: var(--leaf-green);
          color: white;
          border: none;
          border-radius: 16px;
          font-weight: 700;
          font-size: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          cursor: pointer;
          transition: transform 0.2s;
        }
        .add-to-cart-btn:hover {
          transform: scale(1.02);
        }
        .wishlist-btn {
          width: 56px;
          height: 56px;
          border-radius: 16px;
          border: 1px solid #eee;
          background: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: #999;
        }
        .benefits-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
          border-top: 1px solid #eee;
          padding-top: 32px;
          margin-bottom: 32px;
        }
        .benefit {
          display: flex;
          gap: 12px;
          align-items: center;
          color: var(--leaf-green);
        }
        .benefit strong {
          display: block;
          color: var(--text-main);
          font-size: 14px;
        }
        .benefit span {
          color: #888;
          font-size: 12px;
        }
        .nutritional-section h3 {
          font-size: 16px;
          margin-bottom: 16px;
        }
        .nutrition-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
        }
        .nutrition-item {
          background: #f9f9f9;
          padding: 12px;
          border-radius: 12px;
          text-align: center;
        }
        .nutrition-item .label {
          display: block;
          font-size: 11px;
          color: #888;
          margin-bottom: 4px;
        }
        .nutrition-item .value {
          font-weight: 700;
          color: var(--text-main);
          font-size: 14px;
        }
        .related-section h2 {
          font-size: 24px;
          margin-bottom: 32px;
        }
        .related-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
          gap: 32px;
        }
        
        @media (max-width: 900px) {
          .product-main {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
