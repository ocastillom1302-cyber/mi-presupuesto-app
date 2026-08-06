import React, { useState, useRef } from 'react';
import { Search, X, ShoppingCart, ExternalLink, Loader, AlertCircle, Store, RefreshCw } from 'lucide-react';

export const SodimacSearch = ({ onSelectProduct, onClose }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const inputRef = useRef(null);

  const handleSearch = async () => {
    if (!query.trim() || query.trim().length < 2) {
      setError('Escribe al menos 2 caracteres');
      return;
    }

    setLoading(true);
    setError('');
    setResults([]);
    setSearched(true);

    try {
      const apiUrl = import.meta.env.DEV
        ? `/api/sodimac-search?query=${encodeURIComponent(query)}`
        : `/api/sodimac-search?query=${encodeURIComponent(query)}`;

      const response = await fetch(apiUrl);

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Error ${response.status}`);
      }

      const data = await response.json();

      if (data.products && data.products.length > 0) {
        setResults(data.products);
      } else {
        setError('No se encontraron productos. Intenta con otras palabras clave.');
      }
    } catch (err) {
      console.error('Search error:', err);
      setError('Error al buscar: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  const handleSelect = (product) => {
    onSelectProduct({
      description: product.name,
      unit_price: product.price,
      brand: product.brand || '',
      sku: product.sku || '',
      source: 'Sodimac',
      source_url: product.url || '',
    });
  };

  const formatPrice = (price) => {
    if (!price || price === 0) return 'Sin precio';
    return '$' + Number(price).toLocaleString('es-CL');
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.6)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '20px',
    }}>
      <div style={{
        background: 'var(--bg-secondary, #1a1a2e)',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.1)',
        width: '100%',
        maxWidth: '750px',
        maxHeight: '85vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 50px rgba(0,0,0,0.4)',
      }}>
        {/* Header */}
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #0072CE, #004175)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Store size={20} color="white" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary, #fff)' }}>
                Buscar en Sodimac
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary, #999)', marginTop: '2px' }}>
                Busca materiales y obtén precios actualizados
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '8px',
              color: 'var(--text-secondary, #999)',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Search bar */}
        <div style={{
          padding: '16px 24px',
          display: 'flex',
          gap: '10px',
        }}>
          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(255,255,255,0.06)',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.1)',
            padding: '0 14px',
          }}>
            <Search size={18} color="#666" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder='Ej: "pino 2x3", "cemento 25kg", "clavo 3 pulgadas"...'
              autoFocus
              style={{
                flex: 1,
                background: 'none',
                border: 'none',
                color: 'var(--text-primary, #fff)',
                padding: '12px 10px',
                fontSize: '0.95rem',
                outline: 'none',
              }}
            />
            {query && (
              <button
                onClick={() => { setQuery(''); setResults([]); setSearched(false); setError(''); inputRef.current?.focus(); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#666', padding: '4px' }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            onClick={handleSearch}
            disabled={loading}
            style={{
              background: 'linear-gradient(135deg, #0072CE, #004175)',
              border: 'none',
              borderRadius: '10px',
              color: 'white',
              padding: '12px 20px',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.9rem',
              fontWeight: '600',
              opacity: loading ? 0.7 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {loading ? <Loader size={16} className="spin" /> : <Search size={16} />}
            Buscar
          </button>
        </div>

        {/* Results */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '0 24px 20px',
        }}>
          {loading && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 0', gap: '12px' }}>
              <Loader size={32} className="spin" color="#0072CE" />
              <p style={{ color: '#999', fontSize: '0.9rem' }}>Buscando en Sodimac...</p>
            </div>
          )}

          {error && !loading && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '16px',
              background: 'rgba(255, 100, 100, 0.1)',
              borderRadius: '10px',
              border: '1px solid rgba(255, 100, 100, 0.2)',
              color: '#ff6b6b',
              fontSize: '0.9rem',
            }}>
              <AlertCircle size={18} />
              {error}
            </div>
          )}

          {!loading && !error && searched && results.length === 0 && (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#999' }}>
              <Search size={48} style={{ opacity: 0.3, marginBottom: '12px' }} />
              <p>No se encontraron resultados.</p>
              <p style={{ fontSize: '0.85rem' }}>Prueba con palabras diferentes.</p>
            </div>
          )}

          {results.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <p style={{ color: '#999', fontSize: '0.8rem', margin: '0 0 8px' }}>
                {results.length} producto{results.length !== 1 ? 's' : ''} encontrado{results.length !== 1 ? 's' : ''}
              </p>

              {results.map((product, index) => (
                <div
                  key={index}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '14px',
                    background: 'rgba(255,255,255,0.04)',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.06)',
                    transition: 'all 0.2s ease',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(0, 114, 206, 0.1)';
                    e.currentTarget.style.borderColor = 'rgba(0, 114, 206, 0.3)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)';
                  }}
                >
                  {/* Product image */}
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      style={{
                        width: '60px',
                        height: '60px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                        background: '#fff',
                        flexShrink: 0,
                      }}
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                  ) : (
                    <div style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: '8px',
                      background: 'rgba(255,255,255,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      <ShoppingCart size={24} color="#555" />
                    </div>
                  )}

                  {/* Product info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{
                      margin: 0,
                      fontSize: '0.9rem',
                      color: 'var(--text-primary, #fff)',
                      fontWeight: '500',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                    }}>
                      {product.name}
                    </p>
                    <div style={{ display: 'flex', gap: '10px', marginTop: '4px', flexWrap: 'wrap' }}>
                      {product.brand && (
                        <span style={{ fontSize: '0.75rem', color: '#888' }}>
                          Marca: {product.brand}
                        </span>
                      )}
                      {product.sku && (
                        <span style={{ fontSize: '0.75rem', color: '#888' }}>
                          SKU: {product.sku}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Price */}
                  <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
                    <span style={{
                      fontSize: '1.1rem',
                      fontWeight: '700',
                      color: product.price > 0 ? '#4ade80' : '#999',
                    }}>
                      {formatPrice(product.price)}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {product.url && (
                        <a
                          href={product.url.startsWith('http') ? product.url : `https://www.sodimac.cl${product.url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            background: 'rgba(255,255,255,0.08)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '6px',
                            color: '#999',
                            cursor: 'pointer',
                            padding: '6px 8px',
                            display: 'flex',
                            alignItems: 'center',
                            textDecoration: 'none',
                          }}
                          title="Ver en Sodimac"
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                      <button
                        onClick={() => handleSelect(product)}
                        style={{
                          background: 'linear-gradient(135deg, #22c55e, #16a34a)',
                          border: 'none',
                          borderRadius: '6px',
                          color: 'white',
                          cursor: 'pointer',
                          padding: '6px 12px',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          whiteSpace: 'nowrap',
                        }}
                        title="Usar este precio"
                      >
                        <ShoppingCart size={14} />
                        Usar
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!searched && !loading && (
            <div style={{ textAlign: 'center', padding: '40px 0', color: '#666' }}>
              <Store size={48} style={{ opacity: 0.2, marginBottom: '12px' }} />
              <p style={{ fontSize: '0.9rem', color: '#888' }}>Escribe un producto para buscar precios en Sodimac</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', marginTop: '16px' }}>
                {['Pino 2x3', 'Cemento 25kg', 'Fierro 8mm', 'Clavo 3"', 'Arena gruesa'].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => { setQuery(suggestion); }}
                    style={{
                      background: 'rgba(255,255,255,0.06)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '20px',
                      color: '#aaa',
                      cursor: 'pointer',
                      padding: '6px 14px',
                      fontSize: '0.8rem',
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
};
