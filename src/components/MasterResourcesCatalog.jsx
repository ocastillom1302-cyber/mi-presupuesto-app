import React, { useState, useEffect, useRef } from 'react';
import { getMasterResources, createMasterResource, updateMasterResource, deleteMasterResource, bulkCreateMasterResources } from '../lib/masterResourceService';
import {  Plus, Trash2, Edit2, Search, Save, X, Package, Users, Truck, PenTool, ArrowLeft, Download, Upload, Database, Copy, MoreVertical, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useAuth } from '../context/AuthContext';

export const MasterResourcesCatalog = () => {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('');
  const { user, isAdmin, isSuperAdmin } = useAuth();
  const fileInputRef = useRef(null);
  
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [masterCategory, setMasterCategory] = useState(null);
  const [masterSubcategory, setMasterSubcategory] = useState(null);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  
  const initialFormState = {
    resource_type: 'Material',
    category: '',
    subcategory: '',
    description: '',
    unit: 'UN',
    unit_price: 0
  };
  const [formData, setFormData] = useState(initialFormState);

  // Quick select lists
  const commonCategories = ["Maderas", "Áridos", "Aceros", "Pinturas", "Adhesivos y Sellantes", "Ferretería", "Herramientas Menores"];
  const commonUnits = ["UN", "M2", "M3", "ML", "KG", "GL", "L", "DIA", "HR", "MES"];

  useEffect(() => {
    loadResources();
  }, []);

  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['Tipo', 'Categoria', 'Subcategoria', 'Descripcion', 'Unidad', 'Precio'],
      ['Material', 'Maderas', 'Pino', 'Pino bruto 2x2', 'UN', 2500],
      ['Mano de Obra', 'Carpinteria', '', 'Carpintero obra gruesa', 'DIA', 45000]
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 35 }, { wch: 10 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Insumos');
    XLSX.writeFile(wb, 'Plantilla_Insumos.xlsx');
  };

  const handleExportResources = () => {
    try {
      setLoading(true);
      const rows = [['Tipo', 'Categoria', 'Subcategoria', 'Descripcion', 'Unidad', 'Precio']];
      resources.forEach(r => {
        rows.push([
          r.resource_type || 'Material',
          r.category || 'General',
          r.subcategory || '',
          r.description,
          r.unit,
          r.unit_price || 0
        ]);
      });
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{ wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 35 }, { wch: 10 }, { wch: 12 }];
      XLSX.utils.book_append_sheet(wb, ws, 'Insumos');
      XLSX.writeFile(wb, 'Catalogo_Insumos.xlsx');
    } catch (error) {
      alert('Error al exportar: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setLoading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
        
        if (data.length < 2) {
          alert("El archivo está vacío o no tiene el formato correcto.");
          return;
        }

        const headers = data[0].map(h => h ? h.toString().toLowerCase().trim() : '');
        
        const typeIdx = headers.findIndex(h => h.includes('tipo'));
        const catIdx = headers.findIndex(h => h.includes('categor') || h.includes('categoría'));
        const subcatIdx = headers.findIndex(h => h.includes('subcategor') || h.includes('subcategoría'));
        const descIdx = headers.findIndex(h => h.includes('descripci') || h.includes('descripción'));
        const unitIdx = headers.findIndex(h => h.includes('unidad'));
        const priceIdx = headers.findIndex(h => h.includes('precio'));

        if (typeIdx === -1 || catIdx === -1 || descIdx === -1 || unitIdx === -1 || priceIdx === -1) {
          alert("El archivo no contiene las columnas requeridas (Tipo, Categoria, Descripcion, Unidad, Precio).");
          return;
        }

        const resourcesToCreate = [];
        
        for (let i = 1; i < data.length; i++) {
          const row = data[i];
          if (!row || !row[descIdx]) continue;

          resourcesToCreate.push({
            resource_type: row[typeIdx] || 'Material',
            category: row[catIdx] || 'General',
            subcategory: row[subcatIdx] || '',
            description: row[descIdx],
            unit: row[unitIdx] || 'UN',
            unit_price: parseFloat(row[priceIdx]) || 0
          });
        }

        if (resourcesToCreate.length > 0) {
          await bulkCreateMasterResources(resourcesToCreate);
          alert(`¡Se importaron ${resourcesToCreate.length} insumos correctamente!`);
          loadResources();
        } else {
          alert("No se encontraron datos válidos para importar.");
        }
      } catch (error) {
        console.error('Error procesando Excel:', error);
        alert('Error al procesar el archivo Excel. Asegúrate de que tenga el formato correcto.');
      } finally {
        setLoading(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };
    reader.readAsBinaryString(file);
  };

  const loadResources = async () => {
    setLoading(true);
    try {
      const data = await getMasterResources();
      setResources(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await updateMasterResource(editingId, formData);
      } else {
        await createMasterResource(formData);
      }
      setShowForm(false);
      setEditingId(null);
      setFormData(initialFormState);
      loadResources();
    } catch (error) {
      alert("Error al guardar: " + error.message);
    }
  };

  const handleEdit = (res) => {
    setFormData({
      resource_type: res.resource_type || 'Material',
      category: res.category || '',
      subcategory: res.subcategory || '',
      description: res.description || '',
      unit: res.unit || '',
      unit_price: res.unit_price || 0
    });
    setEditingId(res.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("¿Estás seguro de eliminar este insumo del maestro?")) return;
    try {
      await deleteMasterResource(id);
      loadResources();
    } catch (error) {
      alert("Error al eliminar: " + error.message);
    }
  };

  const handleCopy = async (res) => {
    if (!window.confirm(`¿Copiar "${res.description}" a tus insumos? Podrás modificar el precio y detalles.`)) return;
    try {
      await createMasterResource({
        resource_type: res.resource_type,
        category: res.category || 'General',
        subcategory: res.subcategory || '',
        description: res.description,
        unit: res.unit,
        unit_price: res.unit_price
      });
      alert('¡Insumo copiado exitosamente! Ya puedes editarlo en tu catálogo.');
      loadResources();
    } catch (error) {
      alert('Error al copiar: ' + error.message);
    }
  };

  const canEdit = (res) => isSuperAdmin || (user && res.user_id === user.id) || (isAdmin && res.creator_role != null) || res.user_id === 'demo-user';
  const isForeignResource = (res) => user && res.user_id !== user.id && res.user_id !== 'demo-user';

  const filteredResources = resources.filter(r => {
    const term = searchTerm.toLowerCase();
    const matchSearch = (r.description && r.description.toLowerCase().includes(term)) || 
                        (r.category && r.category.toLowerCase().includes(term));
    const matchType = filterType === '' || r.resource_type === filterType;
    return matchSearch && matchType;
  });

  const getResourceIcon = (type) => {
    switch(type) {
      case 'Material': return <Package size={16} />;
      case 'Mano de Obra': return <Users size={16} />;
      case 'Equipo': return <Truck size={16} />;
      case 'Subcontrato': return <PenTool size={16} />;
      default: return <Package size={16} />;
    }
  };

  return (
    <div className="page-container dashboard-content" style={{ animation: 'fadeIn 0.3s ease', paddingBottom: '100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {(masterCategory || masterSubcategory) && !searchTerm && (
            <button 
              onClick={() => {
                if (masterSubcategory) {
                  const itemsInCategory = filteredResources.filter(r => (r.category || 'General') === masterCategory);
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
              <ArrowLeft size={24} />
            </button>
          )}
          <div>
            <h1 className="page-title">{searchTerm ? 'Resultados de Búsqueda' : masterSubcategory ? masterSubcategory : masterCategory ? masterCategory : 'Catálogo Base de Insumos'}</h1>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              {searchTerm ? 'Insumos encontrados en la base de datos' : masterCategory ? `Administrando insumos de ${masterCategory}` : 'Crea y administra tus materiales, mano de obra, y equipos globales.'}
            </p>
          </div>
        </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <button className="btn btn-secondary" onClick={() => setShowToolsMenu(!showToolsMenu)} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileSpreadsheet size={18} /> Importar / Exportar <MoreVertical size={14} />
              </button>
              {showToolsMenu && (
                <>
                  <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 998 }} onClick={() => setShowToolsMenu(false)} />
                  <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', boxShadow: '0 16px 48px rgba(0,0,0,0.4)', zIndex: 999, minWidth: '220px', overflow: 'hidden', animation: 'fadeIn 0.15s ease' }}>
                    <button onClick={() => { handleDownloadTemplate(); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                      <Download size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} /> Descargar Plantilla
                    </button>
                    <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '0 12px' }} />
                    <button onClick={() => { handleExportResources(); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                      <Download size={16} style={{ color: '#22c55e', flexShrink: 0 }} /> Exportar Insumos
                    </button>
                    <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '0 12px' }} />
                    <button onClick={() => { fileInputRef.current?.click(); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                      <Upload size={16} style={{ color: '#3b82f6', flexShrink: 0 }} /> Importar desde Excel
                    </button>
                  </div>
                </>
              )}
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              style={{ display: 'none' }} 
              accept=".xlsx, .xls" 
              onChange={handleFileUpload} 
            />
            <button className="btn btn-primary" onClick={() => { setShowForm(true); setEditingId(null); setFormData(initialFormState); }}>
              <Plus size={18} /> Nuevo Insumo
            </button>
          </div>
      </div>

      {showForm && (
        <div className="modal-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: '20px'
        }}>
          <div className="modal-content glass-panel" style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: '700px',
            maxHeight: '90vh', display: 'flex', flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)', overflow: 'hidden'
          }}>
            <div style={{ padding: '24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
              <h3 style={{ margin: 0, color: 'white', fontSize: '1.4rem' }}>{editingId ? 'Editar Insumo' : 'Crear Nuevo Insumo'}</h3>
              <button onClick={() => setShowForm(false)} className="btn btn-icon" style={{ background: 'transparent' }}><X size={24} /></button>
            </div>

            <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
              <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                  <div className="input-group" style={{ flex: '1', minWidth: '150px' }}>
                    <label>Tipo de Recurso</label>
                    <select className="modern-input" value={formData.resource_type} onChange={e => setFormData({...formData, resource_type: e.target.value})}>
                      <option value="Material">Material</option>
                      <option value="Mano de Obra">Mano de Obra</option>
                      <option value="Equipo">Equipo</option>
                      <option value="Subcontrato">Subcontrato</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  
                  <div className="input-group" style={{ flex: '2', minWidth: '200px' }}>
                    <label>Categoría</label>
                    <input type="text" className="modern-input" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} placeholder="Ej. Maderas, Áridos..." required />
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {commonCategories.map(cat => (
                        <button key={cat} type="button" onClick={() => setFormData({...formData, category: cat})} style={{ fontSize: '0.75rem', padding: '4px 8px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-glass)', borderRadius: '4px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="input-group">
                  <label>Descripción / Nombre del insumo</label>
                  <input type="text" className="modern-input" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} placeholder="Ej. Cemento Portland especial 25kg" required />
                </div>

                <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                  <div className="input-group" style={{ flex: '1', minWidth: '150px' }}>
                    <label>Unidad</label>
                    <input type="text" className="modern-input" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} placeholder="Ej. UN, M3, ML" required />
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                      {commonUnits.map(unit => (
                        <button key={unit} type="button" onClick={() => setFormData({...formData, unit})} style={{ fontSize: '0.75rem', padding: '4px 8px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-glass)', borderRadius: '4px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                          {unit}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="input-group" style={{ flex: '1', minWidth: '150px' }}>
                    <label>Precio Referencial (CLP)</label>
                    <input type="number" step="1" className="modern-input" value={formData.unit_price} onChange={e => setFormData({...formData, unit_price: e.target.value})} required />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                  <button type="button" onClick={() => setShowForm(false)} className="btn btn-secondary">Cancelar</button>
                  <button type="submit" className="btn btn-primary"><Save size={18} /> {editingId ? 'Actualizar' : 'Guardar Insumo'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="glass-panel" style={{ marginBottom: '16px', padding: '16px 24px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        <div className="input-group" style={{ flex: '2', margin: 0, position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
          <input 
            type="text" 
            className="modern-input" 
            style={{ paddingLeft: '40px', width: '100%' }} 
            placeholder="Buscar por nombre, categoría..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="input-group" style={{ flex: '1', margin: 0, minWidth: '150px' }}>
          <select className="modern-input" value={filterType} onChange={e => setFilterType(e.target.value)}>
            <option value="">Todos los tipos</option>
            <option value="Material">Material</option>
            <option value="Mano de Obra">Mano de Obra</option>
            <option value="Equipo">Equipo</option>
            <option value="Subcontrato">Subcontrato</option>
          </select>
        </div>
      </div>

      <div style={{ minHeight: '400px' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }}></div></div>
        ) : (
          <div>
            {/* Si hay búsqueda por texto, mostramos resultados directos */}
            {searchTerm ? (
              <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                {filteredResources.map((res, i) => (
                    <div 
                      key={res.id} 
                      className="apu-card glass-panel" 
                      onClick={() => {
                        if (isSuperAdmin || (user && res.user_id === user.id) || (isAdmin && res.creator_role != null) || res.user_id === 'demo-user') {
                          handleEdit(res);
                        }
                      }}
                      style={{ cursor: (isSuperAdmin || (user && res.user_id === user.id) || (isAdmin && res.creator_role != null) || res.user_id === 'demo-user') ? 'pointer' : 'default', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', animation: `fadeInUp 0.2s ease forwards`, animationDelay: `${i * 0.02}s`, opacity: 0 }}
                    >
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                        <div style={{ color: 'var(--accent-primary)', background: 'rgba(99, 102, 241, 0.1)', padding: '12px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {getResourceIcon(res.resource_type)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: 0, color: 'white', fontSize: '1.05rem', lineHeight: '1.3' }}>{res.description}</h4>
                          {isAdmin && res.user_id !== user?.id && res.user_id !== 'system' && (res.creator_role !== 'admin' && res.creator_role !== 'superadmin') && res.user_id !== 'demo-user' && (
                            <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', width: 'fit-content' }}>
                              <Users size={10} /> {res.creator_email || 'Perfil sin email'}
                            </span>
                          )}
                          {(res.user_id === 'system' || (res.creator_role === 'admin' || res.creator_role === 'superadmin' || res.creator_role === 'company_admin')) && (
                            <span style={{ marginLeft: '8px', fontSize: '0.7rem', background: 'rgba(236,72,153,0.2)', color: '#ec4899', padding: '2px 8px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle' }}>
                              <Database size={10} /> Base
                            </span>
                          )}
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {res.category || 'General'} • {res.subcategory || 'General'}
                          </div>
                        </div>
                      </div>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <div>
                          <div style={{ color: 'var(--accent-primary)', fontWeight: 'bold', fontSize: '1.25rem' }}>
                            ${parseFloat(res.unit_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>por {res.unit}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          {canEdit(res) ? (
                            <>
                              <button onClick={(e) => { e.stopPropagation(); handleEdit(res); }} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}>
                                <Edit2 size={16} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDelete(res.id); }} className="btn btn-icon" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)' }}>
                                <Trash2 size={16} />
                              </button>
                            </>
                          ) : (
                            <button onClick={(e) => { e.stopPropagation(); handleCopy(res); }} className="btn btn-sm" style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '8px', padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} title="Copiar a mis insumos">
                              <Copy size={14} /> Copiar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                ))}
                {filteredResources.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No se encontraron resultados para tu búsqueda.</div>
                )}
              </div>
            ) : 
            
            /* Nivel 1: Selección de Categoría */
            !masterCategory ? (
              <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                {[...new Set(filteredResources.map(r => r.category || 'General'))].sort().map((cat, i) => {
                  const count = filteredResources.filter(r => (r.category || 'General') === cat).length;
                  return (
                    <div 
                      key={cat} 
                      onClick={() => setMasterCategory(cat)}
                      className="apu-card glass-panel" 
                      style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '140px', padding: '20px', animation: `fadeInUp 0.3s ease forwards`, animationDelay: `${i * 0.03}s`, opacity: 0 }}
                    >
                      <Package size={36} style={{ color: 'var(--accent-primary)', marginBottom: '16px' }} />
                      <h4 style={{ margin: 0, color: 'white', textAlign: 'center', fontSize: '1.15rem' }}>{cat}</h4>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '8px' }}>{count} insumos</span>
                    </div>
                  );
                })}
                {filteredResources.length === 0 && (
                   <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>El catálogo maestro está vacío.</div>
                )}
              </div>
            ) : 
            
            /* Nivel 2: Selección de Subcategoría (Si hay más de 1 subcategoría) */
            masterCategory && !masterSubcategory ? (
              (() => {
                const itemsInCategory = filteredResources.filter(r => (r.category || 'General') === masterCategory);
                const subcats = [...new Set(itemsInCategory.map(r => r.subcategory || 'General'))].sort();
                
                if (subcats.length <= 1) {
                  setMasterSubcategory(subcats[0] || 'General'); // Auto-avanzar
                  return null;
                }

                return (
                  <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                    {subcats.map((subcat, i) => {
                      const count = itemsInCategory.filter(r => (r.subcategory || 'General') === subcat).length;
                      return (
                        <div 
                          key={subcat} 
                          onClick={() => setMasterSubcategory(subcat)}
                          className="apu-card glass-panel" 
                          style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', padding: '24px', animation: `fadeInUp 0.3s ease forwards`, animationDelay: `${i * 0.03}s`, opacity: 0 }}
                        >
                          <h4 style={{ margin: 0, color: 'white', fontSize: '1.2rem', marginBottom: '8px' }}>{subcat}</h4>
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
              <div className="apu-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
                {filteredResources
                  .filter(r => (r.category || 'General') === masterCategory && (r.subcategory || 'General') === masterSubcategory)
                  .sort((a, b) => a.description.localeCompare(b.description))
                  .map((res, i) => (
                    <div 
                      key={res.id} 
                      className="apu-card glass-panel" 
                      onClick={() => {
                        if (isSuperAdmin || (user && res.user_id === user.id) || (isAdmin && res.creator_role != null) || res.user_id === 'demo-user') {
                          handleEdit(res);
                        }
                      }}
                      style={{ cursor: (isSuperAdmin || (user && res.user_id === user.id) || (isAdmin && res.creator_role != null) || res.user_id === 'demo-user') ? 'pointer' : 'default', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', animation: `fadeInUp 0.2s ease forwards`, animationDelay: `${i * 0.02}s`, opacity: 0 }}
                    >
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                        <div style={{ color: 'var(--accent-primary)', background: 'rgba(99, 102, 241, 0.1)', padding: '12px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {getResourceIcon(res.resource_type)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <h4 style={{ margin: 0, color: 'white', fontSize: '1.05rem', lineHeight: '1.3' }}>{res.description}</h4>
                          {isAdmin && res.user_id !== user?.id && res.user_id !== 'system' && (res.creator_role !== 'admin' && res.creator_role !== 'superadmin') && res.user_id !== 'demo-user' && (
                            <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', width: 'fit-content' }}>
                              <Users size={10} /> {res.creator_email || 'Perfil sin email'}
                            </span>
                          )}
                          {(res.user_id === 'system' || (res.creator_role === 'admin' || res.creator_role === 'superadmin' || res.creator_role === 'company_admin')) && (
                            <span style={{ marginLeft: '8px', fontSize: '0.7rem', background: 'rgba(236,72,153,0.2)', color: '#ec4899', padding: '2px 8px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle' }}>
                              <Database size={10} /> Base
                            </span>
                          )}
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {res.resource_type}
                          </div>
                        </div>
                      </div>
                      
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <div>
                          <div style={{ color: 'var(--accent-primary)', fontWeight: 'bold', fontSize: '1.25rem' }}>
                            ${parseFloat(res.unit_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>por {res.unit}</div>
                        </div>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          {canEdit(res) ? (
                            <>
                              <button onClick={(e) => { e.stopPropagation(); handleEdit(res); }} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)' }}>
                                <Edit2 size={16} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDelete(res.id); }} className="btn btn-icon" style={{ background: 'rgba(239,68,68,0.1)', color: 'var(--danger)' }}>
                                <Trash2 size={16} />
                              </button>
                            </>
                          ) : (
                            <button onClick={(e) => { e.stopPropagation(); handleCopy(res); }} className="btn btn-sm" style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '8px', padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} title="Copiar a mis insumos">
                              <Copy size={14} /> Copiar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

