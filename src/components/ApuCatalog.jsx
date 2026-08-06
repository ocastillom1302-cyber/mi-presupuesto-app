import React, { useState, useEffect, useRef } from 'react';
import { supabase, getSupabaseConfig } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { getApus, createApu, deleteApu, getApuResources, createApuResource, deleteApuResource, updateApuResource, updateApu, copyApu } from '../lib/apuService';
import { Plus, Trash2, Search, ArrowLeft, Package, DollarSign, PenTool, Users, Truck, Copy, Edit2, Save, X, Database, Download, Upload, MoreVertical, FileSpreadsheet } from 'lucide-react';
import { getMasterResources } from '../lib/masterResourceService';
import { MasterSearchModal } from './MasterSearchModal';
import PrestoImportModal from './PrestoImportModal';
import * as XLSX from 'xlsx';
export const ApuCatalog = () => {
  const [apus, setApus] = useState([]);
  const [selectedApu, setSelectedApu] = useState(null);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const fileInputRef = useRef(null);
  
  const { user: authUser, isAdmin, isSuperAdmin } = useAuth();
  
  // New APU form
  const [showNewApu, setShowNewApu] = useState(false);
  const [newApu, setNewApu] = useState({ title: '', code: '', unit: 'GL', category: 'General' });
  const [newApuLeyesSociales, setNewApuLeyesSociales] = useState(30);
  const [newApuHerramientas, setNewApuHerramientas] = useState(3);

  // Quick Create Resources State (for new APU)
  const [newResources, setNewResources] = useState([]);
  const [tempResource, setTempResource] = useState({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });

  // New Resource form (for existing APU detail view)
  const [newResource, setNewResource] = useState({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });

  const [currentUserId, setCurrentUserId] = useState(null);
  const [isEditingApu, setIsEditingApu] = useState(false);
  const [editApuData, setEditApuData] = useState({ title: '', code: '', unit: '', category: '' });

  // Inline Resource Editing
  const [editingResourceId, setEditingResourceId] = useState(null);
  const [editingResourceData, setEditingResourceData] = useState({});

  // Master Catalog Search Modal
  const [showMasterSearch, setShowMasterSearch] = useState(false);
  const [targetForm, setTargetForm] = useState(''); // 'newApu' or 'existingApu'
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showPrestoImport, setShowPrestoImport] = useState(false);

  useEffect(() => {
    const fetchUser = async () => {
      const { isDemoMode } = getSupabaseConfig();
      if (isDemoMode) {
        setCurrentUserId('demo-user');
      } else {
        const { data } = await supabase.auth.getUser();
        if (data?.user) {
          setCurrentUserId(data.user.id);
        }
      }
    };
    fetchUser();
    loadApus();
  }, []);

  useEffect(() => {
    if (selectedApu) {
      loadResources(selectedApu.id);
    }
  }, [selectedApu]);

  const loadApus = async () => {
    setLoading(true);
    try {
      const data = await getApus();
      setApus(data);
    } catch (error) {
      console.error("Error loading APUs", error);
    } finally {
      setLoading(false);
    }
  };

  const loadResources = async (apuId) => {
    try {
      const data = await getApuResources(apuId);
      setResources(data);
    } catch (error) {
      console.error("Error loading resources", error);
    }
  };

  const openMasterSearch = (target) => {
    setTargetForm(target);
    setShowMasterSearch(true);
  };

  const selectMasterResource = (res) => {
    if (targetForm === 'newApu') {
      setTempResource({
        ...tempResource,
        resource_type: res.resource_type,
        description: res.description,
        unit: res.unit,
        unit_price: res.unit_price,
        quantity: 1 // default
      });
    } else {
      setNewResource({
        ...newResource,
        resource_type: res.resource_type,
        description: res.description,
        unit: res.unit,
        unit_price: res.unit_price,
        quantity: 1 // default
      });
    }
    setShowMasterSearch(false);
  };

  const handleCreateApu = async (e) => {
    e.preventDefault();
    try {
      const created = await createApu(newApu);
      
      const resourcesToSave = [...newResources];
      const manoDeObraTotal = resourcesToSave
        .filter(r => r.resource_type === 'Mano de Obra')
        .reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0);
        
      if (manoDeObraTotal > 0) {
        resourcesToSave.push({
          resource_type: 'Leyes Sociales',
          description: 'Leyes Sociales',
          unit: '%',
          quantity: newApuLeyesSociales / 100,
          unit_price: manoDeObraTotal
        });
        resourcesToSave.push({
          resource_type: 'Herramientas',
          description: 'Herramientas (%MO)',
          unit: '%',
          quantity: newApuHerramientas / 100,
          unit_price: manoDeObraTotal
        });
      }
      
      if (resourcesToSave.length > 0) {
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
      setNewApuLeyesSociales(30);
      setNewApuHerramientas(3);
      setNewResources([]);
      loadApus();
    } catch (error) {
      console.error(error);
      alert("Error al crear APU: " + (error.message || error.error_description || "Revisa si ejecutaste el script SQL de la Fase 3 y si estás autenticado."));
    }
  };

  const handleAddResourceToNewApu = () => {
    if (!tempResource.description || !tempResource.unit) return;
    
    let rQuantity = parseFloat(tempResource.quantity) || 0;
    if ((tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas') && rQuantity > 1) {
      rQuantity = rQuantity / 100;
    }

    setNewResources([...newResources, { ...tempResource, quantity: rQuantity }]);
    setTempResource({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });
  };

  const handleRemoveResourceFromNewApu = (index) => {
    const updated = [...newResources];
    updated.splice(index, 1);
    setNewResources(updated);
  };

  const handleDeleteApu = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("¿Seguro que deseas borrar este APU?")) return;
    try {
      await deleteApu(id);
      if (selectedApu && selectedApu.id === id) setSelectedApu(null);
      loadApus();
    } catch (error) {
      console.error(error);
    }
  };

  const handleCreateResource = async (e) => {
    e.preventDefault();
    try {
      let rQuantity = parseFloat(newResource.quantity) || 0;
      if ((newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas') && rQuantity > 1) {
        // If user entered 35, convert to 0.35
        rQuantity = rQuantity / 100;
      }
      
      const res = await createApuResource({
        ...newResource,
        quantity: rQuantity,
        unit_price: parseFloat(newResource.unit_price) || 0,
        apu_id: selectedApu.id
      });
      setNewResource({ resource_type: 'Material', description: '', unit: '', quantity: 1, unit_price: 0 });
      loadResources(selectedApu.id);
      loadApus(); // To refresh the total price of the APU in the list
    } catch (error) {
      console.error(error);
      alert("Error al añadir recurso");
    }
  };

  const handleResourceTypeChange = (e, isNewApu) => {
    const type = e.target.value;
    const updateFn = isNewApu ? setTempResource : setNewResource;
    const currentState = isNewApu ? tempResource : newResource;
    
    if (type === 'Leyes Sociales') {
      updateFn({ ...currentState, resource_type: type, description: 'Leyes Sociales', unit: '%', quantity: 35, unit_price: 0 });
    } else if (type === 'Herramientas') {
      updateFn({ ...currentState, resource_type: type, description: 'Herramientas (%MO)', unit: '%', quantity: 3, unit_price: 0 });
    } else {
      updateFn({ ...currentState, resource_type: type, description: '', unit: '', quantity: 1, unit_price: 0 });
    }
  };

  const startEditingResource = (res) => {
    setEditingResourceId(res.id);
    let q = res.quantity;
    if (res.resource_type === 'Leyes Sociales' || res.resource_type === 'Herramientas') q = q * 100;
    setEditingResourceData({ ...res, quantity: q });
  };

  const handleUpdateResource = async () => {
    try {
      let rQuantity = parseFloat(editingResourceData.quantity) || 0;
      if ((editingResourceData.resource_type === 'Leyes Sociales' || editingResourceData.resource_type === 'Herramientas') && rQuantity > 1) {
        rQuantity = rQuantity / 100;
      }
      const rUnitPrice = (editingResourceData.resource_type === 'Leyes Sociales' || editingResourceData.resource_type === 'Herramientas') ? editingResourceData.unit_price : parseFloat(editingResourceData.unit_price) || 0;
      
      await updateApuResource(editingResourceId, selectedApu.id, {
        description: editingResourceData.description,
        unit: editingResourceData.unit,
        quantity: rQuantity,
        unit_price: rUnitPrice
      });
      setEditingResourceId(null);
      loadResources(selectedApu.id);
      loadApus();
    } catch (error) {
      console.error(error);
      alert("Error al actualizar recurso");
    }
  };

  const handleDeleteResource = async (id) => {
    try {
      await deleteApuResource(id, selectedApu.id);
      loadResources(selectedApu.id);
      loadApus();
    } catch (error) {
      console.error(error);
    }
  };

  const handleUpdateApu = async (e) => {
    e.preventDefault();
    try {
      const { title, code, unit, category } = editApuData;
      const cleanData = { title, code, unit, category };
      await updateApu(selectedApu.id, cleanData);
      setSelectedApu({ ...selectedApu, ...cleanData });
      setIsEditingApu(false);
      loadApus();
    } catch (error) {
      console.error(error);
      alert("Error al actualizar APU");
    }
  };

  const handleCopyApu = async (id, e) => {
    if (e) e.stopPropagation();
    try {
      const cloned = await copyApu(id);
      loadApus();
      setSelectedApu(cloned);
      setIsEditingApu(false);
    } catch (error) {
      console.error(error);
      alert("Error al copiar APU");
    }
  };

  // ========== IMPORT / EXPORT ==========
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['Código APU', 'Título APU', 'Unidad APU', 'Categoría APU', 'Tipo Recurso', 'Descripción Recurso', 'Unidad Recurso', 'Cantidad', 'Precio Unitario'],
      ['HOR-01', 'Hormigón H30', 'M3', 'Obra Gruesa', 'Material', 'Cemento Portland 25kg', 'UN', 12, 5500],
      ['HOR-01', '', '', '', 'Material', 'Arena gruesa', 'M3', 0.5, 18000],
      ['HOR-01', '', '', '', 'Mano de Obra', 'Jornalero', 'DIA', 0.5, 35000],
      ['PIN-01', 'Pintura Látex Interior', 'M2', 'Terminaciones', 'Material', 'Pintura Látex 1GL', 'GL', 0.15, 12000],
      ['PIN-01', '', '', '', 'Mano de Obra', 'Pintor', 'M2', 1, 3500],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 10 }, { wch: 18 }, { wch: 15 }, { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(wb, ws, 'APUs');
    XLSX.writeFile(wb, 'Plantilla_APUs.xlsx');
  };

  const handleExportApus = async () => {
    try {
      setLoading(true);
      const rows = [['Código APU', 'Título APU', 'Unidad APU', 'Categoría APU', 'Tipo Recurso', 'Descripción Recurso', 'Unidad Recurso', 'Cantidad', 'Precio Unitario']];
      for (const apu of apus) {
        const res = await getApuResources(apu.id);
        if (res.length === 0) {
          rows.push([apu.code, apu.title, apu.unit, apu.category || 'General', '', '', '', '', '']);
        } else {
          res.forEach((r, idx) => {
            rows.push([
              idx === 0 ? apu.code : '',
              idx === 0 ? apu.title : '',
              idx === 0 ? apu.unit : '',
              idx === 0 ? (apu.category || 'General') : '',
              r.resource_type, r.description, r.unit, r.quantity, r.unit_price
            ]);
          });
        }
      }
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 10 }, { wch: 18 }, { wch: 15 }, { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, ws, 'APUs');
      XLSX.writeFile(wb, 'Catalogo_APUs.xlsx');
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
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
        if (data.length < 2) { alert('El archivo está vacío o no tiene formato correcto.'); return; }

        const headers = data[0].map(h => h ? h.toString().toLowerCase().trim() : '');
        const codeIdx = headers.findIndex(h => h.includes('código') || h.includes('codigo'));
        const titleIdx = headers.findIndex(h => h.includes('título') || h.includes('titulo'));
        const unitIdx = headers.findIndex(h => h.includes('unidad apu'));
        const catIdx = headers.findIndex(h => h.includes('categoría') || h.includes('categoria'));
        const resTypeIdx = headers.findIndex(h => h.includes('tipo recurso') || h.includes('tipo'));
        const resDescIdx = headers.findIndex(h => h.includes('descripción recurso') || h.includes('descripcion recurso'));
        const resUnitIdx = headers.findIndex(h => h.includes('unidad recurso'));
        const qtyIdx = headers.findIndex(h => h.includes('cantidad'));
        const priceIdx = headers.findIndex(h => h.includes('precio'));

        if (codeIdx === -1 || titleIdx === -1) { alert('Faltan columnas requeridas (Código APU, Título APU).'); return; }

        // Group rows by APU code
        const apuMap = new Map();
        let lastCode = '';
        for (let i = 1; i < data.length; i++) {
          const row = data[i];
          if (!row || row.length === 0) continue;
          const code = row[codeIdx] ? row[codeIdx].toString().trim() : '';
          if (code) lastCode = code;
          if (!lastCode) continue;

          if (!apuMap.has(lastCode)) {
            apuMap.set(lastCode, {
              code: lastCode,
              title: row[titleIdx] ? row[titleIdx].toString().trim() : '',
              unit: row[unitIdx] ? row[unitIdx].toString().trim() : 'GL',
              category: row[catIdx] ? row[catIdx].toString().trim() : 'General',
              resources: []
            });
          }
          const apuEntry = apuMap.get(lastCode);
          // Fill title if this row has it (for the first row of each APU)
          if (row[titleIdx] && !apuEntry.title) apuEntry.title = row[titleIdx].toString().trim();

          const resType = resTypeIdx !== -1 && row[resTypeIdx] ? row[resTypeIdx].toString().trim() : '';
          const resDesc = resDescIdx !== -1 && row[resDescIdx] ? row[resDescIdx].toString().trim() : '';
          if (resDesc) {
            apuEntry.resources.push({
              resource_type: resType || 'Material',
              description: resDesc,
              unit: resUnitIdx !== -1 && row[resUnitIdx] ? row[resUnitIdx].toString().trim() : 'UN',
              quantity: qtyIdx !== -1 ? (parseFloat(row[qtyIdx]) || 0) : 0,
              unit_price: priceIdx !== -1 ? (parseFloat(row[priceIdx]) || 0) : 0
            });
          }
        }

        let created = 0;
        for (const [, apuData] of apuMap) {
          if (!apuData.title) continue;
          const createdApu = await createApu({ code: apuData.code, title: apuData.title, unit: apuData.unit, category: apuData.category });
          for (const res of apuData.resources) {
            await createApuResource({ ...res, apu_id: createdApu.id });
          }
          created++;
        }
        alert(`¡Se importaron ${created} APUs correctamente!`);
        loadApus();
      } catch (error) {
        console.error('Error procesando Excel:', error);
        alert('Error al procesar el archivo: ' + error.message);
      } finally {
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const getResourceIcon = (type) => {
    switch(type) {
      case 'Material': return <Package size={16} />;
      case 'Mano de Obra': return <Users size={16} />;
      case 'Equipo': return <Truck size={16} />;
      case 'Subcontrato': return <PenTool size={16} />;
      default: return <Package size={16} />;
    }
  };

  if (selectedApu) {
    // Si el creador tiene perfil admin o es 'system' (demo)
    const isSystemApu = selectedApu.user_id === 'system' || selectedApu.profiles?.role === 'admin';
    // Es el dueño si es el usuario actual. Si el usuario actual es admin, también puede considerarse dueño (para editar).
    const isOwner = isSuperAdmin || (currentUserId && selectedApu.user_id === currentUserId) || (isAdmin && selectedApu.profiles != null) || selectedApu.user_id === 'demo-user';

    const mainResources = resources.filter(r => r.resource_type !== 'Leyes Sociales' && r.resource_type !== 'Herramientas');
    const leyesSocialesRes = resources.find(r => r.resource_type === 'Leyes Sociales');
    const herramientasRes = resources.find(r => r.resource_type === 'Herramientas');
    
    const groupedResources = mainResources.reduce((acc, res) => {
      if (!acc[res.resource_type]) acc[res.resource_type] = [];
      acc[res.resource_type].push(res);
      return acc;
    }, {});

    // APU Details View
    return (
      <div className="page-container dashboard-content" style={{ animation: 'fadeIn 0.3s ease' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
          <button onClick={() => { setSelectedApu(null); setIsEditingApu(false); }} className="btn btn-secondary btn-icon" style={{ borderRadius: '50%' }}>
            <ArrowLeft size={20} />
          </button>
          
          {isEditingApu ? (
            <form onSubmit={handleUpdateApu} style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
              <input type="text" className="modern-input" required value={editApuData.code} onChange={e => setEditApuData({...editApuData, code: e.target.value})} placeholder="Código" style={{ width: '120px' }} />
              <input type="text" className="modern-input" required value={editApuData.title} onChange={e => setEditApuData({...editApuData, title: e.target.value})} placeholder="Título APU" style={{ flex: 1, minWidth: '200px' }} />
              <input type="text" className="modern-input" required value={editApuData.unit} onChange={e => setEditApuData({...editApuData, unit: e.target.value})} placeholder="Unidad" style={{ width: '80px' }} />
              <select className="modern-input" required value={editApuData.category} onChange={e => setEditApuData({...editApuData, category: e.target.value})} style={{ width: '180px' }}>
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
              <button type="submit" className="btn btn-primary btn-icon"><Save size={18} /></button>
              <button type="button" onClick={() => setIsEditingApu(false)} className="btn btn-secondary btn-icon"><X size={18} /></button>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div>
                <h1 className="page-title" style={{ marginBottom: '4px' }}>{selectedApu.title}</h1>
                <span style={{ color: 'var(--accent-primary)', fontSize: '0.9rem', fontWeight: '500' }}>
                  Código: {selectedApu.code} | Unidad: {selectedApu.unit}
                </span>
              </div>
              {isOwner && (
                <button onClick={() => { setEditApuData(selectedApu); setIsEditingApu(true); }} className="btn btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent' }} title="Editar APU">
                  <Edit2 size={18} />
                </button>
              )}
            </div>
          )}
          <div style={{ marginLeft: 'auto', background: 'var(--accent-gradient)', padding: '12px 24px', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-glow)' }}>
            <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.9rem', display: 'block' }}>Precio Unitario Total</span>
            <span style={{ color: 'white', fontSize: '1.8rem', fontWeight: 'bold' }}>
              ${apus.find(a => a.id === selectedApu.id)?.total_price?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) || '0'}
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr', gap: '24px' }}>
          <div className="glass-panel" style={{ padding: '24px', height: 'fit-content' }}>
            {isOwner ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h3 style={{ margin: 0, color: 'white' }}>Añadir Recurso</h3>
                {isAdmin && selectedApu.user_id !== currentUserId && selectedApu.user_id !== 'system' && (selectedApu.creator_role !== 'admin' && selectedApu.creator_role !== 'superadmin') && selectedApu.user_id !== 'demo-user' && (
                  <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', width: 'fit-content' }}>
                    <Users size={10} /> {selectedApu.creator_email || 'Perfil sin email'}
                  </span>
                )}
                  <button onClick={() => openMasterSearch('existingApu')} className="btn btn-secondary btn-sm" type="button">
                    <Database size={14} /> Buscar Maestro
                  </button>
                </div>
                <form onSubmit={handleCreateResource} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="input-group">
                    <label>Tipo</label>
                    <select className="input-control" value={newResource.resource_type} onChange={e => handleResourceTypeChange(e, false)}>
                      <option value="Material">Material</option>
                      <option value="Mano de Obra">Mano de Obra</option>
                      <option value="Equipo">Equipo</option>
                      <option value="Subcontrato">Subcontrato</option>
                      <option value="Leyes Sociales">Leyes Sociales</option>
                      <option value="Herramientas">Herramientas</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div className="input-group">
                    <label>Descripción</label>
                    <input type="text" className="input-control" required value={newResource.description} onChange={e => setNewResource({...newResource, description: e.target.value})} placeholder="Ej. Cemento Portland" readOnly={newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas'} />
                  </div>
                  <div className="input-group">
                    <label>Unidad</label>
                    <input type="text" className="input-control" required value={newResource.unit} onChange={e => setNewResource({...newResource, unit: e.target.value})} placeholder="Ej. KG, HR, M3" readOnly={newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas'} />
                  </div>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <div className="input-group" style={{ flex: 1 }}>
                      <label>{(newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas') ? 'Porcentaje (%)' : 'Cantidad (Rendimiento)'}</label>
                      <input type="number" step="any" className="input-control" required value={newResource.quantity} onChange={e => setNewResource({...newResource, quantity: e.target.value})} />
                    </div>
                    <div className="input-group" style={{ flex: 1 }}>
                      <label>Precio Unitario {(newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas') && '(Auto)'}</label>
                      <input type="number" step="any" className="input-control" required={newResource.resource_type !== 'Leyes Sociales' && newResource.resource_type !== 'Herramientas'} value={newResource.unit_price} onChange={e => setNewResource({...newResource, unit_price: e.target.value})} readOnly={newResource.resource_type === 'Leyes Sociales' || newResource.resource_type === 'Herramientas'} />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ marginTop: '8px' }}>
                    <Plus size={16} /> Añadir al APU
                  </button>
                </form>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <Copy size={48} style={{ opacity: 0.2, marginBottom: '16px', color: 'var(--text-muted)' }} />
                <h3 style={{ margin: '0 0 12px 0', color: 'white' }}>APU del Sistema</h3>
                {isAdmin && selectedApu.user_id !== currentUserId && selectedApu.user_id !== 'system' && (selectedApu.creator_role !== 'admin' && selectedApu.creator_role !== 'superadmin') && selectedApu.user_id !== 'demo-user' && (
                  <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', width: 'fit-content' }}>
                    <Users size={10} /> {selectedApu.creator_email || 'Perfil sin email'}
                  </span>
                )}
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>
                  Este es un APU de solo lectura. Para modificar sus recursos, debes crear una copia propia.
                </p>
                <button onClick={(e) => handleCopyApu(selectedApu.id, e)} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
                  <Copy size={16} /> Copiar APU
                </button>
              </div>
            )}
          </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {mainResources.length === 0 ? (
                <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Package size={48} style={{ opacity: 0.2, marginBottom: '16px', margin: '0 auto', display: 'block' }} />
                  <p>No hay recursos añadidos a este APU.</p>
                </div>
              ) : (
                Object.entries(groupedResources).map(([type, items]) => {
                  const isManoDeObra = type === 'Mano de Obra';
                  const subtotal = items.reduce((sum, res) => sum + (res.quantity * res.unit_price), 0);
                  let total = subtotal;
                  
                  if (isManoDeObra) {
                    if (leyesSocialesRes) total += leyesSocialesRes.quantity * leyesSocialesRes.unit_price;
                    if (herramientasRes) total += herramientasRes.quantity * herramientasRes.unit_price;
                  }

                  return (
                  <div key={type} className="glass-panel" style={{ padding: '24px', background: 'rgba(15, 23, 42, 0.4)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
                      <span className="status-badge" style={{ backgroundColor: 'rgba(99, 102, 241, 0.1)', color: 'var(--accent-primary)', padding: '6px 10px', borderRadius: '8px' }}>
                        {getResourceIcon(type)}
                      </span>
                      <h4 style={{ margin: 0, color: 'white', fontSize: '1.1rem' }}>{type}</h4>
                      <div style={{ marginLeft: 'auto', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        {items.length} ítem{items.length !== 1 ? 's' : ''}
                      </div>
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {items.map(res => (
                        editingResourceId === res.id ? (
                          <div key={res.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--accent-primary)' }}>
                            <div style={{ flex: 2, display: 'flex', gap: '8px' }}>
                              <input type="text" className="modern-input" value={editingResourceData.description} onChange={e => setEditingResourceData({...editingResourceData, description: e.target.value})} style={{ flex: 1 }} readOnly={res.resource_type === 'Leyes Sociales' || res.resource_type === 'Herramientas'} placeholder="Descripción" />
                              <input type="text" className="modern-input" value={editingResourceData.unit} onChange={e => setEditingResourceData({...editingResourceData, unit: e.target.value})} style={{ width: '80px' }} readOnly={res.resource_type === 'Leyes Sociales' || res.resource_type === 'Herramientas'} placeholder="Unidad" />
                            </div>
                            <div style={{ flex: 1, display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                              <div className="input-group" style={{ margin: 0, width: '100px' }}>
                                <label style={{ fontSize: '0.75rem', marginBottom: '4px' }}>{(res.resource_type === 'Leyes Sociales' || res.resource_type === 'Herramientas') ? '%' : 'Cant'}</label>
                                <input type="number" step="any" className="modern-input" value={editingResourceData.quantity} onChange={e => setEditingResourceData({...editingResourceData, quantity: e.target.value})} />
                              </div>
                              <div className="input-group" style={{ margin: 0, width: '120px' }}>
                                <label style={{ fontSize: '0.75rem', marginBottom: '4px' }}>P. Unit</label>
                                <input type="number" step="any" className="modern-input" value={editingResourceData.unit_price} onChange={e => setEditingResourceData({...editingResourceData, unit_price: e.target.value})} readOnly={res.resource_type === 'Leyes Sociales' || res.resource_type === 'Herramientas'} />
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', marginLeft: '16px' }}>
                              <button onClick={handleUpdateResource} className="btn btn-primary btn-icon"><Save size={16} /></button>
                              <button onClick={() => setEditingResourceId(null)} className="btn btn-secondary btn-icon"><X size={16} /></button>
                            </div>
                          </div>
                        ) : (
                          <div key={res.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)', transition: 'all 0.2s', border: '1px solid rgba(255,255,255,0.02)' }}>
                            <div style={{ flex: 2 }}>
                              <div style={{ fontWeight: '500', color: 'white', fontSize: '0.95rem', marginBottom: '4px' }}>{res.description}</div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Unidad: {res.unit}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Rendimiento</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>{res.quantity}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>P. Unitario</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>${res.unit_price?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Subtotal</div>
                              <div style={{ fontWeight: 'bold', color: 'var(--accent-primary)', fontSize: '1.05rem' }}>${((res.quantity || 0) * (res.unit_price || 0)).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            {isOwner && (
                              <div style={{ marginLeft: '16px', display: 'flex', gap: '8px' }}>
                                <button onClick={() => startEditingResource(res)} className="btn btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent' }} title="Editar recurso">
                                  <Edit2 size={18} />
                                </button>
                                <button onClick={() => handleDeleteResource(res.id)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent' }} title="Eliminar recurso">
                                  <Trash2 size={18} />
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      ))}

                      {isManoDeObra && (leyesSocialesRes || herramientasRes) && (
                        <>
                          <div style={{ padding: '8px 16px', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                            <span style={{ color: 'var(--text-muted)', marginRight: '12px' }}>Subtotal mano de obra: </span>
                            <span style={{ color: 'white', fontWeight: 'bold' }}>${subtotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                          </div>
                          
                          {leyesSocialesRes && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-md)', border: '1px dashed rgba(255,255,255,0.05)', marginBottom: herramientasRes ? '8px' : '0' }}>
                            <div style={{ flex: 2 }}>
                              <div style={{ fontWeight: '500', color: 'white', fontSize: '0.95rem' }}>{leyesSocialesRes.description}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Porcentaje</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>{leyesSocialesRes.quantity * 100}%</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>P. Unitario</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>${leyesSocialesRes.unit_price?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Subtotal</div>
                              <div style={{ fontWeight: 'bold', color: 'var(--accent-primary)', fontSize: '1.05rem' }}>${((leyesSocialesRes.quantity || 0) * (leyesSocialesRes.unit_price || 0)).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            {isOwner && (
                              <div style={{ marginLeft: '16px', display: 'flex', gap: '8px' }}>
                                <button onClick={() => startEditingResource(leyesSocialesRes)} className="btn btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent' }} title="Editar Leyes Sociales">
                                  <Edit2 size={18} />
                                </button>
                                <div style={{ width: '38px' }}></div>
                              </div>
                            )}
                          </div>
                          )}

                          {herramientasRes && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-md)', border: '1px dashed rgba(255,255,255,0.05)' }}>
                            <div style={{ flex: 2 }}>
                              <div style={{ fontWeight: '500', color: 'white', fontSize: '0.95rem' }}>{herramientasRes.description}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Porcentaje</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>{herramientasRes.quantity * 100}%</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>P. Unitario</div>
                              <div style={{ fontWeight: '500', color: '#e2e8f0' }}>${herramientasRes.unit_price?.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            <div style={{ flex: 1, textAlign: 'right' }}>
                              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Subtotal</div>
                              <div style={{ fontWeight: 'bold', color: 'var(--accent-primary)', fontSize: '1.05rem' }}>${((herramientasRes.quantity || 0) * (herramientasRes.unit_price || 0)).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</div>
                            </div>
                            {isOwner && (
                              <div style={{ marginLeft: '16px', display: 'flex', gap: '8px' }}>
                                <button onClick={() => startEditingResource(herramientasRes)} className="btn btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent' }} title="Editar Herramientas">
                                  <Edit2 size={18} />
                                </button>
                                <div style={{ width: '38px' }}></div>
                              </div>
                            )}
                          </div>
                          )}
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
                )})
              )}
            </div>
        </div>
        {showMasterSearch && (
          <MasterSearchModal onClose={() => setShowMasterSearch(false)} onSelect={selectMasterResource} />
        )}
      </div>
    );
  }

  // APU List View
  const filteredApus = apus.filter(a => {
    const searchTermLower = searchTerm.toLowerCase();
    const searchMatch = 
      (a.title && a.title.toLowerCase().includes(searchTermLower)) || 
      (a.code && a.code.toLowerCase().includes(searchTermLower)) ||
      (a.category && a.category.toLowerCase().includes(searchTermLower)) ||
      (a.unit && a.unit.toLowerCase().includes(searchTermLower));
    
    const categoryMatch = filterCategory === '' || a.category === filterCategory;
    return searchMatch && categoryMatch;
  });

  const uniqueCategories = [...new Set(apus.map(a => a.category))].filter(Boolean);

  return (
    <div className="page-container dashboard-content" style={{ animation: 'fadeIn 0.3s ease', paddingBottom: '100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 className="page-title">Catálogo de APUs</h1>
          <p style={{ color: 'var(--text-muted)' }}>Gestiona tus Análisis de Precios Unitarios base.</p>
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
                  <button onClick={() => { handleExportApus(); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                    <Download size={16} style={{ color: '#22c55e', flexShrink: 0 }} /> Exportar APUs
                  </button>
                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '0 12px' }} />
                  <button onClick={() => { fileInputRef.current?.click(); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                    <Upload size={16} style={{ color: '#3b82f6', flexShrink: 0 }} /> Importar desde Excel
                  </button>
                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '0 12px' }} />
                  <button onClick={() => { setShowPrestoImport(true); setShowToolsMenu(false); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '14px 20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.15s' }} onMouseEnter={e => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseLeave={e => e.target.style.background = 'transparent'}>
                    <FileSpreadsheet size={16} style={{ color: '#f59e0b', flexShrink: 0 }} /> Importar APUs (PRESTO)
                  </button>
                </div>
              </>
            )}
          </div>
          <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept=".xlsx, .xls" onChange={handleFileUpload} />
          <button className="btn btn-primary" onClick={() => setShowNewApu(true)}>
            <Plus size={18} /> Crear Nuevo APU
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="glass-panel" style={{ marginBottom: '16px', padding: '16px 24px' }}>
        <div className="input-group" style={{ position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }} />
          <input 
            type="text" 
            className="modern-input" 
            style={{ paddingLeft: '40px', width: '100%' }} 
            placeholder="Buscar por nombre, código, categoría..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>



      {showNewApu && (
        <div className="budget-chapter-card glass-panel" style={{ marginBottom: '24px', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
            <button onClick={() => setShowNewApu(false)} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.05)' }}>
              <ArrowLeft size={20} />
            </button>
            <h3 style={{ margin: 0, color: 'white', fontSize: '1.2rem' }}>Nuevo APU</h3>
          </div>

          <form onSubmit={handleCreateApu} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
              <div className="input-group" style={{ flex: '1', minWidth: '150px' }}>
                <label>Código</label>
                <input type="text" className="modern-input" required value={newApu.code} onChange={e => setNewApu({...newApu, code: e.target.value})} placeholder="Ej. HOR-01" />
              </div>
              <div className="input-group" style={{ flex: '3', minWidth: '250px' }}>
                <label>Descripción / Título</label>
                <input type="text" className="modern-input" required value={newApu.title} onChange={e => setNewApu({...newApu, title: e.target.value})} placeholder="Ej. Hormigón H30" />
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
              <div className="input-group" style={{ flex: '1', minWidth: '200px' }}>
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
              <div className="input-group" style={{ flex: '1', minWidth: '150px', maxWidth: '200px' }}>
                <label>Unidad</label>
                <input type="text" className="modern-input" required value={newApu.unit} onChange={e => setNewApu({...newApu, unit: e.target.value})} placeholder="M3, ML..." />
              </div>
            </div>

            {/* RECURSOS DEL APU */}
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', marginTop: '16px', paddingTop: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h4 style={{ color: 'white', margin: 0, fontSize: '1.1rem' }}>Recursos del APU (Opcional)</h4>
                  <button onClick={() => openMasterSearch('newApu')} className="btn btn-secondary btn-sm" type="button">
                    <Database size={14} /> Buscar en Catálogo Maestro
                  </button>
                </div>
                
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '8px' }}>
                  <div className="input-group" style={{ flex: '1', minWidth: '120px' }}>
                    <label>Tipo</label>
                    <select className="modern-input" value={tempResource.resource_type} onChange={e => handleResourceTypeChange(e, true)}>
                      <option value="Material">Material</option>
                      <option value="Mano de Obra">Mano de Obra</option>
                      <option value="Equipo">Equipo</option>
                      <option value="Subcontrato">Subcontrato</option>
                      <option value="Leyes Sociales">Leyes Sociales</option>
                      <option value="Herramientas">Herramientas</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div className="input-group" style={{ flex: '2', minWidth: '150px' }}>
                    <label>Descripción</label>
                    <input type="text" className="modern-input" value={tempResource.description} onChange={e => setTempResource({...tempResource, description: e.target.value})} placeholder="Ej. Cemento" readOnly={tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas'} />
                  </div>
                  <div className="input-group" style={{ width: '80px' }}>
                    <label>Unidad</label>
                    <input type="text" className="modern-input" value={tempResource.unit} onChange={e => setTempResource({...tempResource, unit: e.target.value})} placeholder="KG" readOnly={tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas'} />
                  </div>
                  <div className="input-group" style={{ width: '100px' }}>
                    <label>{(tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas') ? 'Porcentaje (%)' : 'Cantidad'}</label>
                    <input type="number" step="any" className="modern-input" value={tempResource.quantity} onChange={e => setTempResource({...tempResource, quantity: e.target.value})} />
                  </div>
                  <div className="input-group" style={{ width: '120px' }}>
                    <label>P. Unitario {(tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas') && '(Auto)'}</label>
                    <input type="number" step="any" className="modern-input" value={tempResource.unit_price} onChange={e => setTempResource({...tempResource, unit_price: e.target.value})} readOnly={tempResource.resource_type === 'Leyes Sociales' || tempResource.resource_type === 'Herramientas'} />
                  </div>
                  <button type="button" onClick={handleAddResourceToNewApu} className="btn btn-secondary" style={{ padding: '0 16px', height: '42px', background: 'rgba(255,255,255,0.05)' }}>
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
                      const herramientasMonto = subtotal * (newApuHerramientas / 100);
                      if (isManoDeObra) {
                        total += leyesSocialesMonto + herramientasMonto;
                      }

                      return (
                        <div key={type} className="glass-panel" style={{ padding: '20px', background: 'rgba(15, 23, 42, 0.4)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
                            <span className="status-badge" style={{ backgroundColor: 'rgba(99, 102, 241, 0.1)', color: 'var(--accent-primary)', padding: '6px 10px', borderRadius: '8px' }}>
                              {getResourceIcon(type)}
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
                                  <button type="button" onClick={() => handleRemoveResourceFromNewApu(originalIndex)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent' }}>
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
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px dashed rgba(255,255,255,0.05)', marginTop: '8px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <span style={{ color: 'white', fontWeight: '500' }}>Herramientas (%MO)</span>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <input 
                                        type="number" 
                                        className="modern-input" 
                                        style={{ width: '60px', padding: '2px 8px', height: '24px', fontSize: '0.9rem', background: 'rgba(255,255,255,0.1)', color: 'white' }} 
                                        value={newApuHerramientas} 
                                        onChange={e => setNewApuHerramientas(parseFloat(e.target.value) || 0)} 
                                      />
                                      <span>% x ${subtotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                    <span style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>
                                      ${herramientasMonto.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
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
                        (newResources.filter(r => r.resource_type === 'Mano de Obra').reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0) * (newApuLeyesSociales / 100)) +
                        (newResources.filter(r => r.resource_type === 'Mano de Obra').reduce((acc, curr) => acc + (parseFloat(curr.quantity) * parseFloat(curr.unit_price)), 0) * (newApuHerramientas / 100))
                      ).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) }
                    </div>
                  </div>
                ) : null;
                })()}
            </div>

            <div style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowNewApu(false)} className="btn btn-secondary" style={{ padding: '0 24px' }}>Cancelar</button>
              <button type="submit" className="btn btn-primary" style={{ padding: '0 24px' }}>Guardar APU</button>
            </div>
          </form>
        </div>
      )}

      {/* MASTER SEARCH MODAL */}
      {showMasterSearch && (
        <MasterSearchModal onClose={() => setShowMasterSearch(false)} onSelect={selectMasterResource} />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px' }}>Cargando catálogo...</div>
      ) : apus.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
          No hay APUs en tu catálogo. Crea uno para empezar.
        </div>
        ) : filterCategory === '' && searchTerm === '' ? (
          <div className="apu-grid">
            {uniqueCategories.map((cat, i) => (
              <div 
                key={cat} 
                className="apu-card" 
                onClick={() => setFilterCategory(cat)}
                style={{ animation: `fadeInUp 0.4s ease forwards`, animationDelay: `${i * 0.05}s`, opacity: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '160px' }}
              >
                <Package size={40} style={{ color: 'var(--accent-primary)', marginBottom: '16px' }} />
                <h3 style={{ margin: 0, color: 'white', textAlign: 'center', fontSize: '1.2rem' }}>{cat}</h3>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '8px' }}>
                  {apus.filter(a => a.category === cat).length} APUs
                </span>
              </div>
            ))}
          </div>
        ) : (
            <div>
              {filterCategory !== '' && searchTerm === '' && (
                <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center' }}>
                  <button className="btn btn-icon" onClick={() => setFilterCategory('')} style={{ color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)' }}>
                    <ArrowLeft size={20} />
                  </button>
                  <h2 style={{ margin: '0 0 0 16px', color: 'white', fontSize: '1.5rem' }}>{filterCategory}</h2>
                </div>
              )}
              {filteredApus.length === 0 ? (
                <div className="glass-panel" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  No se encontraron resultados para tu búsqueda.
                </div>
              ) : (
                <div className="apu-grid">
                  {filteredApus.map((apu, i) => {
                const isSystemApu = apu.user_id === 'system' || (apu.creator_role === 'admin' || apu.creator_role === 'superadmin' || apu.creator_role === 'company_admin');
                const isOwner = isSuperAdmin || (currentUserId && apu.user_id === currentUserId) || (isAdmin && apu.creator_role != null);
                return (
                  <div 
                    key={apu.id} 
                    className="apu-card" 
                    onClick={() => setSelectedApu(apu)}
                    style={{ animation: `fadeInUp 0.4s ease forwards`, animationDelay: `${i * 0.05}s`, opacity: 0 }}
                  >
                    <div className="apu-card-header">
                      <span className="apu-card-badge">{apu.category || 'General'}</span>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {isOwner ? (
                          <>
                            <button onClick={(e) => handleCopyApu(apu.id, e)} className="btn btn-icon" style={{ color: 'var(--text-muted)', background: 'transparent', padding: '4px' }} title="Duplicar APU">
                              <Copy size={16} />
                            </button>
                            <button onClick={(e) => handleDeleteApu(apu.id, e)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent', padding: '4px' }} title="Eliminar APU">
                              <Trash2 size={16} />
                            </button>
                          </>
                        ) : (
                          <button onClick={(e) => handleCopyApu(apu.id, e)} className="btn btn-sm" style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '8px', padding: '4px 10px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }} title="Copiar APU a mi catálogo">
                            <Copy size={12} /> Copiar
                          </button>
                        )}
                      </div>
                    </div>
              
              <div style={{ marginTop: '8px' }}>
                <div style={{ fontSize: '0.85rem', color: 'var(--accent-primary)', fontWeight: 'bold', marginBottom: '4px' }}>
                  {apu.code}
                </div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'white', lineHeight: '1.4' }}>
                  {apu.title}
                </h3>
                {isAdmin && apu.user_id !== currentUserId && apu.user_id !== 'system' && (apu.creator_role !== 'admin' && apu.creator_role !== 'superadmin') && apu.user_id !== 'demo-user' && (
                  <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '6px', width: 'fit-content' }}>
                    <Users size={10} /> {apu.creator_email || 'Perfil sin email'}
                  </span>
                )}
              </div>
              
              <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Por {apu.unit}</span>
                <span style={{ color: 'white', fontSize: '1.5rem', fontWeight: 'bold' }}>
                  ${(apu.total_price || 0).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                </span>
              </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    )}

      {/* Modal Importación PRESTO */}
      {showPrestoImport && (
        <PrestoImportModal
          onClose={() => setShowPrestoImport(false)}
          onImported={() => loadApus()}
        />
      )}
    </div>
  );
};
