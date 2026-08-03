import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  X, Users, ShieldCheck, User, Search, ArrowUpRight, UserCheck, AlertTriangle, RefreshCw, Sparkles, Mail, Building, Trash2, Plus
} from 'lucide-react';

export const AdminPanel = ({ isOpen, onClose }) => {
  const { 
    isAdmin, isSuperAdmin, isCompanyAdmin, fetchAllUsers, updateUserRole, inviteUser, fetchCompanies, createCompany, updateUserCompany, fetchInvites, deleteInvite, isDemo 
  } = useAuth();
  
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [invites, setInvites] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [msg, setMsg] = useState(null);
  
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [targetCompanyId, setTargetCompanyId] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [creatingCompany, setCreatingCompany] = useState(false);

  useEffect(() => {
    if (isOpen && isAdmin) loadData();
  }, [isOpen, isAdmin, activeTab]);

  const loadData = async () => {
    setLoading(true);
    setMsg(null);
    try {
      if (activeTab === 'users') {
        const data = await fetchAllUsers();
        setUsers(data);
        if (isSuperAdmin) {
          const comps = await fetchCompanies();
          setCompanies(comps);
        }
      } else if (activeTab === 'invites') {
        const data = await fetchInvites();
        setInvites(data);
      } else if (activeTab === 'companies' && isSuperAdmin) {
        const comps = await fetchCompanies();
        setCompanies(comps);
      }
    } catch (e) {
      console.error(e);
      setMsg({ type: 'error', text: 'Error al cargar datos.' });
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    setUpdatingId(userId);
    setMsg(null);
    try {
      await updateUserRole(userId, newRole);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
      setMsg({ type: 'success', text: `Rol actualizado a ${newRole}` });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error al cambiar rol' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCompanyChange = async (userId, newCompanyId) => {
    if (!newCompanyId) return;
    setUpdatingId(userId);
    setMsg(null);
    try {
      await updateUserCompany(userId, newCompanyId);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, company_id: newCompanyId } : u));
      setMsg({ type: 'success', text: `Empresa actualizada correctamente` });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Error al cambiar empresa' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleInvite = async () => {
    if (!inviteEmail) return;
    if (isSuperAdmin && !targetCompanyId) {
      setMsg({ type: 'error', text: 'Debes seleccionar una empresa para enviar la invitación.' });
      return;
    }
    setInviting(true);
    setMsg(null);
    try {
      await inviteUser(inviteEmail, targetCompanyId);
      setMsg({ type: 'success', text: 'Usuario invitado correctamente.' });
      setInviteEmail('');
      setTargetCompanyId('');
      loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setInviting(false);
    }
  };

  const handleDeleteInvite = async (email) => {
    if (!window.confirm(`¿Seguro que quieres borrar la invitación a ${email}?`)) return;
    setUpdatingId(email);
    setMsg(null);
    try {
      await deleteInvite(email);
      setInvites(prev => prev.filter(i => i.email !== email));
      setMsg({ type: 'success', text: 'Invitación eliminada.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreateCompany = async () => {
    if (!newCompanyName) return;
    setCreatingCompany(true);
    setMsg(null);
    try {
      await createCompany(newCompanyName);
      setMsg({ type: 'success', text: 'Empresa creada.' });
      setNewCompanyName('');
      loadData();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    } finally {
      setCreatingCompany(false);
    }
  };

  if (!isOpen) return null;

  const filteredUsers = users.filter(u => 
    (u.email || '').toLowerCase().includes(search.toLowerCase()) ||
    (u.full_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const getRoleBadge = (role) => {
    if (role === 'superadmin') return <span className="badge badge-admin"><Sparkles size={12}/> SUPER ADMIN</span>;
    if (role === 'company_admin' || role === 'admin') return <span className="badge badge-admin" style={{background:'rgba(139, 92, 246, 0.2)', color:'#c4b5fd', border:'1px solid rgba(139, 92, 246, 0.4)'}}><ShieldCheck size={12}/> ADMIN EMPRESA</span>;
    return <span className="badge badge-user"><User size={12}/> USUARIO</span>;
  };

  return (
    <div className="modal-overlay animate-fade-in">
      <div className="modal-content glass-panel-glow" style={{ maxWidth: '900px', width: '95%', padding: '32px' }}>
        
        {/* Encabezado */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '12px',
              background: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              {isSuperAdmin ? <Sparkles size={22} color="white" /> : <ShieldCheck size={22} color="white" />}
            </div>
            <div>
              <h2 style={{ fontSize: '1.4rem', margin: 0 }}>
                {isSuperAdmin ? 'Panel Super Admin' : 'Panel de Empresa'}
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Gestiona usuarios, permisos e invitaciones</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={24} />
          </button>
        </div>

        {!isAdmin ? (
          <div style={{ textAlign: 'center', padding: '40px 20px' }}>
            <AlertTriangle size={48} color="var(--warning)" style={{ marginBottom: '12px' }} />
            <h3>Acceso Restringido</h3>
            <p style={{ color: 'var(--text-muted)' }}>No tienes permisos para ver esto.</p>
          </div>
        ) : (
          <>
            {msg && (
              <div style={{
                padding: '10px 16px', borderRadius: 'var(--radius-md)', marginBottom: '16px', fontSize: '0.85rem',
                background: msg.type === 'success' ? 'var(--success-bg)' : 'var(--danger-bg)',
                color: msg.type === 'success' ? '#6ee7b7' : '#fca5a5',
                border: msg.type === 'success' ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)'
              }}>
                {msg.text}
              </div>
            )}

            {/* Tabs */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid var(--border-glass)' }}>
              <button 
                onClick={() => setActiveTab('users')} 
                style={{ 
                  background: 'none', border: 'none', padding: '10px 16px', cursor: 'pointer',
                  color: activeTab === 'users' ? 'var(--primary-color)' : 'var(--text-muted)',
                  borderBottom: activeTab === 'users' ? '2px solid var(--primary-color)' : '2px solid transparent',
                  fontWeight: activeTab === 'users' ? 600 : 400
                }}>
                <Users size={16} style={{display:'inline', marginRight:'6px', verticalAlign:'middle'}}/>
                Usuarios
              </button>
              
              <button 
                onClick={() => setActiveTab('invites')} 
                style={{ 
                  background: 'none', border: 'none', padding: '10px 16px', cursor: 'pointer',
                  color: activeTab === 'invites' ? 'var(--primary-color)' : 'var(--text-muted)',
                  borderBottom: activeTab === 'invites' ? '2px solid var(--primary-color)' : '2px solid transparent',
                  fontWeight: activeTab === 'invites' ? 600 : 400
                }}>
                <Mail size={16} style={{display:'inline', marginRight:'6px', verticalAlign:'middle'}}/>
                Invitaciones
              </button>

              {isSuperAdmin && (
                <button 
                  onClick={() => setActiveTab('companies')} 
                  style={{ 
                    background: 'none', border: 'none', padding: '10px 16px', cursor: 'pointer',
                    color: activeTab === 'companies' ? 'var(--primary-color)' : 'var(--text-muted)',
                    borderBottom: activeTab === 'companies' ? '2px solid var(--primary-color)' : '2px solid transparent',
                    fontWeight: activeTab === 'companies' ? 600 : 400
                  }}>
                  <Building size={16} style={{display:'inline', marginRight:'6px', verticalAlign:'middle'}}/>
                  Empresas
                </button>
              )}
            </div>

            {/* TAB: USERS */}
            {activeTab === 'users' && (
              <>
                <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ flex: 1, position: 'relative' }}>
                    <input 
                      type="text" className="input-control" placeholder="Buscar usuario..."
                      value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: '40px' }}
                    />
                    <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)' }} />
                  </div>
                  <button onClick={loadData} className="btn btn-secondary" title="Recargar">
                    <RefreshCw size={18} className={loading ? 'spin' : ''} />
                  </button>
                </div>

                <div style={{ maxHeight: '400px', overflowY: 'auto', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', background: 'rgba(9, 13, 22, 0.5)' }}>
                  {loading ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Cargando...</div>
                  : filteredUsers.length === 0 ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No hay usuarios</div>
                  : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: 'rgba(15, 23, 42, 0.9)', borderBottom: '1px solid var(--border-glass)' }}>
                          <th style={{ padding: '12px 16px' }}>Usuario</th>
                          <th style={{ padding: '12px 16px' }}>Rol Actual</th>
                          {isSuperAdmin && <th style={{ padding: '12px 16px' }}>Empresa</th>}
                          <th style={{ padding: '12px 16px', textAlign: 'right' }}>Cambiar Rol</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map((u) => (
                          <tr key={u.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '12px 16px' }}>
                              <div style={{ fontWeight: 600 }}>{u.full_name || 'Sin Nombre'}</div>
                              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{u.email}</div>
                            </td>
                            <td style={{ padding: '12px 16px' }}>{getRoleBadge(u.role)}</td>
                            {isSuperAdmin && (
                              <td style={{ padding: '12px 16px' }}>
                                <select 
                                  className="input-control" 
                                  style={{ padding: '4px 8px', fontSize: '0.8rem', height: 'auto', background: 'rgba(0,0,0,0.2)' }}
                                  value={u.company_id || ''}
                                  onChange={(e) => handleCompanyChange(u.id, e.target.value)}
                                  disabled={updatingId === u.id}
                                >
                                  <option value="">Ninguna</option>
                                  {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                              </td>
                            )}
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <select
                                className="input-control"
                                style={{ padding: '4px 8px', fontSize: '0.8rem', height: 'auto', background: 'rgba(0,0,0,0.2)', width: 'auto', display: 'inline-block' }}
                                value={u.role}
                                onChange={(e) => handleRoleChange(u.id, e.target.value)}
                                disabled={updatingId === u.id}
                              >
                                {isSuperAdmin && <option value="superadmin">Super Admin</option>}
                                <option value="company_admin">Admin Empresa</option>
                                <option value="user">Usuario</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}

            {/* TAB: INVITES */}
            {activeTab === 'invites' && (
              <>
                <div style={{ padding: '16px', background: 'rgba(15, 23, 42, 0.6)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glass)', marginBottom: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Enviar Nueva Invitación</h4>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <input 
                      type="email" className="input-control" placeholder="Correo electrónico del nuevo usuario" 
                      value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} style={{ flex: 1 }}
                    />
                    {isSuperAdmin && (
                      <select 
                        className="input-control" 
                        style={{ width: '250px' }}
                        value={targetCompanyId}
                        onChange={(e) => setTargetCompanyId(e.target.value)}
                      >
                        <option value="">Seleccionar Empresa...</option>
                        {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    )}
                    <button className="btn btn-primary" disabled={!inviteEmail || inviting || (isSuperAdmin && !targetCompanyId)} onClick={handleInvite}>
                      {inviting ? 'Enviando...' : 'Invitar a la Empresa'}
                    </button>
                  </div>
                </div>

                <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', background: 'rgba(9, 13, 22, 0.5)' }}>
                  {loading ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Cargando...</div>
                  : invites.length === 0 ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No hay invitaciones pendientes</div>
                  : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: 'rgba(15, 23, 42, 0.9)', borderBottom: '1px solid var(--border-glass)' }}>
                          <th style={{ padding: '12px 16px' }}>Correo Invitado</th>
                          {isSuperAdmin && <th style={{ padding: '12px 16px' }}>Empresa Destino</th>}
                          <th style={{ padding: '12px 16px' }}>Fecha</th>
                          <th style={{ padding: '12px 16px', textAlign: 'right' }}>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invites.map((inv) => (
                          <tr key={inv.email} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '12px 16px', color: '#a5b4fc' }}>{inv.email}</td>
                            {isSuperAdmin && <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{inv.companies?.name || 'Desconocida'}</td>}
                            <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{new Date(inv.created_at).toLocaleDateString()}</td>
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <button onClick={() => handleDeleteInvite(inv.email)} disabled={updatingId === inv.email} className="btn btn-sm" style={{background:'rgba(239, 68, 68, 0.1)', color:'#fca5a5', border:'1px solid rgba(239, 68, 68, 0.3)'}}>
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}

            {/* TAB: COMPANIES */}
            {activeTab === 'companies' && isSuperAdmin && (
              <>
                <div style={{ padding: '16px', background: 'rgba(15, 23, 42, 0.6)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glass)', marginBottom: '16px' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem' }}>Crear Nueva Empresa</h4>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <input 
                      type="text" className="input-control" placeholder="Nombre de la empresa" 
                      value={newCompanyName} onChange={e => setNewCompanyName(e.target.value)} style={{ flex: 1 }}
                    />
                    <button className="btn btn-primary" disabled={!newCompanyName || creatingCompany} onClick={handleCreateCompany}>
                      <Plus size={16} style={{marginRight:'6px', display:'inline'}}/>
                      {creatingCompany ? 'Creando...' : 'Crear Empresa'}
                    </button>
                  </div>
                </div>

                <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', background: 'rgba(9, 13, 22, 0.5)' }}>
                  {loading ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>Cargando...</div>
                  : companies.length === 0 ? <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>No hay empresas</div>
                  : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: 'rgba(15, 23, 42, 0.9)', borderBottom: '1px solid var(--border-glass)' }}>
                          <th style={{ padding: '12px 16px' }}>ID</th>
                          <th style={{ padding: '12px 16px' }}>Nombre</th>
                          <th style={{ padding: '12px 16px' }}>Fecha Registro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companies.map((c) => (
                          <tr key={c.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize:'0.7rem' }}>{c.id.substring(0,8)}...</td>
                            <td style={{ padding: '12px 16px', fontWeight:600 }}>{c.name}</td>
                            <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{new Date(c.created_at).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </>
        )}

      </div>
    </div>
  );
};
