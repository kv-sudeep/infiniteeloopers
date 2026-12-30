# SLR Tuition: setup

## 1. Update the database (do this first)
The new app does not work until this is done.
1. Take a backup or export of your students.
2. Open your database's SQL editor (Lovable Cloud or the Supabase dashboard).
3. Paste all of `supabase/migrations/20261230100000_slr_tuition.sql` and run it **once**.
4. Then paste and run `supabase/migrations/20261230160000_timetable_and_posts.sql` **once**.
5. Then paste and run `supabase/migrations/20261230170000_student_photo.sql` **once**.

## 2. Make yourself admin
1. Open the app and tap **New here? Create an account**. Confirm the email if asked.
2. In the SQL editor run (with your email):

       update public.profiles set role = 'admin' where email = 'you@example.com';

3. In the app tap **Check again**.

## 3. Daily use
- **Home**: notices. Admin and teachers tap **+** to post.
- **Classroom**: add classes with their days and time. Open a class for Course Work, Resources, Assignments, Attendance and Students.
- **Attendance**: classes today, tomorrow and others. Tap a class to mark P, L or A.
- **Students**: tap a student for details. Admin taps **Manage** to add, edit or remove.
- **Menu > Users**: teachers and parents create accounts; you approve them and link parents to children.

## Who can do what
| | Admin | Teacher | Parent |
|---|---|---|---|
| Add, edit, remove classes and students | Yes | No | No |
| Mark attendance | Yes | Yes | No |
| See students and attendance | All | All | Own child only |

## Offline
Open the published app and the Attendance page once with internet. After that, marks made without
internet are saved on the phone and sent when the app is open and online again.
Adding students or classes needs internet.

## CSV import columns
name, roll_number, class_section, parent_name, phone, place, email
