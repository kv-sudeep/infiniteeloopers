# SLR Tuition: setup

## 1. Update the database (do this first)
The new app does not work until this is done.
1. Take a backup or export of your students.
2. Open your database's SQL editor (Lovable Cloud or the Supabase dashboard).
3. Paste all of `supabase/migrations/20261230100000_slr_tuition.sql` and run it **once**.

## 2. Make yourself admin
1. Open the app and tap **New here? Create an account**. Confirm the email if asked.
2. In the SQL editor run (with your email):

       update public.profiles set role = 'admin' where email = 'you@example.com';

3. In the app tap **Check again**.

## 3. Daily use
- **Classes**: add your classes first.
- **Students**: add students, with parent name, place and parent phone.
- **Users**: teachers and parents create their own accounts. You then choose Teacher or Parent, and link each parent to their child.
- **Attendance**: mark P, L or A. For an absent student, tap the green message icon to open WhatsApp, then press send.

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
