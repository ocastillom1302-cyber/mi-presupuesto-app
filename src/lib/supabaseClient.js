import { createClient } from '@supabase/supabase-js';

// Configuración inicial de variables o almacenamiento local
const DEFAULT_URL = 'https://demo-presupuestos.supabase.co';
const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRlbW8iLCJyb2xlIjoiYW5vbiIsImlhdCI6MTY3MDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwfQ.demo';

export const getSupabaseConfig = () => {
  const customUrl = localStorage.getItem('presu_supabase_url');
  const customKey = localStorage.getItem('presu_supabase_key');

  const supabaseUrl = customUrl || import.meta.env.VITE_SUPABASE_URL || DEFAULT_URL;
  const supabaseAnonKey = customKey || import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

  const isDemoMode = supabaseUrl === DEFAULT_URL || !supabaseUrl || !supabaseAnonKey;

  return { supabaseUrl, supabaseAnonKey, isDemoMode };
};

export const saveSupabaseConfig = (url, key) => {
  if (url) localStorage.setItem('presu_supabase_url', url.trim());
  if (key) localStorage.setItem('presu_supabase_key', key.trim());
  window.location.reload();
};

export const clearSupabaseConfig = () => {
  localStorage.removeItem('presu_supabase_url');
  localStorage.removeItem('presu_supabase_key');
  window.location.reload();
};

const config = getSupabaseConfig();

export const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
