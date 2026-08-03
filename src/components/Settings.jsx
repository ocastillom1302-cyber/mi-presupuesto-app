import React, { useState, useEffect } from 'react';
import { ArrowLeft, Upload, Save, Palette, Trash2 } from 'lucide-react';

export function Settings({ onBack }) {
  const [logoBase64, setLogoBase64] = useState(null);
  const [primaryColor, setPrimaryColor] = useState('#6366f1'); // Default indigo-500
  const [companyName, setCompanyName] = useState('');
  const [companyRut, setCompanyRut] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('presupuestos_companySettings');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.logo) setLogoBase64(parsed.logo);
        if (parsed.primaryColor) setPrimaryColor(parsed.primaryColor);
        if (parsed.companyName) setCompanyName(parsed.companyName);
        if (parsed.companyRut) setCompanyRut(parsed.companyRut);
        if (parsed.companyAddress) setCompanyAddress(parsed.companyAddress);
      } catch (e) {
        console.error("Error al cargar configuración", e);
      }
    }
  }, []);

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Check size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      alert("La imagen es demasiado grande. Por favor, sube una imagen menor a 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setLogoBase64(reader.result);
      setSaved(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    const settings = {
      logo: logoBase64,
      primaryColor: primaryColor,
      companyName,
      companyRut,
      companyAddress
    };
    localStorage.setItem('presupuestos_companySettings', JSON.stringify(settings));
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ padding: '24px', maxWidth: '800px', margin: '0 auto', animation: 'fadeIn 0.3s ease' }}>
      <button onClick={onBack} className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
        <ArrowLeft size={18} /> Volver al Inicio
      </button>

      <div className="glass-panel" style={{ padding: '32px' }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-bright)', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Palette size={24} color="var(--accent-primary)" />
          Configuración de la Empresa
        </h2>
        
        <p style={{ color: 'var(--text-muted)', marginBottom: '32px' }}>
          Personaliza cómo se verán los documentos PDF y Excel exportados. Puedes añadir el logotipo de tu empresa y seleccionar un color distintivo.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginBottom: '32px' }}>
          {/* Logo Section */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '24px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <h3 style={{ fontSize: '1.1rem', color: 'white', marginBottom: '16px' }}>Logotipo</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
              {logoBase64 ? (
                <div style={{ position: 'relative' }}>
                  <img 
                    src={logoBase64} 
                    alt="Logo" 
                    style={{ maxWidth: '100%', maxHeight: '120px', objectFit: 'contain', background: 'white', padding: '12px', borderRadius: '8px' }} 
                  />
                  <button 
                    onClick={() => { setLogoBase64(null); setSaved(false); }}
                    className="btn btn-danger btn-icon"
                    style={{ position: 'absolute', top: '-10px', right: '-10px', padding: '6px', borderRadius: '50%' }}
                    title="Eliminar logo"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ) : (
                <div style={{ width: '100%', height: '120px', border: '2px dashed rgba(255,255,255,0.1)', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                  <Upload size={32} style={{ marginBottom: '8px', opacity: 0.5 }} />
                  <span style={{ fontSize: '0.85rem' }}>No hay logo seleccionado</span>
                </div>
              )}
              
              <label className="btn btn-secondary" style={{ width: '100%', textAlign: 'center', cursor: 'pointer', display: 'flex', justifyContent: 'center', gap: '8px', alignItems: 'center' }}>
                <Upload size={16} /> Subir Imagen
                <input 
                  type="file" 
                  accept="image/png, image/jpeg, image/jpg" 
                  onChange={handleImageUpload} 
                  style={{ display: 'none' }} 
                />
              </label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>Recomendado: PNG con fondo transparente (Max 2MB).</span>
            </div>
          </div>

          {/* Color Section */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '24px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <h3 style={{ fontSize: '1.1rem', color: 'white', marginBottom: '16px' }}>Color Principal</h3>
            
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Este color se utilizará en los encabezados y totales de los archivos PDF generados.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
              <input 
                type="color" 
                value={primaryColor}
                onChange={(e) => { setPrimaryColor(e.target.value); setSaved(false); }}
                style={{ 
                  width: '60px', 
                  height: '60px', 
                  padding: 0, 
                  border: 'none', 
                  borderRadius: '8px',
                  cursor: 'pointer',
                  background: 'none'
                }}
              />
              <div>
                <span style={{ display: 'block', color: 'white', fontWeight: 600, fontSize: '1.1rem' }}>{primaryColor.toUpperCase()}</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Haz clic en el recuadro para cambiar el color</span>
              </div>
            </div>

            <div style={{ padding: '16px', background: primaryColor, borderRadius: '6px', color: 'white', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between' }}>
              <span>Ejemplo de Encabezado</span>
              <span>Total: $1.000.000</span>
            </div>
          </div>
          {/* Text Info Section */}
          <div style={{ gridColumn: '1 / -1', background: 'rgba(255,255,255,0.02)', padding: '24px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <h3 style={{ fontSize: '1.1rem', color: 'white', marginBottom: '16px' }}>Datos de la Empresa</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Estos datos aparecerán en la cabecera de tus PDFs (Presupuestos y Estados de Pago).
            </p>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label>Nombre o Razón Social</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={companyName}
                  onChange={(e) => { setCompanyName(e.target.value); setSaved(false); }}
                  placeholder="Ej. ARQUITEX SPA"
                />
              </div>
              <div className="form-group">
                <label>RUT de la Empresa</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={companyRut}
                  onChange={(e) => { setCompanyRut(e.target.value); setSaved(false); }}
                  placeholder="Ej. 76.080.637-4"
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Dirección y Ciudad</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={companyAddress}
                  onChange={(e) => { setCompanyAddress(e.target.value); setSaved(false); }}
                  placeholder="Ej. Gamero 1860-N, Independencia, Santiago, Chile"
                />
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '24px' }}>
          <button 
            onClick={handleSave} 
            className="btn btn-primary" 
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
          >
            <Save size={20} />
            {saved ? 'Guardado Exitosamente!' : 'Guardar Configuración'}
          </button>
        </div>
      </div>
    </div>
  );
}
