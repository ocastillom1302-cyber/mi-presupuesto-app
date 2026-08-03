import React, { useState } from 'react';
import { X, LayoutTemplate, PenTool, Hammer, PaintBucket, Zap, Droplet, Trees, Plus, Flame, Wind, Shovel, Check } from 'lucide-react';

export const ChapterSelectModal = ({ onClose, onSelect }) => {
  const [customTitle, setCustomTitle] = useState('');
  const commonChapters = [
    { title: 'Obras Preliminares', icon: <LayoutTemplate size={18} /> },
    { title: 'Movimiento de Tierras', icon: <Shovel size={18} /> },
    { title: 'Obra Gruesa', icon: <Hammer size={18} /> },
    { title: 'Terminaciones', icon: <PaintBucket size={18} /> },
    { title: 'Instalaciones Sanitarias', icon: <Droplet size={18} /> },
    { title: 'Instalaciones Eléctricas', icon: <Zap size={18} /> },
    { title: 'Instalaciones de Gas', icon: <Flame size={18} /> },
    { title: 'Climatización', icon: <Wind size={18} /> },
    { title: 'Obras Exteriores', icon: <Trees size={18} /> },
    { title: 'Aseo y Entrega', icon: <Check size={18} /> },
  ];

  return (
    <div className="modal-overlay" style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: '20px'
    }}>
      <div className="modal-content" style={{
        background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: '500px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
        display: 'flex', flexDirection: 'column'
      }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'white' }}>Añadir Capítulo</h2>
          <button onClick={onClose} className="btn btn-icon" style={{ background: 'transparent' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ color: 'var(--text-muted)', margin: '0 0 8px 0', fontSize: '0.95rem' }}>
            Selecciona un título común o crea uno personalizado.
          </p>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {commonChapters.map((chap, idx) => (
              <button 
                key={idx}
                onClick={() => onSelect(chap.title)}
                className="btn btn-secondary"
                style={{ 
                  display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '10px', 
                  padding: '12px 16px', background: 'rgba(255,255,255,0.03)' 
                }}
              >
                <span style={{ color: 'var(--accent-primary)' }}>{chap.icon}</span>
                <span style={{ textAlign: 'left' }}>{chap.title}</span>
              </button>
            ))}
          </div>

          <div style={{ marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
            <label style={{ display: 'block', color: 'white', marginBottom: '12px', fontSize: '0.95rem', fontWeight: '500' }}>
              Crear capítulo personalizado
            </label>
            <form 
              onSubmit={(e) => { e.preventDefault(); onSelect(customTitle.trim()); }} 
              style={{ display: 'flex', gap: '12px' }}
            >
              <input
                type="text"
                autoFocus
                className="modern-input"
                placeholder="Escribe el nombre del capítulo..."
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                style={{ flex: 1 }}
              />
              <button 
                type="submit"
                className="btn btn-primary"
                style={{ padding: '0 20px', whiteSpace: 'nowrap' }}
              >
                <Plus size={18} /> Insertar
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
