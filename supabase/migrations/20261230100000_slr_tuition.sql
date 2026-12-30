-- SLR Tuition: classes, parent details, logins and access rules.
-- Run this once. Then make yourself admin (see SETUP.md).

-- Classes
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.classes (name)
  SELECT DISTINCT class_section FROM public.students WHERE length(trim(class_section)) > 0;

ALTER TABLE public.students
  ADD COLUMN parent_name TEXT,
  ADD COLUMN place TEXT,
  ADD CONSTRAINT students_class_fk FOREIGN KEY (class_section)
    REFERENCES public.classes(name) ON UPDATE CASCADE ON DELETE RESTRICT;

-- Users and roles
CREATE TYPE public.app_role AS ENUM ('pending', 'admin', 'teacher', 'parent');

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  role public.app_role NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.parent_students (
  parent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_id, student_id)
);

-- Every new login starts as 'pending' (sees nothing) until the admin approves it.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'full_name');
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.profiles (id, email) SELECT id, email FROM auth.users;

CREATE OR REPLACE FUNCTION public.my_role()
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Remove the old "anyone can do anything" rules
DROP POLICY "Anyone can view students" ON public.students;
DROP POLICY "Anyone can insert students" ON public.students;
DROP POLICY "Anyone can update students" ON public.students;
DROP POLICY "Anyone can delete students" ON public.students;
DROP POLICY "Anyone can view attendance" ON public.attendance;
DROP POLICY "Anyone can insert attendance" ON public.attendance;
DROP POLICY "Anyone can update attendance" ON public.attendance;
DROP POLICY "Anyone can delete attendance" ON public.attendance;

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_students ENABLE ROW LEVEL SECURITY;

-- Admin: everything
CREATE POLICY "admin all" ON public.classes FOR ALL TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.students FOR ALL TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.attendance FOR ALL TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.parent_students FOR ALL TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin reads" ON public.profiles FOR SELECT TO authenticated
  USING (public.my_role() = 'admin');
CREATE POLICY "admin updates" ON public.profiles FOR UPDATE TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "own profile" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

-- Teacher: read classes and students, mark attendance
CREATE POLICY "teacher reads" ON public.classes FOR SELECT TO authenticated
  USING (public.my_role() = 'teacher');
CREATE POLICY "teacher reads" ON public.students FOR SELECT TO authenticated
  USING (public.my_role() = 'teacher');
CREATE POLICY "teacher reads" ON public.attendance FOR SELECT TO authenticated
  USING (public.my_role() = 'teacher');
CREATE POLICY "teacher marks" ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher');
CREATE POLICY "teacher edits" ON public.attendance FOR UPDATE TO authenticated
  USING (public.my_role() = 'teacher') WITH CHECK (public.my_role() = 'teacher');

-- Parent: only their own child
CREATE POLICY "own links" ON public.parent_students FOR SELECT TO authenticated
  USING (parent_id = auth.uid() AND public.my_role() = 'parent');
CREATE POLICY "own child" ON public.students FOR SELECT TO authenticated
  USING (public.my_role() = 'parent' AND EXISTS (
    SELECT 1 FROM public.parent_students p WHERE p.parent_id = auth.uid() AND p.student_id = students.id));
CREATE POLICY "own child attendance" ON public.attendance FOR SELECT TO authenticated
  USING (public.my_role() = 'parent' AND EXISTS (
    SELECT 1 FROM public.parent_students p WHERE p.parent_id = auth.uid() AND p.student_id = attendance.student_id));
