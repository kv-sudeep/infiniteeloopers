# SLR Tuition: setup

## 1. Update the database (do this first)
1. Take a backup or export of your students.
2. Open your database's SQL editor, paste all of `RUN-THIS.sql` and run it **once**.
   (It is the new files in `supabase/migrations` joined together.)

## 2. Create your admin account
1. Keep **Confirm email** turned ON for now (Authentication settings).
2. In the app tap **First-time admin setup**, type a new strong password, and confirm from your email.
   Only sudeep.kv.deep@gmail.com can be admin.
3. Optional: now turn **Confirm email** OFF, so teachers and students can sign in at once.
   Do this only after step 2. Keep sign-ups turned ON, because adding users needs it.

## 3. Daily use
- **Home**: notices. Admin and teachers tap **+** to post.
- **Classroom**: add classes with their days and time. Open a class for Course Work, Resources, Assignments, Attendance and Students.
- **Attendance**: classes today, tomorrow and others. Tap a class to mark P, L or A.
- **Students**: tap a student for details. Admin taps **Manage** to add, edit or remove.
- **Menu > Users**: add teachers, students and parents with an email and first password. They must change it at first sign-in.
- **Menu > Calendar**: pick a date to see its classes and open attendance.

## Who can do what
| | Admin | Teacher | Student / Parent |
|---|---|---|---|
| Add, edit, remove students, classes, users | Yes | No | No |
| Mark attendance, post notes | Yes | Yes | No |
| See information | All | All | Own record only |

## Offline
Open the published app and the Attendance page once with internet. After that, marks made without
internet are saved on the phone and sent when the app is open and online again.
Adding students or classes needs internet.

## CSV import columns
name, roll_number, class_section, parent_name, phone, place, email
