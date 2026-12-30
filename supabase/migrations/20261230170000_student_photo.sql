-- Small student photo, saved with the student (same access rules as the student).
ALTER TABLE public.students ADD COLUMN photo TEXT
  CHECK (photo IS NULL OR (photo LIKE 'data:image/jpeg;base64,%' AND length(photo) < 60000));
