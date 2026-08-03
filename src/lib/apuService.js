import { supabase, getSupabaseConfig } from './supabaseClient';
import { getLocalData, saveLocalData } from './localDb';

const defaultApus = [];

const getLocalApus = () => {
  const local = getLocalData('demo_apus', null);
  if (!local) {
    saveLocalData('demo_apus', defaultApus);
    return defaultApus;
  }
  return local;
};
const saveLocalApus = (apus) => saveLocalData('demo_apus', apus);

const getLocalApuResources = () => getLocalData('demo_apu_resources', []);
const saveLocalApuResources = (resources) => saveLocalData('demo_apu_resources', resources);

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// APU CRUD (Master Catalog)
// ==========================================

export const getApus = async () => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    return getLocalApus();
  }

  const { data, error } = await supabase
    .from('apus')
    .select('*, creator_email, creator_role')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
};

export const createApu = async (apu) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const apus = getLocalApus();
    const newApu = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      user_id: 'demo-user',
      code: apu.code || '',
      title: apu.title,
      category: apu.category || 'General',
      unit: apu.unit,
      total_price: 0,
      created_at: new Date().toISOString()
    };
    saveLocalApus([...apus, newApu]);
    return newApu;
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("No autenticado");

  const { data, error } = await supabase
    .from('apus')
    .insert([{ ...apu, user_id: userData.user.id }])
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const deleteApu = async (id) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const apus = getLocalApus();
    saveLocalApus(apus.filter(a => a.id !== id));
    // Also delete its resources
    const resources = getLocalApuResources();
    saveLocalApuResources(resources.filter(r => r.apu_id !== id));
    return;
  }

  const { error } = await supabase.from('apus').delete().eq('id', id);
  if (error) throw error;
};

export const updateApu = async (id, updates) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const apus = getLocalApus();
    const index = apus.findIndex(a => a.id === id);
    if (index !== -1) {
      apus[index] = { ...apus[index], ...updates };
      saveLocalApus(apus);
      return apus[index];
    }
    throw new Error("APU not found");
  }

  const { data, error } = await supabase
    .from('apus')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const copyApu = async (originalApuId) => {
  const apus = await getApus();
  const originalApu = apus.find(a => a.id === originalApuId);
  if (!originalApu) throw new Error("APU original no encontrado");
  
  const resources = await getApuResources(originalApuId);
  
  const newApuData = {
    title: `${originalApu.title} (Copia)`,
    code: `${originalApu.code}-C`,
    unit: originalApu.unit,
    category: originalApu.category
  };
  
  // createApu will handle injecting the current user_id
  const clonedApu = await createApu(newApuData);
  
  // Clone resources
  for (const res of resources) {
    await createApuResource({
      resource_type: res.resource_type,
      description: res.description,
      unit: res.unit,
      quantity: res.quantity,
      unit_price: res.unit_price,
      apu_id: clonedApu.id
    });
  }
  
  return clonedApu;
};

// ==========================================
// APU RESOURCES CRUD
// ==========================================

export const getApuResources = async (apuId) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    return getLocalApuResources().filter(r => r.apu_id === apuId);
  }

  const { data, error } = await supabase
    .from('apu_resources')
    .select('*')
    .eq('apu_id', apuId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
};

const recalculateApuTotalLocal = (apuId) => {
  const resources = getLocalApuResources().filter(r => r.apu_id === apuId);
  
  const manoDeObraTotal = resources
    .filter(r => r.resource_type === 'Mano de Obra')
    .reduce((acc, curr) => acc + (curr.quantity * curr.unit_price), 0);

  let total = 0;
  const allResources = getLocalApuResources();
  let updatedResources = false;

  for (const res of resources) {
    if (res.resource_type === 'Leyes Sociales') {
      if (res.unit_price !== manoDeObraTotal) {
        res.unit_price = manoDeObraTotal;
        const idx = allResources.findIndex(r => r.id === res.id);
        if (idx !== -1) allResources[idx].unit_price = manoDeObraTotal;
        updatedResources = true;
      }
    }
    total += (res.quantity * res.unit_price);
  }

  if (updatedResources) {
    saveLocalApuResources(allResources);
  }

  const apus = getLocalApus();
  const index = apus.findIndex(a => a.id === apuId);
  if (index !== -1) {
    apus[index].total_price = total;
    saveLocalApus(apus);
  }
};

const recalculateApuTotalSupabase = async (apuId) => {
  const { data, error } = await supabase
    .from('apu_resources')
    .select('id, quantity, unit_price, resource_type')
    .eq('apu_id', apuId);
    
  if (error) throw error;
  
  const manoDeObraTotal = data
    .filter(r => r.resource_type === 'Mano de Obra')
    .reduce((acc, curr) => acc + (curr.quantity * curr.unit_price), 0);

  let total = 0;
  for (const res of data) {
    if (res.resource_type === 'Leyes Sociales') {
      if (res.unit_price !== manoDeObraTotal) {
        await supabase
          .from('apu_resources')
          .update({ unit_price: manoDeObraTotal })
          .eq('id', res.id);
        res.unit_price = manoDeObraTotal;
      }
    }
    total += (res.quantity * res.unit_price);
  }
  
  const { error: updateError } = await supabase
    .from('apus')
    .update({ total_price: total })
    .eq('id', apuId);
    
  if (updateError) throw updateError;
};

export const createApuResource = async (resource) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const resources = getLocalApuResources();
    const newResource = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      ...resource,
      total_price: resource.quantity * resource.unit_price,
      created_at: new Date().toISOString()
    };
    saveLocalApuResources([...resources, newResource]);
    recalculateApuTotalLocal(resource.apu_id);
    return newResource;
  }

  const insertPayload = { ...resource };
  delete insertPayload.total_price;

  const { data, error } = await supabase
    .from('apu_resources')
    .insert([insertPayload])
    .select()
    .single();

  if (error) throw error;
  await recalculateApuTotalSupabase(resource.apu_id);
  return data;
};

export const deleteApuResource = async (id, apuId) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const resources = getLocalApuResources();
    saveLocalApuResources(resources.filter(r => r.id !== id));
    recalculateApuTotalLocal(apuId);
    return;
  }

  const { error } = await supabase.from('apu_resources').delete().eq('id', id);
  if (error) throw error;
  await recalculateApuTotalSupabase(apuId);
};

export const updateApuResource = async (id, apuId, updates) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const resources = getLocalApuResources();
    const index = resources.findIndex(r => r.id === id);
    if (index !== -1) {
      resources[index] = { ...resources[index], ...updates };
      saveLocalApuResources(resources);
      recalculateApuTotalLocal(apuId);
    }
    return;
  }

  const { error } = await supabase
    .from('apu_resources')
    .update(updates)
    .eq('id', id);

  if (error) throw error;
  await recalculateApuTotalSupabase(apuId);
};
