import React, { useState } from 'react';
import { getSupabaseConfig, saveSupabaseConfig, clearSupabaseConfig } from '../lib/supabaseClient';
import { getFullDatabase, restoreDatabase, getDatabasePath } from '../lib/localDb';
import { X, Database, Key, Check, Copy, ExternalLink, Code, Info, Download, Upload, HardDrive } from 'lucide-react';

export const SupabaseConfigModal = ({ isOpen, onClose }) => {
  const currentConfig = getSupabaseConfig();
  const [url, setUrl] = useState(currentConfig.isDemoMode ? '' : currentConfig.supabaseUrl);
  const [key, setKey] = useState(currentConfig.isDemoMode ? '' : currentConfig.supabaseAnonKey);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState(currentConfig.isDemoMode ? 'local' : 'config');

  if (!isOpen) return null;

  const handleExportBackup = () => {
    const data = getFullDatabase();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Respaldo_Presupuestos_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (!window.confirm("ATENCIÓN: Esto reemplazará toda tu base de datos actual con la del respaldo. ¿Estás seguro de continuar?")) {
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        restoreDatabase(parsed);
        alert('Respaldo restaurado con éxito. La aplicación se recargará.');
        window.location.reload();
      } catch (err) {
        alert('Error al leer el archivo. Asegúrate de que sea un respaldo válido (.json).');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!url || !key) {
      alert('Ingresa la URL y la Key de Supabase');
      return;
    }
    saveSupabaseConfig(url, key);
  };

  const sqlScript = `-- ==============================================================================
-- SCRIPT DE INICIALIZACIÓN DE SUPABASE PARA LA APP DE PRESUPUESTOS (FASE 3)
-- ==============================================================================
-- Copia y ejecuta todo este script en el SQL Editor de tu panel de Supabase.

-- 0. LIMPIEZA PREVIA (Opcional, elimina todo lo existente para empezar de cero)
DROP TABLE IF EXISTS public.budget_rows CASCADE;
DROP TABLE IF EXISTS public.apu_resources CASCADE;
DROP TABLE IF EXISTS public.apus CASCADE;
DROP TABLE IF EXISTS public.budgets CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- 1. Crear tabla de perfiles conectada a auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Habilitar Seguridad de Nivel de Fila (RLS) en profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Políticas de perfiles
CREATE POLICY "Permitir lectura a usuarios autenticados" 
  ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuarios pueden actualizar su propio perfil" 
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Admins pueden actualizar cualquier perfil" 
  ON public.profiles FOR UPDATE TO authenticated USING ( (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

-- 3. Función de Trigger para crear perfil automáticamente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', NULL),
    'user'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Vincular trigger a auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 3.5 Sincronizar usuarios existentes (Por si se borró la tabla profiles pero ya había cuentas en auth.users)
INSERT INTO public.profiles (id, email, full_name, role)
SELECT 
  id, 
  email, 
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1)), 
  'user'
FROM auth.users
ON CONFLICT (id) DO NOTHING;


-- ==============================================================================
-- FASE 2: TABLA DE PRESUPUESTOS (BUDGETS)
-- ==============================================================================

-- 4. Crear tabla de presupuestos
CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  budget_number TEXT NOT NULL,
  title TEXT NOT NULL,
  client TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  utility_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  tax_percentage NUMERIC(5, 2) NOT NULL DEFAULT 19.00,
  status TEXT NOT NULL DEFAULT 'Borrador' CHECK (status IN ('Borrador', 'En Revisión', 'Aprobado', 'Rechazado')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Habilitar RLS en budgets
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

-- Políticas de presupuestos
CREATE POLICY "Ver presupuestos" ON public.budgets FOR SELECT TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

CREATE POLICY "Crear presupuestos" ON public.budgets FOR INSERT TO authenticated 
  WITH CHECK ( auth.uid() = user_id );

CREATE POLICY "Actualizar presupuestos" ON public.budgets FOR UPDATE TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

CREATE POLICY "Borrar presupuestos" ON public.budgets FOR DELETE TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );


-- ==============================================================================
-- FASE 3: CATÁLOGO DE APUs Y FILAS DE PRESUPUESTOS (BUDGET BUILDER)
-- ==============================================================================

-- 6. Crear tabla maestra de APUs (Análisis de Precios Unitarios)
CREATE TABLE IF NOT EXISTS public.apus (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  code TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  unit TEXT NOT NULL,
  total_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.apus ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver APUs" ON public.apus FOR SELECT TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = user_id) = 'admin' OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );
CREATE POLICY "Crear APUs" ON public.apus FOR INSERT TO authenticated WITH CHECK ( auth.uid() = user_id );
CREATE POLICY "Actualizar APUs" ON public.apus FOR UPDATE TO authenticated USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );
CREATE POLICY "Borrar APUs" ON public.apus FOR DELETE TO authenticated USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

-- 7. Crear tabla de recursos para cada APU (Material, Mano de Obra, etc.)
CREATE TABLE IF NOT EXISTS public.apu_resources (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  apu_id UUID REFERENCES public.apus(id) ON DELETE CASCADE NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('Material', 'Mano de Obra', 'Equipo', 'Subcontrato', 'Otro')),
  description TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_price NUMERIC(15, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.apu_resources ENABLE ROW LEVEL SECURITY;

-- Los recursos heredan los permisos del APU padre (usando un JOIN implicito en RLS no es directo sin función, pero para simplificar, filtramos por el owner del apu)
CREATE POLICY "Ver recursos APU" ON public.apu_resources FOR SELECT TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = user_id) = 'admin' OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Crear recursos APU" ON public.apu_resources FOR INSERT TO authenticated 
  WITH CHECK ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND user_id = auth.uid()) );
CREATE POLICY "Actualizar recursos APU" ON public.apu_resources FOR UPDATE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Borrar recursos APU" ON public.apu_resources FOR DELETE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );

-- 8. Crear tabla de filas para construir el presupuesto (Títulos y Partidas)
CREATE TABLE IF NOT EXISTS public.budget_rows (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  budget_id UUID REFERENCES public.budgets(id) ON DELETE CASCADE NOT NULL,
  apu_id UUID REFERENCES public.apus(id) ON DELETE SET NULL, -- Si se borra el APU original, se conserva la fila en el presupuesto
  row_type TEXT NOT NULL CHECK (row_type IN ('title', 'item')),
  order_index INTEGER NOT NULL DEFAULT 0,
  code TEXT, -- Ej: '1.', '1.1', '1.1.1'
  description TEXT NOT NULL,
  unit TEXT,
  quantity NUMERIC(15, 4) DEFAULT 0,
  unit_price NUMERIC(15, 2) DEFAULT 0,
  total_price NUMERIC(15, 2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.budget_rows ENABLE ROW LEVEL SECURITY;

-- Heredan permisos del presupuesto padre
CREATE POLICY "Ver filas presupuesto" ON public.budget_rows FOR SELECT TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Crear filas presupuesto" ON public.budget_rows FOR INSERT TO authenticated 
  WITH CHECK ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND user_id = auth.uid()) );
CREATE POLICY "Actualizar filas presupuesto" ON public.budget_rows FOR UPDATE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Borrar filas presupuesto" ON public.budget_rows FOR DELETE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );

-- Fin del script SQL
`;

  const copySql = () => {
    navigator.clipboard.writeText(sqlScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content glass-panel-glow" style={{ maxWidth: '700px', width: '95%', padding: '32px' }}>
        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ padding: '8px', background: 'var(--accent-gradient)', borderRadius: '12px' }}>
              <Database size={24} color="white" />
            </div>
            <h2 style={{ fontSize: '1.4rem', margin: 0 }}>Panel de Conexión a Base de Datos</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={24} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-glass)', marginBottom: '24px', paddingBottom: '10px', overflowX: 'auto' }}>
          <button onClick={() => setActiveTab('local')} className={`btn btn-sm ${activeTab === 'local' ? 'btn-primary' : 'btn-secondary'}`}>
            <HardDrive size={16} /> Almacenamiento Local
          </button>
          <button onClick={() => setActiveTab('config')} className={`btn btn-sm ${activeTab === 'config' ? 'btn-primary' : 'btn-secondary'}`}>
            <Key size={16} /> Conectar a la Nube (Supabase)
          </button>
          <button onClick={() => setActiveTab('sql')} className={`btn btn-sm ${activeTab === 'sql' ? 'btn-primary' : 'btn-secondary'}`}>
            <Code size={16} /> Setup Nube SQL
          </button>
        </div>

        {activeTab === 'local' && (
          <div>
            <div style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.2)', padding: '16px', borderRadius: '12px', marginBottom: '24px' }}>
              <h4 style={{ margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '8px', color: '#a5b4fc' }}>
                <HardDrive size={18} /> Base de Datos Offline
              </h4>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: '0 0 12px 0', lineHeight: '1.5' }}>
                Tus datos se están guardando localmente en tu computadora. Puedes crear un respaldo para transferir tu información a otro PC o mantenerla segura si formateas tu equipo.
              </p>
              <div style={{ fontSize: '0.8rem', background: 'rgba(0,0,0,0.3)', padding: '8px 12px', borderRadius: '6px', fontFamily: 'monospace', color: 'var(--text-main)', overflowWrap: 'break-word' }}>
                <strong>Ruta:</strong> {getDatabasePath()}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '16px' }}>
              <button onClick={handleExportBackup} className="btn btn-primary" style={{ flex: 1, padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <Download size={24} />
                <span>Exportar Respaldo</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 'normal', opacity: 0.8 }}>Descarga un archivo .json con tus datos</span>
              </button>

              <label className="btn btn-secondary" style={{ flex: 1, padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', cursor: 'pointer', margin: 0 }}>
                <Upload size={24} />
                <span>Restaurar Datos</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 'normal', opacity: 0.8 }}>Carga un archivo .json previo</span>
                <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportBackup} />
              </label>
            </div>
          </div>
        )}

        {activeTab === 'config' && (
          <form onSubmit={handleSave}>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '20px', lineHeight: '1.5' }}>
              Ingresa tus credenciales del proyecto de Supabase. Al guardar, la app dejará de usar los datos de prueba y sincronizará en tiempo real con tu base de datos en la nube.
            </p>

            <div className="input-group">
              <label>Project URL</label>
              <input type="text" className="input-control" placeholder="https://tudominio.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} required />
            </div>

            <div className="input-group">
              <label>Anon Key / public</label>
              <input type="password" className="input-control" placeholder="eyJhbGciOiJIUzI1NiIsIn..." value={key} onChange={(e) => setKey(e.target.value)} required />
            </div>

            <div style={{ display: 'flex', gap: '16px', marginTop: '32px' }}>
              <button type="submit" className="btn btn-primary" style={{ flex: 1, padding: '14px' }}>
                <Database size={18} /> Conectar a la Nube
              </button>
              {!currentConfig.isDemoMode && (
                <button type="button" onClick={clearSupabaseConfig} className="btn btn-secondary" style={{ padding: '14px' }}>
                  Desconectar y usar Almacenamiento Local
                </button>
              )}
            </div>
          </form>
        )}

        {activeTab === 'sql' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                Ejecuta este código en el <strong>SQL Editor</strong> de Supabase para crear las tablas de <strong>Perfiles y Presupuestos</strong>:
              </span>
              <button onClick={copySql} className="btn btn-secondary btn-sm" style={{ padding: '8px 16px' }}>
                {copied ? <Check size={16} color="var(--success)" /> : <Copy size={16} />}
                <span>{copied ? 'Copiado al portapapeles' : 'Copiar todo'}</span>
              </button>
            </div>
            <pre style={{
              background: 'rgba(4, 9, 20, 0.95)', padding: '20px', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-glass)', fontSize: '0.8rem', maxHeight: '350px',
              overflowY: 'auto', color: '#a5b4fc', fontFamily: 'monospace', lineHeight: '1.5'
            }}>
              {sqlScript}
            </pre>
          </div>
        )}

        {activeTab === 'google' && (
          <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)', lineHeight: '1.6' }}>
            <h4 style={{ color: 'white', marginBottom: '16px', fontSize: '1.1rem' }}>Configuración de Gmail (Google OAuth):</h4>
            <ol style={{ paddingLeft: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <li>Crea un ID de cliente OAuth en <strong style={{ color: 'var(--accent-primary)' }}>Google Cloud Console</strong>.</li>
              <li>Añade la URL de redirección: <code style={{ color: '#a5b4fc', background: 'rgba(0,0,0,0.4)', padding: '4px 8px', borderRadius: '6px' }}>https://&lt;tu-proyecto&gt;.supabase.co/auth/v1/callback</code></li>
              <li>En Supabase, ve a <strong style={{ color: 'white' }}>Authentication &gt; Providers &gt; Google</strong>.</li>
              <li>Activa el proveedor y pega tu <strong>Client ID</strong> y <strong>Client Secret</strong>.</li>
              <li>¡Listo! Los usuarios podrán ingresar con 1 clic y serán asignados como <strong>Usuario Normal</strong>.</li>
            </ol>
          </div>
        )}

      </div>
    </div>
  );
};
