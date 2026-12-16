'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { gtmRemoveFromCart, trackLocal } from '@/lib/gtm';

export interface CartItem {
  id: string; // Um id único gerado para a variação no carrinho (ex: "produto1-vendor2-500g")
  productId: string;
  vendorId: string;
  producerId?: string; // id real do produtor — usado pra travar contra 2 fretes (ver cartFairGuard.ts)
  cep?: string | null; // CEP do Ponto de Venda do produtor no momento da compra
  title: string;
  price: number;
  unit: string;
  quantity: number;
  imageUrl: string;
  producer: string;
  variationName?: string; // ex: "500g"
}

interface CartContextType {
  items: CartItem[];
  addToCart: (item: Omit<CartItem, 'id'>) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, delta: number) => void;
  clearCart: () => void;
  subtotal: number;
  totalItems: number;
  isLoaded: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('feira_cart');
      if (saved) {
        setItems(JSON.parse(saved));
      }
    } catch (e) {
      console.error('Error loading cart from localStorage', e);
    }
    setIsLoaded(true);
  }, []);

  // Save to localStorage on change
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('feira_cart', JSON.stringify(items));
      // Sync older checkout localStorage compatibility if needed
      localStorage.setItem('cart', JSON.stringify(items));
    }
  }, [items, isLoaded]);

  const addToCart = (newItem: Omit<CartItem, 'id'>) => {
    setItems(prev => {
      // Cria um ID único combinando produto, vendedor e variação (se existir)
      const uniqueId = `${newItem.productId}-${newItem.vendorId}-${newItem.variationName || 'default'}`;
      
      const existing = prev.find(item => item.id === uniqueId);
      if (existing) {
        return prev.map(item => 
          item.id === uniqueId 
            ? { ...item, quantity: item.quantity + newItem.quantity }
            : item
        );
      }
      
      return [...prev, { ...newItem, id: uniqueId }];
    });
  };

  const removeFromCart = (id: string) => {
    // Side effects fora do state updater (updater deve ser puro)
    const removed = items.find(item => item.id === id);
    if (removed) {
      gtmRemoveFromCart({ item_id: removed.productId, item_name: removed.title, item_brand: removed.producer, price: removed.price, quantity: removed.quantity });
      trackLocal({ event_type: 'remove_from_cart', product_id: removed.productId, product_name: removed.title, producer_id: removed.producerId, quantity: removed.quantity, price: removed.price });
    }
    setItems(prev => prev.filter(item => item.id !== id));
  };

  const updateQuantity = (id: string, delta: number) => {
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        const newQuantity = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQuantity };
      }
      return item;
    }));
  };

  const clearCart = () => setItems([]);

  const subtotal = items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const totalItems = items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider value={{
      items,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      subtotal,
      totalItems,
      isLoaded
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
