import React, { useState, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { createApu, createApuResource } from '../lib/apuService';
import { getMasterResources, bulkCreateMasterResources } from '../lib/masterResourceService';
import { Upload, X, CheckCircle2, AlertTriangle, Loader2, FileSpreadsheet, Columns3, Download, Layers, Rows3 } from 'lucide-react';

// ── Utilidades de parsing ──────────────────────────────────────────────
const normalize = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const RESOURCE_TYPES = ['Material', 'Mano de Obra', 'Leyes Sociales', 'Herramientas', 'Equipos', 'Subcontrato'];

const PRESTO_ALIASES = {
  code: ['codigo', 'code', 'cip', 'partida', 'cod', 'nº', 'n°', 'nro', 'numero', 'num'],
  title: ['resumen', 'descripcion', 'descripción', 'concepto', 'denominacion', 'denominación', 'nombre', 'titulo', 'título', 'apu', 'texto'],
  unit: ['ud', 'unidad', 'unit', 'und', 'u.d', 'uds'],
  qty: ['canpres', 'can', 'cantidad', 'cant', 'nud', 'num ud', 'cant. pres'],
  price: ['pres', 'precio', 'precio unitario', 'punitario', 'p.unit', 'precio unit.', 'valor', 'pu', 'pre/pres'],
  total: ['imppres', 'imp', 'presupuesto', 'total', 'importe', 'precio total', 'precio venta'],
  categoria: ['categoria', 'categoría', 'capitulo', 'capítulo', 'chapter', 'grupo'],
  tipo: ['tipo', 'recurso', 'tipo recurso', 'clasificacion', 'class', 'tipo_recurso'],
};

// Nombres que identifican la fila "maestra" de cada APU (el encabezado del grupo)
const RESOURCE_KEYWORDS = /(material|mano de obra|leyes sociales|herramientas|equipo|subcontrato|especialidad|globo|global|subtotal|total recurso)/i;

const guessUnit = (ud) => {
  if (!ud) return 'GL';
  const u = normalize(ud);
  if (u === 'm3' || u === 'm³') return 'M3';
  if (u === 'm2' || u === 'm²') return 'M2';
  if (u === 'ml') return 'ML';
  if (u === 'm' || u === 'mt') return 'M';
  if (u === 'kg') return 'KG';
  if (u === 'un' || u === 'und' || u === 'uds' || u === 'unid' || u === 'uni') return 'UN';
  if (u === 'gl' || u === 'gbl' || u === 'g') return 'GL';
  if (u === 'día' || u === 'dia' || u === 'dias' || u === 'd') return 'DIA';
  if (u === 'hr' || u === 'h') return 'HR';
  if (u === 'lt' || u === 'l') return 'LT';
  if (u === 'tn') return 'TON';
  if (u === '%') return '%';
  return String(ud).trim().toUpperCase() || 'GL';
};

const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/[$]/g, '').replace(/\s/g, '');
  if (!s) return null;
  // Formato chileno: "1.234.567,89" → miles con punto, decimal con coma
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
};

// La DB solo acepta: 'Material', 'Mano de Obra', 'Equipo', 'Subcontrato', 'Otro'
const DB_RESOURCE_TYPES = ['Material', 'Mano de Obra', 'Equipo', 'Subcontrato', 'Otro'];

const guessResourceType = (tipo, price, ud) => {
  const t = normalize(tipo || '');
  const u = normalize(ud || '');
  if (/(mano|mo|mano de obra|personal|gasto fijo personal|jornal|operario|maestro|ayudante)/.test(t)) return 'Mano de Obra';
  if (/(equipo|maquina|maquinaria|mequinaria|grua|camion|retro)/.test(t)) return 'Equipo';
  if (/(subcontrato|contrato|global|sub-contrato|especialidad)/.test(t)) return 'Subcontrato';
  if (/(material|insumo|producto|inc.|suministro)/.test(t)) return 'Material';
  if (u === '%' && /(leyes|social|legal|prevision|seguro|herramient)/.test(t)) return 'Otro'; // % MO → no permitido por DB
  // Cualquier otro (Leyes Sociales, Herramientas, etc.) → 'Otro' para cumplir CHECK
  return 'Otro';
};

