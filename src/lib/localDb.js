// src/lib/localDb.js
import { initialApus, initialResources, initialMasterResources } from './seedData';

// Verificar si estamos ejecutándonos dentro de Electron
const isElectron = typeof window !== 'undefined' && window.process && window.process.type === 'renderer';

let fs = null;
let path = null;
let os = null;
let dbPath = null;

if (isElectron) {
  try {
    // Cuando nodeIntegration está activo en Electron, window.require nos da acceso a módulos nativos
    fs = window.require('fs');
    path = window.require('path');
    os = window.require('os');
    
    // Crear la carpeta PresupuestosApp_Data en la carpeta del usuario
    const dbDir = path.join(os.homedir(), 'PresupuestosApp_Data');
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    
    dbPath = path.join(dbDir, 'database.json');
    if (!fs.existsSync(dbPath)) {
      fs.writeFileSync(dbPath, JSON.stringify({
        demo_apus: initialApus,
        demo_apu_resources: initialResources,
        demo_master_resources: initialMasterResources
      }, null, 2));
    } else {
      // Check if it's empty or missing seed data
      try {
        const fileData = fs.readFileSync(dbPath, 'utf8');
        const data = JSON.parse(fileData);
        let needsUpdate = false;
        if (!data.demo_apus || data.demo_apus.length === 0) {
          data.demo_apus = initialApus;
          data.demo_apu_resources = initialResources;
          needsUpdate = true;
        }
        if (!data.demo_master_resources) {
          data.demo_master_resources = initialMasterResources;
          needsUpdate = true;
        }
        if (needsUpdate) {
          fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
        }
      } catch (e) {
        console.error("Error validando seed data:", e);
      }
    }
  } catch(e) {
    console.error("Error al inicializar la base de datos local en Electron:", e);
  }
}

/**
 * Obtener datos locales. Si estamos en Electron, lee del archivo JSON real del sistema.
 * Si estamos en la web, hace un fallback a localStorage.
 */
export const getLocalData = (key, defaultValue = null) => {
  if (isElectron && fs && dbPath) {
    try {
      const fileData = fs.readFileSync(dbPath, 'utf8');
      const data = JSON.parse(fileData);
      return data[key] ? data[key] : defaultValue;
    } catch(e) {
      console.error(`Error leyendo clave ${key} de BD local:`, e);
      return defaultValue;
    }
  } else {
    // Seed data for Web mode (localStorage) on first run
    let local = localStorage.getItem(key);
    if (!local) {
      if (key === 'demo_apus') {
        localStorage.setItem('demo_apus', JSON.stringify(initialApus));
        local = JSON.stringify(initialApus);
      } else if (key === 'demo_apu_resources') {
        localStorage.setItem('demo_apu_resources', JSON.stringify(initialResources));
        local = JSON.stringify(initialResources);
      } else if (key === 'demo_master_resources') {
        localStorage.setItem('demo_master_resources', JSON.stringify(initialMasterResources));
        local = JSON.stringify(initialMasterResources);
      }
    }
    return local ? JSON.parse(local) : defaultValue;
  }
};

/**
 * Guardar datos locales. Escribe permanentemente en el archivo JSON del disco duro.
 */
export const saveLocalData = (key, value) => {
  if (isElectron && fs && dbPath) {
    try {
      const fileData = fs.readFileSync(dbPath, 'utf8');
      const data = JSON.parse(fileData);
      data[key] = value;
      fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
    } catch(e) {
      console.error(`Error escribiendo clave ${key} en BD local:`, e);
    }
  } else {
    localStorage.setItem(key, JSON.stringify(value));
  }
};

/**
 * Retorna la ruta física de la base de datos para mostrarla en la interfaz (solo Electron)
 */
export const getDatabasePath = () => {
  return dbPath || 'Almacenamiento Web (Caché)';
};

/**
 * Cargar y reemplazar la base de datos completa a partir de un objeto parseado (para Restaurar Respaldo)
 */
export const restoreDatabase = (fullDatabaseObject) => {
  if (isElectron && fs && dbPath) {
    fs.writeFileSync(dbPath, JSON.stringify(fullDatabaseObject, null, 2));
  } else {
    for (const key in fullDatabaseObject) {
      localStorage.setItem(key, JSON.stringify(fullDatabaseObject[key]));
    }
  }
};

/**
 * Leer el archivo JSON completo (para Exportar Respaldo)
 */
export const getFullDatabase = () => {
  if (isElectron && fs && dbPath) {
    try {
      return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    } catch(e) {
      return {};
    }
  } else {
    return {
      presu_demo_budgets: JSON.parse(localStorage.getItem('presu_demo_budgets') || '[]'),
      presu_demo_budget_rows: JSON.parse(localStorage.getItem('presu_demo_budget_rows') || '[]'),
      demo_apus: JSON.parse(localStorage.getItem('demo_apus') || '[]'),
      demo_apu_resources: JSON.parse(localStorage.getItem('demo_apu_resources') || '[]'),
      demo_master_resources: JSON.parse(localStorage.getItem('demo_master_resources') || '[]'),
    };
  }
};
