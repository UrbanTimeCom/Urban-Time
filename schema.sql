-- =======================================================================
-- UrbanTime - Esquema Completo de Base de Datos (PostgreSQL en Supabase)
-- Seguro de ejecutar múltiples veces (Idempotente: no borra datos existentes)
-- =======================================================================

-- 1. PERFILES DE USUARIOS (Vinculada a auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  email TEXT UNIQUE NOT NULL,
  phone TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  role TEXT DEFAULT 'cliente' CHECK (role IN ('cliente', 'negocio')),
  avatar_url TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Los usuarios pueden ver su propio perfil" ON public.profiles;
CREATE POLICY "Los usuarios pueden ver su propio perfil"
  ON public.profiles FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Los usuarios pueden crear su propio perfil" ON public.profiles;
CREATE POLICY "Los usuarios pueden crear su propio perfil"
  ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Los usuarios pueden actualizar su propio perfil" ON public.profiles;
CREATE POLICY "Los usuarios pueden actualizar su propio perfil"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);


-- 2. NEGOCIOS / BARBERÍAS / SALONES
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'barberia' CHECK (category IN ('barberia', 'salon', 'spa', 'consultorio')),
  address TEXT NOT NULL,
  phone TEXT DEFAULT '',
  city TEXT DEFAULT 'Bogotá',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  located BOOLEAN DEFAULT false,
  rating NUMERIC(3, 1) DEFAULT 0,
  reviews_count INTEGER DEFAULT 0,
  work_hours JSONB DEFAULT '{"open":"09:00","close":"19:00","interval":60}'::jsonb,
  time_slots TEXT[] DEFAULT ARRAY['09:00 AM','10:00 AM','11:00 AM','02:00 PM','03:00 PM','04:30 PM','06:00 PM'],
  photos TEXT[] DEFAULT '{}',
  logo_url TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS code TEXT;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS located BOOLEAN DEFAULT false;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS rating NUMERIC(3, 1) DEFAULT 0;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS reviews_count INTEGER DEFAULT 0;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS work_hours JSONB DEFAULT '{"open":"09:00","close":"19:00","interval":60}'::jsonb;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS time_slots TEXT[] DEFAULT ARRAY['09:00 AM','10:00 AM','11:00 AM','02:00 PM','03:00 PM','04:30 PM','06:00 PM'];
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS photos TEXT[] DEFAULT '{}';

CREATE UNIQUE INDEX IF NOT EXISTS businesses_code_unique_idx ON public.businesses (code) WHERE code IS NOT NULL;

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cualquiera puede ver los negocios disponibles" ON public.businesses;
CREATE POLICY "Cualquiera puede ver los negocios disponibles"
  ON public.businesses FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Dueños pueden crear su negocio" ON public.businesses;
CREATE POLICY "Dueños pueden crear su negocio"
  ON public.businesses FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Dueños pueden actualizar su negocio" ON public.businesses;
CREATE POLICY "Dueños pueden actualizar su negocio"
  ON public.businesses FOR UPDATE TO authenticated USING (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Dueños pueden eliminar su negocio" ON public.businesses;
CREATE POLICY "Dueños pueden eliminar su negocio"
  ON public.businesses FOR DELETE TO authenticated USING (auth.uid() = owner_id);


-- 3. EQUIPO / BARBEROS / ESPECIALISTAS
CREATE TABLE IF NOT EXISTS public.staff (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT DEFAULT 'disponible' CHECK (status IN ('disponible', 'ocupado', 'ausente')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cualquiera puede ver el equipo de un negocio" ON public.staff;
CREATE POLICY "Cualquiera puede ver el equipo de un negocio"
  ON public.staff FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Dueños gestionan su equipo" ON public.staff;
CREATE POLICY "Dueños gestionan su equipo"
  ON public.staff FOR ALL TO authenticated
  USING (auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = staff.business_id))
  WITH CHECK (auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = staff.business_id));


-- 4. SERVICIOS DE CADA LOCAL
CREATE TABLE IF NOT EXISTS public.services (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  price NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cualquiera puede ver los servicios de un negocio" ON public.services;
CREATE POLICY "Cualquiera puede ver los servicios de un negocio"
  ON public.services FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Dueños gestionan sus servicios" ON public.services;
CREATE POLICY "Dueños gestionan sus servicios"
  ON public.services FOR ALL TO authenticated
  USING (auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = services.business_id))
  WITH CHECK (auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = services.business_id));


-- 5. TURNOS Y CITAS (Con soporte para cola en vivo y prevención de cruces)
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE NOT NULL,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  client_name TEXT,
  client_email TEXT,
  service_name TEXT,
  staff_name TEXT,
  duration_minutes INTEGER DEFAULT 30,
  price NUMERIC(10, 2) DEFAULT 0,
  date_str TEXT,
  time_slot TEXT,
  appointment_time TIMESTAMP WITH TIME ZONE,
  turn_number INTEGER DEFAULT 1,
  status TEXT DEFAULT 'pendiente',
  called_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS staff_id UUID REFERENCES public.staff(id) ON DELETE SET NULL;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS client_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS client_email TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS service_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS staff_name TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS duration_minutes INTEGER DEFAULT 30;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS price NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS date_str TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS time_slot TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS called_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.appointments ALTER COLUMN service_id DROP NOT NULL;
ALTER TABLE public.appointments ALTER COLUMN appointment_time DROP NOT NULL;
ALTER TABLE public.appointments ALTER COLUMN turn_number SET DEFAULT 1;

-- Actualizar restricción de estado para aceptar flujo de cola en vivo
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('pendiente', 'confirmada', 'en_atencion', 'completado', 'atendido', 'cancelado'));

-- Evitar doble reserva simultánea para el mismo especialista, fecha y franja
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS turno_sin_duplicados;
CREATE UNIQUE INDEX IF NOT EXISTS turno_barbero_sin_duplicados
  ON public.appointments (business_id, staff_id, date_str, time_slot)
  WHERE (status <> 'cancelado' AND staff_id IS NOT NULL AND date_str IS NOT NULL AND time_slot IS NOT NULL);

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Clientes y negocios pueden ver sus citas" ON public.appointments;
CREATE POLICY "Clientes y negocios pueden ver sus citas"
  ON public.appointments FOR SELECT TO authenticated
  USING (
    auth.uid() = client_id OR
    auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = appointments.business_id)
  );

DROP POLICY IF EXISTS "Clientes pueden crear sus propias citas" ON public.appointments;
CREATE POLICY "Clientes pueden crear sus propias citas"
  ON public.appointments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = client_id);

DROP POLICY IF EXISTS "Clientes y negocios actualizan sus citas" ON public.appointments;
CREATE POLICY "Clientes y negocios actualizan sus citas"
  ON public.appointments FOR UPDATE TO authenticated
  USING (
    auth.uid() = client_id OR
    auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = appointments.business_id)
  );

DROP POLICY IF EXISTS "Clientes y negocios eliminan sus citas" ON public.appointments;
CREATE POLICY "Clientes y negocios eliminan sus citas"
  ON public.appointments FOR DELETE TO authenticated
  USING (
    auth.uid() = client_id OR
    auth.uid() IN (SELECT owner_id FROM public.businesses WHERE id = appointments.business_id)
  );


-- 6. RESEÑAS Y CALIFICACIONES DE LOCALES
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE NOT NULL,
  client_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cualquiera puede ver reseñas" ON public.reviews;
CREATE POLICY "Cualquiera puede ver reseñas"
  ON public.reviews FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Clientes pueden publicar reseñas" ON public.reviews;
CREATE POLICY "Clientes pueden publicar reseñas"
  ON public.reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() = client_id);


-- 7. TRIGGER AUTOMÁTICO DE PERFIL AL REGISTRARSE (Email, Google, Facebook, Apple)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, avatar_url)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    COALESCE(new.raw_user_meta_data->>'role', 'cliente'),
    COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = CASE WHEN EXCLUDED.avatar_url <> '' THEN EXCLUDED.avatar_url ELSE public.profiles.avatar_url END,
    updated_at = timezone('utc'::text, now());
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
