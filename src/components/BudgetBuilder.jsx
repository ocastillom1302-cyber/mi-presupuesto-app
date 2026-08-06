import React, { useState, useEffect } from 'react';
import { getBudgetRows, updateBudgetSettings, createBudgetRow, updateBudgetRow, deleteBudgetRow, createBudgetRowsBatch } from '../lib/budgetService';
import { getApus } from '../lib/apuService';
import { exportBudgetToPDF, exportBudgetToExcel } from '../lib/exportService';
import { downloadImportTemplate, parseExcelImport } from '../lib/importService';

import { PdfPreviewModal } from './PdfPreviewModal';
import { ResourceTakeoffModal } from './ResourceTakeoffModal';
import ApuMultiSelectModal from './ApuMultiSelectModal';
import { ChapterSelectModal } from './ChapterSelectModal';
import { ArrowLeft, Plus, Trash2, FileText, Download, ListPlus, Layers, Edit2, X, Save, Upload, ChevronDown, Activity, Settings, Menu } from 'lucide-react';

export const BudgetBuilder = ({ budget, onBack, onOpenProgress }) => {
  const [rows, setRows] = useState([]);
  const [apus, setApus] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Footer settings
  const [taxPercentage, setTaxPercentage] = useState(budget.tax_percentage || 19);
  const [utilityPercentage, setUtilityPercentage] = useState(budget.utility_percentage || 10);
  const [generalExpensesPercentage, setGeneralExpensesPercentage] = useState(budget.general_expenses_percentage || 10);

  // Modals State
  const [pdfPreviewData, setPdfPreviewData] = useState(null);
  const [isTakeoffModalOpen, setIsTakeoffModalOpen] = useState(false);
  const [multiSelectModalData, setMultiSelectModalData] = useState({ isOpen: false, chapterId: null });
  const [isChapterModalOpen, setIsChapterModalOpen] = useState(false);
  const [chapterModalData, setChapterModalData] = useState({ parentId: null, level: 0 });
  const [isEditMetadataModalOpen, setIsEditMetadataModalOpen] = useState(false);
  const fileInputRef = React.useRef(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState(false);

  const [editMetadataTemp, setEditMetadataTemp] = useState({ title: '', budget_number: '', client: '' });
  
  const openEditMetadataModal = () => {
    setEditMetadataTemp({
      title: metadata.title,
      budget_number: metadata.budget_number,
      client: metadata.client
    });
    setIsEditMetadataModalOpen(true);
  };

  const handleSaveMetadataModal = () => {
    setMetadata(prev => ({ ...prev, ...editMetadataTemp }));
    import('../lib/budgetService').then(({ updateBudgetSettings }) => {
      updateBudgetSettings(budget.id, editMetadataTemp).catch(console.error);
    });
    setIsEditMetadataModalOpen(false);
  };

  // Budget Metadata State
  const [metadata, setMetadata] = useState({
    title: budget.title || '',
    budget_number: budget.budget_number || '',
    client: budget.client || ''
  });

  const handleUpdateMetadata = (field, value) => {
    setMetadata(prev => ({ ...prev, [field]: value }));
    import('../lib/budgetService').then(({ updateBudgetSettings }) => {
      updateBudgetSettings(budget.id, { [field]: value }).catch(console.error);
    });
  };

  useEffect(() => {
    loadData();
  }, [budget.id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rowsData, apusData] = await Promise.all([
        getBudgetRows(budget.id),
        getApus()
      ]);
      
      let sorted = [...(rowsData || [])].sort((a, b) => a.order_index - b.order_index);
      let needsRebalance = false;
      for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i + 1].order_index - sorted[i].order_index < 10) {
          needsRebalance = true;
          break;
        }
      }
      
      if (needsRebalance) {
        const promises = sorted.map((row, index) => {
          const newOrder = (index + 1) * 100;
          return updateBudgetRow(row.id, { order_index: newOrder }, budget.id);
        });
        await Promise.all(promises);
      }

      setRows(sorted);
      setApus(apusData);
    } catch (error) {
      console.error("Error loading budget data", error);
    } finally {
      setLoading(false);
    }
  };

  const sortedRows = [...rows].sort((a, b) => a.order_index - b.order_index);

  const handleAddTitle = () => {
    setChapterModalData({ parentId: null, level: 0 });
    setIsChapterModalOpen(true);
  };

  const handleAddSubchapter = (parentId, currentLevel) => {
    setChapterModalData({ parentId: parentId, level: currentLevel + 1 });
    setIsChapterModalOpen(true);
  };

  const handleConfirmChapterAdd = async (title) => {
    setIsChapterModalOpen(false);
    
    let newOrder = sortedRows.length > 0 ? sortedRows[sortedRows.length - 1].order_index + 100 : 100;
    let newCode = '';
    
    if (chapterModalData.parentId) {
      // Subcapítulo: buscar el padre y calcular código hijo
      const parentIndex = sortedRows.findIndex(r => r.id === chapterModalData.parentId);
      if (parentIndex !== -1) {
        const parentRow = sortedRows[parentIndex];
        const parentCode = parentRow.code || '';
        
        // Contar subcapítulos existentes bajo este padre
        let subchapterCount = 0;
        for (let i = parentIndex + 1; i < sortedRows.length; i++) {
          const r = sortedRows[i];
          if (r.row_type === 'title' && (r.level || 0) <= (parentRow.level || 0)) break;
          if (r.row_type === 'title' && (r.level || 0) === chapterModalData.level) {
            subchapterCount++;
          }
        }
        newCode = parentCode ? `${parentCode}.${subchapterCount + 1}` : `${subchapterCount + 1}`;
        
        let insertIndex = parentIndex + 1;
        while (insertIndex < sortedRows.length) {
          const r = sortedRows[insertIndex];
          if (r.row_type === 'title' && (r.level || 0) <= chapterModalData.level - 1) {
             break;
          }
          insertIndex++;
        }
        if (insertIndex < sortedRows.length) {
           newOrder = sortedRows[insertIndex - 1].order_index + 1;
        }
      }
    } else {
      // Capítulo principal (nivel 0): contar capítulos de nivel 0 existentes
      const topLevelChapters = sortedRows.filter(r => r.row_type === 'title' && (r.level || 0) === 0);
      newCode = `${topLevelChapters.length + 1}`;
    }

    try {
      await createBudgetRow({
        budget_id: budget.id,
        row_type: 'title',
        order_index: newOrder,
        code: newCode,
        level: chapterModalData.level,
        description: title,
      });
      loadData();
    } catch (error) {
      console.error('Error adding chapter:', error);
      alert('Hubo un error al crear el capítulo.');
    }
  };

  const handleAddItemToTitle = (titleId) => {
    setMultiSelectModalData({ isOpen: true, chapterId: titleId });
  };

  const handleConfirmMultiSelect = async (selectedApus) => {
    try {
      const chapterId = multiSelectModalData.chapterId;
      setMultiSelectModalData({ isOpen: false, chapterId: null });
      
      const currentSortedRows = [...rows].sort((a, b) => a.order_index - b.order_index);
      const chapterIndex = currentSortedRows.findIndex(r => r.id === chapterId);
      if (chapterIndex === -1) return;

      const chapterRow = currentSortedRows[chapterIndex];
      const chapterCode = chapterRow.code || '';
      const chapterLevel = chapterRow.level || 0;

      // Find all direct items under this chapter (not items under sub-chapters)
      const directItems = [];
      for (let i = chapterIndex + 1; i < currentSortedRows.length; i++) {
        const r = currentSortedRows[i];
        if (r.row_type === 'title' && (r.level || 0) <= chapterLevel) break;
        if (r.row_type === 'title') continue; // skip sub-chapter titles
        // Only count items directly under this chapter (before any sub-chapter)
        let isDirectChild = true;
        for (let j = chapterIndex + 1; j < i; j++) {
          if (currentSortedRows[j].row_type === 'title' && (currentSortedRows[j].level || 0) > chapterLevel) {
            isDirectChild = false;
            break;
          }
        }
        if (isDirectChild) directItems.push(r);
      }
      
      // Find the last item/row position to insert after
      let insertAfterIndex = chapterIndex;
      for (let i = chapterIndex + 1; i < currentSortedRows.length; i++) {
        const r = currentSortedRows[i];
        if (r.row_type === 'title' && (r.level || 0) <= chapterLevel) break;
        insertAfterIndex = i;
      }
      const lastOrderIndex = currentSortedRows[insertAfterIndex].order_index;
      
      // Find the highest item number suffix under this chapter
      let highestSuffix = 0;
      directItems.forEach(item => {
        if (item.code && chapterCode) {
          // Parse the last number segment from the code
          const parts = item.code.split('.');
          const lastPart = parseInt(parts[parts.length - 1]);
          if (!isNaN(lastPart) && lastPart > highestSuffix) {
            highestSuffix = lastPart;
          }
        }
      });
      
      const newRowsPromises = selectedApus.map((apu, idx) => {
        const itemNumber = highestSuffix + idx + 1;
        const itemCode = chapterCode ? `${chapterCode}.${itemNumber}` : `${itemNumber}`;
        const newOrder = lastOrderIndex + idx + 1;
        
        return createBudgetRow({
          budget_id: budget.id,
          apu_id: apu.id,
          row_type: 'item',
          order_index: newOrder,
          code: itemCode,
          description: apu.title,
          unit: apu.unit,
          quantity: 1,
          unit_price: apu.total_price || 0
        });
      });

      await Promise.all(newRowsPromises);
      loadData();
      
    } catch (error) {
      console.error('Error adding multiple APUs:', error);
      alert('Hubo un error al agregar las partidas.');
    }
  };

  const handleDeleteRow = async (id) => {
    try {
      await deleteBudgetRow(id, budget.id);
      loadData();
    } catch (error) {
      console.error(error);
    }
  };

  const updateRowField = async (id, field, value) => {
    const updatedRows = [...rows];
    const index = updatedRows.findIndex(r => r.id === id);
    if (index === -1) return;
    
    updatedRows[index][field] = value;
    
    if (field === 'quantity' || field === 'unit_price') {
      const q = parseFloat(updatedRows[index].quantity) || 0;
      const up = parseFloat(updatedRows[index].unit_price) || 0;
      updatedRows[index].total_price = q * up;
    }
    
    setRows(updatedRows);

    try {
      const updates = { [field]: value };
      if (field === 'quantity' || field === 'unit_price') {
        updates.total_price = updatedRows[index].total_price;
      }
      await updateBudgetRow(id, updates, budget.id);
    } catch (error) {
      console.error("Error updating row", error);
    }
  };

  const handleApuSelect = async (rowId, apuId) => {
    const selectedApu = apus.find(a => a.id === apuId);
    if (!selectedApu) return;

    try {
      const updates = {
        apu_id: selectedApu.id,
        description: selectedApu.title,
        unit: selectedApu.unit,
        unit_price: selectedApu.total_price,
        total_price: (rows.find(r => r.id === rowId).quantity || 0) * selectedApu.total_price
      };
      const updatedRow = await updateBudgetRow(rowId, updates, budget.id);
      
      const updatedRows = [...rows];
      const index = updatedRows.findIndex(r => r.id === rowId);
      updatedRow.total_price = updatedRow.total_price != null ? updatedRow.total_price : updates.total_price;
      updatedRows[index] = updatedRow;
      setRows(updatedRows);
    } catch (error) {
      console.error(error);
    }
  };

  // Calculations
  const calculateRowTotal = (row) => {
    if (row.row_type === 'title') return 0;
    const q = parseFloat(row.quantity) || 0;
    const up = parseFloat(row.unit_price) || 0;
    return q * up;
  };
  
  const totalAmount = rows.reduce((acc, curr) => acc + calculateRowTotal(curr), 0);
  const generalExpensesValue = totalAmount * (generalExpensesPercentage / 100);
  const utilitiesValue = totalAmount * (utilityPercentage / 100);
  const netTotal = totalAmount + generalExpensesValue + utilitiesValue;
  const taxValue = netTotal * (taxPercentage / 100);
  const grandTotal = netTotal + taxValue;

  const handleUpdateSettings = async (field, value) => {
    const numValue = parseFloat(value) || 0;
    if (field === 'utility') setUtilityPercentage(numValue);
    if (field === 'tax') setTaxPercentage(numValue);
    if (field === 'generalExpenses') setGeneralExpensesPercentage(numValue);
    
    import('../lib/budgetService').then(({ updateBudgetSettings }) => {
      let dbField = '';
      if (field === 'utility') dbField = 'utility_percentage';
      if (field === 'tax') dbField = 'tax_percentage';
      if (field === 'generalExpenses') dbField = 'general_expenses_percentage';

      if (dbField) {
        updateBudgetSettings(budget.id, { [dbField]: numValue }).catch(console.error);
      }
    });
  };

  const handleExportPDF = () => {
    const doc = exportBudgetToPDF({ ...budget, ...metadata }, structuredData, {
      totalAmount, generalExpensesValue, utilitiesValue, taxValue, grandTotal, generalExpensesPercentage, utilityPercentage, taxPercentage
    });
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    setPdfPreviewData({ url, doc });
  };

  const handleDownloadPDF = () => {
    if (pdfPreviewData && pdfPreviewData.doc) {
      const filename = `Presupuesto_${metadata.budget_number}_${metadata.client.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.pdf`;
      pdfPreviewData.doc.save(filename);
      handleClosePdfPreview();
    }
  };

  const handleClosePdfPreview = () => {
    if (pdfPreviewData && pdfPreviewData.url) {
      URL.revokeObjectURL(pdfPreviewData.url); // Clean up memory
    }
    setPdfPreviewData(null);
  };

  const handleExportExcel = () => {
    exportBudgetToExcel({ ...budget, ...metadata }, structuredData, {
      totalAmount, generalExpensesValue, utilitiesValue, taxValue, grandTotal, generalExpensesPercentage, utilityPercentage, taxPercentage
    });
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    try {
      setIsImporting(true);
      const parsedRows = await parseExcelImport(file);
      if (parsedRows.length === 0) {
        alert("El archivo parece estar vacio o no tiene un formato válido.");
        return;
      }
      
      const startOrderIndex = rows.length > 0 ? Math.max(...rows.map(r => r.order_index)) : 0;
      
      const rowsToInsert = parsedRows.map((r, i) => ({
        ...r,
        order_index: startOrderIndex + (i + 1) * 10
      }));
      
      await createBudgetRowsBatch(rowsToInsert, budget.id);
      await loadData();
      alert("¡Presupuesto importado exitosamente!");
      
    } catch (error) {
      console.error(error);
      alert("Error al importar el archivo Excel: " + error.message);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };


  // Parse hierarchy
  const structuredData = [];
    const stack = [];

    sortedRows.forEach(row => {
      if (row.row_type === 'title') {
        const lvl = row.level || 0;
        const newChapter = { ...row, children: [], items: [] };
        
        if (lvl === 0) {
          structuredData.push(newChapter);
          stack.length = 1;
          stack[0] = newChapter;
        } else {
          const parent = stack[lvl - 1];
          if (parent) {
            parent.children.push(newChapter);
          } else {
            structuredData.push(newChapter); 
          }
          stack.length = lvl + 1;
          stack[lvl] = newChapter;
        }
      } else {
        const parent = stack[stack.length - 1];
        if (parent) {
          parent.items.push(row);
        } else {
          structuredData.push({ ...row, isLoose: true });
        }
      }
    });

    const renderNode = (node) => {
      if (node.isLoose || node.row_type === 'item') {
        const item = node;
        return (
          <div key={item.id} className={item.isLoose ? "budget-item-row budget-item-row-loose" : "budget-item-row"} style={item.isLoose ? { margin: '0 16px' } : {}}>
            <input 
              type="text" 
              value={item.code || ''} 
              readOnly
              className="modern-input"
              style={{ fontFamily: 'monospace', width: '80px', background: 'transparent', border: 'none', color: 'var(--accent-primary)' }}
            />
            
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <input 
                type="text" 
                value={item.description} 
                onChange={(e) => updateRowField(item.id, 'description', e.target.value)}
                className="modern-input" 
                placeholder="Descripción de la partida"
                style={{ width: '100%' }}
              />
            </div>

            <input 
              type="text" 
              value={item.unit || ''} 
              onChange={(e) => updateRowField(item.id, 'unit', e.target.value)}
              className="modern-input" 
              placeholder="Und."
              style={{ textAlign: 'center' }}
            />

            <input 
              type="number"
              step="any" 
              value={item.quantity === 0 ? '' : item.quantity} 
              onChange={(e) => updateRowField(item.id, 'quantity', e.target.value)}
              className="modern-input modern-input-number" 
            />

            <input 
              type="number"
              step="any" 
              value={item.unit_price === 0 ? '' : item.unit_price} 
              onChange={(e) => updateRowField(item.id, 'unit_price', e.target.value)}
              className="modern-input modern-input-number" 
            />

            <div className="item-total">
              ${calculateRowTotal(item).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => handleDeleteRow(item.id)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent' }} title="Eliminar Partida">
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        );
      }

      return (
        <div key={node.id} className="budget-chapter-card" style={{ marginLeft: `${(node.level || 0) * 16}px`, marginTop: (node.level || 0) > 0 ? '8px' : '24px' }}>
          <div className="budget-chapter-header">
            <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--accent-primary)', minWidth: '40px' }}>
              {node.code}
            </span>
            <input 
              type="text" 
              value={node.description} 
              onChange={(e) => updateRowField(node.id, 'description', e.target.value)}
              className="budget-chapter-title-input"
              placeholder="Nombre del Capítulo (Ej. Obra Gruesa)"
              list={`chapter-suggestions-${node.id}`}
              style={{ fontSize: (node.level || 0) > 0 ? '1.1rem' : '1.3rem' }}
            />
            <datalist id={`chapter-suggestions-${node.id}`}>
              <option value="Obras Preliminares" />
              <option value="Obra Gruesa" />
              <option value="Terminaciones" />
              <option value="Instalaciones Sanitarias" />
              <option value="Instalaciones Eléctricas" />
              <option value="Instalaciones de Gas" />
              <option value="Climatización" />
              <option value="Estructura Metálica" />
              <option value="Cubierta y Techumbre" />
              <option value="Obras Exteriores" />
              <option value="Aseo y Entrega" />
              <option value="Gastos Generales" />
            </datalist>
            
            <button onClick={() => handleAddSubchapter(node.id, (node.level || 0))} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.85rem' }} title="Añadir Subcapítulo">
              <Plus size={14} /> Subcapítulo
            </button>
            <button onClick={() => handleAddItemToTitle(node.id)} className="btn btn-primary" style={{ padding: '8px 16px', background: 'rgba(74, 158, 255, 0.15)', color: 'var(--accent-primary)', border: '1px solid rgba(74, 158, 255, 0.3)' }} title="Añadir Partidas">
              <ListPlus size={16} /> Añadir Partidas
            </button>
            <button onClick={() => handleDeleteRow(node.id)} className="btn btn-icon" style={{ color: 'var(--danger)', background: 'transparent' }} title="Eliminar Capítulo">
              <Trash2 size={18} />
            </button>
          </div>
          
          <div className="budget-items-list">
            {node.items.map(item => renderNode(item))}
            {node.children.map(child => renderNode(child))}
          </div>
        </div>
      );
    };

    return (
    <div className="page-container dashboard-content" style={{ animation: 'fadeIn 0.3s ease', paddingBottom: '100px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '32px' }}>
          <button onClick={onBack} className="btn btn-secondary btn-icon" style={{ borderRadius: '50%' }}>
            <ArrowLeft size={20} />
          </button>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', justifyContent: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <h2 style={{ fontSize: '1.8rem', fontWeight: 'bold', margin: '0' }}>{metadata.title || 'Presupuesto sin título'}</h2>
              <button onClick={openEditMetadataModal} className="btn btn-icon" style={{ background: 'rgba(255,255,255,0.1)', color: 'var(--text-muted)', padding: '6px' }} title="Editar Datos del Presupuesto">
                <Edit2 size={18} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '24px', color: 'var(--text-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 'bold' }}>Nº:</span>
                <span>{metadata.budget_number || '---'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: 'bold' }}>Cliente:</span>
                <span>{metadata.client || '---'}</span>
              </div>
            </div>
          </div>
          <div style={{ marginLeft: 'auto', background: 'var(--accent-gradient)', padding: '12px 24px', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-glow)' }}>
            <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.9rem', display: 'block', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Presupuesto</span>
            <span style={{ color: 'white', fontSize: '2rem', fontWeight: 'bold' }}>
              ${grandTotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginBottom: '32px', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={handleAddTitle} className="btn btn-primary" style={{ padding: '14px 28px' }}>
              <Plus size={18} /> Añadir Capítulo (Título)
            </button>
          </div>
          
          <div style={{ display: 'flex', gap: '8px', position: 'relative' }}>
            <button 
              onClick={() => setIsOptionsMenuOpen(!isOptionsMenuOpen)} 
              className="btn btn-secondary" 
              style={{ padding: '14px 20px', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <Settings size={18} /> Opciones del Presupuesto <ChevronDown size={16} />
            </button>

            {isOptionsMenuOpen && (
              <div style={{
                position: 'absolute',
                top: '100%',
                right: 0,
                marginTop: '8px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                zIndex: 10,
                boxShadow: 'var(--shadow-lg)',
                minWidth: '240px'
              }}>
                <button 
                  onClick={() => { setIsTakeoffModalOpen(true); setIsOptionsMenuOpen(false); }} 
                  className="btn btn-secondary" 
                  style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', whiteSpace: 'nowrap' }}
                >
                  <Layers size={16} /> Explosión de Insumos
                </button>
                <button 
                  onClick={() => { if(onOpenProgress) onOpenProgress(); setIsOptionsMenuOpen(false); }} 
                  className="btn btn-secondary" 
                  style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', whiteSpace: 'nowrap' }}
                >
                  <Activity size={16} /> Estados de Pago
                </button>
                <button 
                  onClick={() => { handleExportPDF(); setIsOptionsMenuOpen(false); }} 
                  className="btn btn-secondary" 
                  style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', whiteSpace: 'nowrap' }}
                >
                  <FileText size={16} /> Exportar Presupuesto
                </button>
                
                <div style={{ height: '1px', background: 'var(--border-color)', margin: '4px 0' }}></div>
                
                <button 
                  onClick={() => { downloadImportTemplate(); setIsOptionsMenuOpen(false); }} 
                  className="btn btn-secondary" 
                  style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                >
                  <Download size={16} /> Descargar Plantilla Importación
                </button>
                <button 
                  onClick={() => { fileInputRef.current?.click(); setIsOptionsMenuOpen(false); }} 
                  disabled={isImporting} 
                  className="btn btn-secondary" 
                  style={{ justifyContent: 'flex-start', border: 'none', background: 'transparent', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}
                >
                  <Upload size={16} /> {isImporting ? 'Importando...' : 'Importar Excel'}
                </button>
              </div>
            )}
            
            <input 
              type="file" 
              accept=".xlsx,.xls" 
              ref={fileInputRef} 
              style={{ display: 'none' }} 
              onChange={handleImportExcel} 
            />
          </div>
        </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>Cargando presupuesto...</div>
      ) : structuredData.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
          <Layers size={48} style={{ margin: '0 auto 16px', opacity: 0.5 }} />
          <h3>El presupuesto está vacío</h3>
          <p>Comienza añadiendo un Capítulo para organizar tus partidas.</p>
        </div>
      ) : (
        <div className="budget-builder-container">
          {structuredData.some(g => g.items && g.items.length > 0) && (
            <div className="budget-global-header">
              <div>Ítem</div>
              <div>Partida / APU</div>
              <div>Unidad</div>
              <div style={{ textAlign: 'right' }}>Cantidad</div>
              <div style={{ textAlign: 'right' }}>P. Unitario</div>
              <div style={{ textAlign: 'right' }}>Subtotal</div>
              <div></div>
            </div>
          )}
          {structuredData.map(node => renderNode(node))}
          {/* Footer Card */}
          <div className="budget-footer-card">
            <div className="footer-row">
              <span className="footer-label">Subtotal (Costo Directo)</span>
              <span className="footer-value">${totalAmount.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            </div>
            
            <div className="footer-row">
              <span className="footer-label">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>Gastos Generales</span>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '2px 8px' }}>
                    <input 
                      type="number" 
                      value={generalExpensesPercentage} 
                      onChange={(e) => handleUpdateSettings('generalExpenses', e.target.value)}
                      className="input-transparent"
                      style={{ width: '40px', padding: 0, textAlign: 'right', background: 'transparent', border: 'none', color: 'white', fontSize: '0.9rem' }}
                    />
                    <span style={{ color: 'var(--text-muted)' }}>%</span>
                  </div>
                </div>
              </span>
              <span className="footer-value">${generalExpensesValue.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            </div>

            <div className="footer-row">
              <span className="footer-label">
                Utilidades / Administrativos
                <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '2px 8px' }}>
                  <input 
                    type="number" 
                    value={utilityPercentage} 
                    onChange={e => handleUpdateSettings('utility', e.target.value)}
                    style={{ background: 'transparent', border: 'none', color: 'white', width: '40px', textAlign: 'right', outline: 'none' }}
                  />
                  <span style={{ color: 'var(--text-muted)' }}>%</span>
                </div>
              </span>
              <span className="footer-value">${utilitiesValue.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            </div>
            
            <div className="footer-row">
              <span className="footer-label">
                IVA / Impuestos
                <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '2px 8px' }}>
                  <input 
                    type="number" 
                    value={taxPercentage} 
                    onChange={e => handleUpdateSettings('tax', e.target.value)}
                    style={{ background: 'transparent', border: 'none', color: 'white', width: '40px', textAlign: 'right', outline: 'none' }}
                  />
                  <span style={{ color: 'var(--text-muted)' }}>%</span>
                </div>
              </span>
              <span className="footer-value">${taxValue.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            </div>
            
            <div className="footer-row total">
              <span className="footer-label">Total Presupuesto</span>
              <span className="footer-value">${grandTotal.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
            </div>
          </div>
        </div>
      )}

      {/* APU Multi-Select Modal */}
      {multiSelectModalData.isOpen && (
        <ApuMultiSelectModal 
          onClose={() => setMultiSelectModalData({ isOpen: false, chapterId: null })}
          onConfirm={handleConfirmMultiSelect}
        />
      )}

      {/* Modals */}
      {pdfPreviewData && (
        <PdfPreviewModal 
          pdfUrl={pdfPreviewData.url}
          onClose={handleClosePdfPreview}
          onDownload={handleDownloadPDF}
          onDownloadExcel={() => {
            handleExportExcel();
            handleClosePdfPreview();
          }}
        />
      )}

      {isChapterModalOpen && (
        <ChapterSelectModal 
          onClose={() => setIsChapterModalOpen(false)}
          onSelect={handleConfirmChapterAdd}
        />
      )}

      <ResourceTakeoffModal
        isOpen={isTakeoffModalOpen}
        onClose={() => setIsTakeoffModalOpen(false)}
        rows={rows}
        budget={budget}
      />

      {/* Modal para Editar Datos del Presupuesto */}
      {isEditMetadataModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel-glow" style={{ padding: '36px', maxWidth: '500px', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
              <h3 style={{ margin: 0, fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={24} color="var(--accent-primary)" />
                Editar Datos del Presupuesto
              </h3>
              <button onClick={() => setIsEditMetadataModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Nombre del Presupuesto</label>
                <input 
                  type="text" 
                  value={editMetadataTemp.title}
                  onChange={(e) => setEditMetadataTemp({...editMetadataTemp, title: e.target.value})}
                  className="modern-input"
                  placeholder="Ej. Casa Mathiz"
                />
              </div>
              
              <div style={{ display: 'flex', gap: '20px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Número</label>
                  <input 
                    type="text" 
                    value={editMetadataTemp.budget_number}
                    onChange={(e) => setEditMetadataTemp({...editMetadataTemp, budget_number: e.target.value})}
                    className="modern-input"
                    placeholder="Ej. 123"
                  />
                </div>
                
                <div style={{ flex: 2 }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: 'var(--text-muted)' }}>Cliente</label>
                  <input 
                    type="text" 
                    value={editMetadataTemp.client}
                    onChange={(e) => setEditMetadataTemp({...editMetadataTemp, client: e.target.value})}
                    className="modern-input"
                    placeholder="Ej. Municipalidad Puente Alto"
                  />
                </div>
              </div>

              <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button onClick={() => setIsEditMetadataModalOpen(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button onClick={handleSaveMetadataModal} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Save size={18} /> Guardar Cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
