import React, { useState, useEffect } from 'react';
import { X, Search, CheckSquare, Square, Filter, Package, ArrowLeft, Plus, Trash2, Database } from 'lucide-react';
import { getApus, createApu, createApuResource } from '../lib/apuService';
import { MasterSearchModal } from './MasterSearchModal';
const ApuMultiSelectModal = ({ onClose, onConfirm }) => {
  const [apus, setApus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showMasterSearch, setShowMasterSearch] = useState(false);

  // Quick Create State
  const [showNewApu, setShowNewApu] = useState(false);
  const [newApu, setNewApu] = useState({ title: '', code: '', unit: 'GL', category: 'General' });
  
  // Quick Create Resources State
  const [newResources, setNewResources] = useState([]);
  const [newApuLeyesSociales, setNewApuLeyesSociales] = useState(35);
  const [tempResource, setTempResource] = useState({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });

  useEffect(() => {
    loadApus();
  }, []);

  const loadApus = async () => {
    setLoading(true);
    try {
      const data = await getApus();
      setApus(data || []);
    } catch (error) {
      console.error('Error loading APUs for modal:', error);
    } finally {
      setLoading(false);
    }
  };

  const categories = [...new Set(apus.map(a => a.category).filter(Boolean))];

  const filteredApus = apus.filter(apu => {
    const searchTermLower = searchTerm.toLowerCase();
    const matchesSearch = 
      (apu.title && apu.title.toLowerCase().includes(searchTermLower)) || 
      (apu.code && apu.code.toLowerCase().includes(searchTermLower)) ||
      (apu.category && apu.category.toLowerCase().includes(searchTermLower)) ||
      (apu.unit && apu.unit.toLowerCase().includes(searchTermLower));
      
    const matchesCategory = categoryFilter === '' || apu.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const toggleSelect = (id) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const selectAll = () => {
    if (selectedIds.size === filteredApus.length && filteredApus.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredApus.map(a => a.id)));
    }
  };

  const handleConfirm = () => {
    const selectedApus = apus.filter(a => selectedIds.has(a.id));
    onConfirm(selectedApus);
  };

  const handleCreateApu = async (e) => {
    e.preventDefault();
    try {
      const created = await createApu(newApu);
      
      if (newResources.length > 0) {
        const manoDeObraTotal = newResources
          .filter(r => r.resource_type === 'Mano de Obra')
          .reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0);

        const resourcesToSave = [...newResources];
        
        if (manoDeObraTotal > 0) {
          resourcesToSave.push({
            resource_type: 'Leyes Sociales',
            description: 'Leyes Sociales',
            unit: '%',
            quantity: newApuLeyesSociales / 100,
            unit_price: manoDeObraTotal
          });
        }
        
        for (const res of resourcesToSave) {
          await createApuResource({
            ...res,
            apu_id: created.id,
            quantity: parseFloat(res.quantity) || 0,
            unit_price: parseFloat(res.unit_price) || 0,
            total_price: (parseFloat(res.quantity) || 0) * (parseFloat(res.unit_price) || 0)
          });
        }
      }

      setShowNewApu(false);
      setNewApu({ title: '', code: '', unit: 'GL', category: 'General' });
      setNewResources([]);
      await loadApus();
      // Auto-select the newly created APU
      setSelectedIds(prev => new Set([...prev, created.id]));
      setCategoryFilter(created.category);
    } catch (error) {
      console.error(error);
      alert("Error al crear APU");
    }
  };

  const handleAddResource = () => {
    if (!tempResource.description || !tempResource.unit) return;
    
    let rQuantity = parseFloat(tempResource.quantity) || 0;

    setNewResources([...newResources, { ...tempResource, quantity: rQuantity }]);
    setTempResource({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });
  };

  const selectMasterResource = (res) => {
    setTempResource({
      ...tempResource,
      resource_type: res.resource_type,
      description: res.description,
      unit: res.unit,
      unit_price: res.unit_price,
      quantity: 1 // default
    });
    setShowMasterSearch(false);
  };

  const handleResourceTypeChange = (e) => {
    const type = e.target.value;
    setTempResource({ ...tempResource, resource_type: type, description: '', unit: '', quantity: 1, unit_price: 0 });
  };

  const handleRemoveResource = (index) => {
    const updated = [...newResources];
    updated.splice(index, 1);
    setNewResources(updated);
  };

  return (
    <>
    <div className="modal-overlay" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '20px'
    }}>
      <div className="modal-content" style={{
        background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: '900px',
        height: '85vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)', overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', color: 'white' }}>Seleccionar APUs</h2>
            <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Añade partidas a tu presupuesto
            </p>
          </div>
          <button onClick={onClose} className="btn btn-icon" style={{ background: 'transparent' }}>
            <X size={24} />
          </button>
        </div>

        {/* Content Area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '24px' }}>
          
          {showNewApu ? (
            // QUICK CREATE APU VIEW
            <div style={{ animation: 'fadeIn 0.3s ease', display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
                <button onClick={() => setShowNewApu(false)} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.05)' }}>
                  <ArrowLeft size={20} />
                </button>
                <h3 style={{ margin: 0, color: 'white', fontSize: '1.2rem' }}>Crear APU Rápido</h3>
              </div>
              
              <div className="glass-panel" style={{ padding: '32px', flex: 1, overflowY: 'auto' }}>
                <form onSubmit={handleCreateApu} style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '800px', margin: '0 auto' }}>
                  <div style={{ display: 'flex', gap: '20px' }}>
                    <div className="input-group" style={{ flex: 1 }}>
                      <label>Código</label>
                      <input type="text" className="modern-input" required value={newApu.code} onChange={e => setNewApu({...newApu, code: e.target.value})} placeholder="Ej. HOR-01" />
                    </div>
                    <div className="input-group" style={{ flex: 3 }}>
                      <label>Descripción / Título</label>
                      <input type="text" className="modern-input" required value={newApu.title} onChange={e => setNewApu({...newApu, title: e.target.value})} placeholder="Ej. Hormigón H30" />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '20px' }}>
                    <div className="input-group" style={{ flex: 1 }}>
                      <label>Categoría</label>
                      <select className="modern-input" required value={newApu.category} onChange={e => setNewApu({...newApu, category: e.target.value})}>
                        <option value="General">General</option>
                        <option value="Obras Preliminares">Obras Preliminares</option>
                        <option value="Obra Gruesa">Obra Gruesa</option>
                        <option value="Terminaciones">Terminaciones</option>
                        <option value="Instalaciones Sanitarias">Instalaciones Sanitarias</option>
                        <option value="Instalaciones Eléctricas">Instalaciones Eléctricas</option>
                        <option value="Instalaciones de Gas">Instalaciones de Gas</option>
                        <option value="Climatización">Climatización</option>
                        <option value="Obras Exteriores">Obras Exteriores</option>
                        <option value="Aseo y Entrega">Aseo y Entrega</option>
                      </select>
                    </div>
                    <div className="input-group" style={{ width: '150px' }}>
                      <label>Unidad</label>
                      <input type="text" className="modern-input" required value={newApu.unit} onChange={e => setNewApu({...newApu, unit: e.target.value})} placeholder="M3, ML..." />
                    </div>
                  </div>

                  {/* RECURSOS DEL APU */}
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', marginTop: '16px', paddingTop: '24px' }}>
                     <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                       <h4 style={{ color: 'white', margin: 0, fontSize: '1.1rem' }}>Recursos del APU (Opcional)</h4>
                       <button onClick={() => setShowMasterSearch(true)} className="btn btn-secondary btn-sm" type="button">
                         <Database size={14} /> Buscar en Catálogo Maestro
                       </button>
                     </div>
                     
                     <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '8px' }}>
                        <div className="input-group" style={{ flex: '1', minWidth: '120px' }}>
                          <label>Tipo</label>
                          <select className="modern-input" value={tempResource.resource_type} onChange={handleResourceTypeChange}>
                            <option value="Material">Material</option>
                            <option value="Mano de Obra">Mano de Obra</option>
                            <option value="Equipo">Equipo</option>
                            <option value="Subcontrato">Subcontrato</option>
                            <option value="Otro">Otro</option>
                          </select>
                        </div>
                        <div className="input-group" style={{ flex: '2', minWidth: '150px' }}>
                          <label>Descripción</label>
                          <input type="text" className="modern-input" value={tempResource.description} onChange={e => setTempResource({...tempResource, description: e.target.value})} placeholder="Ej. Cemento" />
                        </div>
                        <div className="input-group" style={{ width: '80px' }}>
                          <label>Unidad</label>
                          <input type="text" className="modern-input" value={tempResource.unit} onChange={e => setTempResource({...tempResource, unit: e.target.value})} placeholder="KG" />
                        </div>
                        <div className="input-group" style={{ width: '100px' }}>
                          <label>Cantidad</label>
                          <input type="number" step="any" className="modern-input" value={tempResource.quantity} onChange={e => setTempResource({...tempResource, quantity: e.target.value})} />
                        </div>
                        <div className="input-group" style={{ width: '120px' }}>
                          <label>P. Unitario</label>
                          <input type="number" step="any" className="modern-input" value={tempResource.unit_price} onChange={e => setTempResource({...tempResource, unit_price: e.target.value})} />
                        </div>
                        <button type="button" onClick={handleAddResource} className="btn btn-secondary" style={{ padding: '0 16px', height: '42px', background: 'rgba(255,255,255,0.05)' }}>
                          Añadir
                        </button>
                     </div>
                     {(() => {
                        const newGroupedResources = newResources.reduce((acc, res, idx) => {
                          if (!acc[res.resource_type]) acc[res.resource_type] = [];
                          acc[res.resource_type].push({ res, originalIndex: idx });
                          return acc;
                        }, {});
                        
                        const hasResources = newResources.length > 0;
                        
                        return hasResources ? (
                        <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                          {Object.entries(newGroupedResources).map(([type, items]) => {
                            const isManoDeObra = type === 'Mano de Obra';
                            const subtotal = items.reduce((sum, {res}) => sum + (parseFloat(res.quantity) * parseFloat(res.unit_price)), 0);
                            let total = subtotal;
                            
                            const leyesSocialesMonto = subtotal * (newApuLeyesSociales / 100);
                            if (isManoDeObra) {
                              total += leyesSocialesMonto;
                            }
      
                            return (
                              <div key={type} className="glass-panel" style={{ padding: '20px', background: 'rgba(15, 23, 42, 0.4)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
                                  <span className="status-badge" style={{ backgroundColor: 'rgba(99, 102, 241, 0.1)', color: 'var(--accent-primary)', padding: '6px 10px', borderRadius: '8px' }}>
                                    <Package size={16} /> {/* Generic icon fallback */}
                                  </span>
                                  <h4 style={{ margin: 0, color: 'white', fontSize: '1.1rem' }}>{type}</h4>
                                </div>
      
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                  {items.map(({res, originalIndex}) => (
                                    <div key={originalIndex} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <span style={{ color: 'white', fontWeight: '500' }}>{res.description}</span>
                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                          {res.quantity} {res.unit} x ${parseFloat(res.unit_price).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                        </span>
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                        <span style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>
                                          ${(parseFloat(res.quantity) * parseFloat(res.unit_price)).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                        </span>
                                        <button type="button" onClick={() => handleRemoveResource(originalIndex)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent' }}>
                                          <Trash2 size={18} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
      
                                  {isManoDeObra && (
                                    <>
                                      <div style={{ padding: '8px 16px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                                        <span style={{ color: 'var(--text-muted)', marginRight: '12px' }}>Subtotal mano de obra: </span>
                                        <span style={{ color: 'white', fontWeight: 'bold' }}>${subtotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px dashed rgba(255,255,255,0.05)' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                          <span style={{ color: 'white', fontWeight: '500' }}>Leyes Sociales (Cargas sociales)</span>
                                          <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <input 
                                              type="number" 
                                              className="modern-input" 
                                              style={{ width: '60px', padding: '2px 8px', height: '24px', fontSize: '0.9rem', background: 'rgba(255,255,255,0.1)', color: 'white' }} 
                                              value={newApuLeyesSociales} 
                                              onChange={e => setNewApuLeyesSociales(parseFloat(e.target.value) || 0)} 
                                            />
                                            <span>% x ${subtotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                          </div>
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                          <span style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>
                                            ${leyesSocialesMonto.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                          </span>
                                          <div style={{ width: '38px' }}></div>
                                        </div>
                                      </div>
                                    </>
                                  )}
                                </div>
                                
                                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px', paddingTop: '12px', borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                                  <div style={{ textAlign: 'right' }}>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginRight: '12px' }}>Total {type}:</span>
                                    <span style={{ color: 'white', fontWeight: 'bold', fontSize: '1.1rem' }}>
                                      ${total.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
      
                          <div style={{ textAlign: 'right', marginTop: '12px', color: 'white', fontWeight: 'bold', fontSize: '1.1rem', padding: '16px', background: 'var(--accent-gradient)', borderRadius: '8px' }}>
                            Costo Directo Total APU: ${ (
                              newResources.reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0) + 
                              (newResources.filter(r => r.resource_type === 'Mano de Obra').reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0) * (newApuLeyesSociales / 100))
                            ).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }
                          </div>
                        </div>
                      ) : null;
                      })()}
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="button" onClick={() => setShowNewApu(false)} className="btn btn-secondary" style={{ flex: 1 }}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Guardar APU y Seleccionar</button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            // LIST AND GRID VIEW
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
              {/* Search and Top Bar */}
              <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
                {categoryFilter !== '' && (
                   <button onClick={() => setCategoryFilter('')} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.05)', color: 'white' }}>
                     <ArrowLeft size={20} />
                   </button>
                )}
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search size={20} style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input 
                    type="text" 
                    placeholder="Buscar APUs..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="modern-input"
                    style={{ paddingLeft: '48px', width: '100%', height: '48px', fontSize: '1rem' }}
                  />
                </div>
                <button onClick={() => setShowNewApu(true)} className="btn btn-primary" style={{ height: '48px', padding: '0 24px' }}>
                  <Plus size={18} /> Crear Nuevo APU
                </button>
              </div>

              {/* Main Content Area */}
              <div style={{ flex: 1, overflowY: 'auto', paddingRight: '8px' }}>
                {loading ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Cargando APUs...</div>
                ) : categoryFilter === '' && searchTerm === '' ? (
                  // CATEGORY GRID
                  <div>
                    <h3 style={{ margin: '0 0 16px 0', color: 'white', fontSize: '1.1rem' }}>Explorar Categorías</h3>
                    <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                      {categories.map((cat, i) => (
                        <div 
                          key={cat} 
                          className="apu-card" 
                          onClick={() => setCategoryFilter(cat)}
                          style={{ 
                            animation: `fadeInUp 0.3s ease forwards`, animationDelay: `${i * 0.03}s`, opacity: 0, 
                            cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', 
                            justifyContent: 'center', minHeight: '140px', padding: '20px',
                            background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)'
                          }}
                        >
                          <Package size={32} style={{ color: 'var(--accent-primary)', marginBottom: '12px' }} />
                          <h4 style={{ margin: 0, color: 'white', textAlign: 'center', fontSize: '1.05rem' }}>{cat}</h4>
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '6px' }}>
                            {apus.filter(a => a.category === cat).length} APUs
                          </span>
                        </div>
                      ))}
                      {categories.length === 0 && (
                        <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                          No hay categorías disponibles.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  // APU LIST
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', animation: 'fadeIn 0.3s ease' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <h3 style={{ margin: 0, color: 'white', fontSize: '1.1rem' }}>
                        {categoryFilter ? `APUs en ${categoryFilter}` : 'Resultados de búsqueda'}
                      </h3>
                      <div 
                        onClick={selectAll}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--accent-primary)', fontSize: '0.9rem', fontWeight: '500' }}
                      >
                        {selectedIds.size === filteredApus.length && filteredApus.length > 0 ? <CheckSquare size={18} /> : <Square size={18} />}
                        <span>Seleccionar todos</span>
                      </div>
                    </div>
                    
                    {filteredApus.length === 0 ? (
                      <div className="glass-panel" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                        No se encontraron APUs.
                      </div>
                    ) : (
                      filteredApus.map(apu => (
                        <div 
                          key={apu.id}
                          onClick={() => toggleSelect(apu.id)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '16px', padding: '16px',
                            background: selectedIds.has(apu.id) ? 'rgba(74, 158, 255, 0.1)' : 'rgba(255, 255, 255, 0.02)',
                            border: `1px solid ${selectedIds.has(apu.id) ? 'var(--accent-primary)' : 'rgba(255,255,255,0.05)'}`,
                            borderRadius: 'var(--radius-lg)',
                            cursor: 'pointer', transition: 'all 0.2s ease'
                          }}
                        >
                          <div style={{ color: selectedIds.has(apu.id) ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                            {selectedIds.has(apu.id) ? <CheckSquare size={24} /> : <Square size={24} />}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
                              {apu.code && <span className="status-badge" style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#e2e8f0', fontSize: '0.8rem' }}>{apu.code}</span>}
                              <span style={{ fontWeight: '600', color: 'white', fontSize: '1.05rem' }}>{apu.title}</span>
                            </div>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', gap: '16px' }}>
                              <span><strong style={{ color: '#94a3b8' }}>Categoría:</strong> {apu.category}</span>
                              <span><strong style={{ color: '#94a3b8' }}>Unidad:</strong> {apu.unit}</span>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>P. Unitario</div>
                            <div style={{ fontWeight: 'bold', color: 'white', fontSize: '1.2rem' }}>
                              ${(apu.total_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '20px 24px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ 
              background: 'var(--accent-primary)', color: 'white', width: '32px', height: '32px', 
              borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' 
            }}>
              {selectedIds.size}
            </div>
            <span style={{ color: 'white', fontWeight: '500' }}>
              APUs seleccionados
            </span>
          </div>
          <div style={{ display: 'flex', gap: '16px' }}>
            <button onClick={onClose} className="btn btn-secondary" style={{ padding: '0 24px' }}>Cancelar</button>
            <button 
              onClick={handleConfirm} 
              className="btn btn-primary"
              disabled={selectedIds.size === 0}
              style={{ padding: '0 32px' }}
            >
              Añadir al Presupuesto
            </button>
          </div>
        </div>
        </div>
      </div>
      
      {/* MASTER SEARCH MODAL */}
      {showMasterSearch && (
        <MasterSearchModal onClose={() => setShowMasterSearch(false)} onSelect={selectMasterResource} />
      )}
    </>
  );
};

export default ApuMultiSelectModal;

