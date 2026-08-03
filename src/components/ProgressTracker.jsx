import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, Download, FileText, CheckCircle, TrendingUp, AlertCircle, Percent, Lock, History, Trash2, Eye, X, Search } from 'lucide-react';
import { getBudgetRows, updateBudgetRowProgress, closeProgressPeriod, getProgressReports, deleteProgressReport } from '../lib/budgetService';
import { exportProgressToExcel, exportReportToPdf, exportReportToExcel } from '../lib/exportService';

const formatMoney = (amount) => {
  if (!amount && amount !== 0) return '';
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
};

export const ProgressTracker = ({ budget, onBack }) => {
  const [rows, setRows] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [viewingReport, setViewingReport] = useState(null);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [edpTitle, setEdpTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Totals
  const totalBudget = rows.reduce((acc, row) => acc + (row.row_type === 'title' ? 0 : ((parseFloat(row.quantity) || 0) * (parseFloat(row.unit_price) || 0))), 0);
  const totalPrevAmount = rows.reduce((acc, row) => acc + (row.row_type === 'title' ? 0 : ((parseFloat(row.prev_progress_qty) || 0) * (parseFloat(row.unit_price) || 0))), 0);
  const totalCurrentAmount = rows.reduce((acc, row) => acc + (row.row_type === 'title' ? 0 : ((parseFloat(row.progress_qty) || 0) * (parseFloat(row.unit_price) || 0))), 0);
  const totalProgressAmount = totalPrevAmount + totalCurrentAmount;
  const progressPercentage = totalBudget > 0 ? (totalProgressAmount / totalBudget) * 100 : 0;

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [rowsData, reportsData] = await Promise.all([
          getBudgetRows(budget.id),
          getProgressReports(budget.id)
        ]);
        setRows(rowsData);
        setReports(reportsData);
      } catch (err) {
        console.error(err);
        alert('Error al cargar las partidas o el historial');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [budget.id]);

  const handleConfirmClose = async () => {
    try {
      handleExport();
      await closeProgressPeriod(budget.id, rows, edpTitle || null);
      alert("Estado de Pago cerrado exitosamente");
      setIsCloseModalOpen(false);
      setEdpTitle("");
      setLoading(true);
      const [rowsData, reportsData] = await Promise.all([
        getBudgetRows(budget.id),
        getProgressReports(budget.id)
      ]);
      setRows(rowsData);
      setReports(reportsData);
      setLoading(false);
    } catch(err) {
      console.error(err);
      alert("Error al cerrar el periodo");
    }
  };

  const handleProgressChange = (id, newValue, totalQty, prevQty) => {
    let val = newValue === '' ? '' : parseFloat(newValue);
    if (val !== '' && isNaN(val)) val = 0;
    if (val !== '' && val < 0) val = 0;
    
    const maxVal = totalQty - prevQty;
    if (val !== '' && val > maxVal) val = maxVal;

    setRows(prev => prev.map(r => r.id === id ? { ...r, progress_qty: val } : r));
  };

  const handleProgressPercChange = (id, newPerc, totalQty, prevQty) => {
    let perc = newPerc === '' ? '' : parseFloat(newPerc);
    if (perc !== '' && isNaN(perc)) perc = 0;
    if (perc !== '' && perc < 0) perc = 0;
    
    const maxVal = totalQty - prevQty;
    const maxPerc = totalQty > 0 ? (maxVal / totalQty) * 100 : 0;
    
    if (perc !== '' && perc > maxPerc) perc = maxPerc;
    
    // Calculate quantity from percentage
    let val = perc === '' ? '' : (perc / 100) * totalQty;
    
    setRows(prev => prev.map(r => r.id === id ? { ...r, progress_qty: val } : r));
  };

  const saveProgress = async (id, val) => {
    try {
      setSavingId(id);
      await updateBudgetRowProgress(id, val);
    } catch (err) {
      console.error(err);
      alert('Error al guardar el avance');
    } finally {
      setSavingId(null);
    }
  };

  const handleExport = () => {
    try {
      exportProgressToExcel(budget, rows);
    } catch (err) {
      console.error(err);
      alert('Error exportando a Excel');
    }
  };

  const handleDeleteReport = async (reportId, edpNumber) => {
    if (!window.confirm(`¿Estás seguro de que quieres eliminar el EDP #${edpNumber}? Las cantidades cobradas se devolverán a las partidas.`)) {
      return;
    }
    
    try {
      setLoading(true);
      await deleteProgressReport(reportId, budget.id);
      
      const [rowsData, reportsData] = await Promise.all([
        getBudgetRows(budget.id),
        getProgressReports(budget.id)
      ]);
      setRows(rowsData);
      setReports(reportsData);
      alert(`EDP #${edpNumber} eliminado correctamente.`);
    } catch (err) {
      console.error(err);
      alert("Error al eliminar el Estado de Pago");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '60px', color: 'var(--text-muted)' }}>
        <h2>Cargando partidas...</h2>
      </div>
    );
  }

  const currentEdpNumber = reports.length > 0 ? Math.max(...reports.map(r => r.edp_number)) + 1 : 1;

  return (
    <div style={{ display: 'flex', gap: '24px', maxWidth: '1600px', margin: '0 auto', padding: '24px' }}>
      
      {/* SIDEBAR - HISTORIAL */}
      <div style={{ width: '320px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <button onClick={onBack} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', width: 'fit-content' }}>
          <ArrowLeft size={18} /> Volver
        </button>

        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem', color: 'white', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={18} color="var(--accent-primary)" />
            Historial de Cobros
          </h3>
          
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '8px', color: 'var(--text-muted)' }}>
              <span>Avance Global</span>
              <span style={{ color: 'white', fontWeight: 600 }}>{progressPercentage.toFixed(1)}%</span>
            </div>
            <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, progressPercentage)}%`, height: '100%', background: 'linear-gradient(90deg, var(--accent-primary), #a855f7)', transition: 'width 0.3s ease' }}></div>
            </div>
          </div>

          {reports.length > 0 && (
            <div style={{ position: 'relative', marginBottom: '16px' }}>
              <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                <Search size={16} />
              </div>
              <input
                type="text"
                placeholder="Buscar Estado de Pago..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="modern-input"
                style={{ width: '100%', paddingLeft: '36px', fontSize: '0.85rem' }}
              />
            </div>
          )}

          {reports.length === 0 ? (
            <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontStyle: 'italic', textAlign: 'center', padding: '20px 0' }}>
              Ningún EDP cerrado aún.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: 'calc(100vh - 300px)', overflowY: 'auto', paddingRight: '4px' }}>
              {reports
                .filter(r => {
                  if (!searchQuery) return true;
                  const query = searchQuery.toLowerCase();
                  const title = (r.title || "").toLowerCase();
                  const edpNum = r.edp_number.toString();
                  return title.includes(query) || edpNum.includes(query);
                })
                .map(rep => (
                <div key={rep.id} style={{ display: 'flex', flexDirection: 'column', padding: '12px', background: 'var(--bg-dark)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--accent-primary)', display: 'block', fontSize: '0.95rem' }}>
                        {rep.title ? rep.title : `EDP #${rep.edp_number}`}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {new Date(rep.created_at).toLocaleDateString()}
                      </span>
                    </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button onClick={() => setViewingReport(rep)} className="btn-icon" style={{ color: '#3b82f6', padding: '6px', background: 'rgba(59, 130, 246, 0.1)' }} title="Ver Detalle">
                          <Eye size={16} />
                        </button>
                        <button onClick={() => handleDeleteReport(rep.id, rep.edp_number)} className="btn-icon" style={{ color: '#ef4444', padding: '6px', background: 'rgba(239, 68, 68, 0.1)' }} title="Eliminar EDP">
                          <Trash2 size={16} />
                        </button>
                      </div>
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'white' }}>
                    {formatMoney(rep.total_amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* MAIN CONTENT - GENERADOR EDP */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* HEADER */}
        <div className="glass-panel" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.8rem', color: 'var(--text-main)' }}>Generando Estado de Pago #{currentEdpNumber}</h2>
            <p style={{ margin: '4px 0 0 0', color: 'var(--text-muted)' }}>{budget.title} | {budget.client}</p>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={handleExport} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Download size={18} /> Exportar
            </button>
            <button 
              onClick={() => setIsCloseModalOpen(true)}
              className="btn btn-primary" 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '8px', 
                background: totalCurrentAmount > 0 ? '#10b981' : 'rgba(16, 185, 129, 0.3)', 
                borderColor: totalCurrentAmount > 0 ? '#10b981' : 'transparent',
                cursor: totalCurrentAmount > 0 ? 'pointer' : 'not-allowed',
                opacity: totalCurrentAmount > 0 ? 1 : 0.6
              }}
              disabled={totalCurrentAmount === 0}
            >
              <Lock size={18} /> Cerrar EDP
            </button>
          </div>
        </div>

        {/* DASHBOARD WIDGETS */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>PRESUPUESTO TOTAL</span>
              <div style={{ padding: '6px', background: 'rgba(59, 130, 246, 0.1)', borderRadius: '8px' }}>
                <FileText size={16} color="#3b82f6" />
              </div>
            </div>
            <h3 style={{ fontSize: '1.5rem', color: 'white', margin: 0 }}>{formatMoney(totalBudget)}</h3>
          </div>

          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>YA COBRADO</span>
              <div style={{ padding: '6px', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px' }}>
                <CheckCircle size={16} color="#10b981" />
              </div>
            </div>
            <h3 style={{ fontSize: '1.5rem', color: 'white', margin: 0 }}>{formatMoney(totalPrevAmount)}</h3>
          </div>

          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>SALDO POR COBRAR</span>
              <div style={{ padding: '6px', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px' }}>
                <AlertCircle size={16} color="#ef4444" />
              </div>
            </div>
            <h3 style={{ fontSize: '1.5rem', color: 'white', margin: 0 }}>{formatMoney(Math.max(0, totalBudget - totalPrevAmount))}</h3>
          </div>

          <div className="glass-panel" style={{ padding: '20px', background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.2), rgba(15,23,42,0.95))', borderColor: 'rgba(139, 92, 246, 0.3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#d8b4fe' }}>MONTO ESTE EDP</span>
              <div style={{ padding: '6px', background: 'rgba(139, 92, 246, 0.2)', borderRadius: '8px' }}>
                <TrendingUp size={16} color="#c084fc" />
              </div>
            </div>
            <h3 style={{ fontSize: '1.8rem', color: 'white', margin: 0 }}>
              {formatMoney(totalCurrentAmount)}
            </h3>
          </div>
        </div>

        {/* TABLA */}
        <div className="glass-panel" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 20px 0', fontSize: '1.2rem', color: 'white' }}>Partidas del Presupuesto</h3>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="premium-table">
            <thead>
              <tr>
                <th style={{ width: '80px' }}>Ítem</th>
                <th style={{ width: '350px' }}>Descripción</th>
                <th style={{ width: '80px', textAlign: 'center' }}>Unidad</th>
                <th style={{ width: '100px', textAlign: 'right' }}>Cant. Total</th>
                <th style={{ width: '100px', textAlign: 'right', color: 'var(--text-muted)' }}>Pagado Ant.</th>
                <th style={{ width: '120px', textAlign: 'right', color: 'var(--text-muted)' }}>Monto Pagado</th>
                <th style={{ width: '100px', textAlign: 'right', color: '#ef4444' }}>Faltante</th>
                <th style={{ width: '120px', textAlign: 'right' }}>Precio Unit.</th>
                <th style={{ width: '160px', textAlign: 'center', background: 'rgba(139, 92, 246, 0.1)' }}>AVANCE (ESTE EDP)</th>
                <th style={{ width: '120px', textAlign: 'right' }}>% Este EDP</th>
                <th style={{ width: '140px', textAlign: 'right' }}>A Cobrar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => {
                if (row.row_type === 'title') {
                  return (
                    <tr key={row.id} style={{ background: 'rgba(255, 255, 255, 0.1)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), inset 0 -1px 0 rgba(0,0,0,0.5)' }}>
                      <td colSpan="11" style={{ padding: '16px', fontWeight: 'bold', color: 'white', fontSize: '1rem', borderLeft: '4px solid var(--accent-primary)' }}>
                        {row.code} - {row.description}
                      </td>
                    </tr>
                  );
                }

                const progQty = parseFloat(row.progress_qty) || 0;
                const prevQty = parseFloat(row.prev_progress_qty) || 0;
                const totalQty = parseFloat(row.quantity) || 0;
                const missingQty = Math.max(0, totalQty - prevQty);
                const perc = totalQty > 0 ? (progQty / totalQty) * 100 : 0;
                const aCobrar = progQty * (parseFloat(row.unit_price) || 0);
                const prevMonto = prevQty * (parseFloat(row.unit_price) || 0);
                const isCompleted = missingQty <= 0 && totalQty > 0;

                return (
                  <tr key={row.id} style={isCompleted ? { background: 'rgba(16, 185, 129, 0.15)', borderLeft: '4px solid #10b981' } : {}}>
                    <td><span style={{ fontWeight: 600, color: isCompleted ? '#10b981' : 'var(--accent-primary)' }}>{row.code}</span></td>
                    <td style={isCompleted ? { color: '#a7f3d0' } : {}}>{row.description}</td>
                    <td style={{ textAlign: 'center' }}><span className="badge badge-user">{row.unit}</span></td>
                    <td style={{ textAlign: 'right', fontWeight: 600, color: isCompleted ? '#a7f3d0' : 'white' }}>{totalQty.toLocaleString('es-CL')}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{prevQty > 0 ? prevQty.toLocaleString('es-CL') : '-'}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{prevMonto > 0 ? formatMoney(prevMonto) : '-'}</td>
                    <td style={{ textAlign: 'right', color: '#ef4444' }}>{missingQty.toLocaleString('es-CL')}</td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{formatMoney(row.unit_price)}</td>
                    
                    <td style={{ textAlign: 'center', background: 'rgba(139, 92, 246, 0.05)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                        <input
                          type="number"
                          className="input-control"
                          style={{ width: '90px', padding: '6px', textAlign: 'center', background: missingQty <= 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.3)', border: '1px solid var(--border-color)', borderRadius: '6px', color: missingQty <= 0 ? 'var(--text-muted)' : 'white' }}
                          value={!row.progress_qty ? '' : row.progress_qty}
                          onChange={(e) => handleProgressChange(row.id, e.target.value, totalQty, prevQty)}
                          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
                          onBlur={(e) => saveProgress(row.id, row.progress_qty)}
                          step="0.01"
                          min="0"
                          disabled={missingQty <= 0}
                        />
                        {savingId === row.id && <span style={{ color: 'var(--accent-primary)', fontSize: '0.75rem' }}>...</span>}
                      </div>
                    </td>
                    
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                        <input
                          type="number"
                          className="input-control"
                          style={{ width: '75px', padding: '6px', textAlign: 'center', background: missingQty <= 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.3)', border: '1px solid var(--border-color)', borderRadius: '6px', color: perc >= 100 ? '#10b981' : perc > 0 ? '#3b82f6' : missingQty <= 0 ? 'var(--text-muted)' : 'white', fontWeight: perc > 0 ? 600 : 400 }}
                          value={!row.progress_qty ? '' : Math.round(perc)}
                          onChange={(e) => handleProgressPercChange(row.id, e.target.value, totalQty, prevQty)}
                          onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
                          onBlur={(e) => saveProgress(row.id, row.progress_qty)}
                          step="1"
                          min="0"
                          max="100"
                          disabled={missingQty <= 0}
                        />
                        <span style={{ color: 'var(--text-muted)' }}>%</span>
                      </div>
                    </td>
                    
                    <td style={{ textAlign: 'right', fontWeight: 700, color: aCobrar > 0 ? 'white' : 'var(--text-muted)' }}>
                      {formatMoney(aCobrar)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL VISOR DE ESTADO DE PAGO */}
      {viewingReport && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-bright)' }}>
                {viewingReport.title ? viewingReport.title : `Estado de Pago #${viewingReport.edp_number}`}
              </h2>
              <button onClick={() => setViewingReport(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={24} />
              </button>
            </div>
            
            <div style={{ marginBottom: '20px', padding: '16px', background: 'rgba(255,255,255,0.05)', borderRadius: '12px' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '8px' }}>Fecha de Emisión: {new Date(viewingReport.created_at).toLocaleDateString()}</p>
              <p style={{ color: 'var(--text-bright)', fontSize: '1.2rem', fontWeight: 700 }}>Total Cobrado: {formatMoney(viewingReport.total_amount)}</p>
            </div>

            <div className="table-container">
              <table className="budget-table">
                <thead>
                  <tr>
                    <th>Ítem</th>
                    <th>Descripción</th>
                    <th style={{ textAlign: 'right' }}>Cantidad</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {viewingReport.details?.map(detail => {
                    const originalRow = rows.find(r => r.id === detail.id);
                    if (!originalRow) return null;
                    const price = parseFloat(originalRow.unit_price) || 0;
                    return (
                      <tr key={detail.id}>
                        <td>{originalRow.code}</td>
                        <td>{originalRow.description}</td>
                        <td style={{ textAlign: 'right' }}>{detail.qty.toLocaleString('es-CL')} {originalRow.unit}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{formatMoney(price * detail.qty)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px', gap: '12px' }}>
              <button onClick={() => exportReportToExcel(budget, viewingReport, rows)} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.3)' }}>
                <FileText size={18} /> Descargar Excel
              </button>
              <button onClick={() => exportReportToPdf(budget, viewingReport, rows)} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Download size={18} /> Descargar PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CIERRE DE EDP */}
      {isCloseModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '400px', padding: '24px' }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-bright)', marginBottom: '16px' }}>Cerrar Estado de Pago</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>
              Las cantidades cobradas ahora pasarán al historial y se restarán del saldo pendiente. Puedes asignarle un título opcional a este Estado de Pago.
            </p>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '8px' }}>Nombre / Título (Opcional)</label>
              <input
                type="text"
                value={edpTitle}
                onChange={(e) => setEdpTitle(e.target.value)}
                placeholder="Ej: Subcontrato Eléctrico N°1"
                className="input-field"
                style={{ 
                  width: '100%',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: 'white',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '6px',
                  padding: '8px 12px'
                }}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmClose();
                  if (e.key === 'Escape') setIsCloseModalOpen(false);
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => setIsCloseModalOpen(false)} className="btn btn-secondary">
                Cancelar
              </button>
              <button onClick={handleConfirmClose} className="btn btn-primary" style={{ background: '#10b981', borderColor: '#10b981' }}>
                Confirmar Cierre
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
