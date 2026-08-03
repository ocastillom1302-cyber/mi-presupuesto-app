import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchBudgets, createBudget, deleteBudget, getBudgetRows, duplicateBudget, updateBudgetSettings } from '../lib/budgetService';
import { 
  Plus, 
  FileText, 
  TrendingUp, 
  CheckCircle, 
  Clock, 
  DollarSign, 
  ShieldCheck, 
  User, 
  Layers, 
  Download, 
  Eye, 
  Trash2, 
  Sparkles,
  RefreshCw,
  Search,
  Activity,
  X,
  Copy,
  Edit2
} from 'lucide-react';

export const Dashboard = ({ onOpenAuth, onOpenAdmin, onOpenBudget, onOpenProgress }) => {
  const { user, profile, isAdmin } = useAuth();

  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);

  const [newTitle, setNewTitle] = useState('');
  const [newClient, setNewClient] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cargar presupuestos
  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchBudgets();
      setBudgets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user, isAdmin]);

  const handleCreateBudget = async (e) => {
    e.preventDefault();
    if (!newTitle || !newAmount) return;
    setIsSubmitting(true);

    try {
      const newBudget = await createBudget(user?.id || 'demo-user', {
        title: newTitle,
        client: newClient,
        amount: newAmount
      });
      setBudgets([newBudget, ...budgets]);
      setShowNewModal(false);
      setNewTitle('');
      setNewClient('');
      setNewAmount('');
    } catch (err) {
      alert('Error al crear presupuesto: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditBudgetSubmit = async (e) => {
    e.preventDefault();
    if (!editingBudget) return;
    try {
      await updateBudgetSettings(editingBudget.id, {
        title: editingBudget.title,
        client: editingBudget.client,
        budget_number: editingBudget.budget_number,
        status: editingBudget.status
      });
      setBudgets(budgets.map(b => b.id === editingBudget.id ? { ...b, ...editingBudget } : b));
      setEditingBudget(null);
    } catch (err) {
      console.error('Error al actualizar', err);
      alert('Error al actualizar presupuesto');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de que deseas eliminar este presupuesto?')) return;
    try {
      await deleteBudget(id);
      setBudgets(budgets.filter(b => b.id !== id));
    } catch (err) {
      alert('Error eliminando presupuesto');
    }
  };

  const handleDuplicate = async (id) => {
    try {
      setLoading(true);
      await duplicateBudget(id);
      await loadData(); // Refresh list to get the new budget
    } catch (err) {
      console.error("Detalle del error:", JSON.stringify(err, null, 2), err);
      alert('Error duplicando presupuesto: ' + (err.message || 'Error desconocido'));
    } finally {
      setLoading(false);
    }
  };

  const filteredBudgets = budgets.filter(b => 
    b.title.toLowerCase().includes(search.toLowerCase()) || 
    b.client.toLowerCase().includes(search.toLowerCase()) ||
    b.budget_number.toLowerCase().includes(search.toLowerCase())
  );

  const getGrandTotal = (b) => {
    const cd = parseFloat(b.amount) || 0;
    const gg = cd * ((b.general_expenses_percentage || 10) / 100);
    const ut = cd * ((b.utility_percentage || 10) / 100);
    const sub = cd + gg + ut;
    const iva = sub * ((b.tax_percentage || 19) / 100);
    return sub + iva;
  };

  const totalAmount = budgets.reduce((acc, curr) => acc + getGrandTotal(curr), 0);

  const handleDownloadExcel = async (b) => {
    try {
      const rows = await getBudgetRows(b.id);
      
      const calculateRowTotal = (row) => {
        if (row.row_type === 'title') return 0;
        const q = parseFloat(row.quantity) || 0;
        const up = parseFloat(row.unit_price) || 0;
        return q * up;
      };
      
      const cd = rows.reduce((acc, curr) => acc + calculateRowTotal(curr), 0);
      const generalExpensesPercentage = b.general_expenses_percentage || 10;
      const utilityPercentage = b.utility_percentage || 10;
      const taxPercentage = b.tax_percentage || 19;

      const generalExpensesValue = cd * (generalExpensesPercentage / 100);
      const utilitiesValue = cd * (utilityPercentage / 100);
      const netTotal = cd + generalExpensesValue + utilitiesValue;
      const taxValue = netTotal * (taxPercentage / 100);
      const grandTotal = netTotal + taxValue;
      
      const sortedRows = [...rows].sort((a, b) => a.order_index - b.order_index);
      const structuredData = [];
      let currentChapter = null;
      
      sortedRows.forEach(row => {
        if (row.row_type === 'title') {
          currentChapter = { ...row, items: [] };
          structuredData.push(currentChapter);
        } else {
          if (currentChapter) {
            currentChapter.items.push(row);
          } else {
            structuredData.push({ ...row, isLoose: true });
          }
        }
      });
      
      const { exportBudgetToExcel } = await import('../lib/exportService');
      await exportBudgetToExcel(b, structuredData, {
        totalAmount: cd, generalExpensesValue, utilitiesValue, taxValue, grandTotal, generalExpensesPercentage, utilityPercentage, taxPercentage
      });
    } catch(e) {
      alert('Error descargando: ' + e.message);
    }
  };

  const formatMoney = (amount) => {
    return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
  };

  const getStatusColor = (status) => {
    switch(status) {
      case 'Borrador': return { bg: 'rgba(255,255,255,0.1)', color: '#94a3b8', border: 'rgba(255,255,255,0.2)' };
      case 'En Revisión': return { bg: 'rgba(245, 158, 11, 0.15)', color: '#fcd34d', border: 'rgba(245, 158, 11, 0.3)' };
      case 'Aprobado': return { bg: 'rgba(16, 185, 129, 0.15)', color: '#6ee7b7', border: 'rgba(16, 185, 129, 0.3)' };
      case 'Rechazado': return { bg: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', border: 'rgba(239, 68, 68, 0.3)' };
      default: return { bg: 'rgba(255,255,255,0.1)', color: '#94a3b8', border: 'rgba(255,255,255,0.2)' };
    }
  };

  return (
    <main className="page-container animate-fade-in-up stagger-1" style={{ padding: '40px 24px' }}>
      
      {/* Banner Premium de Bienvenida */}
      <section className="glass-panel-glow" style={{ padding: '36px 40px', marginBottom: '40px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span className={`badge ${isAdmin ? 'badge-admin' : 'badge-user'}`}>
            {isAdmin ? <ShieldCheck size={14} /> : <User size={14} />}
            {isAdmin ? 'MODO ADMINISTRADOR' : 'PANEL DE USUARIO'}
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Activity size={14} color="var(--success)" /> Sistema Conectado a Base de Datos
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '24px' }}>
          <div>
            <h2 style={{ fontSize: '2.2rem', marginBottom: '8px' }}>
              Hola, <span className="gradient-text">{profile?.full_name || user?.email}</span> 👋
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', maxWidth: '600px', lineHeight: '1.6' }}>
              {isAdmin 
                ? 'Como administrador, tienes visibilidad total de los presupuestos creados por todos los usuarios en Supabase.'
                : 'Gestiona tus cotizaciones financieras. Todos los datos que crees aquí se guardarán de forma segura en la base de datos y solo tú tendrás acceso a ellos.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={() => setShowNewModal(true)} className="btn btn-primary" style={{ padding: '14px 28px' }}>
              <Plus size={18} /> Nuevo Presupuesto
            </button>
          </div>
        </div>
      </section>

      {/* Tarjetas Estadísticas Financieras */}
      <section className="grid-stats animate-fade-in-up stagger-2">
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>TOTAL PRESUPUESTOS</span>
            <div style={{ padding: '8px', background: 'rgba(99,102,241,0.1)', borderRadius: '10px' }}>
              <FileText size={20} color="var(--accent-primary)" />
            </div>
          </div>
          <h3 style={{ fontSize: '2.4rem', color: 'white' }}>{budgets.length}</h3>
          <span style={{ fontSize: '0.85rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '8px' }}>
            <TrendingUp size={14} /> Operaciones activas
          </span>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>APROBADOS</span>
            <div style={{ padding: '8px', background: 'var(--success-bg)', borderRadius: '10px' }}>
              <CheckCircle size={20} color="#10b981" />
            </div>
          </div>
          <h3 style={{ fontSize: '2.4rem', color: 'white' }}>{budgets.filter(b => b.status === 'Aprobado').length}</h3>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '8px', display: 'block' }}>
            Proyectos listos para ejecución
          </span>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>EN REVISIÓN</span>
            <div style={{ padding: '8px', background: 'var(--warning-bg)', borderRadius: '10px' }}>
              <Clock size={20} color="#f59e0b" />
            </div>
          </div>
          <h3 style={{ fontSize: '2.4rem', color: 'white' }}>{budgets.filter(b => b.status === 'En Revisión').length}</h3>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '8px', display: 'block' }}>
            Pendientes de confirmación del cliente
          </span>
        </div>

        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>MONTO GLOBAL</span>
            <div style={{ padding: '8px', background: 'rgba(236, 72, 153, 0.1)', borderRadius: '10px' }}>
              <DollarSign size={20} color="#f472b6" />
            </div>
          </div>
          <h3 style={{ fontSize: '2.2rem', color: 'white', whiteSpace: 'nowrap' }}>{formatMoney(totalAmount)}</h3>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '8px', display: 'block' }}>
            Volumen financiero cotizado
          </span>
        </div>
      </section>

      {/* Lista de Presupuestos (Tabla Premium) */}
      <section className="glass-panel animate-fade-in-up stagger-3" style={{ padding: '32px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <h3 style={{ fontSize: '1.4rem', margin: '0 0 6px 0' }}>Cartera de Proyectos</h3>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)' }}>
              Gestiona el ciclo de vida de todos los presupuestos emitidos
            </span>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <div style={{ position: 'relative', width: '250px' }}>
              <input 
                type="text" 
                className="input-control" 
                style={{ padding: '10px 16px 10px 40px', fontSize: '0.9rem' }}
                placeholder="Buscar por cliente o proyecto..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)' }} />
            </div>
            
            <button onClick={loadData} className="btn btn-secondary" title="Sincronizar con Base de Datos">
              <RefreshCw size={18} className={loading ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <div className="table-container">
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} className="spin" style={{ marginBottom: '12px' }} />
              <p>Consultando base de datos Supabase...</p>
            </div>
          ) : filteredBudgets.length === 0 ? (
            <div style={{ padding: '60px 20px', textAlign: 'center', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-md)' }}>
              <FileText size={48} color="var(--text-dark)" style={{ marginBottom: '16px' }} />
              <h3 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>No hay presupuestos disponibles</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Crea un nuevo presupuesto para que se registre en la base de datos.
              </p>
            </div>
          ) : (
            <table className="premium-table">
              <thead>
                <tr>
                  <th>N° Ref / Proyecto</th>
                  <th>Cliente</th>
                  <th>Fecha de Emisión</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Costo Directo</th>
                  <th style={{ textAlign: 'right' }}>Total (con IVA)</th>
                  <th style={{ textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredBudgets.map((b) => {
                  const sc = getStatusColor(b.status);
                  const dateObj = new Date(b.created_at || b.date);
                  
                  return (
                    <tr key={b.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>{b.title}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-dark)', fontFamily: 'monospace', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ color: 'var(--accent-primary)' }}>Nº {b.budget_number}</span>
                        </div>
                      </td>
                      <td>
                        <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{b.client}</span>
                      </td>
                      <td>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                          {dateObj.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                      </td>
                      <td>
                        <div className="status-badge" style={{ background: sc.bg, color: sc.color, border: `1px solid ${sc.border}` }}>
                          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: sc.color, display: 'inline-block' }}></span>
                          {b.status}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span style={{ fontWeight: 500, fontSize: '0.95rem', color: 'var(--text-muted)' }}>
                          {formatMoney(parseFloat(b.amount) || 0)}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <span style={{ fontWeight: 700, fontSize: '1.05rem', color: 'white' }}>
                          {formatMoney(getGrandTotal(b))}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                          <button onClick={() => setEditingBudget(b)} className="btn btn-secondary btn-sm" style={{ padding: '8px', borderRadius: '8px' }} title="Editar Datos del Proyecto">
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => onOpenBudget && onOpenBudget(b)} className="btn btn-secondary btn-sm" style={{ padding: '8px', borderRadius: '8px' }} title="Construir Presupuesto">
                            <Eye size={16} />
                          </button>
                          <button onClick={() => onOpenProgress && onOpenProgress(b)} className="btn btn-primary btn-sm" style={{ padding: '8px', borderRadius: '8px', background: 'var(--success)' }} title="Control de Obra (Avance)">
                            <Activity size={16} color="white" />
                          </button>
                          <button onClick={() => handleDownloadExcel(b)} className="btn btn-secondary btn-sm" style={{ padding: '8px', borderRadius: '8px' }} title="Descargar Cotización (Excel)">
                            <Download size={16} />
                          </button>
                          <button onClick={() => handleDuplicate(b.id)} className="btn btn-secondary btn-sm" style={{ padding: '8px', borderRadius: '8px' }} title="Duplicar Presupuesto">
                            <Copy size={16} />
                          </button>
                          <button 
                            onClick={() => handleDelete(b.id)}
                            className="btn btn-danger btn-sm" 
                            style={{ padding: '8px', borderRadius: '8px' }} 
                            title="Eliminar de BD"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Modal Nuevo Presupuesto */}
      {showNewModal && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel-glow" style={{ padding: '36px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
              <h3 style={{ margin: 0, fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ padding: '8px', background: 'var(--accent-gradient)', borderRadius: '10px' }}>
                  <Plus size={20} color="white" />
                </div>
                Generar Cotización
              </h3>
              <button onClick={() => setShowNewModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleCreateBudget}>
              <div className="input-group">
                <label>Título del Proyecto Comercial</label>
                <input 
                  type="text" 
                  className="input-control" 
                  placeholder="Ej. Diseño Arquitectónico y Planos Fase 1"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>

              <div className="input-group">
                <label>Entidad del Cliente</label>
                <input 
                  type="text" 
                  className="input-control" 
                  placeholder="Ej. Inversiones Inmobiliarias S.L."
                  value={newClient}
                  onChange={(e) => setNewClient(e.target.value)}
                />
              </div>

              <div className="input-group">
                <label>Presupuesto Base Inicial (CLP)</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)', fontWeight: 600 }}>$</span>
                  <input 
                    type="number" 
                    step="1"
                    className="input-control" 
                    style={{ paddingLeft: '32px' }}
                    placeholder="0"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ background: 'rgba(99,102,241,0.08)', padding: '12px 16px', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(99,102,241,0.2)', display: 'flex', gap: '10px', marginTop: '24px', marginBottom: '24px' }}>
                <Sparkles size={18} color="#a5b4fc" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.8rem', color: '#c7d2fe', lineHeight: '1.4' }}>
                  Este presupuesto se guardará de manera permanente en la base de datos de Supabase bajo tu ID de usuario.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '16px' }}>
                <button type="submit" disabled={isSubmitting} className="btn btn-primary" style={{ flex: 1, padding: '14px' }}>
                  {isSubmitting ? 'Guardando en BD...' : 'Confirmar y Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Presupuesto */}
      {editingBudget && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel-glow" style={{ padding: '36px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
              <h3 style={{ margin: 0, fontSize: '1.4rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ padding: '8px', background: 'var(--accent-gradient)', borderRadius: '10px' }}>
                  <Edit2 size={20} color="white" />
                </div>
                Editar Datos del Proyecto
              </h3>
              <button onClick={() => setEditingBudget(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleEditBudgetSubmit}>
              <div className="input-group">
                <label>Título del Proyecto Comercial</label>
                <input 
                  type="text" 
                  value={editingBudget.title} 
                  onChange={(e) => setEditingBudget({...editingBudget, title: e.target.value})}
                  className="modern-input" 
                  placeholder="Ej. Remodelación Oficinas"
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '16px', marginBottom: '16px' }}>
                <div className="input-group" style={{ flex: 1 }}>
                  <label>Número / Referencia</label>
                  <input 
                    type="text" 
                    value={editingBudget.budget_number} 
                    onChange={(e) => setEditingBudget({...editingBudget, budget_number: e.target.value})}
                    className="modern-input" 
                    placeholder="Ej. PRE-001"
                    required
                  />
                </div>
                <div className="input-group" style={{ flex: 1 }}>
                  <label>Estado</label>
                  <select 
                    value={editingBudget.status} 
                    onChange={(e) => setEditingBudget({...editingBudget, status: e.target.value})}
                    className="modern-input" 
                  >
                    <option value="Borrador">Borrador</option>
                    <option value="En Revisión">En Revisión</option>
                    <option value="Aprobado">Aprobado</option>
                    <option value="Rechazado">Rechazado</option>
                  </select>
                </div>
              </div>

              <div className="input-group" style={{ marginBottom: '24px' }}>
                <label>Cliente</label>
                <input 
                  type="text" 
                  value={editingBudget.client} 
                  onChange={(e) => setEditingBudget({...editingBudget, client: e.target.value})}
                  className="modern-input" 
                  placeholder="Nombre de la empresa o persona"
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '16px' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, padding: '14px' }}>
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </main>
  );
};
