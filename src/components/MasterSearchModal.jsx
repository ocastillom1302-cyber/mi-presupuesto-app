import React, { useState, useEffect } from 'react';
import { Search, X, Package, Users, Truck, PenTool, Database, ArrowLeft } from 'lucide-react';
import { getMasterResources } from '../lib/masterResourceService';

const getResourceIcon = (type) => {
  switch(type) {
    case 'Material': return <Package size={16} />;
    case 'Mano de Obra': return <Users size={16} />;
    case 'Equipo': return <Truck size={16} />;
    case 'Subcontrato': return <PenTool size={16} />;
    default: return <Package size={16} />;
  }
};

import { useAuth } from '../context/AuthContext';
export const MasterSearchModal = ({ onClose, onSelect }) => {
  const { user, isAdmin } = useAuth();
  const [masterResources, setMasterResources] = useState([]);
  const [masterSearchTerm, setMasterSearchTerm] = useState('');
  const [masterCategory, setMasterCategory] = useState(null);
  const [masterSubcategory, setMasterSubcategory] = useState(null);

  useEffect(() => {
    loadMasterResources();
  }, []);

  const loadMasterResources = async () => {
    try {
      const allRes = await getMasterResources();
      setMasterResources(allRes);
    } catch (error) {
      console.error('Error loading master resources:', error);
    }
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 1100, padding: '20px' }}>
      <div className="modal-content glass-panel" style={{ width: '800px', maxWidth: '100%', height: '85vh', display: 'flex', flexDirection: 'column' }}>
        
        {/* Cabecera del Modal */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {(masterCategory || masterSearchTerm) && (
              <button 
                onClick={() => {
                  if (masterSearchTerm) {
                    setMasterSearchTerm('');
                  } else if (masterSubcategory) {
                    const itemsInCategory = masterResources.filter(r => (r.category || 'General') === masterCategory);
                    const subcats = [...new Set(itemsInCategory.map(r => r.subcategory || 'General'))];
                    if (subcats.length <= 1) {
                      setMasterCategory(null);
                    }
                    setMasterSubcategory(null);
                  } else {
                    setMasterCategory(null);
                  }
                }} 
                className="btn btn-icon" 
                style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '50%' }}
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.4rem', color: 'white' }}>
              <Database size={24} color="var(--accent-primary)" /> 
              {masterSearchTerm ? 'Resultados de Búsqueda' : 
               masterSubcategory ? masterSubcategory : 
               masterCategory ? masterCategory : 'Catálogo Maestro'}
            </h2>
          </div>
          <button onClick={onClose} className="btn btn-icon">
            <X size={20} />
          </button>
        </div>
        
        {/* Buscador */}
        <div className="input-group" style={{ position: 'relative', marginBottom: '20px', flexShrink: 0 }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
          <input 
            type="text" 
            className="modern-input" 
            style={{ paddingLeft: '40px', width: '100%' }} 
            placeholder="Buscar material, mano de obra, equipo..." 
            value={masterSearchTerm}
            onChange={(e) => setMasterSearchTerm(e.target.value)}
            autoFocus
          />
        </div>

        {/* Contenido (Scrollable) */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '4px' }}>
          
          {/* Si hay búsqueda por texto, mostramos resultados directos */}
          {masterSearchTerm ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {masterResources
                .filter(r => 
                  (r.description && r.description.toLowerCase().includes(masterSearchTerm.toLowerCase())) || 
                  (r.category && r.category.toLowerCase().includes(masterSearchTerm.toLowerCase()))
                )
                .slice(0, 50)
                .map((res, i) => (
                  <div key={res.id} onClick={() => onSelect(res)} className="apu-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', animation: `fadeInUp 0.2s ease forwards`, animationDelay: `${i * 0.02}s`, opacity: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <span style={{ color: 'var(--accent-primary)' }}>{getResourceIcon(res.resource_type)}</span>
                      <div>
                        <div style={{ fontWeight: 500, color: 'white', fontSize: '1rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {res.description}
                          {(res.user_id === 'system' || (res.profiles?.role === 'admin' || res.profiles?.role === 'superadmin' || res.profiles?.role === 'company_admin')) && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(236,72,153,0.2)', color: '#ec4899', padding: '2px 6px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Database size={10} /> Base
                            </span>
                          )}
                          {isAdmin && res.user_id !== user?.id && res.user_id !== 'system' && (res.profiles?.role !== 'admin' && res.profiles?.role !== 'superadmin') && res.user_id !== 'demo-user' && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 6px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Users size={10} /> {res.profiles?.email || 'Usuario Desconocido'}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', fontSize: '0.8rem' }}>
                          <span style={{ color: 'var(--text-muted)' }}>{res.category || 'General'}</span>
                          <span style={{ color: 'var(--text-muted)' }}>•</span>
                          <span style={{ color: 'var(--text-muted)' }}>{res.subcategory || 'General'}</span>
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: 'var(--accent-primary)', fontWeight: 'bold', fontSize: '1.1rem' }}>
                        ${parseFloat(res.unit_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>por {res.unit}</div>
                    </div>
                  </div>
              ))}
              {masterResources.filter(r => (r.description && r.description.toLowerCase().includes(masterSearchTerm.toLowerCase())) || (r.category && r.category.toLowerCase().includes(masterSearchTerm.toLowerCase()))).length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No se encontraron resultados para tu búsqueda.</div>
              )}
            </div>
          ) : 
          
          /* Nivel 1: Selección de Categoría */
          !masterCategory ? (
            <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
              {[...new Set(masterResources.map(r => r.category || 'General'))].sort().map((cat, i) => {
                const count = masterResources.filter(r => (r.category || 'General') === cat).length;
                return (
                  <div 
                    key={cat} 
                    onClick={() => setMasterCategory(cat)}
                    className="apu-card" 
                    style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '120px', padding: '16px', animation: `fadeInUp 0.3s ease forwards`, animationDelay: `${i * 0.03}s`, opacity: 0 }}
                  >
                    <Package size={32} style={{ color: 'var(--accent-primary)', marginBottom: '12px' }} />
                    <h4 style={{ margin: 0, color: 'white', textAlign: 'center', fontSize: '1.05rem' }}>{cat}</h4>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '6px' }}>{count} insumos</span>
                  </div>
                );
              })}
              {masterResources.length === 0 && (
                 <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>El catálogo maestro está vacío.</div>
              )}
            </div>
          ) : 
          
          /* Nivel 2: Selección de Subcategoría (Si hay más de 1 subcategoría) */
          masterCategory && !masterSubcategory ? (
            (() => {
              const itemsInCategory = masterResources.filter(r => (r.category || 'General') === masterCategory);
              const subcats = [...new Set(itemsInCategory.map(r => r.subcategory || 'General'))].sort();
              
              if (subcats.length <= 1) {
                setMasterSubcategory(subcats[0] || 'General'); // Auto-avanzar
                return null;
              }

              return (
                <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                  {subcats.map((subcat, i) => {
                    const count = itemsInCategory.filter(r => (r.subcategory || 'General') === subcat).length;
                    return (
                      <div 
                        key={subcat} 
                        onClick={() => setMasterSubcategory(subcat)}
                        className="apu-card" 
                        style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', padding: '20px', animation: `fadeInUp 0.3s ease forwards`, animationDelay: `${i * 0.03}s`, opacity: 0 }}
                      >
                        <h4 style={{ margin: 0, color: 'white', fontSize: '1.1rem', marginBottom: '8px' }}>{subcat}</h4>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{count} insumos</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : 
          
          /* Nivel 3: Lista de Insumos */
          (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {masterResources
                .filter(r => (r.category || 'General') === masterCategory && (r.subcategory || 'General') === masterSubcategory)
                .sort((a, b) => a.description.localeCompare(b.description))
                .map((res, i) => (
                  <div key={res.id} onClick={() => onSelect(res)} className="apu-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', animation: `fadeInUp 0.2s ease forwards`, animationDelay: `${i * 0.02}s`, opacity: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      <span style={{ color: 'var(--accent-primary)', background: 'rgba(99, 102, 241, 0.1)', padding: '10px', borderRadius: '10px' }}>
                        {getResourceIcon(res.resource_type)}
                      </span>
                      <div>
                        <div style={{ fontWeight: 500, color: 'white', fontSize: '1rem', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {res.description}
                          {(res.user_id === 'system' || (res.profiles?.role === 'admin' || res.profiles?.role === 'superadmin' || res.profiles?.role === 'company_admin')) && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(236,72,153,0.2)', color: '#ec4899', padding: '2px 6px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Database size={10} /> Base
                            </span>
                          )}
                          {isAdmin && res.user_id !== user?.id && res.user_id !== 'system' && (res.profiles?.role !== 'admin' && res.profiles?.role !== 'superadmin') && res.user_id !== 'demo-user' && (
                            <span style={{ fontSize: '0.65rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 6px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Users size={10} /> {res.profiles?.email || 'Usuario Desconocido'}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Unidad: {res.unit}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ color: 'var(--accent-primary)', fontWeight: 'bold', fontSize: '1.1rem' }}>
                        ${parseFloat(res.unit_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Seleccionar</div>
                    </div>
                  </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

