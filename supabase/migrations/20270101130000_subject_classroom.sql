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
