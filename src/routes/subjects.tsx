import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/auth/AuthGate";
import { supabase } from "@/integrations/supabase/client";
import { DAYS, timing } from "@/lib/timetable";
import type { Enrolment, Exam, MarkRow, Student, Subject } from "@/lib/types";

export const Route = createFileRoute("/subjects")({
  head: () => ({ meta: [{ title: "Subjects — SLR Tuition" }] }),
  component: SubjectsPage,
});

const box = "h-10 w-full rounded-md border border-input bg-popover px-2 text-sm";
type Named = { id: string; name: string };
type Teacher = { id: string; full_name: string | null; email: string | null };
const blank = { id: "", name: "", class_id: "", teacher_id: "", days: [] as number[], start_time: "", end_time: "", venue: "" };

/** Shows the database's message when a change fails. */
async function ok(q: PromiseLike<{ error: { message: string; code?: string } | null }>) {
  const { error } = await q;
  if (!error) return true;
  toast.error(
    error.code === "23503" ? "This subject has attendance saved, so it cannot be deleted."
      : error.code === "23505" ? "That name is already used in this class."
      : error.message,
  );
  return false;
}

function SubjectsPage() {
  const { role, userId } = useAuth();
  const admin = role === "admin";
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [classes, setClasses] = useState<Named[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [enrolled, setEnrolled] = useState<Enrolment[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [panel, setPanel] = useState<{ id: string; view: "students" | "exams" } | null>(null);

  async function load() {
    const [s, c, st, e, t] = await Promise.all([
      supabase.from("subjects").select("*").order("name"),
      supabase.from("classes").select("id, name").order("name"),
      supabase.from("students").select("*").order("name"),
      supabase.from("student_subjects").select("*"),
      supabase.from("profiles").select("id, full_name, email").eq("role", "teacher"),
    ]);
    const error = s.error ?? c.error ?? st.error ?? e.error;
    if (error) toast.error(error.message);
    setSubjects((s.data ?? []) as Subject[]);
    setClasses(c.data ?? []);
    setStudents((st.data ?? []) as Student[]);
    setEnrolled(e.data ?? []);
    setTeachers(t.data ?? []);
  }
  useEffect(() => {
    void load();
  }, []);

  const className = (id: string) => classes.find((c) => c.id === id)?.name ?? "";
  const list = (subjects ?? []).filter((s) => admin || s.teacher_id === userId);

  async function saveSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const row = {
      name: form.name.trim(),
      class_id: form.class_id,
      teacher_id: form.teacher_id || null,
      days: form.days,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      venue: form.venue.trim() || null,
    };
    if (form.id) {
      if (!(await ok(supabase.from("subjects").update(row).eq("id", form.id)))) return;
    } else {
      const { data, error } = await supabase.from("subjects").insert(row).select("id").single();
      if (error || !data) {
        toast.error(error?.code === "23505" ? "That name is already used in this class." : (error?.message ?? "Not saved"));
        return;
      }
      // start with everyone in the class; the admin can untick
      const inClass = students.filter((s) => s.class_section === className(form.class_id));
      if (inClass.length) {
        await ok(supabase.from("student_subjects").insert(inClass.map((s) => ({ student_id: s.id, subject_id: data.id }))));
      }
    }
    setForm(null);
    void load();
  }

  async function toggle(subject_id: string, student_id: string, on: boolean) {
    await ok(
      on
        ? supabase.from("student_subjects").insert({ subject_id, student_id })
        : supabase.from("student_subjects").delete().match({ subject_id, student_id }),
    );
    void load();
  }

  async function remove(s: Subject) {
    if (!window.confirm(`Delete ${s.name}? Its tests and marks are deleted too.`)) return;
    if (await ok(supabase.from("subjects").delete().eq("id", s.id))) void load();
  }

  return (
    <AppShell
      title="Subjects"
      actions={admin && <Button variant="outline" size="sm" onClick={() => setForm({ ...blank })}><Plus className="mr-1 h-4 w-4" /> Add</Button>}
    >
      <div className="space-y-2">
        {form && (
          <Card className="p-4">
            <form onSubmit={saveSubject} className="space-y-2">
              <p className="font-semibold">{form.id ? "Edit subject" : "New subject"}</p>
              <Input required placeholder="Subject name (e.g. Maths)" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <select required aria-label="Class" className={box} value={form.class_id}
                onChange={(e) => setForm({ ...form, class_id: e.target.value })}>
                <option value="">Choose class…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select aria-label="Teacher" className={box} value={form.teacher_id}
                onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}>
                <option value="">Choose teacher…</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name || t.email}</option>)}
              </select>
              <div className="flex flex-wrap gap-1">
                {DAYS.map((d, i) => {
                  const on = form.days.includes(i);
                  return (
                    <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on}
                      onClick={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== i) : [...form.days, i].sort() })}>
                      {d}
                    </Button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Input type="time" aria-label="Start time" value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                <Input type="time" aria-label="End time" value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
              </div>
              <Input placeholder="Room (optional)" value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })} />
              <div className="flex gap-2">
                <Button type="submit">Save</Button>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              </div>
            </form>
          </Card>
        )}
        {subjects === null ? (
          <p className="p-4 text-muted-foreground">Loading…</p>
        ) : !list.length ? (
          <p className="p-4 text-center text-muted-foreground">
            {admin ? "No subjects yet. Tap Add." : "The admin has not given you a subject yet."}
          </p>
        ) : (
          list.map((s) => {
            const ids = new Set(enrolled.filter((e) => e.subject_id === s.id).map((e) => e.student_id));
            const name = className(s.class_id);
            const view = panel?.id === s.id ? panel.view : null;
            const open = (v: "students" | "exams") => setPanel(view === v ? null : { id: s.id, view: v });
            return (
              <Card key={s.id} className="space-y-2 p-4">
                <p className="text-lg font-semibold">{s.name} <span className="text-sm text-muted-foreground">· {name}</span></p>
                <p className="text-sm text-muted-foreground">
                  {s.teacher_name ?? "No teacher yet"} · {ids.size} students
                  {s.days.length ? ` · ${s.days.map((d) => DAYS[d]).join(", ")} ${timing({ ...s })}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link to="/attendance" search={{ subject: s.id }}>Attendance</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link to="/subject/$id" params={{ id: s.id }}>Classroom</Link>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => open("exams")}>Tests & marks</Button>
                  {admin && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => open("students")}>Students</Button>
                      <Button size="sm" variant="outline" onClick={() => setForm({
                        id: s.id, name: s.name, class_id: s.class_id, teacher_id: s.teacher_id ?? "", days: s.days,
                        start_time: s.start_time ?? "", end_time: s.end_time ?? "", venue: s.venue ?? "" })}>
                        Edit
                      </Button>
                      <Button size="icon" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => remove(s)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </>
                  )}
                </div>
                {view === "students" && (
                  <div className="divide-y border-t">
                    {[...students].sort((a, b) => Number(b.class_section === name) - Number(a.class_section === name)).map((st) => (
                      <label key={st.id} className="flex items-center gap-3 py-2">
                        <input type="checkbox" className="h-5 w-5" checked={ids.has(st.id)}
                          onChange={(e) => toggle(s.id, st.id, e.target.checked)} />
                        <span>{st.name} <span className="text-sm text-muted-foreground">· {st.class_section} · {st.roll_number}</span></span>
                      </label>
                    ))}
                  </div>
                )}
                {view === "exams" && <Exams subject={s} students={students.filter((st) => ids.has(st.id))} />}
              </Card>
            );
          })
        )}
      </div>
    </AppShell>
  );
}

function Exams({ subject, students }: { subject: Subject; students: Student[] }) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [marks, setMarks] = useState<MarkRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("");
  const [max, setMax] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));

  async function load() {
    const { data, error } = await supabase.from("exams").select("*").eq("subject_id", subject.id).order("exam_date", { ascending: false });
    if (error) return void toast.error(error.message);
    setExams((data ?? []) as Exam[]);
    const ids = (data ?? []).map((x) => x.id);
    const m = ids.length ? await supabase.from("marks").select("*").in("exam_id", ids) : null;
    setMarks((m?.data ?? []) as MarkRow[]);
  }
  useEffect(() => {
    void load();
  }, [subject.id]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await ok(supabase.from("exams").insert({ subject_id: subject.id, title: title.trim(), max_marks: Number(max), exam_date: date }))) {
      setTitle("");
      setMax("");
      void load();
    }
  }

  function edit(x: Exam) {
    if (open === x.id) return setOpen(null);
    setOpen(x.id);
    setDraft(Object.fromEntries(marks.filter((m) => m.exam_id === x.id).map((m) => [m.student_id, String(m.score)])));
  }

  async function saveMarks(x: Exam) {
    const filled = students.filter((s) => draft[s.id]?.trim());
    const bad = filled.find((s) => !(Number(draft[s.id]) >= 0 && Number(draft[s.id]) <= x.max_marks));
    if (bad) return void toast.error(`${bad.name}: marks must be from 0 to ${x.max_marks}`);
    const rows = filled.map((s) => ({ exam_id: x.id, student_id: s.id, score: Number(draft[s.id]) }));
    if (rows.length && !(await ok(supabase.from("marks").upsert(rows)))) return;
    // an emptied box removes that mark
    const gone = students.filter((s) => !draft[s.id]?.trim()).map((s) => s.id);
    if (gone.length && !(await ok(supabase.from("marks").delete().eq("exam_id", x.id).in("student_id", gone)))) return;
    toast.success("Marks saved");
    void load();
  }

  return (
    <div className="space-y-2 border-t pt-2">
      <form onSubmit={add} className="space-y-2">
        <Input required placeholder="Test name" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="flex gap-2">
          <Input type="date" aria-label="Test date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Input required type="number" min="1" placeholder="Out of" value={max} onChange={(e) => setMax(e.target.value)} />
          <Button type="submit">Add</Button>
        </div>
      </form>
      {exams.map((x) => (
        <div key={x.id} className="rounded-lg border p-3">
          <p className="font-medium">{x.title}</p>
          <p className="text-sm text-muted-foreground">
            {format(parseISO(x.exam_date), "dd MMM yyyy")} · out of {x.max_marks} · {x.declared ? "Declared" : "Not declared"}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => edit(x)}>Enter marks</Button>
            <Button size="sm" variant={x.declared ? "outline" : "default"}
              onClick={async () => { if (await ok(supabase.from("exams").update({ declared: !x.declared }).eq("id", x.id))) void load(); }}>
              {x.declared ? "Hide result" : "Declare result"}
            </Button>
            <Button size="icon" variant="ghost" aria-label={`Delete ${x.title}`}
              onClick={async () => { if (window.confirm(`Delete ${x.title} and its marks?`) && (await ok(supabase.from("exams").delete().eq("id", x.id)))) void load(); }}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
          {open === x.id && (
            <div className="mt-2 space-y-1">
              {students.map((s) => (
                <label key={s.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{s.name}</span>
                  <Input type="number" min="0" max={x.max_marks} step="any" className="w-24" value={draft[s.id] ?? ""}
                    onChange={(e) => setDraft({ ...draft, [s.id]: e.target.value })} />
                </label>
              ))}
              <Button size="sm" onClick={() => saveMarks(x)}>Save marks</Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
