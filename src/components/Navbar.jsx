import React from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Calculator, 
  ShieldCheck, 
  User, 
  LogOut, 
  Database, 
  Users,
  Settings as SettingsIcon
} from 'lucide-react';

const NavLink = ({ active, onClick, children }) => (
  <button 
    onClick={onClick}
    style={{
      background: 'transparent',
      border: 'none',
      borderBottom: active ? '2px solid var(--accent-primary)' : '2px solid transparent',
      padding: '8px 12px',
      color: active ? 'white' : 'var(--text-muted)',
      fontWeight: active ? 600 : 400,
      cursor: 'pointer',
      fontSize: '0.9rem',
      transition: 'all 0.2s',
      display: 'flex',
      alignItems: 'center',
      gap: '6px'
    }}
    onMouseEnter={(e) => !active && (e.currentTarget.style.color = 'white')}
    onMouseLeave={(e) => !active && (e.currentTarget.style.color = 'var(--text-muted)')}
  >
    {children}
  </button>
);

export const Navbar = ({ onOpenAuth, onOpenAdmin, onOpenConfig, currentView, onNavigate }) => {
  const { user, profile, signOut, isAdmin, isDemo, switchDemoRole } = useAuth();

  return (
    <header className="glass-panel" style={{ borderRadius: 0, borderTop: 0, borderLeft: 0, borderRight: 0, position: 'sticky', top: 0, zIndex: 100 }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        
        {/* Logo & Marca */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'var(--accent-gradient)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'var(--shadow-glow)'
            }}>
              <Calculator size={24} color="white" />
            </div>
            <div>
              <h1 style={{ fontSize: '1.25rem', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                Presu<span className="gradient-text">Control</span>
              </h1>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Gestión de Presupuestos</span>
            </div>
          </div>

          {/* Navegación Principal */}
          {user && (
            <nav style={{ display: 'flex', gap: '8px', marginLeft: '32px' }}>
              <NavLink 
                active={currentView === 'dashboard' || currentView === 'budget_builder'} 
                onClick={() => onNavigate && onNavigate('dashboard')}
              >
                Dashboard
              </NavLink>
              <NavLink 
                active={currentView === 'apu_catalog'} 
                onClick={() => onNavigate && onNavigate('apu_catalog')}
              >
                Catálogo APUs
              </NavLink>
              <NavLink 
                active={currentView === 'master_resources'} 
                onClick={() => onNavigate && onNavigate('master_resources')}
              >
                Base de Insumos
              </NavLink>
            </nav>
          )}
        </div>

        {/* Acciones & Estado del Usuario */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          
          {user && (
            <button 
              onClick={() => onNavigate && onNavigate('settings')}
              className="btn btn-secondary btn-icon"
              style={{ borderRadius: '50%', width: '36px', height: '36px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title="Configuración de la Empresa"
            >
              <SettingsIcon size={18} />
            </button>
          )}

          {/* Botón de Configuración BD Local/Nube */}
          <button 
            onClick={onOpenConfig}
            className="btn btn-secondary btn-icon"
            style={{ borderRadius: '50%', width: '36px', height: '36px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            title={isDemo ? 'Configuración BD' : 'Conexión BD'}
          >
            <Database size={18} />
          </button>

          {/* Badge de Rol y Perfil */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.03)', padding: '4px 12px 4px 4px', borderRadius: '30px', border: '1px solid rgba(255,255,255,0.05)' }}>
            {profile?.avatar_url ? (
              <img 
                src={profile.avatar_url} 
                alt="Avatar" 
                style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }} 
              />
            ) : (
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={14} color="white" />
              </div>
            )}
            
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white', lineHeight: '1.2' }}>
                {profile?.full_name || user?.email}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '0.65rem', color: isAdmin ? 'var(--accent-primary)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '2px', lineHeight: '1.2' }}>
                  {isAdmin && <ShieldCheck size={10} />}
                  {isAdmin ? (profile?.role === 'superadmin' ? 'SUPER ADMIN' : 'ADMIN') : 'USUARIO'}
                </span>
                {profile?.companies?.name && (
                  <>
                    <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>•</span>
                    <span style={{ fontSize: '0.65rem', color: '#a5b4fc', lineHeight: '1.2' }}>
                      {profile.companies.name}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Botón Panel de Admin (Si es Admin y no offline nativo) */}
          {isAdmin && !isDemo && (
            <button 
              onClick={onOpenAdmin}
              className="btn btn-primary btn-sm"
              style={{ background: 'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)', borderRadius: '30px', padding: '6px 14px' }}
            >
              <Users size={14} style={{ marginRight: '6px' }} />
              Admin
            </button>
          )}

          {/* Cerrar Sesión solo si NO es offline nativo */}
          {!isDemo && (
            <button 
              onClick={async () => {
                await signOut();
                if (onNavigate) onNavigate('dashboard');
              }}
              className="btn btn-danger btn-icon"
              style={{ borderRadius: '50%', width: '36px', height: '36px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title="Cerrar Sesión"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>

    </header>
  );
};
