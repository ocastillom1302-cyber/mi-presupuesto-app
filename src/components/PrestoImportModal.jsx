import React, { useState, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { createApu, createApuResource } from '../lib/apuService';
import { Upload, X, CheckCircle2, AlertTriangle, Loader2, FileSpreadsheet, Columns3, Download } from 'lucide-react';

// ── Utilidades de parsing ──────────────────────────────────────────────
const normalize = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const PRESTO_ALIASES = {
  code: ['codigo', 'code', 'cip', 'partida', 'cod'],
  title: ['resumen', 'descripcion', 'descripción', 'concepto', 'denominacion', 'denominación', 'nombre', 'titulo', 'título', 'apu', 'texto'],
  unit: ['ud', 'unidad', 'unit', 'und', 'u.d'],
  qty: ['canpres', 'can', 'cantidad', 'cant', 'nud', 'nºuds', 'num ud'],
  price: ['pres', 'precio', 'precio unitario', 'punitario', 'p.unit', 'precio unit.', 'valor', 'pu'],
  total: ['imppres', 'imp', 'presupuesto', 'total', 'importe', 'precio total', 'precio venta'],
  categoria: ['categoria', 'categoría', 'capitulo', 'capítulo', 'chapter', 'grupo'],
};

const guessUnit = (ud) => {
  if (!ud) return 'GL';
  const u = normalize(ud);
  if (u === 'm3' || u === 'm³') return 'M3';
  if (u === 'm2' || u === 'm²') return 'M2';
  if (u === 'ml') return 'ML';
  if (u === 'm' || u === 'mt') return 'M';
  if (u === 'kg') return 'KG';
  if (u === 'un' || u === 'und' || u === 'uds' || u === 'unid' || u === 'uni') return 'UN';
  if (u === 'gl' || u === 'gbl') return 'GL';
  if (u === 'día' || u === 'dia' || u === 'dias' || u === 'd') return 'DIA';
  if (u === 'hr' || u === 'h') return 'HR';
  if (u === 'lt' || u === 'l') return 'LT';
  if (u === 'tn') return 'TON';
  return String(ud).trim().toUpperCase() || 'GL';
};

const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[$]/g, '').replace(/\s/g, '').replace(/\.(?=\d{3}([^\d]|$))/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
};

