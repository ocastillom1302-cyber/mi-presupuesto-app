-- ==============================================================================
-- SCRIPT DE INICIALIZACIÓN DE SUPABASE PARA LA APP DE PRESUPUESTOS (FASE 3)
-- ==============================================================================
-- Copia y ejecuta todo este script en el SQL Editor de tu panel de Supabase.

-- 0. LIMPIEZA PREVIA (Opcional, elimina todo lo existente para empezar de cero)
DROP TABLE IF EXISTS public.budget_rows CASCADE;
DROP TABLE IF EXISTS public.apu_resources CASCADE;
DROP TABLE IF EXISTS public.apus CASCADE;
DROP TABLE IF EXISTS public.budgets CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

-- 1. Crear tabla de perfiles conectada a auth.users
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Habilitar Seguridad de Nivel de Fila (RLS) en profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Políticas de perfiles
CREATE POLICY "Permitir lectura a usuarios autenticados" 
  ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Usuarios pueden actualizar su propio perfil" 
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Admins pueden actualizar cualquier perfil" 
  ON public.profiles FOR UPDATE TO authenticated USING ( (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

-- 3. Función de Trigger para crear perfil automáticamente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', NULL),
    'user'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url);
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Vincular trigger a auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 3.5 Sincronizar usuarios existentes (Por si se borró la tabla profiles pero ya había cuentas en auth.users)
INSERT INTO public.profiles (id, email, full_name, role)
SELECT 
  id, 
  email, 
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1)), 
  'user'
FROM auth.users
ON CONFLICT (id) DO NOTHING;


-- ==============================================================================
-- FASE 2: TABLA DE PRESUPUESTOS (BUDGETS)
-- ==============================================================================

-- 4. Crear tabla de presupuestos
CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  budget_number TEXT NOT NULL,
  title TEXT NOT NULL,
  client TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  general_expenses_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  utility_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  tax_percentage NUMERIC(5, 2) NOT NULL DEFAULT 19.00,
  status TEXT NOT NULL DEFAULT 'Borrador' CHECK (status IN ('Borrador', 'En Revisión', 'Aprobado', 'Rechazado')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Habilitar RLS en budgets
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

-- Políticas de presupuestos
CREATE POLICY "Ver presupuestos" ON public.budgets FOR SELECT TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

CREATE POLICY "Crear presupuestos" ON public.budgets FOR INSERT TO authenticated 
  WITH CHECK ( auth.uid() = user_id );

CREATE POLICY "Actualizar presupuestos" ON public.budgets FOR UPDATE TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

CREATE POLICY "Borrar presupuestos" ON public.budgets FOR DELETE TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );


-- ==============================================================================
-- FASE 3: CATÁLOGO DE APUs Y FILAS DE PRESUPUESTOS (BUDGET BUILDER)
-- ==============================================================================

-- 6. Crear tabla maestra de APUs (Análisis de Precios Unitarios)
CREATE TABLE IF NOT EXISTS public.apus (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  code TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  unit TEXT NOT NULL,
  total_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.apus ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ver APUs" ON public.apus FOR SELECT TO authenticated 
  USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );
CREATE POLICY "Crear APUs" ON public.apus FOR INSERT TO authenticated WITH CHECK ( auth.uid() = user_id );
CREATE POLICY "Actualizar APUs" ON public.apus FOR UPDATE TO authenticated USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );
CREATE POLICY "Borrar APUs" ON public.apus FOR DELETE TO authenticated USING ( auth.uid() = user_id OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin' );

-- 7. Crear tabla de recursos para cada APU (Material, Mano de Obra, etc.)
CREATE TABLE IF NOT EXISTS public.apu_resources (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  apu_id UUID REFERENCES public.apus(id) ON DELETE CASCADE NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('Material', 'Mano de Obra', 'Equipo', 'Subcontrato', 'Leyes Sociales', 'Otro')),
  description TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(15, 4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_price NUMERIC(15, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.apu_resources ENABLE ROW LEVEL SECURITY;

-- Los recursos heredan los permisos del APU padre (usando un JOIN implicito en RLS no es directo sin función, pero para simplificar, filtramos por el owner del apu)
CREATE POLICY "Ver recursos APU" ON public.apu_resources FOR SELECT TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Crear recursos APU" ON public.apu_resources FOR INSERT TO authenticated 
  WITH CHECK ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND user_id = auth.uid()) );
CREATE POLICY "Actualizar recursos APU" ON public.apu_resources FOR UPDATE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Borrar recursos APU" ON public.apu_resources FOR DELETE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.apus WHERE id = apu_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );

-- 8. Crear tabla de filas para construir el presupuesto (Títulos y Partidas)
CREATE TABLE IF NOT EXISTS public.budget_rows (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  budget_id UUID REFERENCES public.budgets(id) ON DELETE CASCADE NOT NULL,
  apu_id UUID REFERENCES public.apus(id) ON DELETE SET NULL, -- Si se borra el APU original, se conserva la fila en el presupuesto
  row_type TEXT NOT NULL CHECK (row_type IN ('title', 'item')),
  order_index INTEGER NOT NULL DEFAULT 0,
  code TEXT, -- Ej: '1.', '1.1', '1.1.1'
  level INTEGER NOT NULL DEFAULT 0,
  description TEXT NOT NULL,
  unit TEXT,
  quantity NUMERIC(15, 4) DEFAULT 0,
  unit_price NUMERIC(15, 2) DEFAULT 0,
  total_price NUMERIC(15, 2) DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.budget_rows ENABLE ROW LEVEL SECURITY;

-- Heredan permisos del presupuesto padre
CREATE POLICY "Ver filas presupuesto" ON public.budget_rows FOR SELECT TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Crear filas presupuesto" ON public.budget_rows FOR INSERT TO authenticated 
  WITH CHECK ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND user_id = auth.uid()) );
CREATE POLICY "Actualizar filas presupuesto" ON public.budget_rows FOR UPDATE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );
CREATE POLICY "Borrar filas presupuesto" ON public.budget_rows FOR DELETE TO authenticated 
  USING ( EXISTS (SELECT 1 FROM public.budgets WHERE id = budget_id AND (user_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'admin')) );

-- ==============================================================================
-- ACTUALIZACIONES POSTERIORES
-- ==============================================================================
-- Ejecuta esto si ya tenías la tabla budgets creada para añadir la columna
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS general_expenses_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00;

-- Fin del script SQL