// ── Componente ─────────────────────────────────────────────────────────
export default function PrestoImportModal({ onClose, onImported }) {
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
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

      // Detección de fila de encabezado: fila con el MÁXIMO de coincidencias
      const scoreRow = (row) => {
        const txt = row.map(c => normalize(c)).join(' | ');
        let s = 0;
        if (/(codigo|code|cip|partida|nº|n°|nro|numero|num)/.test(txt)) s += 3;
        if (/(resumen|descripcion|denominacion|concepto|apu|texto|nombre)/.test(txt)) s += 3;
        if (/(canpres|can\b|cantidad|cant|nud|num ud)/.test(txt)) s += 3;
        if (/(pres|precio|importe|valor|pu|pre\/pres|imppres|total)/.test(txt)) s += 3;
        if (/(ud|unidad|unit|recurso|tipo)/.test(txt)) s += 2;
        return s;
      };
      let headerIdx = -1, bestScore = 0;
      const scanLimit = Math.min(raw.length, 60);
      for (let i = 0; i < scanLimit; i++) {
        const sc = scoreRow(raw[i]);
        if (sc > bestScore) { bestScore = sc; headerIdx = i; }
      }
      if (headerIdx === -1 || bestScore < 5) {
        throw new Error('No encontré la fila de encabezados (Código, Resumen, Ud, CanPres, Pre/Pres...). Asegúrate de que el archivo tenga una fila con esos nombres.');
      }

      const hdrArr = raw[headerIdx].map(String);
      const H = hdrArr.map(normalize);
      const escapeReg = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const usedIdx = new Set();
      // Buscar columna por palabra completa (evita que 'canpres' matchee el alias 'pres')
      const find = (aliases) => {
        // 1) Coincidencia exacta
        for (let i = 0; i < H.length; i++) {
          if (usedIdx.has(i)) continue;
          if (aliases.some(a => H[i] === a)) { usedIdx.add(i); return i; }
        }
        // 2) Coincidencia con límites de palabra (pre/pres, canpres, etc.)
        for (let i = 0; i < H.length; i++) {
          if (usedIdx.has(i)) continue;
          if (aliases.some(a => new RegExp(`(^|[^a-z0-9])${escapeReg(a)}([^a-z0-9]|$)`, 'i').test(H[i]))) { usedIdx.add(i); return i; }
        }
        return -1;
      };
      // Orden importante: cantidad y precio primero para no robarse entre sí
      const m = {
        qty: find(PRESTO_ALIASES.qty),
        price: find(PRESTO_ALIASES.price),
        total: find(PRESTO_ALIASES.total),
        unit: find(PRESTO_ALIASES.unit),
        code: find(PRESTO_ALIASES.code),
        title: find(PRESTO_ALIASES.title),
        categoria: find(PRESTO_ALIASES.categoria),
        tipo: find(PRESTO_ALIASES.tipo),
      };
      setMapping(m);

      // Si no se encuentran por nombre → posición clásica PRESTO
      if (m.code === -1 && m.title === -1) {
        m.code = 0; m.title = 1; m.unit = 2; m.qty = 3; m.price = 4; m.total = 5;
      }
      // Si hay precio pero no cantidad → asumir cantidad = 1
      if (m.price !== -1 && m.qty === -1) m.qty = -2; // -2 = sin columna, usar 1

      // ── Parsear filas (formato PRESTO y formato plantilla) ────────────
      // PRESTO real: el código solo está en la fila maestra del APU (1.1) y
      // los recursos van debajo SIN código → fill-down del código anterior.
      // Plantilla: el código se repite en cada fila de recurso.
      const row = (r, idx) => (idx !== undefined && idx >= 0 && idx < r.length ? String(r[idx] ?? '').trim() : '');
      const groups = [];
      let currentGroup = null;

      for (let i = headerIdx + 1; i < raw.length; i++) {
        const r = raw[i];
        if (!r || !r.some(v => v !== '' && v !== null && v !== undefined)) continue;

        const code = row(r, m.code);
        const title = row(r, m.title);
        if (!code && !title) continue;

        const ud = row(r, m.unit);
        const qtyRaw = m.qty >= 0 ? r[m.qty] : '';
        const qty = toNumber(qtyRaw);
        const priceRaw = m.price >= 0 ? r[m.price] : (m.total >= 0 ? r[m.total] : '');
        const price = toNumber(priceRaw);
        const categoria = row(r, m.categoria);
        const tipo = row(r, m.tipo);

        const hasQtyVal = qty !== null && String(qtyRaw ?? '').trim() !== '';
        const hasPriceVal = price !== null && String(priceRaw ?? '').trim() !== '';
        const hasUd = !!ud;

        // Capítulo: código sin punto, sin Ud, sin precio y sin cantidad
        const isChapter = !!code && !code.includes('.') && !hasUd && !hasPriceVal && !hasQtyVal;
        // Fila de subtotales/totales
        const isTotal = /(subtotal|total|iva|descuento|suma)/i.test(title) && !hasPriceVal && !hasUd;
        // Fila de encabezado repetido
        const isHeaderRow = /(codigo|resumen|und|udd|canpres|pre\/pres|imppres|denominacion)/i.test(title) && !hasPriceVal && !hasUd;

        if (isChapter || isTotal || isHeaderRow) {
          if (isChapter) {
            groups.push({ chapter: true, code, title });
            currentGroup = null;
          }
          continue;
        }

        // ¿Fila maestra (nuevo APU) o recurso?
        const isMaster = !!code && (!currentGroup || code !== currentGroup.code);

        if (isMaster) {
          currentGroup = {
            code,
            title,
            category: tipo || categoria || 'Importados',
            unit: guessUnit(ud),
            masterPrice: price ?? null,
            resources: [],
          };
          groups.push(currentGroup);
        } else {
          // Recurso: código repetido (plantilla) o vacío (PRESTO) → pertenece al grupo actual
          if (!currentGroup) {
            currentGroup = {
              code: code || `AUTO-${i}`,
              title: title || '(sin título)',
              category: 'Importados',
              unit: guessUnit(ud),
              masterPrice: null,
              resources: [],
            };
            groups.push(currentGroup);
          }
          currentGroup.resources.push({
            type: guessResourceType(tipo || '', price, ud),
            description: title,
            unit: guessUnit(ud),
            quantity: qty ?? 1,
            unit_price: price ?? 0,
            isPercent: guessUnit(ud) === '%',
          });
        }
      }

      // ── Construir APUs ────────────────────────────────────────────────
      const apus = groups
        .filter(g => !g.chapter)
        .map((g) => {
          let resources = g.resources;
          // APU sin recursos → usar su precio global como único recurso
          if (resources.length === 0 && g.masterPrice) {
            resources = [{
              type: 'Material',
              description: g.title,
              unit: g.unit,
              quantity: 1,
              unit_price: g.masterPrice,
              isPercent: false,
            }];
          }
          return {
            code: g.code,
            title: g.title,
            category: g.category || 'Importados',
            unit: g.unit,
            resources,
          };
        })
        .filter(a => a.resources.length > 0);

      if (apus.length === 0) throw new Error('No se encontraron APUs con recursos en el archivo.');

      setFileName(file.name);
      setPreview(apus);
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
    const toImport = preview.filter(r => r.selected);
    if (toImport.length === 0) { alert('Selecciona al menos un APU para importar.'); return; }

    setImporting(true);
    setProgress({ done: 0, total: toImport.length });
    let ok = 0;
    let masterCount = 0;
    const errors = [];
    try {
      // Cargar insumos maestros existentes para evitar duplicados
      let existingMaster = [];
      try {
        existingMaster = await getMasterResources();
      } catch { /* si falla, continuar sin dedupe */ }
      const masterKey = (r) => normalize(r.resource_type + '|' + r.description + '|' + r.unit);
      const existingKeys = new Set((existingMaster || []).map(masterKey));
      const masterToCreate = [];

      for (let i = 0; i < toImport.length; i++) {
        const apu = toImport[i];
        try {
          const created = await createApu({
            code: apu.code,
            title: apu.title,
            unit: apu.unit,
            category: apu.category || 'Importados',
          });
          for (const res of apu.resources) {
            await createApuResource({
              resource_type: res.type,
              description: res.description,
              unit: res.unit,
              quantity: res.quantity,
              unit_price: res.unit_price,
              apu_id: created.id,
            });

            // ── Sincronizar insumo a la base maestra (sin duplicar) ──
            const isPercent = res.unit === '%' || res.isPercent;
            if (!isPercent) {
              const key = masterKey({
                resource_type: res.type,
                description: res.description,
                unit: res.unit,
              });
              if (!existingKeys.has(key)) {
                existingKeys.add(key);
                masterToCreate.push({
                  resource_type: res.type,
                  category: apu.category || 'Importados',
                  subcategory: '',
                  description: res.description,
                  unit: res.unit,
                  unit_price: res.unit_price || 0,
                });
              }
            }
          }
          ok++;
        } catch (err) {
          errors.push(`${apu.code}: ${err.message || 'error'}`);
        }
        setProgress({ done: i + 1, total: toImport.length });
      }

      // Insertar los insumos nuevos a la base maestra
      if (masterToCreate.length > 0) {
        try {
          await bulkCreateMasterResources(masterToCreate);
          masterCount = masterToCreate.length;
        } catch (err) {
          errors.push(`Insumos maestros: ${err.message || 'error'}`);
        }
      }
    } finally {
      setImporting(false);
    }
    if (errors.length > 0) {
      alert(`${ok} APUs importados con sus recursos. ${masterCount} insumos agregados a la base de insumos. Errores: ${errors.slice(0, 5).join(', ')}${errors.length > 5 ? '...' : ''}`);
    } else {
      alert(`¡${ok} APUs importados correctamente con sus recursos! ${masterCount > 0 ? `Además, ${masterCount} insumos se agregaron a la base de insumos.` : 'Los insumos ya estaban en la base.'}`);
    }
    if (onImported) onImported();
    onClose();
  };

  const downloadPlantilla = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ['Código', 'Resumen', 'Ud', 'CanPres', 'Pre/Pres', 'Tipo/Recurso', 'Categoría'],
      ['HOR-01', 'Hormigón H30', 'M3', '', '', '', 'Albañilería'],
      ['HOR-01', 'Cemento Portland 25kg', 'UN', '12', '5.500', 'Material', ''],
      ['HOR-01', 'Arena fina', 'M3', '0,5', '18.000', 'Material', ''],
      ['HOR-01', 'Maestro albañil', 'HR', '3', '7.500', 'Mano de Obra', ''],
      ['PIN-01', 'Pintura Látex Interior', 'M2', '', '', '', 'Terminaciones'],
      ['PIN-01', 'Pintura látex blanco', 'GL', '1', '35.000', 'Material', ''],
      ['PIN-01', 'Pintor', 'HR', '4', '6.000', 'Mano de Obra', ''],
      ['ALB-01', 'Albañilería reforzada', 'M2', '', '', '', 'Albañilería'],
      ['ALB-01', 'Ladrillo fiscal', 'UN', '25', '420', 'Material', ''],
      ['ALB-01', 'Mortero', 'M3', '0,1', '25.000', 'Material', ''],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 10 }, { wch: 32 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, 'APUs+Recursos');
    XLSX.writeFile(wb, 'Plantilla_APU_Completa.xlsx');
  };

  const totalResources = preview ? preview.reduce((s, a) => s + a.resources.length, 0) : 0;
  const selectedCount = preview ? preview.filter(r => r.selected).length : 0;

  return (
    <div className="modal-overlay" style={{ zIndex: 1000 }} onMouseDown={(e) => { if (e.target === e.currentTarget && !importing) onClose(); }}>
      <div className="modal-content modal-wide glass-panel-glow" style={{ height: 'min(92vh, 950px)', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden', borderRadius: '16px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, rgba(74,158,255,0.2), rgba(74,158,255,0.05))', color: 'var(--accent-primary)' }}>
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem' }}>Importar APUs con recursos (completo)</h3>
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.82rem' }}>Formato: Código | Resumen | Ud | CanPres | Pre/Pres | Tipo(Recurso) | Categoría</p>
            </div>
          </div>
          <button onClick={onClose} disabled={importing} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={22} /></button>
        </div>

        {/* Barra superior */}
        <div style={{ display: 'flex', gap: '12px', padding: '14px 24px 0 24px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div
            className="presto-dropzone"
            onClick={() => fileRef.current?.click()}
            style={{ display: 'flex', alignItems: 'center', gap: 12, border: '2px dashed rgba(59,130,246,0.4)', borderRadius: 12, padding: '12px 18px', cursor: 'pointer', flex: '1 1 320px', justifyContent: 'center', flexWrap: 'wrap', minHeight: 64 }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = [...e.dataTransfer.files][0]; if (f) parseFile(f); }}
          >
            <Download size={22} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>Arrastra tu Excel aquí o haz clic</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>.xlsx, .xls, .csv — usa el botón "Plantilla" para ver el formato con recursos</div>
            </div>
            {parsing && <div style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', display: 'flex', gap: 6, alignItems: 'center' }}><Loader2 size={14} className="spin" /> Leyendo...</div>}
          </div>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onFileChange} />
          <button onClick={downloadPlantilla} className="btn btn-secondary" style={{ display: 'flex', gap: 8, alignItems: 'center', height: 48 }}>
            <Download size={16} /> Descargar plantilla APU + Recursos
          </button>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 180 }}>
            {fileName && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Archivo: <b style={{ color: 'white' }}>{fileName}</b></span>
            )}
            {error && (
              <span style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', fontSize: '0.75rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <AlertTriangle size={14} style={{ flexShrink: 0 }} /> {error}
              </span>
            )}
          </div>
        </div>

        {/* Cuerpo: preview */}
        <div style={{ flex: 1, minHeight: 0, padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!preview ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '40px' }}>
              <div>
                <Rows3 size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                Carga un archivo para ver una vista previa de los APUs y sus recursos antes de importar.<br />
                <span style={{ opacity: 0.6 }}>Descarga la plantilla para ver el formato con recursos.</span>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={preview.length > 0 && selectedCount === preview.length} onChange={(e) => selectAll(e.target.checked)} />
                  Seleccionar todos ({preview.length} APUs)
                </label>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  <b style={{ color: 'var(--accent-primary)' }}>{selectedCount}</b> APUs · <b>{totalResources}</b> recursos
                </span>
              </div>

              <div style={{ flex: 1, overflow: 'auto', borderRadius: 10, border: '1px solid var(--border-color)' }}>
                <table style={{ width: '100%', minWidth: 1300, borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <colgroup>
                    <col style={{ width: 44 }} />
                    <col style={{ width: 170 }} />
                    <col style={{ width: 'auto' }} />
                    <col style={{ width: 150 }} />
                    <col style={{ width: 70 }} />
                    <col style={{ width: 110 }} />
                    <col style={{ width: 160 }} />
                  </colgroup>
                  <thead>
                    <tr style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)', zIndex: 1 }}>
                      <th style={{ padding: '10px 12px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>✓</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Código</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Descripción</th>
                      <th style={{ padding: '10px 12px', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Tipo</th>
                      <th style={{ padding: '10px 12px', textAlign: 'center', borderBottom: '1px solid var(--border-color)' }}>U/D</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Cant.</th>
                      <th style={{ padding: '10px 12px', textAlign: 'right', borderBottom: '1px solid var(--border-color)' }}>Precio</th>
                    </tr>
                  </thead>
                  {/* agrupar por APU */}
                  <tbody>
                    {preview.map((apu, ai) => {
                      const totalApu = apu.resources.reduce((s, r) => s + (r.quantity * r.unit_price), 0);
                      return (
                        <React.Fragment key={apu.code}>
                          {/* Fila maestra del APU */}
                          <tr style={{ background: 'rgba(59,130,246,0.06)' }}>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', width: 44 }}>
                              <input type="checkbox" checked={apu.selected} onChange={() => toggleRow(ai)} />
                            </td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', fontFamily: 'monospace', color: 'var(--accent-primary)' }}>{apu.code}</td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', fontWeight: 700 }}>{apu.title}</td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', textAlign: 'center' }}>{apu.unit}</td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', textAlign: 'right' }}> </td>
                            <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color)', textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)' }}>
                              {totalApu ? '$' + totalApu.toLocaleString('es-CL') : ''}
                            </td>
                          </tr>
                          {/* Recursos del APU */}
                          {apu.resources.map((res, rii) => (
                            <tr key={rii} style={{ background: rii % 2 ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}></td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}></td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', paddingLeft: 28, color: 'var(--text-secondary)' }} title={res.description}>{res.description}</td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                                <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', background: 'rgba(74,158,255,0.12)', padding: '2px 8px', borderRadius: 6, whiteSpace: 'nowrap' }}>{res.type}</span>
                              </td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', textAlign: 'center', color: 'var(--text-muted)' }}>{res.unit}</td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', textAlign: 'right', color: 'var(--text-muted)' }}>{res.quantity}</td>
                              <td style={{ padding: '6px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', textAlign: 'right', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{res.unit_price ? '$' + res.unit_price.toLocaleString('es-CL') : ''}</td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, alignItems: 'center', padding: '16px 24px', borderTop: '1px solid var(--border-color)' }}>
          {importing && (
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
              <Loader2 size={16} className="spin" /> Importando {progress.done} de {progress.total} APUs...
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
