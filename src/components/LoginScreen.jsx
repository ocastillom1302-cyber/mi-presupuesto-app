import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, User, AlertCircle, ArrowRight, ShieldAlert, Database, Calculator } from 'lucide-react';

export const LoginScreen = ({ onOpenConfig }) => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signInWithEmail, signUpWithEmail, signInWithGoogle } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (isSignUp) {
        if (!fullName.trim()) {
          throw new Error('Por favor ingresa tu nombre completo');
        }
        await signUpWithEmail(email, password, fullName);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(err.message || 'Error al autenticar');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err.message || 'Error al iniciar sesión con Google');
      setLoading(false);
    }
  };

  return (
    <div style={{ 
      minHeight: '100vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      padding: '20px',
      position: 'relative'
    }}>
      
      {/* Botón de configuración BD para Desktop */}
      <button 
        onClick={onOpenConfig}
        className="btn btn-secondary btn-sm glass-panel-glow"
        style={{ 
          position: 'absolute', 
          bottom: '24px', 
          right: '24px', 
          display: 'flex', 
          alignItems: 'center', 
          gap: '8px',
          padding: '8px 16px',
          borderRadius: 'var(--radius-full)'
        }}
        title="Configurar Supabase y Script SQL"
      >
        <Database size={16} />
        <span>Conexión BD</span>
      </button>

      <div className="glass-panel-glow animate-fade-in" style={{ 
        width: '100%', 
        maxWidth: '480px', 
        padding: '40px',
        borderRadius: '24px',
        display: 'flex',
        flexDirection: 'column',
        gap: '24px'
      }}>
        
        {/* Header Logo */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '16px',
            background: 'var(--accent-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'var(--shadow-glow)'
          }}>
            <Calculator size={32} color="white" />
          </div>
          <div style={{ textAlign: 'center' }}>
            <h1 style={{ fontSize: '2rem', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              Presu<span className="gradient-text">Control</span>
            </h1>
            <p style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>
              {isSignUp ? 'Crea una cuenta para comenzar' : 'Accede a tu plataforma de gestión'}
            </p>
          </div>
        </div>

        {/* Notificación explicativa de rol normal */}
        <div style={{
          background: 'rgba(99, 102, 241, 0.1)',
          border: '1px solid rgba(99, 102, 241, 0.25)',
          borderRadius: 'var(--radius-md)',
          padding: '12px 16px',
          fontSize: '0.85rem',
          color: '#c7d2fe',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <ShieldAlert size={20} style={{ flexShrink: 0, color: '#818cf8' }} />
          <span>
            Los nuevos registros se asignan como <strong>Usuario Normal</strong>. Solo el Admin puede dar más permisos.
          </span>
        </div>

        {/* Error alert */}
        {error && (
          <div style={{
            background: 'var(--danger-bg)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
            borderRadius: 'var(--radius-md)',
            padding: '12px 16px',
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Botón de Google OAuth */}
        <button 
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="btn btn-google"
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '12px' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span style={{ fontSize: '1rem', fontWeight: 600 }}>{isSignUp ? 'Registrarse con Gmail' : 'Iniciar sesión con Gmail'}</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ flex: 1, height: '1px', background: 'var(--border-glass)' }}></div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-dark)', textTransform: 'uppercase', letterSpacing: '1px' }}>O con correo</span>
          <div style={{ flex: 1, height: '1px', background: 'var(--border-glass)' }}></div>
        </div>

        {/* Formulario Email/Password */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {isSignUp && (
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label>Nombre Completo</label>
              <div style={{ position: 'relative' }}>
                <input 
                  type="text" 
                  className="input-control" 
                  placeholder="Ej. María García"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <User size={18} style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)' }} />
              </div>
            </div>
          )}

          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Correo Electrónico</label>
            <div style={{ position: 'relative' }}>
              <input 
                type="email" 
                className="input-control" 
                placeholder="tu@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Mail size={18} style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)' }} />
            </div>
          </div>

          <div className="input-group" style={{ marginBottom: 0 }}>
            <label>Contraseña</label>
            <div style={{ position: 'relative' }}>
              <input 
                type="password" 
                className="input-control" 
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Lock size={18} style={{ position: 'absolute', right: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dark)' }} />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '8px', padding: '14px', fontSize: '1rem' }}
          >
            <span>{loading ? 'Procesando...' : isSignUp ? 'Crear Cuenta' : 'Entrar a la Plataforma'}</span>
            <ArrowRight size={20} />
          </button>
        </form>

        {/* Toggle Pestaña */}
        <div style={{ textAlign: 'center', marginTop: '8px', fontSize: '0.95rem', color: 'var(--text-muted)' }}>
          {isSignUp ? '¿Ya tienes una cuenta?' : '¿No tienes cuenta aún?'}
          <button 
            type="button"
            onClick={() => { setIsSignUp(!isSignUp); setError(''); }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary)',
              fontWeight: 600,
              marginLeft: '8px',
              cursor: 'pointer',
              textDecoration: 'underline',
              fontSize: '0.95rem'
            }}
          >
            {isSignUp ? 'Iniciar Sesión' : 'Regístrate aquí'}
          </button>
        </div>

      </div>
    </div>
  );
};
