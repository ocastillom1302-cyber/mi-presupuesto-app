import { supabase, getSupabaseConfig } from './supabaseClient';
import { getLocalData, saveLocalData } from './localDb';
import { v4 as uuidv4 } from 'uuid';

export const getMasterResources = async () => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    return getLocalData('demo_master_resources', []);
  } else {
    const { data, error } = await supabase.from('master_resources').select('*, creator_email, creator_role').order('category', { ascending: true });
    if (error) throw error;
    return data;
  }
};

export const createMasterResource = async (resource) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    const data = getLocalData('demo_master_resources', []);
    const newResource = {
      ...resource,
      id: uuidv4(),
      user_id: 'demo-user',
      created_at: new Date().toISOString()
    };
    data.push(newResource);
    saveLocalData('demo_master_resources', data);
    return newResource;
  } else {
    const { data: user } = await supabase.auth.getUser();

    const newResource = {
      ...resource,
      user_id: user.user.id
    };
    const { data, error } = await supabase.from('master_resources').insert([newResource]).select();
    if (error) throw error;
    return data[0];
  }
};

export const bulkCreateMasterResources = async (resources) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    const data = getLocalData('demo_master_resources', []);
    const newResources = resources.map(r => ({
      ...r,
      id: uuidv4(),
      user_id: 'demo-user',
      created_at: new Date().toISOString()
    }));
    const updatedData = [...data, ...newResources];
    saveLocalData('demo_master_resources', updatedData);
    return newResources;
  } else {
    const { data: user } = await supabase.auth.getUser();

    const newResources = resources.map(r => ({
      ...r,
      user_id: user.user.id
    }));
    
    const { data, error } = await supabase
      .from('master_resources')
      .insert(newResources)
      .select();
      
    if (error) throw error;
    return data;
  }
};

export const updateMasterResource = async (id, resource) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    const data = getLocalData('demo_master_resources', []);
    const index = data.findIndex(r => r.id === id);
    if (index === -1) throw new Error("Recurso maestro no encontrado");
    data[index] = { ...data[index], ...resource };
    saveLocalData('demo_master_resources', data);
    return data[index];
  } else {
    const { data, error } = await supabase.from('master_resources').update(resource).eq('id', id).select();
    if (error) throw error;
    return data[0];
  }
};

export const deleteMasterResource = async (id) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    const data = getLocalData('demo_master_resources', []);
    const filtered = data.filter(r => r.id !== id);
    saveLocalData('demo_master_resources', filtered);
    return true;
  } else {
    const { error } = await supabase.from('master_resources').delete().eq('id', id);
    if (error) throw error;
    return true;
  }
};
