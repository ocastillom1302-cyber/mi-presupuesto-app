-- ==============================================================================
-- MIGRACIÓN A MULTI-TENANCY (EMPRESAS)
-- ==============================================================================

-- 1. Actualizar las opciones del rol en Profiles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('user', 'company_admin', 'superadmin'));

-- Actualizar todos los 'admin' existentes a 'superadmin'
UPDATE public.profiles SET role = 'superadmin' WHERE role = 'admin';

-- 2. Crear la tabla de Empresas (companies)
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Añadir company_id a los perfiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL;

-- 4. Crear una empresa inicial y asignar a todos los usuarios actuales
DO $$
DECLARE
  default_company_id UUID;
BEGIN
  -- Verificar si ya existe una empresa para evitar duplicados al correr script varias veces
  IF NOT EXISTS (SELECT 1 FROM public.companies LIMIT 1) THEN
    INSERT INTO public.companies (name) VALUES ('Mi Empresa Inicial') RETURNING id INTO default_company_id;
    UPDATE public.profiles SET company_id = default_company_id WHERE company_id IS NULL;
  END IF;
END $$;

-- 5. Crear políticas para Companies
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ver empresas" ON public.companies;
CREATE POLICY "Ver empresas" ON public.companies FOR SELECT TO authenticated
  USING (
    id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin'
  );

DROP POLICY IF EXISTS "Actualizar empresas" ON public.companies;
CREATE POLICY "Actualizar empresas" ON public.companies FOR UPDATE TO authenticated
  USING (
    (id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin') OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin'
  );

DROP POLICY IF EXISTS "Crear empresas" ON public.companies;
CREATE POLICY "Crear empresas" ON public.companies FOR INSERT TO authenticated
  WITH CHECK ( (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' );

-- 6. Actualizar políticas de Profiles
DROP POLICY IF EXISTS "Permitir lectura a usuarios autenticados" ON public.profiles;
CREATE POLICY "Ver perfiles de la misma empresa" ON public.profiles FOR SELECT TO authenticated
  USING (
    company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    id = auth.uid()
  );

DROP POLICY IF EXISTS "Admins pueden actualizar cualquier perfil" ON public.profiles;
CREATE POLICY "Superadmins pueden actualizar cualquier perfil" ON public.profiles FOR UPDATE TO authenticated
  USING ( (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' );

CREATE POLICY "Company admins pueden actualizar perfiles de su empresa" ON public.profiles FOR UPDATE TO authenticated
  USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND
    company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

-- 7. Actualizar función handle_new_user() para aceptar company_id y rol opcional de la metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role, company_id)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', NULL),
    COALESCE(new.raw_user_meta_data->>'role', 'user'),
    (new.raw_user_meta_data->>'company_id')::uuid
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 8. Actualizar RLS de Budgets
DROP POLICY IF EXISTS "Ver presupuestos" ON public.budgets;
CREATE POLICY "Ver presupuestos" ON public.budgets FOR SELECT TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "Actualizar presupuestos" ON public.budgets;
CREATE POLICY "Actualizar presupuestos" ON public.budgets FOR UPDATE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

DROP POLICY IF EXISTS "Borrar presupuestos" ON public.budgets;
CREATE POLICY "Borrar presupuestos" ON public.budgets FOR DELETE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

-- 9. Actualizar RLS de APUs
DROP POLICY IF EXISTS "Ver APUs" ON public.apus;
CREATE POLICY "Ver APUs" ON public.apus FOR SELECT TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "Actualizar APUs" ON public.apus;
CREATE POLICY "Actualizar APUs" ON public.apus FOR UPDATE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

DROP POLICY IF EXISTS "Borrar APUs" ON public.apus;
CREATE POLICY "Borrar APUs" ON public.apus FOR DELETE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

-- 10. Actualizar RLS de APU Resources
-- Las políticas actuales usan subconsultas hacia apus. Simplificamos usando la misma lógica.
DROP POLICY IF EXISTS "Ver recursos APU" ON public.apu_resources;
CREATE POLICY "Ver recursos APU" ON public.apu_resources FOR SELECT TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.apus a 
      WHERE a.id = apu_id AND (
        a.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        (SELECT company_id FROM public.profiles WHERE id = a.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Actualizar recursos APU" ON public.apu_resources;
CREATE POLICY "Actualizar recursos APU" ON public.apu_resources FOR UPDATE TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.apus a 
      WHERE a.id = apu_id AND (
        a.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = a.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      )
    )
  );

DROP POLICY IF EXISTS "Borrar recursos APU" ON public.apu_resources;
CREATE POLICY "Borrar recursos APU" ON public.apu_resources FOR DELETE TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.apus a 
      WHERE a.id = apu_id AND (
        a.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = a.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      )
    )
  );

-- 11. Actualizar RLS de Budget Rows
DROP POLICY IF EXISTS "Ver filas presupuesto" ON public.budget_rows;
CREATE POLICY "Ver filas presupuesto" ON public.budget_rows FOR SELECT TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.budgets b 
      WHERE b.id = budget_id AND (
        b.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        (SELECT company_id FROM public.profiles WHERE id = b.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Actualizar filas presupuesto" ON public.budget_rows;
CREATE POLICY "Actualizar filas presupuesto" ON public.budget_rows FOR UPDATE TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.budgets b 
      WHERE b.id = budget_id AND (
        b.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = b.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      )
    )
  );

DROP POLICY IF EXISTS "Borrar filas presupuesto" ON public.budget_rows;
CREATE POLICY "Borrar filas presupuesto" ON public.budget_rows FOR DELETE TO authenticated 
  USING ( 
    EXISTS (
      SELECT 1 FROM public.budgets b 
      WHERE b.id = budget_id AND (
        b.user_id = auth.uid() OR 
        (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
        ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = b.user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      )
    )
  );

-- 12. MASTER RESOURCES
DROP POLICY IF EXISTS "Permitir lectura general a master_resources" ON public.master_resources;
CREATE POLICY "Permitir lectura general a master_resources" ON public.master_resources FOR SELECT TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR
    (SELECT role FROM public.profiles WHERE id = user_id) = 'superadmin' 
  );

DROP POLICY IF EXISTS "Permitir actualizar master_resources a su creador y admins" ON public.master_resources;
CREATE POLICY "Permitir actualizar master_resources a su creador y admins" ON public.master_resources FOR UPDATE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

DROP POLICY IF EXISTS "Permitir borrar master_resources a su creador y admins" ON public.master_resources;
CREATE POLICY "Permitir borrar master_resources a su creador y admins" ON public.master_resources FOR DELETE TO authenticated 
  USING ( 
    user_id = auth.uid() OR 
    (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'superadmin' OR
    ((SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin' AND (SELECT company_id FROM public.profiles WHERE id = user_id) = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );
