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
