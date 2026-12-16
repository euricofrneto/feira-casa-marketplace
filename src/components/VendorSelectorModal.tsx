'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import styles from './VendorSelectorModal.module.css';
import { X, Star, ShoppingCart, Store, Leaf, Clock, MapPin, Heart } from 'lucide-react';
import { useCart, type CartItem } from '@/context/CartContext';
import { findConflictingCep, normalizeCep } from '@/lib/cartFairGuard';
import FairConflictModal from './FairConflictModal';
import AddToListButton from './account/AddToListButton';
import { useFavorites } from '@/hooks/useFavorites';

const Map = dynamic(() => import('./Map'), {
  ssr: false,
  loading: () => <div style={{width: '100%', height: '100%', background: '#f5f5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '16px'}}>Carregando mapa...</div>
});

interface VendorTag {
  label: string;
  icon: 'leaf' | 'clock';
}

interface Vendor {
  id: string;
  name: string;
  rating: number;
  price: number;
  unit: string;
  fair: string;
  stock: string;
  lat?: number;
  lng?: number;
  tags?: VendorTag[];
}

interface VendorSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  productImage?: string;
  productDescription?: string;
  vendors: any[];
  isDirectVendor?: boolean;
  preSelectedVendorId?: string;
  isVariable?: boolean;
  variations?: any[];
  productId?: string; // id real do produto — sem isso, cai no nome como fallback (comportamento antigo)
  fairGuardCep?: string | null; // CEP do produtor — habilita a trava de "feira diferente"
}

const VendorSelectorModal: React.FC<VendorSelectorModalProps> = ({
  isOpen,
  onClose,
  productName,
  productImage,
  productDescription,
  vendors,
  isDirectVendor = false,
  preSelectedVendorId,
  isVariable,
  variations,
  productId,
  fairGuardCep,
}) => {
  const [selectedVendor, setSelectedVendor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedName, setSelectedName] = useState<string>('');
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [selectedVariationObj, setSelectedVariationObj] = useState<any>(null);
  const { isFavorite: isFav, toggle: toggleFavorite } = useFavorites();
  const isFavorite = !!productId && isFav('product', productId);
  const [pendingItem, setPendingItem] = useState<Omit<CartItem, 'id'> | null>(null);
  const { items, addToCart, clearCart } = useCart();

  useEffect(() => {
    if (isOpen) {
      if (isDirectVendor && preSelectedVendorId) {
        setSelectedVendor(preSelectedVendorId);
      } else if (vendors.length > 0 && !selectedVendor) {
        setSelectedVendor(vendors[0].id);
      }
      setQuantity(1);
      setSelectedName('');
      setSelectedOption('');
      setSelectedVariationObj(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const activeVendor = vendors.find(v => v.id === selectedVendor);

  const renderIcon = (iconName: string) => {
    switch(iconName) {
      case 'leaf': return <Leaf size={14} />;
      case 'clock': return <Clock size={14} />;
      default: return null;
    }
  };

  // Derived data for dropdowns
  const uniqueNames = isVariable && variations ? Array.from(new Set(variations.map((v: any) => v.name).filter(Boolean))) : [];
  const availableOptions = isVariable && variations 
    ? (uniqueNames.length > 0 && selectedName 
        ? variations.filter((v: any) => v.name === selectedName) 
        : (uniqueNames.length === 0 ? variations : []))
    : [];

  const handleNameChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedName(e.target.value);
    setSelectedOption('');
    setSelectedVariationObj(null);
  };

  const handleOptionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSelectedOption(val);
    if (isVariable && variations) {
      const found = variations.find((v: any) => {
        if (uniqueNames.length > 0) {
          return v.name === selectedName && `${v.amount} ${v.unit}` === val;
        }
        return `${v.amount} ${v.unit}` === val;
      });
      setSelectedVariationObj(found || null);
    }
  };

  const handleClear = () => {
    setSelectedName('');
    setSelectedOption('');
    setSelectedVariationObj(null);
  };

  // Determine base price
  let basePrice = activeVendor ? activeVendor.price : 0;
  if (isVariable && selectedVariationObj && selectedVariationObj.price) {
    basePrice = parseFloat(selectedVariationObj.price) || basePrice;
  }
  
  const currentPrice = basePrice * quantity;

  // Price range for display
  let priceDisplay = activeVendor ? `R$ ${activeVendor.price.toFixed(2)}` : '';
  if (isVariable && variations && variations.length > 0) {
    const prices = variations.map((v: any) => parseFloat(v.price)).filter((p: number) => !isNaN(p));
    if (prices.length > 0) {
      const minPrice = Math.min(...prices);
      const maxPrice = Math.max(...prices);
      if (minPrice !== maxPrice) {
        priceDisplay = `R$ ${minPrice.toFixed(2)} – R$ ${maxPrice.toFixed(2)}`;
      } else {
        priceDisplay = `R$ ${minPrice.toFixed(2)}`;
      }
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        
        {/* Left Side: Large Image */}
        <div className={styles.imagePane}>
          {productImage ? (
             <img src={productImage} alt={productName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
             <div className={styles.noImagePlaceholder}>Sem imagem</div>
          )}
        </div>

        {/* Right Side: Info & Actions */}
        <div className={styles.infoPane}>
          <header className={styles.header}>
            <button 
              className={`${styles.btnClose} ${styles.btnFavorite}`} 
              onClick={() => { if (productId) toggleFavorite('product', productId); }} 
              aria-label="Favoritar"
            >
              <Heart size={20} fill={isFavorite ? '#e91e63' : 'none'} color={isFavorite ? '#e91e63' : 'currentColor'} />
            </button>
            <button className={styles.btnClose} onClick={onClose} aria-label="Fechar">
              <X size={24} />
            </button>
          </header>

          <div className={styles.productHeader}>
            <h2 className={styles.productTitle}>{productName}</h2>
            {productDescription && <p className={styles.description}>{productDescription}</p>}
            {isDirectVendor && activeVendor && (activeVendor.name || activeVendor.fair) && (
              <div className={styles.topFairBadge}>
                {activeVendor.name && (
                  <>
                    <Store size={14} />
                    <span>{activeVendor.name}</span>
                  </>
                )}
                {activeVendor.name && activeVendor.fair && <span> · </span>}
                {activeVendor.fair && (
                  <>
                    <MapPin size={14} />
                    <span>{activeVendor.fair}</span>
                  </>
                )}
              </div>
            )}
          </div>

            <div className={styles.infoScrollArea}>
              {/* Product Price/Variations Area */}
              {!isVariable ? (
                <div className={styles.priceRow}>
                  <strong className={styles.price}>R$ {currentPrice.toFixed(2)}</strong>
                  <span className={styles.unit}>/ {activeVendor?.unit}</span>
                </div>
              ) : (
                <div className={styles.wooCommerceFilters}>
                  <div className={styles.priceRangeDisplay}>
                    {priceDisplay} <span className={styles.priceUnit}>/ {activeVendor?.unit}</span>
                  </div>

                  {uniqueNames.length > 0 && (
                    <div className={styles.filterRow}>
                      <label className={styles.filterLabel}>Opções De Produto</label>
                      <div className={styles.filterRowWithClear}>
                        <select className={styles.filterSelect} value={selectedName} onChange={handleNameChange}>
                          <option value="">Escolha uma opção</option>
                          {uniqueNames.map((name: any, idx) => (
                            <option key={idx} value={name}>{name}</option>
                          ))}
                        </select>
                        {selectedName && (
                          <button className={styles.btnClear} onClick={handleClear}>
                            <X size={14} /> Limpar
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className={styles.filterRow}>
                    <label className={styles.filterLabel}>Quantidade</label>
                    <div className={styles.filterRowWithClear}>
                      <select 
                        className={styles.filterSelect} 
                        value={selectedOption} 
                        onChange={handleOptionChange}
                        disabled={!selectedName && uniqueNames.length > 0}
                      >
                        <option value="">Escolha uma opção</option>
                        {availableOptions.map((v: any, idx: number) => (
                          <option key={idx} value={`${v.amount} ${v.unit}`}>{v.amount} {v.unit}</option>
                        ))}
                      </select>
                      {selectedOption && (
                        <button className={styles.btnClear} onClick={handleClear}>
                          <X size={14} /> Limpar
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {selectedVariationObj && (
                    <div className={styles.selectedPriceDisplay}>
                      R$ {parseFloat(selectedVariationObj.price).toFixed(2)} / {activeVendor?.unit}
                    </div>
                  )}
                </div>
              )}

              <div className={styles.quantitySection}>
                <label className={styles.filterLabel}>Quantidade</label>
                <div className={styles.quantityControlInline}>
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
                  <span>{quantity}</span>
                  <button onClick={() => setQuantity(quantity + 1)}>+</button>
                </div>
              </div>

            {!isDirectVendor ? (
              <>
                <h3 className={styles.sectionSubtitle}>Opções de feirantes</h3>
                <div className={styles.vendorList}>
                  {vendors.map(vendor => (
                    <div 
                      key={vendor.id} 
                      className={`${styles.vendorCard} ${selectedVendor === vendor.id ? styles.selected : ''}`}
                      onClick={() => setSelectedVendor(vendor.id)}
                    >
                      <div className={styles.vendorInfo}>
                        <div className={styles.nameRow}>
                          <Store size={16} className={styles.vendorIcon} />
                          <h4>{vendor.name}</h4>
                          <div className={styles.rating}>
                            <Star size={12} fill="#fbbc04" stroke="none" />
                            <span>{vendor.rating}</span>
                          </div>
                        </div>
                        <p className={styles.fairName}>{vendor.fair}</p>
                        
                        {vendor.tags && vendor.tags.length > 0 && (
                          <div className={styles.tagsContainer}>
                            {vendor.tags.map((tag: any, idx: number) => (
                              <span key={idx} className={styles.tagBadge}>
                                {renderIcon(tag.icon)} {tag.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      
                      <div className={styles.priceCol}>
                        <strong className={styles.price}>R$ {currentPrice.toFixed(2)}</strong>
                        <span className={styles.priceLabel}>Total ({quantity} {selectedVariationObj ? selectedVariationObj.unit : vendor.unit})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              // Direct Vendor Mode
              activeVendor && (
                <div className={styles.directVendorBox}>
                  <div className={styles.directPriceRow}>
                     <strong className={styles.largePrice}>R$ {currentPrice.toFixed(2)}</strong>
                     <span className={styles.largePriceUnit}>Total ({quantity} {selectedVariationObj ? selectedVariationObj.unit : activeVendor.unit})</span>
                  </div>
                  {activeVendor.tags && activeVendor.tags.length > 0 && (
                    <div className={styles.tagsContainer}>
                      {activeVendor.tags.map((tag: any, idx: number) => (
                        <span key={idx} className={styles.tagBadge}>
                          {renderIcon(tag.icon)} {tag.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Map Area */}
            {activeVendor && activeVendor.lat && activeVendor.lng && (
              <div className={styles.mapSection}>
                <div className={styles.mapHeader}>
                  <MapPin size={16} /> Localização da Banca
                </div>
                <div className={styles.mapContainer}>
                  <Map lat={activeVendor.lat} lng={activeVendor.lng} vendorName={activeVendor.name} />
                </div>
              </div>
            )}
          </div>
          
          <footer className={styles.footer}>
            <AddToListButton
              productId={productId}
              title={productName}
              quantity={quantity}
              className={styles.btnList}
            />
            <button
              className={styles.btnAdd}
              disabled={!selectedVendor || (isVariable && !selectedVariationObj)}
              onClick={() => {
                const finalUnit = selectedVariationObj ? selectedVariationObj.unit : (activeVendor?.unit || 'unidade');
                const newItem: Omit<CartItem, 'id'> = {
                  productId: productId || productName,
                  vendorId: selectedVendor as string,
                  producerId: selectedVendor as string,
                  cep: fairGuardCep,
                  title: productName,
                  price: currentPrice / quantity, // base price per unit
                  unit: finalUnit,
                  quantity: quantity,
                  imageUrl: productImage || '/images/default-product.png',
                  producer: activeVendor?.name || 'Produtor',
                  variationName: selectedVariationObj ? `${selectedVariationObj.amount} ${selectedVariationObj.unit}` : undefined
                };

                const conflict = findConflictingCep(items, fairGuardCep);
                if (conflict) {
                  setPendingItem(newItem);
                  return;
                }

                addToCart(newItem);
                alert('Item adicionado ao carrinho com sucesso!');
                onClose();
              }}
            >
              <ShoppingCart size={18} />
              Adicionar ao carrinho
            </button>
          </footer>

        </div>
      </div>

      {pendingItem && (
        <FairConflictModal
          conflictingItems={items.filter((i) => normalizeCep(i.cep) !== normalizeCep(pendingItem.cep))}
          onCancel={() => setPendingItem(null)}
          onReplace={() => {
            clearCart();
            addToCart(pendingItem);
            setPendingItem(null);
            alert('Item adicionado ao carrinho com sucesso!');
            onClose();
          }}
        />
      )}
    </div>
  );
};

export default VendorSelectorModal;
