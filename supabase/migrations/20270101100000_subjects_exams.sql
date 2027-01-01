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
