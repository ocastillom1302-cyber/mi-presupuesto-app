// src/lib/seedData.js

export const initialApus = [
  {
    id: "seed-apu-1",
    user_id: "system",
    title: "Excavación manual de zanjas",
    code: "EXC-01",
    unit: "M3",
    category: "Movimiento de Tierras",
    created_at: new Date().toISOString(),
    total_price: 13300 // Calculated later
  },
  {
    id: "seed-apu-2",
    user_id: "system",
    title: "Hormigón H30 para fundaciones",
    code: "HOR-01",
    unit: "M3",
    category: "Hormigones",
    created_at: new Date().toISOString(),
    total_price: 95500
  },
  {
    id: "seed-apu-3",
    user_id: "system",
    title: "Pintura esmalte al agua 2 manos",
    code: "PIN-01",
    unit: "M2",
    category: "Terminaciones",
    created_at: new Date().toISOString(),
    total_price: 4500
  }
];

export const initialResources = [
  // Excavación manual
  {
    id: "seed-res-1-1",
    apu_id: "seed-apu-1",
    resource_type: "Mano de Obra",
    description: "Jornal",
    unit: "DIA",
    quantity: 0.25,
    unit_price: 35000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-1-2",
    apu_id: "seed-apu-1",
    resource_type: "Leyes Sociales",
    description: "Leyes Sociales",
    unit: "%",
    quantity: 0.40, // 40%
    unit_price: 8750, // 0.25 * 35000
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-1-3",
    apu_id: "seed-apu-1",
    resource_type: "Herramientas",
    description: "Herramientas (%MO)",
    unit: "%",
    quantity: 0.05, // 5%
    unit_price: 8750,
    created_at: new Date().toISOString()
  },

  // Hormigón H30
  {
    id: "seed-res-2-1",
    apu_id: "seed-apu-2",
    resource_type: "Material",
    description: "Hormigón premezclado H30",
    unit: "M3",
    quantity: 1.05, // con pérdida
    unit_price: 75000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-2-2",
    apu_id: "seed-apu-2",
    resource_type: "Mano de Obra",
    description: "Concretero",
    unit: "DIA",
    quantity: 0.1,
    unit_price: 45000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-2-3",
    apu_id: "seed-apu-2",
    resource_type: "Mano de Obra",
    description: "Jornal",
    unit: "DIA",
    quantity: 0.2,
    unit_price: 35000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-2-4",
    apu_id: "seed-apu-2",
    resource_type: "Equipo",
    description: "Vibrador de inmersión",
    unit: "DIA",
    quantity: 0.1,
    unit_price: 15000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-2-5",
    apu_id: "seed-apu-2",
    resource_type: "Leyes Sociales",
    description: "Leyes Sociales",
    unit: "%",
    quantity: 0.35,
    unit_price: 11500, // 4500 + 7000
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-2-6",
    apu_id: "seed-apu-2",
    resource_type: "Herramientas",
    description: "Herramientas (%MO)",
    unit: "%",
    quantity: 0.03,
    unit_price: 11500,
    created_at: new Date().toISOString()
  },

  // Pintura
  {
    id: "seed-res-3-1",
    apu_id: "seed-apu-3",
    resource_type: "Material",
    description: "Esmalte al agua",
    unit: "GL",
    quantity: 0.05,
    unit_price: 25000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-3-2",
    apu_id: "seed-apu-3",
    resource_type: "Material",
    description: "Rodillo, brocha, lija",
    unit: "GL",
    quantity: 1,
    unit_price: 500,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-3-3",
    apu_id: "seed-apu-3",
    resource_type: "Mano de Obra",
    description: "Pintor",
    unit: "DIA",
    quantity: 0.04,
    unit_price: 45000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-3-4",
    apu_id: "seed-apu-3",
    resource_type: "Leyes Sociales",
    description: "Leyes Sociales",
    unit: "%",
    quantity: 0.35,
    unit_price: 1800, // 0.04 * 45000
    created_at: new Date().toISOString()
  },
  {
    id: "seed-res-3-5",
    apu_id: "seed-apu-3",
    resource_type: "Herramientas",
    description: "Herramientas (%MO)",
    unit: "%",
    quantity: 0.03,
    unit_price: 1800,
    created_at: new Date().toISOString()
  }
];

export const initialMasterResources = [
  {
    id: "seed-master-1",
    user_id: "system",
    resource_type: "Material",
    category: "Maderas",
    subcategory: "Madera en bruto",
    description: "Pino Bruto 2x2",
    unit: "ML",
    unit_price: 1500,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-master-2",
    user_id: "system",
    resource_type: "Mano de Obra",
    category: "Mano de Obra Directa",
    subcategory: "Jornales",
    description: "Jornalero",
    unit: "DIA",
    unit_price: 35000,
    created_at: new Date().toISOString()
  },
  {
    id: "seed-master-3",
    user_id: "system",
    resource_type: "Equipo",
    category: "Maquinaria Menor",
    subcategory: "Concreteras",
    description: "Betonera 150L",
    unit: "DIA",
    unit_price: 15000,
    created_at: new Date().toISOString()
  }
];
