import React, { useState, useEffect } from 'react';
import { X, Package, Download, Layers } from 'lucide-react';
import { getApuResources } from '../lib/apuService';
import { exportTakeoffToExcel } from '../lib/exportService';

export const ResourceTakeoffModal = ({ isOpen, onClose, rows, budget }) => {
  const [loading, setLoading] = useState(true);
  const [takeoffData, setTakeoffData] = useState({
    'Materiales': [],
    'Mano de Obra': [],
    'Equipos': [],
    'Subcontratos': [],
    'Otros': []
  });

  useEffect(() => {
    if (isOpen) {
      calculateTakeoff();
    }
  }, [isOpen, rows]);

  const calculateTakeoff = async () => {
    setLoading(true);
    try {
      const resourceMap = new Map();

      // Recopilar todos los apu_ids únicos para hacer fetch de sus recursos
      const apuIds = [...new Set(rows.filter(r => r.apu_id).map(r => r.apu_id))];
      
      // Obtener recursos de todos los APUs usados
      const apuResourcesPromises = apuIds.map(id => getApuResources(id).then(res => ({ id, resources: res })));
      const apuResourcesResults = await Promise.all(apuResourcesPromises);
      
      // Crear un mapa rápido de apuId -> resources
      const apuResourcesMap = {};
      apuResourcesResults.forEach(result => {
        apuResourcesMap[result.id] = result.resources;
      });

      // Iterar sobre las filas del presupuesto
      for (const row of rows) {
        if (!row.quantity || row.quantity <= 0) continue;

        if (row.apu_id) {
          // Es un APU, agregar sus insumos multiplicados por la cantidad de la partida
          const resources = apuResourcesMap[row.apu_id] || [];
          for (const res of resources) {
            // Generamos un identificador único por nombre y unidad
            const key = `${res.description.toLowerCase().trim()}_${res.unit.toLowerCase().trim()}`;
            
            if (resourceMap.has(key)) {
              const existing = resourceMap.get(key);
              existing.quantity += (res.quantity * row.quantity);
              existing.unit_price = res.unit_price; 
              existing.total = existing.quantity * existing.unit_price;
            } else {
              resourceMap.set(key, {
                category: res.resource_type || 'Otros',
                description: res.description,
                unit: res.unit,
                unit_price: res.unit_price,
                quantity: res.quantity * row.quantity,
                total: (res.quantity * row.quantity) * res.unit_price
              });
            }
          }
        } else {
          // Es un ítem suelto (no APU)
          const key = `raw_${row.id}`;
          resourceMap.set(key, {
            category: 'Otros',
            description: row.description,
            unit: row.unit,
            unit_price: row.unit_price,
            quantity: row.quantity,
            total: row.quantity * row.unit_price
          });
        }
      }

      // Agrupar por categoría
      const grouped = {
        'Materiales': [],
        'Mano de Obra': [],
        'Equipos': [],
        'Subcontratos': [],
        'Otros': []
      };

      for (const res of resourceMap.values()) {
        const cat = grouped[res.category] ? res.category : 'Otros';
        grouped[cat].push(res);
      }

      // Ordenar alfabéticamente dentro de cada categoría
      Object.keys(grouped).forEach(key => {
        grouped[key].sort((a, b) => a.description.localeCompare(b.description));
      });

      setTakeoffData(grouped);
    } catch (error) {
      console.error("Error calculating resource takeoff:", error);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const grandTotal = Object.values(takeoffData).reduce((total, items) => {
    return total + items.reduce((acc, curr) => acc + curr.total, 0);
  }, 0);

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '1000px', width: '95vw', height: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Layers className="text-accent" />
            Explosión de Insumos (Cubicación Total)
          </h2>
          <button onClick={onClose} className="btn btn-icon">
            <X size={24} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto', flex: 1, padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          <div style={{ background: 'var(--bg-card)', padding: '20px', borderRadius: '12px', border: '1px solid var(--border-glass)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, color: 'var(--text-muted)' }}>Costo Directo Total</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-dark)' }}>Suma de todos los insumos (sin IVA ni utilidades)</p>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'var(--accent-primary)' }}>
              ${grandTotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </div>
          </div>

          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
              <div className="spinner"></div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
              {Object.entries(takeoffData).map(([category, items]) => {
                if (items.length === 0) return null;
                
                const categoryTotal = items.reduce((acc, curr) => acc + curr.total, 0);

                return (
                  <div key={category} style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ padding: '16px 24px', background: 'rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ margin: 0, color: 'var(--accent-primary)', fontSize: '1.2rem' }}>{category}</h3>
                      <span style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>
                        Subtotal: ${categoryTotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </span>
                    </div>
                    
                    <div style={{ padding: '0 24px 24px 24px', overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px', minWidth: '600px' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-muted)', textAlign: 'left' }}>
                            <th style={{ padding: '12px 8px' }}>Descripción</th>
                            <th style={{ padding: '12px 8px', textAlign: 'center' }}>Unidad</th>
                            <th style={{ padding: '12px 8px', textAlign: 'right' }}>Cantidad Total</th>
                            <th style={{ padding: '12px 8px', textAlign: 'right' }}>Precio Unit.</th>
                            <th style={{ padding: '12px 8px', textAlign: 'right' }}>Costo Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((item, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                              <td style={{ padding: '12px 8px' }}>{item.description}</td>
                              <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                                <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.85rem' }}>
                                  {item.unit}
                                </span>
                              </td>
                              <td style={{ padding: '12px 8px', textAlign: 'right', fontWeight: 'bold', color: 'white' }}>
                                {Number.isInteger(item.quantity) ? item.quantity : item.quantity.toFixed(2)}
                              </td>
                              <td style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--text-muted)' }}>
                                ${item.unit_price?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                              </td>
                              <td style={{ padding: '12px 8px', textAlign: 'right', color: 'var(--accent-primary)', fontWeight: 'bold' }}>
                                ${item.total?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <div style={{ flex: 1 }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
              * Este cálculo multiplica la cantidad del insumo por la cantidad de la partida.
            </p>
          </div>
          <button onClick={onClose} className="btn btn-secondary">
            Cerrar
          </button>
          <button className="btn btn-primary" onClick={() => exportTakeoffToExcel(takeoffData, budget)}>
            <Download size={18} /> Exportar Excel
          </button>
        </div>
      </div>
    </div>
  );
};
