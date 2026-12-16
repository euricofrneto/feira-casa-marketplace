'use client';

import React, { useState } from 'react';
import Header from '@/components/Header';
import {
  Search, Filter, ShoppingCart, Package, Leaf, ChevronDown, Eye,
  Building2, Phone, Star, Plus, Minus, ArrowRight, Tag, Download
} from 'lucide-react';
import Modal from '@/components/admin/Modal';

interface B2BProduct {
  id: number;
  name: string;
  vendor: string;
  category: string;
  image: string;
  unitPrice: number;
  minOrder: number;
  unit: string;
  organic: boolean;
  stock: number;
  rating: number;
  description: string;
}

const products: B2BProduct[] = [
  { id: 1, name: 'Tomate Italiano (cx 10kg)', vendor: 'Fazenda São João', category: 'Hortifruti', image: 'https://images.unsplash.com/photo-1590644365607-1c5a519a7a37?q=80&w=400', unitPrice: 89.00, minOrder: 1, unit: 'caixa', organic: false, stock: 45, rating: 4.8, description: 'Tomate italiano selecionado, padrão premium para restaurantes.' },
  { id: 2, name: 'Alface Americana (cx 24 pés)', vendor: 'Horta Verde', category: 'Verduras', image: 'https://images.unsplash.com/photo-1556801712-76c8225d36ad?q=80&w=400', unitPrice: 72.00, minOrder: 2, unit: 'caixa', organic: true, stock: 30, rating: 4.9, description: 'Alface orgânica, ideal para bufês e restaurantes.' },
  { id: 3, name: 'Mel Silvestre (caixa 12x500ml)', vendor: 'Apiário Flores', category: 'Empório', image: 'https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?q=80&w=400', unitPrice: 312.00, minOrder: 1, unit: 'caixa', organic: true, stock: 18, rating: 5.0, description: 'Mel artesanal puro em embalagem para food service.' },
  { id: 4, name: 'Banana Prata (engrado 18kg)', vendor: 'Sítio Bom Fruto', category: 'Frutas', image: 'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?q=80&w=400', unitPrice: 135.00, minOrder: 1, unit: 'engrado', organic: false, stock: 60, rating: 4.7, description: 'Banana prata de qualidade superior, já climatizada.' },
  { id: 5, name: 'Ovos Caipira (caixa 30 dúz.)', vendor: 'Granja Feliz', category: 'Ovos', image: 'https://images.unsplash.com/photo-1569254994521-ddb5445ec697?q=80&w=400', unitPrice: 450.00, minOrder: 1, unit: 'caixa', organic: true, stock: 12, rating: 4.8, description: 'Ovos caipiras certificados, gemas laranja intensa.' },
  { id: 6, name: 'Queijo Minas (caixa 6x400g)', vendor: 'Laticínios Serrano', category: 'Laticínios', image: 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?q=80&w=400', unitPrice: 174.00, minOrder: 2, unit: 'caixa', organic: false, stock: 25, rating: 4.9, description: 'Queijo frescal artesanal, ideal para cardápios gourmet.' },
];

const categories = ['Todos', 'Hortifruti', 'Verduras', 'Frutas', 'Empório', 'Ovos', 'Laticínios'];

export default function B2BCatalogoPage() {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Todos');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [viewProduct, setViewProduct] = useState<B2BProduct | null>(null);

  const filtered = products.filter(p =>
    (activeCategory === 'Todos' || p.category === activeCategory) &&
    (search === '' || p.name.toLowerCase().includes(search.toLowerCase()))
  );

  const updateCart = (id: number, delta: number) => {
    setCart(c => {
      const current = c[id] || 0;
      const product = products.find(p => p.id === id)!;
      const newQty = Math.max(0, current + delta);
      if (newQty === 0) {
        const { [id]: _, ...rest } = c;
        return rest;
      }
      return { ...c, [id]: newQty };
    });
  };

  const cartCount = Object.values(cart).reduce((a, v) => a + v, 0);
  const cartTotal = Object.entries(cart).reduce((a, [id, qty]) => {
    const p = products.find(x => x.id === Number(id));
    return a + (p ? p.unitPrice * qty : 0);
  }, 0);

  return (
    <div className="min-h-screen bg-[#faf9f4]">
      <Header />
      <main className="pt-20">

        {/* Hero */}
        <div className="bg-gray-900 text-white py-14 px-6">
          <div className="max-w-screen-xl mx-auto">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <span className="text-[11px] font-black text-green-400 uppercase tracking-widest mb-3 block">PORTAL B2B ATACADO</span>
                <h1 className="text-[40px] font-black leading-tight tracking-tight mb-3">Catálogo de Atacado</h1>
                <p className="text-white/60 font-medium max-w-lg">Produtos frescos em escala para restaurantes, mercearias e estabelecimentos alimentícios. Preços especiais para CNPJ.</p>
              </div>
              <div className="flex gap-4">
                <button className="px-6 py-4 bg-white/10 text-white rounded-[20px] font-bold border border-white/20 flex items-center gap-2 hover:bg-white/20 transition-all">
                  <Download size={18} />
                  Tabela de Preços
                </button>
                <button className="px-6 py-4 bg-[#125d30] text-white rounded-[20px] font-bold hover:bg-green-800 transition-all flex items-center gap-2">
                  <Building2 size={18} />
                  Minha Conta
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-screen-xl mx-auto px-6 py-8">

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-4 mb-8">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} type="text" placeholder="Buscar produto..."
                className="w-full pl-14 pr-6 py-4 bg-white border border-gray-200 rounded-[20px] outline-none font-bold text-sm focus:border-green-600/30 transition-all shadow-sm" />
            </div>
            <button className="px-6 py-4 bg-white border border-gray-200 rounded-[20px] font-bold text-gray-500 flex items-center gap-2 hover:text-gray-900 transition-all shadow-sm">
              <Filter size={18} /> Filtros
            </button>
          </div>

          {/* Category chips */}
          <div className="flex gap-3 overflow-x-auto pb-3 mb-8">
            {categories.map(cat => (
              <button key={cat} onClick={() => setActiveCategory(cat)}
                className={`px-5 py-2.5 rounded-full font-bold text-sm whitespace-nowrap transition-all ${activeCategory === cat ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:border-gray-900'}`}>
                {cat}
              </button>
            ))}
          </div>

          {/* Products Table-style */}
          <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden mb-8">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-50 bg-gray-50/50">
                    <th className="text-left px-8 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Produto</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Categoria</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Pedido Mín.</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Preço/Un.</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Quantidade</th>
                    <th className="text-left px-6 py-5 text-[11px] font-black text-gray-400 uppercase tracking-widest">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.map(product => (
                    <tr key={product.id} className="hover:bg-gray-50/30 transition-colors">
                      <td className="px-8 py-5">
                        <div className="flex items-center gap-4">
                          <img src={product.image} className="w-14 h-14 rounded-2xl object-cover" alt={product.name} />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-black text-gray-900">{product.name}</p>
                              {product.organic && <span className="px-2 py-0.5 bg-green-50 text-green-700 text-[9px] font-black rounded-full border border-green-200 flex items-center gap-0.5"><Leaf size={9} />Org</span>}
                            </div>
                            <p className="text-xs text-gray-400">{product.vendor}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <span className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs font-bold rounded-xl">{product.category}</span>
                      </td>
                      <td className="px-6 py-5">
                        <p className="font-bold text-gray-700 text-sm">{product.minOrder} {product.unit}</p>
                        <p className="text-[11px] text-gray-400">{product.stock} disp.</p>
                      </td>
                      <td className="px-6 py-5">
                        <p className="font-black text-gray-900 text-lg">R$ {product.unitPrice.toFixed(2).replace('.', ',')}</p>
                        <p className="text-[11px] text-gray-400">por {product.unit}</p>
                      </td>
                      <td className="px-6 py-5">
                        <div className="flex items-center gap-2">
                          <button onClick={() => updateCart(product.id, -product.minOrder)} className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-all">
                            <Minus size={14} />
                          </button>
                          <span className="w-10 text-center font-black text-gray-900">{cart[product.id] || 0}</span>
                          <button onClick={() => updateCart(product.id, product.minOrder)} className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center text-gray-600 hover:bg-green-50 hover:text-green-700 transition-all">
                            <Plus size={14} />
                          </button>
                        </div>
                      </td>
                      <td className="px-6 py-5">
                        <button onClick={() => setViewProduct(product)} className="p-2.5 bg-gray-50 rounded-xl text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all">
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Floating cart */}
          {cartCount > 0 && (
            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-8 py-4 rounded-full shadow-2xl flex items-center gap-6">
              <div className="flex items-center gap-2">
                <ShoppingCart size={20} />
                <span className="font-black">{cartCount} itens</span>
              </div>
              <div className="w-px h-6 bg-white/20" />
              <span className="font-black text-lg">R$ {cartTotal.toFixed(2).replace('.', ',')}</span>
              <button className="px-5 py-2 bg-[#125d30] text-white rounded-full font-black text-sm flex items-center gap-2 hover:bg-green-700 transition-all">
                Finalizar Pedido <ArrowRight size={16} />
              </button>
            </div>
          )}

          {/* MODAL: Ver Produto */}
          <Modal isOpen={!!viewProduct} onClose={() => setViewProduct(null)} title={viewProduct?.name ?? ''}>
            {viewProduct && (
              <div className="space-y-5">
                <img src={viewProduct.image} className="w-full h-48 object-cover rounded-[24px]" alt={viewProduct.name} />
                <div className="flex items-center gap-2">
                  {viewProduct.organic && <span className="px-3 py-1 bg-green-50 text-green-700 text-xs font-black rounded-full flex items-center gap-1"><Leaf size={12} />Orgânico</span>}
                  <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs font-bold rounded-full">{viewProduct.category}</span>
                  <span className="flex items-center gap-1 text-xs font-black text-yellow-600 ml-auto"><Star size={12} />{viewProduct.rating}</span>
                </div>
                <p className="text-gray-600 font-medium">{viewProduct.description}</p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Preço/Un.', value: `R$ ${viewProduct.unitPrice.toFixed(2)}` },
                    { label: 'Pedido Mín.', value: `${viewProduct.minOrder} ${viewProduct.unit}` },
                    { label: 'Estoque', value: `${viewProduct.stock} un.` },
                  ].map(({ label, value }) => (
                    <div key={label} className="p-4 bg-gray-50 rounded-[20px] text-center">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{label}</p>
                      <p className="font-black text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <button onClick={() => updateCart(viewProduct.id, -viewProduct.minOrder)} className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center hover:bg-gray-200 transition-all"><Minus size={16} /></button>
                    <span className="flex-1 text-center font-black text-gray-900 text-xl">{cart[viewProduct.id] || 0}</span>
                    <button onClick={() => updateCart(viewProduct.id, viewProduct.minOrder)} className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center hover:bg-green-50 hover:text-green-700 transition-all"><Plus size={16} /></button>
                  </div>
                  <button onClick={() => { updateCart(viewProduct.id, viewProduct.minOrder); setViewProduct(null); }}
                    className="flex-1 py-3 bg-[#125d30] text-white rounded-[20px] font-black shadow-lg hover:bg-green-800 transition-all flex items-center justify-center gap-2">
                    <ShoppingCart size={18} /> Adicionar
                  </button>
                </div>
              </div>
            )}
          </Modal>
        </div>
      </main>
    </div>
  );
}
