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
-- Class timetable (which days and what time) and posts for the home page.
ALTER TABLE public.classes
  ADD COLUMN days SMALLINT[] NOT NULL DEFAULT '{}',  -- 0 = Sunday ... 6 = Saturday
  ADD COLUMN start_time TIME,
  ADD COLUMN end_time TIME;

CREATE TABLE public.posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID REFERENCES public.classes(id) ON DELETE CASCADE,  -- empty = everyone
  kind TEXT NOT NULL DEFAULT 'notice'
    CHECK (kind IN ('notice', 'coursework', 'resource', 'assignment')),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  body TEXT,
  link TEXT CHECK (link IS NULL OR link ~* '^https?://'),
  author_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all" ON public.posts FOR ALL TO authenticated
  USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "teacher reads" ON public.posts FOR SELECT TO authenticated
  USING (public.my_role() = 'teacher');
CREATE POLICY "teacher posts" ON public.posts FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND author_id = auth.uid());
CREATE POLICY "teacher deletes own" ON public.posts FOR DELETE TO authenticated
  USING (public.my_role() = 'teacher' AND author_id = auth.uid());
-- Parents: posts for everyone, or for their child's class
CREATE POLICY "parent reads" ON public.posts FOR SELECT TO authenticated
  USING (public.my_role() = 'parent' AND (class_id IS NULL OR EXISTS (
    SELECT 1 FROM public.parent_students p
    JOIN public.students s ON s.id = p.student_id
    JOIN public.classes c ON c.name = s.class_section
    WHERE p.parent_id = auth.uid() AND c.id = posts.class_id)));

-- Parents may read their child's class (needed for the rule above and for its name)
CREATE POLICY "parent reads own class" ON public.classes FOR SELECT TO authenticated
  USING (public.my_role() = 'parent' AND EXISTS (
    SELECT 1 FROM public.parent_students p
    JOIN public.students s ON s.id = p.student_id
    WHERE p.parent_id = auth.uid() AND s.class_section = classes.name));
-- Small student photo, saved with the student (same access rules as the student).
ALTER TABLE public.students ADD COLUMN photo TEXT
  CHECK (photo IS NULL OR (photo LIKE 'data:image/jpeg;base64,%' AND length(photo) < 60000));
-- One super admin, student logins, and "change your password" on first sign-in.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'student';
ALTER TABLE public.profiles ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Only this email can ever be admin
UPDATE public.profiles SET role = 'pending'
  WHERE role = 'admin' AND lower(coalesce(email, '')) <> 'sudeep.kv.deep@gmail.com';
ALTER TABLE public.profiles ADD CONSTRAINT only_super_admin
  CHECK (role::text <> 'admin' OR lower(coalesce(email, '')) = 'sudeep.kv.deep@gmail.com');

-- ...and gets admin automatically, once the email address is confirmed
CREATE OR REPLACE FUNCTION public.make_super_admin()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'sudeep.kv.deep@gmail.com' AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.profiles SET role = 'admin' WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
-- name starts with "z" so it runs after the trigger that creates the profile
CREATE TRIGGER z_make_super_admin AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.make_super_admin();
UPDATE public.profiles p SET role = 'admin' FROM auth.users u
  WHERE u.id = p.id AND lower(u.email) = 'sudeep.kv.deep@gmail.com' AND u.email_confirmed_at IS NOT NULL;

-- A student login sees exactly what a parent sees: only their own record
CREATE OR REPLACE FUNCTION public.my_role()
RETURNS public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN role::text = 'student' THEN 'parent'::public.app_role ELSE role END
  FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.password_changed()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET must_change_password = false WHERE id = auth.uid();
$$;

-- Subjects with their own teacher, per-subject attendance, and exam marks.
CREATE TABLE public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  teacher_name TEXT,
  days SMALLINT[] NOT NULL DEFAULT '{}',
  start_time TIME,
  end_time TIME,
  venue TEXT,
  UNIQUE (class_id, name)
);
CREATE TABLE public.student_subjects (
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (student_id, subject_id)
);
CREATE TABLE public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  exam_date DATE NOT NULL DEFAULT current_date,
  max_marks NUMERIC NOT NULL CHECK (max_marks > 0),
  declared BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE public.marks (
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  score NUMERIC NOT NULL CHECK (score >= 0),
  PRIMARY KEY (exam_id, student_id)
);

-- Attendance can now be per subject. Old rows stay, with no subject.
ALTER TABLE public.attendance
  ADD COLUMN subject_id UUID REFERENCES public.subjects(id) ON DELETE RESTRICT,
  DROP CONSTRAINT attendance_student_id_date_key,
  ADD CONSTRAINT attendance_student_date_subject_key UNIQUE NULLS NOT DISTINCT (student_id, date, subject_id);