// ── Componente ─────────────────────────────────────────────────────────
export default function PrestoImportModal({ onClose, onImported }) {
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);        // filas parseadas
  const [mapping, setMapping] = useState({});
  const [fileName, setFileName] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const fileRef = useRef(null);

  const parseFile = useCallback(async (file) => {
    setParsing(true);
    setError(null);
    setPreview(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

      if (raw.length < 2) throw new Error('El archivo no tiene filas de datos.');

      // Buscar la fila de encabezado en las primeras filas (PRESTO suele tener logos/títulos arriba)
      let headerIdx = -1;
      for (let i = 0; i < Math.min(raw.length, 8); i++) {
        const txt = raw[i].map(c => normalize(c)).join(' | ');
        if (/(codigo|code|cip|partida)/.test(txt) && /(resumen|descripcion|concepto|denominacion)/.test(txt)) {
          headerIdx = i;
          break;
        }
      }
      if (headerIdx === -1) throw new Error('No encontré la fila de encabezados (Código, Resumen, Ud, Pre/Pres...). Asegúrate de que el archivo tenga una fila con esos nombres.');

      const hdrArr = raw[headerIdx].map(String);
      const H = hdrArr.map(normalize);

      const find = (aliases) => H.findIndex(h => aliases.some(a => h === a || h.includes(a)));
      const m = {
        code: find(PRESTO_ALIASES.code),
        title: find(PRESTO_ALIASES.title),
        unit: find(PRESTO_ALIASES.unit),
        qty: find(PRESTO_ALIASES.qty),
        price: find(PRESTO_ALIASES.price),
        total: find(PRESTO_ALIASES.total),
        categoria: find(PRESTO_ALIASES.categoria),
      };

      setMapping(m);

      // Parsear filas: una fila con Código + Resumen = un APU
      const rows = [];
      for (let i = headerIdx + 1; i < raw.length; i++) {
        const r = raw[i];
        if (!r || !r.some(v => v !== '' && v !== null && v !== undefined)) continue;

        const code = m.code !== -1 ? String(r[m.code] ?? '').trim() : '';
        const title = m.title !== -1 ? String(r[m.title] ?? '').trim() : '';
        if (!title && !code) continue;

        const ud = m.unit !== -1 ? String(r[m.unit] ?? '') : '';
        const price = m.price !== -1 ? toNumber(r[m.price]) : (m.total !== -1 ? toNumber(r[m.total]) : null);
        const qty = m.qty !== -1 ? (toNumber(r[m.qty]) ?? 1) : 1;

        // En PRESTO, capítulos: código sin puntos y sin precio → se marcan como capítulo y se omiten
        const isChapter = !code.includes('.') && price === null && !ud;

        // Filas de subtotal / totales al final del archivo
        const looksTotal = /(subtotal|total|iva|descuento|suma)/i.test(title) && price === null && !ud;

        rows.push({
          code: code || `AUTO-${i}`,
          title,
          unit: guessUnit(ud),
          price: price ?? 0,
          quantity: qty,
          category: m.categoria !== -1 ? String(r[m.categoria] ?? '').trim() : '',
          selected: !isChapter && !looksTotal,
          isChapter: isChapter || looksTotal,
        });
      }

      if (rows.length === 0) throw new Error('No se encontraron filas con datos de APU en el archivo.');

      setFileName(file.name);
      setPreview(rows);
    } catch (e) {
      setError(e.message || 'Error al leer el archivo.');
    } finally {
      setParsing(false);
    }
  }, []);

  const toggleRow = (idx) => {
    setPreview(prev => prev ? prev.map((r, i) => i === idx ? { ...r, selected: !r.selected } : r) : prev);
  };

  const selectAll = (val) => {
    setPreview(prev => prev ? prev.map(r => ({ ...r, selected: val })) : prev);
  };

  const onFileChange = (e) => {
    const f = e.target.files?.[0];
    if (f) parseFile(f);
    e.target.value = '';
  };

  const importRows = async () => {
    if (!preview) return;
    const toImport = preview.filter(r => r.selected && !r.isChapter);
    if (toImport.length === 0) { alert('Selecciona al menos un APU para importar.'); return; }

    setImporting(true);
    setProgress({ done: 0, total: toImport.length });
    let ok = 0;
    const errors = [];
    try {
      for (let i = 0; i < toImport.length; i++) {
        const apu = toImport[i];
        try {
          const created = await createApu({
            code: apu.code,
            title: apu.title,
            unit: apu.unit,
            category: apu.category || 'Importados',
          });
          // Guardamos el precio global del APU como recurso "Material" de cantidad 1
          // para que el total calcule correctamente (se puede desglosar después)
          if (apu.price && apu.price > 0) {
            await createApuResource({
              resource_type: 'Material',
              description: 'Precio global (importación PRESTO)',
              unit: apu.unit || 'UN',
              quantity: 1,
              unit_price: apu.price,
              apu_id: created.id,
            });
          }
          ok++;
        } catch (err) {
          errors.push(`${apu.code}: ${err.message || 'error'}`);
        }
        setProgress({ done: i + 1, total: toImport.length });
      }
    } finally {
      setImporting(false);
    }
    if (errors.length > 0) {
      alert(`${ok} APUs importados. Errores: ${errors.slice(0, 5).join(', ')}${errors.length > 5 ? '...' : ''}`);
    } else {
      alert(`¡${ok} APUs importados correctamente al catálogo!`);
    }
    if (onImported) onImported();
    onClose();
  };

  const downloadPrestoPlantilla = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['Código', 'Resumen', 'Ud', 'CanPres', 'Pre/Pres', 'ImpPres', 'Categoría'],
      ['HOR-01', 'Hormigón H30', 'M3', 1, 48000, 48000, 'Obra Gruesa'],
      ['PIN-01', 'Pintura Látex Interior', 'M2', 1, 5000, 5000, 'Terminaciones'],
      ['ALB-01', 'Albañilería reforzada', 'M2', 1, 22000, 22000, 'Albañilería'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 12 }, { wch: 34 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws, 'APUs');
    XLSX.writeFile(wb, 'Plantilla_Import_PRESTO.xlsx');
  };

  const apuRows = preview ? preview.filter(r => !r.isChapter) : [];
  const selectedCount = preview ? preview.filter(r => r.selected && !r.isChapter).length : 0;
  const chapterCount = preview ? preview.filter(r => r.isChapter).length : 0;

  return (
    <div className="modal-overlay" style={{ zIndex: 1000 }} onMouseDown={(e) => { if (e.target === e.currentTarget && !importing) onClose(); }}>
      <div className="modal-content glass-panel-glow" style={{ width: 'min(960px, 94vw)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, rgba(74,158,255,0.2), rgba(74,158,255,0.05))', color: 'var(--accent-primary)' }}>
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem' }}>Importar APUs masivos (formato PRESTO)</h3>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.82rem' }}>Carga tu Excel con columnas: Código, Resumen, Ud, CanPres, Pre/Pres, ImpPres</p>
            </div>
          </div>
          <button onClick={onClose} disabled={importing} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={22} /></button>
        </div>

        <div style={{ display: 'flex', gap: '20px', padding: '20px 24px', flex: 1, minHeight: 0, flexWrap: 'wrap' }}>
          {/* Izquierda: subir archivo */}
          <div style={{ width: 300, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              className="presto-dropzone"
              onClick={() => fileRef.current?.click()}
              style={{ border: '2px dashed rgba(59,130,246,0.4)', borderRadius: 12, padding: '28px 16px', textAlign: 'center', cursor: 'pointer' }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = [...e.dataTransfer.files][0]; if (f) parseFile(f); }}
            >
              <Upload size={26} style={{ color: 'var(--accent-primary)', margin: '0 auto 8px' }} />
              <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>Arrastra tu Excel aquí</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>o haz clic para seleccionar (.xlsx, .xls, .csv)</div>
              {parsing && <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--accent-primary)', display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center' }}><Loader2 size={14} className="spin" /> Leyendo...</div>}
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onFileChange} />

            <button onClick={downloadPrestoPlantilla} className="btn btn-secondary" style={{ justifyContent: 'center', display: 'flex', gap: 8, alignItems: 'center' }}>
              <Download size={16} /> Descargar plantilla ejemplo
            </button>

            {fileName && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Archivo: <b style={{ color: 'white' }}>{fileName}</b>
              </div>
            )}

            {error && (
              <div style={{ padding: '12px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontSize: '0.8rem', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} /> {error}
              </div>
            )}
          </div>

          {/* Derecha: preview */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {!preview ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '40px' }}>
                <div>
                  <Columns3 size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                  Carga un archivo para ver una vista previa antes de importar.
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={apuRows.length > 0 && selectedCount === apuRows.length} onChange={(e) => selectAll(e.target.checked)} />
                    Seleccionar todos ({apuRows.length})
                  </label>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {chapterCount > 0 && `(${chapterCount} capítulos/subtotales omitidos) `}
                    <b style={{ color: 'var(--accent-primary)' }}>{selectedCount}</b> APUs a importar
                  </span>
                </div>

                <div style={{ flex: 1, overflow: 'auto', borderRadius: 10, border: '1px solid var(--border-color)' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)', zIndex: 1 }}>
                        <th style={{ padding: '8px 10px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>✓</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Código</th>
                        <th style={{ padding: '8px 10px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Descripción</th>
                        <th style={{ padding: '8px 10px', textAlign: 'center', borderBottom: '1px solid var(--border-color)' }}>U/D</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Cant.</th>
                        <th style={{ padding: '8px 10px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>P. Unit.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((r, i) => (
                        <tr key={i} style={{ background: r.isChapter ? 'rgba(59,130,246,0.05)' : r.selected ? 'transparent' : 'rgba(255,255,255,0.02)' }}>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            {r.isChapter
                              ? <span style={{ fontSize: '0.68rem', color: 'var(--accent-primary)', background: 'rgba(59,130,246,0.15)', padding: '2px 8px', borderRadius: 8 }}>Cap.</span>
                              : <input type="checkbox" checked={r.selected} onChange={() => toggleRow(i)} />}
                          </td>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)', fontFamily: 'monospace', color: 'var(--accent-primary)' }}>{r.code}</td>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>{r.title}</td>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>{r.unit}</td>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)', textAlign: 'right' }}>{r.quantity}</td>
                          <td style={{ padding: '6px 10px', borderBottom: '1px solid rgba(255,255,255,0.05)', textAlign: 'right' }}>{r.price ? '$' + r.price.toLocaleString('es-CL') : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, alignItems: 'center', padding: '16px 24px', borderTop: '1px solid var(--border-color)' }}>
          {importing && (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
              <Loader2 size={16} className="spin" /> Importando {progress.done} de {progress.total}...
            </span>
          )}
          <button onClick={onClose} disabled={importing} className="btn btn-secondary">Cancelar</button>
          <button onClick={importRows} disabled={importing || !preview || selectedCount === 0} className="btn btn-primary" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {importing ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
            Importar {selectedCount > 0 ? `${selectedCount} APUs` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
