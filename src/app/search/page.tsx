'use client';

import { useState, useEffect, useCallback } from 'react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { ProductCard } from '@/components/ProductCard';
import { ChevronDown, Package, Search, MapPinOff, Store } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
const PAGE_SIZE = 6;

type SortOption = 'relevance' | 'price_asc' | 'price_desc' | 'newest';
type DbCategory = { id: string; name: string; slug: string; icon: string | null; parent_id: string | null; };

type SavedRegion = { lat: number; lng: number; radius: number; label?: string };

function getSavedRegion(): SavedRegion | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('feira_region');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return { lat: parsed.lat, lng: parsed.lng, radius: parsed.radius ?? 15, label: parsed.label };
    }
  } catch {}
  return null;
}

export default function SearchResultsPage() {
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);

  // Regra de negócio: fora do raio de entrega, o produto existe mas só é
  // oferecido para retirada no local (frete pra essa distância não compensa).
  const [outOfRadiusProducts, setOutOfRadiusProducts] = useState<any[]>([]);
  const [showingPickupOnly, setShowingPickupOnly] = useState(false);
  const [pickupPage, setPickupPage] = useState(1);
  const [region, setRegion] = useState<SavedRegion | null>(null);

  useEffect(() => {
    setRegion(getSavedRegion());
  }, []);

  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [organicOnly, setOrganicOnly] = useState(false);
  const [localOnly, setLocalOnly] = useState(false);
  const [activeCategories, setActiveCategories] = useState<string[]>([]);
  const [promoOnly, setPromoOnly] = useState(false);
  const [kitOnly, setKitOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('relevance');

  const [allCategories, setAllCategories] = useState<DbCategory[]>([]);

  useEffect(() => {
    fetch('/api/search/categories')
      .then(r => r.json())
      .then(({ categories }) => { if (categories) setAllCategories(categories); })
      .catch(() => {});
  }, []);

  // Init from URL params
  useEffect(() => {
    const cat = searchParams.get('category');
    if (cat === 'organicos') {
      setOrganicOnly(true);
    } else if (cat) {
      setActiveCategories([cat]);
    }

    const tipo = searchParams.get('tipo');
    if (tipo === 'promocoes') {
      setPromoOnly(true);
    } else if (tipo === 'kit') {
      setKitOnly(true);
    }

    const sort = searchParams.get('sort');
    if (sort === 'newest') {
      setSortBy('newest');
    }

    const q = searchParams.get('q');
    if (q) {
      setSearchQuery(q);
    } else {
      setSearchQuery('');
    }
  }, [searchParams]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setShowingPickupOnly(false);
    setOutOfRadiusProducts([]);
    try {
      const hasFilter = searchQuery || activeCategories.length > 0 || organicOnly || promoOnly || kitOnly || priceMin || priceMax;
      if (!hasFilter) {
        setProducts([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      const currentRegion = getSavedRegion();
      setRegion(currentRegion);

      const res = await fetch('/api/search/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          searchQuery,
          activeCategories,
          priceMin,
          priceMax,
          organicOnly,
          promoOnly,
          kitOnly,
          sortBy,
          page,
          pageSize: PAGE_SIZE,
          region: currentRegion,
        }),
      });
      if (!res.ok) throw new Error('Erro na busca');
      const { products: prods, totalCount: total, outOfRadiusProducts: outside } = await res.json();

      setProducts(prods ?? []);
      setTotalCount(total ?? 0);
      setOutOfRadiusProducts(outside ?? []);

      // Outside-radius products are shown inline — no popup needed
    } catch (err) {
      console.error('Error loading products:', err);
      setProducts([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, activeCategories, priceMin, priceMax, organicOnly, promoOnly, kitOnly, sortBy, searchQuery]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [activeCategories, priceMin, priceMax, organicOnly, promoOnly, kitOnly, sortBy, searchQuery]);

  const handleCategoryToggle = (slug: string) => {
    setActiveCategories(prev =>
      prev.includes(slug) ? prev.filter(s => s !== slug) : [...prev, slug]
    );
  };

  const removeCategory = (slug: string) => {
    setActiveCategories(prev => prev.filter(s => s !== slug));
  };

  const clearAllFilters = () => {
    setActiveCategories([]);
    setPriceMin('');
    setPriceMax('');
    setOrganicOnly(false);
    setLocalOnly(false);
    setPromoOnly(false);
    setKitOnly(false);
    setSortBy('relevance');
    setPage(1);
  };

  const mapProduct = (p: any, pickupOnly = false) => ({
    id: p.id,
    title: p.title,
    price: p.promotion_price ?? p.price,
    oldPrice: p.promotion_price ? p.price : undefined,
    unit: p.unit,
    imageUrl: p.image_url || '/placeholder.jpg',
    isOrganic: p.is_organic,
    producer: p.producer?.stall_name,
    producerId: p.producer_id,
    description: p.description,
    tags: pickupOnly ? ['Retirada no local'] : undefined,
  });

  const pickupPageSlice = outOfRadiusProducts.slice((pickupPage - 1) * PAGE_SIZE, pickupPage * PAGE_SIZE);
  const displayedProducts = showingPickupOnly ? pickupPageSlice : products;
  const displayedTotal = showingPickupOnly ? outOfRadiusProducts.length : totalCount;
  const displayedPage = showingPickupOnly ? pickupPage : page;
  const setDisplayedPage = showingPickupOnly ? setPickupPage : setPage;
  const totalPages = Math.ceil(displayedTotal / PAGE_SIZE);

  const handleShowPickupResults = () => {
    setShowingPickupOnly(true);
    setPickupPage(1);
  };

  const handleBackToDeliveryResults = () => {
    setShowingPickupOnly(false);
  };

  const getPageButtons = () => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | '...')[] = [];
    pages.push(1);
    if (displayedPage > 3) pages.push('...');
    for (let p = Math.max(2, displayedPage - 1); p <= Math.min(totalPages - 1, displayedPage + 1); p++) {
      pages.push(p);
    }
    if (displayedPage < totalPages - 2) pages.push('...');
    pages.push(totalPages);
    return pages;
  };

  const sortLabel: Record<SortOption, string> = {
    relevance: 'Mais Relevantes',
    price_asc: 'Menor Preço',
    price_desc: 'Maior Preço',
    newest: 'Mais Recentes',
  };

  return (
    <div className="search-page">
      <Header />


<main className="container">
        <section className="search-header">
          <div className="breadcrumb">Home / Busca</div>
          
          <div className="search-bar-container">
            <Search size={20} className="search-icon" color="#707a6f" />
            <input 
              type="text" 
              placeholder="Buscar produtos, produtores ou categorias..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="main-search-input"
            />
          </div>

          <div className="title-row">
            <h1>Resultados {searchQuery ? `para "${searchQuery}"` : 'de Busca'}</h1>
            <p className="results-count">
              {loading
                ? 'Carregando...'
                : `${displayedTotal} produto${displayedTotal !== 1 ? 's' : ''} encontrado${displayedTotal !== 1 ? 's' : ''}`}
            </p>
          </div>

          {showingPickupOnly && (
            <div className="pickup-banner">
              <Store size={16} />
              <span>
                Mostrando produtos fora da sua área de entrega ({region?.label ?? 'sua região'}) — disponíveis apenas para retirada no local.
              </span>
              <button onClick={handleBackToDeliveryResults}>Voltar</button>
            </div>
          )}
        </section>

        <div className="content-layout">
          <aside className="filters-sidebar">
            <div className="filter-group">
              <h3 className="filter-title">Categorias</h3>
              <div className="filter-options">
                {allCategories.filter(c => !c.parent_id).map(cat => {
                  const isActive = activeCategories.includes(cat.slug);
                  const subcats = allCategories.filter(c => c.parent_id === cat.id);
                  return (
                    <div key={cat.id}>
                      <label className="filter-checkbox">
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={() => handleCategoryToggle(cat.slug)}
                        />
                        <span>{cat.icon ? `${cat.icon} ` : ''}{cat.name}</span>
                      </label>
                      {isActive && subcats.length > 0 && (
                        <div style={{ paddingLeft: 20, marginTop: 4 }}>
                          {subcats.map(sub => (
                            <label key={sub.id} className="filter-checkbox">
                              <input
                                type="checkbox"
                                checked={activeCategories.includes(sub.slug)}
                                onChange={() => handleCategoryToggle(sub.slug)}
                              />
                              <span style={{ fontSize: '0.85em' }}>{sub.name}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="filter-group">
              <h3 className="filter-title">Preço</h3>
              <div className="price-inputs">
                <input
                  type="number"
                  placeholder="Min"
                  value={priceMin}
                  onChange={e => setPriceMin(e.target.value)}
                />
                <input
                  type="number"
                  placeholder="Max"
                  value={priceMax}
                  onChange={e => setPriceMax(e.target.value)}
                />
              </div>
            </div>

            <div className="filter-group">
              <h3 className="filter-title">Selo e Origem</h3>
              <div className="filter-options">
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={organicOnly}
                    onChange={e => setOrganicOnly(e.target.checked)}
                  />
                  <span>Apenas Orgânicos</span>
                </label>
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={localOnly}
                    onChange={e => setLocalOnly(e.target.checked)}
                  />
                  <span>Produção Local (SP)</span>
                </label>
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={promoOnly}
                    onChange={e => setPromoOnly(e.target.checked)}
                  />
                  <span>Apenas Promoções</span>
                </label>
                <label className="filter-checkbox">
                  <input
                    type="checkbox"
                    checked={kitOnly}
                    onChange={e => setKitOnly(e.target.checked)}
                  />
                  <span>Kits Completos</span>
                </label>
              </div>
            </div>

            {(activeCategories.length > 0 || priceMin || priceMax || organicOnly || promoOnly || kitOnly) && (
              <button className="clear-btn" onClick={clearAllFilters}>
                Limpar filtros
              </button>
            )}
          </aside>

          <section className="results-section">
            <div className="results-toolbar">
              <div className="active-chips">
                {activeCategories.map(slug => {
                  const cat = allCategories.find(c => c.slug === slug);
                  return (
                    <div key={slug} className="chip">
                      {cat?.name ?? slug}
                      <span className="close" onClick={() => removeCategory(slug)}>×</span>
                    </div>
                  );
                })}
                {organicOnly && (
                  <div className="chip">
                    Orgânicos
                    <span className="close" onClick={() => setOrganicOnly(false)}>×</span>
                  </div>
                )}
                {promoOnly && (
                  <div className="chip">
                    Promoções
                    <span className="close" onClick={() => setPromoOnly(false)}>×</span>
                  </div>
                )}
                {kitOnly && (
                  <div className="chip">
                    Kits
                    <span className="close" onClick={() => setKitOnly(false)}>×</span>
                  </div>
                )}
              </div>
              <div className="sort-dropdown">
                <span>Ordenar por: </span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as SortOption)}
                  className="sort-select"
                >
                  <option value="relevance">Mais Relevantes</option>
                  <option value="price_asc">Menor Preço</option>
                  <option value="price_desc">Maior Preço</option>
                  <option value="newest">Mais Recentes</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            {loading ? (
              <div className="loading-grid">
                {[1, 2, 3, 4, 5, 6].map(i => (
                  <div key={i} className="skeleton-card" />
                ))}
              </div>
            ) : (!searchQuery && activeCategories.length === 0 && !organicOnly && !promoOnly && !kitOnly && !priceMin && !priceMax) ? (
              <div className="empty-state">
                <Search size={64} color="#bfc9bd" />
                <h2>O que você quer colher hoje?</h2>
                <p>Use a barra de busca acima ou os filtros ao lado para encontrar produtos, feirantes ou categorias.</p>
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="empty-state">
                {outOfRadiusProducts.length > 0 ? (
                  <>
                    <MapPinOff size={64} color="#bfc9bd" />
                    <h2>Encontramos, mas fora da sua área de entrega</h2>
                    <p>
                      Existe{outOfRadiusProducts.length > 1 ? 'm' : ''} {outOfRadiusProducts.length} resultado{outOfRadiusProducts.length > 1 ? 's' : ''} para essa busca,
                      só que fora do seu raio de entrega — o frete ficaria caro demais para compensar.
                    </p>
                    <button className="clear-btn-lg" onClick={handleShowPickupResults}>
                      Ver para retirada no local
                    </button>
                  </>
                ) : (
                  <>
                    <Package size={64} color="#bfc9bd" />
                    <h2>Nenhum produto encontrado</h2>
                    <p>Tente outros filtros ou categorias</p>
                    <button className="clear-btn-lg" onClick={clearAllFilters}>
                      Limpar filtros
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="products-grid">
                {displayedProducts.map(p => (
                  <ProductCard key={p.id} {...mapProduct(p, showingPickupOnly)} />
                ))}
              </div>
            )}

            {!loading && totalPages > 1 && (
              <div className="pagination">
                {getPageButtons().map((p, i) =>
                  p === '...' ? (
                    <span key={`dots-${i}`} className="dots">...</span>
                  ) : (
                    <button
                      key={p}
                      className={`page-btn${displayedPage === p ? ' active' : ''}`}
                      onClick={() => setDisplayedPage(p as number)}
                    >
                      {p}
                    </button>
                  )
                )}
              </div>
            )}

            {/* Produtos fora do raio — exibidos sempre em seção separada */}
            {!loading && !showingPickupOnly && outOfRadiusProducts.length > 0 && (
              <div className="outside-radius-section">
                <div className="outside-radius-header">
                  <MapPinOff size={18} />
                  <div>
                    <strong>
                      Fora da sua área de entrega ({region?.label ?? 'sua região'})
                    </strong>
                    <span>Disponíveis apenas para retirada no local</span>
                  </div>
                </div>
                <div className="products-grid">
                  {outOfRadiusProducts.slice(0, PAGE_SIZE).map(p => (
                    <ProductCard key={p.id} {...mapProduct(p, true)} />
                  ))}
                </div>
                {outOfRadiusProducts.length > PAGE_SIZE && (
                  <button className="outside-radius-btn" onClick={handleShowPickupResults}>
                    Ver todos os {outOfRadiusProducts.length} produtos fora do raio →
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />

      <style jsx>{`
        .search-page {
          min-height: 100vh;
          background-color: var(--color-background, #fff8f5);
        }
        .container {
          max-width: 1400px;
          margin: 0 auto;
          padding: 40px 20px;
        }
        .search-header {
          margin-bottom: 40px;
        }
        .breadcrumb {
          font-size: 13px;
          color: var(--color-outline, #707a6f);
          margin-bottom: 24px;
        }
        .search-bar-container {
          display: flex;
          align-items: center;
          background: white;
          border: 1px solid var(--color-outline-variant, #bfc9bd);
          border-radius: 16px;
          padding: 0 16px;
          margin-bottom: 24px;
          transition: all 0.2s;
        }
        .search-bar-container:focus-within {
          border-color: var(--color-primary, #0b612e);
          box-shadow: 0 4px 12px rgba(11, 97, 46, 0.05);
        }
        .main-search-input {
          flex: 1;
          border: none;
          outline: none;
          padding: 16px 12px;
          font-size: 16px;
          color: #1b1c19;
          background: transparent;
        }
        .title-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
        }
        h1 {
          font-size: 32px;
          color: #1b1c19;
        }
        h1 span {
          color: var(--color-primary, #0b612e);
        }
        .results-count {
          color: var(--color-outline, #707a6f);
          font-weight: 500;
        }
        .content-layout {
          display: grid;
          grid-template-columns: 280px 1fr;
          gap: 40px;
        }
        .filters-sidebar {
          background: white;
          padding: 24px;
          border-radius: 24px;
          height: fit-content;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.03);
          border: 1px solid var(--color-outline-variant, #bfc9bd);
        }
        .filter-group {
          margin-bottom: 32px;
        }
        .filter-title {
          font-size: 16px;
          font-weight: 700;
          margin-bottom: 16px;
          color: #1b1c19;
        }
        .filter-options {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .filter-checkbox {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 14px;
          color: #555;
          cursor: pointer;
        }
        .filter-checkbox input {
          width: 18px;
          height: 18px;
          accent-color: var(--color-primary, #0b612e);
        }
        .price-inputs {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .price-inputs input {
          padding: 10px;
          border: 1px solid var(--color-outline-variant, #bfc9bd);
          border-radius: 10px;
          font-size: 14px;
          width: 100%;
        }
        .clear-btn {
          width: 100%;
          padding: 10px;
          border-radius: 12px;
          border: 1px solid var(--color-outline-variant, #bfc9bd);
          background: transparent;
          color: var(--color-outline, #707a6f);
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .clear-btn:hover {
          border-color: var(--color-primary, #0b612e);
          color: var(--color-primary, #0b612e);
        }
        .results-toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          flex-wrap: wrap;
          gap: 12px;
        }
        .active-chips {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .chip {
          background: var(--color-surface-container, #feeadc);
          color: var(--color-primary, #0b612e);
          padding: 6px 12px;
          border-radius: 100px;
          font-size: 13px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .close {
          cursor: pointer;
          font-size: 16px;
          line-height: 1;
          opacity: 0.7;
        }
        .close:hover {
          opacity: 1;
        }
        .sort-dropdown {
          font-size: 14px;
          color: #555;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sort-select {
          border: none;
          background: transparent;
          font-size: 14px;
          font-weight: 700;
          color: #1b1c19;
          cursor: pointer;
          outline: none;
        }
        .products-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 24px;
        }
        .loading-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 24px;
        }
        .skeleton-card {
          height: 300px;
          border-radius: 20px;
          background: #e8f0e8;
          animation: pulse 1.5s ease-in-out infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 80px 20px;
          gap: 16px;
          text-align: center;
        }
        .empty-state h2 {
          font-size: 22px;
          font-weight: 700;
          color: #1b1c19;
        }
        .empty-state p {
          color: var(--color-outline, #707a6f);
          font-size: 15px;
        }
        .clear-btn-lg {
          padding: 12px 28px;
          border-radius: 12px;
          border: 2px solid var(--color-primary, #0b612e);
          background: transparent;
          color: var(--color-primary, #0b612e);
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 8px;
        }
        .clear-btn-lg:hover {
          background: var(--color-primary, #0b612e);
          color: white;
        }
        .pagination {
          margin-top: 60px;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
        }
        .page-btn {
          width: 40px;
          height: 40px;
          border-radius: 12px;
          border: 1px solid var(--color-outline-variant, #bfc9bd);
          background: white;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .page-btn:hover {
          border-color: var(--color-primary, #0b612e);
          color: var(--color-primary, #0b612e);
        }
        .page-btn.active {
          background: var(--color-primary, #0b612e);
          color: white;
          border-color: var(--color-primary, #0b612e);
          box-shadow: 0 4px 12px rgba(11, 97, 46, 0.2);
        }
        .dots {
          color: var(--color-outline, #707a6f);
          padding: 0 4px;
        }

        @media (max-width: 1024px) {
          .content-layout {
            grid-template-columns: 1fr;
          }
          .filters-sidebar {
            display: none;
          }
        }

        .outside-radius-section {
          margin-top: 48px;
          padding-top: 32px;
          border-top: 2px dashed #f5a623;
        }
        .outside-radius-header {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          color: #7a4a00;
          margin-bottom: 20px;
        }
        .outside-radius-header svg {
          margin-top: 2px;
          flex-shrink: 0;
          color: #f5a623;
        }
        .outside-radius-header strong {
          display: block;
          font-size: 15px;
          font-weight: 800;
        }
        .outside-radius-header span {
          font-size: 13px;
          opacity: 0.75;
          margin-top: 2px;
          display: block;
        }
        .outside-radius-btn {
          margin-top: 20px;
          display: block;
          background: transparent;
          border: 1.5px solid #f5a623;
          color: #7a4a00;
          border-radius: 12px;
          padding: 10px 20px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .outside-radius-btn:hover {
          background: #fff3e0;
        }
        .pickup-banner {
          display: flex;
          align-items: center;
          gap: 10px;
          background: var(--color-surface-container, #feeadc);
          color: #b8560f;
          padding: 12px 18px;
          border-radius: 14px;
          font-size: 14px;
          font-weight: 600;
          margin-top: 16px;
        }
        .pickup-banner span {
          flex: 1;
        }
        .pickup-banner button {
          background: white;
          border: 1px solid #b8560f;
          color: #b8560f;
          border-radius: 10px;
          padding: 6px 14px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .pickup-banner button:hover {
          background: #b8560f;
          color: white;
        }

      `}</style>
    </div>
  );
}
