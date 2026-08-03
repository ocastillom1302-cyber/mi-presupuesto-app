import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, getSupabaseConfig } from '../lib/supabaseClient';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isDemo, setIsDemo] = useState(false);
  const [usersList, setUsersList] = useState([]); // Para demo y admin

  const localAdminUser = {
    id: 'local-desktop-user',
    email: 'local@presupuestos.app',
    full_name: 'Usuario Local',
    avatar_url: '',
    role: 'admin',
    companies: { name: 'Modo Local' },
    created_at: new Date().toISOString()
  };

  useEffect(() => {
    const { isDemoMode } = getSupabaseConfig();
    setIsDemo(isDemoMode);

    if (isDemoMode) {
      // Auto-login for offline local mode
      setUser(localAdminUser);
      setProfile(localAdminUser);
      setLoading(false);
      return;
    }

    // Modo Conectado a Supabase Real
    const initSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setUser(session.user);
          await loadRealProfile(session.user.id, session.user.email);
        }
      } catch (err) {
        console.error("Error obteniendo sesión Supabase:", err);
      } finally {
        setLoading(false);
      }
    };

    initSession();

    // Escuchar cambios de autenticación en Supabase (OAuth Redirects, Sign in, Sign out)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        setUser(session.user);
        await loadRealProfile(session.user.id, session.user.email);
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  // Cargar perfil real desde la tabla 'profiles'
  const loadRealProfile = async (userId, email) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*, companies(name)')
        .eq('id', userId)
        .single();

      if (error && error.code === 'PGRST116') {
        // Si no se ha ejecutado el trigger o no existe perfil, crearlo por defecto
        const newProf = {
          id: userId,
          email: email,
          full_name: email.split('@')[0],
          role: 'user'
        };
        await supabase.from('profiles').insert([newProf]);
        setProfile(newProf);
      } else if (data) {
        setProfile(data);
      }
    } catch (e) {
      console.error("Error al cargar perfil:", e);
    }
  };

  // Registrar con Correo y Contraseña
  const signUpWithEmail = async (email, password, fullName) => {
    if (isDemo) {
      return { success: true };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName
        }
      }
    });

    if (error) throw error;
    return { success: true, data };
  };

  // Iniciar Sesión con Correo y Contraseña
  const signInWithEmail = async (email, password) => {
    if (isDemo) {
      return { success: true };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;
    return { success: true, data };
  };

  // Iniciar Sesión con Google (Gmail OAuth)
  const signInWithGoogle = async () => {
    if (isDemo) {
      return { success: true };
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin
      }
    });

    if (error) throw error;
    return data;
  };

  // Cerrar Sesión
  const signOut = async () => {
    if (isDemo) {
      return;
    }

    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  // Obtener todos los usuarios (para el Admin Panel)
  const fetchAllUsers = async () => {
    if (isDemo) {
      return [localAdminUser];
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error al obtener lista de usuarios:", error);
      return [];
    }
    // Filtrar superadmins de la lista si el usuario actual NO es superadmin
    if (profile?.role !== 'superadmin') {
      return (data || []).filter(u => u.role !== 'superadmin');
    }
    
    return data || [];
  };

  // Cambiar rol de un usuario (Solo Administradores)
  const updateUserRole = async (targetUserId, newRole) => {
    if (isDemo) {
      return { success: true };
    }

    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('id', targetUserId);

    if (error) throw error;

    if (user && user.id === targetUserId) {
      setProfile(prev => ({ ...prev, role: newRole }));
    }

    return { success: true };
  };

  // Invitar usuario a la empresa (Company Admin o Super Admin)
  const inviteUser = async (inviteEmail, targetCompanyId = null) => {
    if (isDemo) return { success: true };
    
    // Si es superadmin puede pasar targetCompanyId, sino usa el de su perfil
    const finalCompanyId = targetCompanyId || profile?.company_id;
    
    if (!finalCompanyId) {
       throw new Error('Debes seleccionar o pertenecer a una empresa para invitar a alguien.');
    }

    const { error } = await supabase
      .from('company_invites')
      .insert([{ email: inviteEmail, company_id: finalCompanyId }]);
      
    if (error) {
      if (error.code === '23505') throw new Error('El usuario ya fue invitado.');
      throw error;
    }
    
    return { success: true };
  };


  // Empresas (Solo Super Admin)
  const fetchCompanies = async () => {
    if (isDemo) return [];
    const { data, error } = await supabase.from('companies').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  };

  const createCompany = async (name) => {
    if (isDemo) return { success: true };
    const { data, error } = await supabase.from('companies').insert([{ name }]).select();
    if (error) throw error;
    return { success: true, data };
  };

  const updateUserCompany = async (targetUserId, newCompanyId) => {
    if (isDemo) return { success: true };
    const { error } = await supabase.from('profiles').update({ company_id: newCompanyId, updated_at: new Date().toISOString() }).eq('id', targetUserId);
    if (error) throw error;
    
    // Update local context if modifying oneself
    if (user && user.id === targetUserId) {
      setProfile(prev => ({ ...prev, company_id: newCompanyId }));
    }
    return { success: true };
  };

  // Invitaciones (Admins de Empresa y Super Admins)
  const fetchInvites = async () => {
    if (isDemo) return [];
    const { data, error } = await supabase.from('company_invites').select('*, companies(name)').order('created_at', { ascending: false });
    if (error) {
      console.error("Error obteniendo invitaciones:", error);
      return [];
    }
    return data || [];
  };

  const deleteInvite = async (email) => {
    if (isDemo) return { success: true };
    const { error } = await supabase.from('company_invites').delete().eq('email', email);
    if (error) throw error;
    return { success: true };
  };

  const switchDemoRole = (roleToSet) => {
    // Disabled for offline mode
  };

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      loading,
      isDemo,
      signUpWithEmail,
      signInWithEmail,
      signInWithGoogle,
      signOut,
      fetchAllUsers,
      updateUserRole,
      inviteUser,
      switchDemoRole,
      fetchCompanies,
      createCompany,
      updateUserCompany,
      fetchInvites,
      deleteInvite,
      isSuperAdmin: profile?.role === 'superadmin' || profile?.role === 'admin',
      isCompanyAdmin: profile?.role === 'company_admin',
      isAdmin: profile?.role === 'superadmin' || profile?.role === 'admin' || profile?.role === 'company_admin', // Mantiene retrocompatibilidad parcial
      companyId: profile?.company_id
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