-- Show the teacher's name to students without opening the profiles table to them
CREATE FUNCTION public.set_teacher_name() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.teacher_name := (SELECT coalesce(full_name, email) FROM public.profiles WHERE id = NEW.teacher_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER subjects_teacher_name BEFORE INSERT OR UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_teacher_name();

-- A new student takes all subjects of their class (the admin can untick)
CREATE FUNCTION public.enrol_new_student() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.student_subjects (student_id, subject_id)
  SELECT NEW.id, s.id FROM public.subjects s JOIN public.classes c ON c.id = s.class_id
  WHERE c.name = NEW.class_section ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER students_enrol AFTER INSERT ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.enrol_new_student();

CREATE FUNCTION public.teaches(sub UUID) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.my_role() = 'teacher' AND EXISTS (SELECT 1 FROM public.subjects WHERE id = sub AND teacher_id = auth.uid());
$$;
-- my_role() reports students as 'parent', so this covers both
CREATE FUNCTION public.is_mine(st UUID) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.my_role() = 'parent' AND EXISTS (SELECT 1 FROM public.parent_students WHERE parent_id = auth.uid() AND student_id = st);
$$;
CREATE FUNCTION public.mine_takes(sub UUID) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.student_subjects e WHERE e.subject_id = sub AND public.is_mine(e.student_id));
$$;

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all" ON public.subjects FOR ALL TO authenticated USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.student_subjects FOR ALL TO authenticated USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.exams FOR ALL TO authenticated USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');
CREATE POLICY "admin all" ON public.marks FOR ALL TO authenticated USING (public.my_role() = 'admin') WITH CHECK (public.my_role() = 'admin');

CREATE POLICY "teacher reads" ON public.subjects FOR SELECT TO authenticated USING (public.my_role() = 'teacher');
CREATE POLICY "teacher reads" ON public.student_subjects FOR SELECT TO authenticated USING (public.my_role() = 'teacher');
CREATE POLICY "teacher own" ON public.exams FOR ALL TO authenticated USING (public.teaches(subject_id)) WITH CHECK (public.teaches(subject_id));
CREATE POLICY "teacher own" ON public.marks FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.exams x WHERE x.id = exam_id AND public.teaches(x.subject_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exams x WHERE x.id = exam_id AND public.teaches(x.subject_id)));

CREATE POLICY "student reads own" ON public.subjects FOR SELECT TO authenticated USING (public.mine_takes(id));
CREATE POLICY "student reads own" ON public.student_subjects FOR SELECT TO authenticated USING (public.is_mine(student_id));
CREATE POLICY "student reads own" ON public.exams FOR SELECT TO authenticated USING (public.mine_takes(subject_id));
CREATE POLICY "student reads declared" ON public.marks FOR SELECT TO authenticated
  USING (public.is_mine(student_id) AND EXISTS (SELECT 1 FROM public.exams x WHERE x.id = exam_id AND x.declared));

-- A teacher marks attendance only for their own subjects (or general class attendance)
DROP POLICY "teacher marks" ON public.attendance;
DROP POLICY "teacher edits" ON public.attendance;
CREATE POLICY "teacher marks" ON public.attendance FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND (subject_id IS NULL OR public.teaches(subject_id)));
CREATE POLICY "teacher edits" ON public.attendance FOR UPDATE TO authenticated
  USING (public.my_role() = 'teacher' AND (subject_id IS NULL OR public.teaches(subject_id)))
  WITH CHECK (public.my_role() = 'teacher' AND (subject_id IS NULL OR public.teaches(subject_id)));

-- A classroom for each subject: posts can belong to a subject.
ALTER TABLE public.posts ADD COLUMN subject_id UUID REFERENCES public.subjects(id) ON DELETE CASCADE;

DROP POLICY "parent reads" ON public.posts;
CREATE POLICY "parent reads" ON public.posts FOR SELECT TO authenticated
  USING (public.my_role() = 'parent' AND (
    (subject_id IS NOT NULL AND public.mine_takes(subject_id))
    OR (subject_id IS NULL AND (class_id IS NULL OR EXISTS (
      SELECT 1 FROM public.parent_students p JOIN public.students s ON s.id = p.student_id
      JOIN public.classes c ON c.name = s.class_section
      WHERE p.parent_id = auth.uid() AND c.id = posts.class_id)))));

DROP POLICY "teacher posts" ON public.posts;
CREATE POLICY "teacher posts" ON public.posts FOR INSERT TO authenticated
  WITH CHECK (public.my_role() = 'teacher' AND author_id = auth.uid()
    AND (subject_id IS NULL OR public.teaches(subject_id)));
