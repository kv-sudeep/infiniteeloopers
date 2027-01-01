import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { Award, Bell, BookOpen, Files, FileText, Home, Search, CalendarDays, ClipboardCheck, LogOut, Menu, User } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import { Posts } from "@/components/Posts";
import { StudentAvatar } from "@/components/Avatar";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";
import { DAYS, timing } from "@/lib/timetable";
import type { AttendanceRecord, Enrolment, Exam, MarkRow, Student, Subject } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ChangePassword } from "./ChangePassword";
import { useAuth } from "./AuthGate";

const pages = [
  { id: "home", title: "SLR Tuition", icon: Home },
  { id: "attendance", title: "Attendance", icon: ClipboardCheck },
  { id: "classroom", title: "Classroom", icon: BookOpen },
  { id: "results", title: "Exam Results", icon: Award },
  { id: "timetable", title: "Timetable", icon: CalendarDays },
  { id: "notices", title: "Notices", icon: Bell },
  { id: "profile", title: "Profile", icon: User },
] as const;

// icons along the bottom, like the reference
const bar = [
  { id: "home", label: "Feed", icon: Home },
  { id: "classroom", label: "Classroom", icon: BookOpen },
  { id: "attendance", label: "Attendance", icon: ClipboardCheck },
  { id: "results", label: "Results", icon: Award },
  { id: "timetable", label: "Reminders", icon: CalendarDays },
] as const;

const sections = [
  { kind: "coursework", title: "Course Work", icon: BookOpen },
  { kind: "resource", title: "Resources", icon: Files },
  { kind: "assignment", title: "Assignments", icon: FileText },
] as const;

const fromHash = () => pages.find((p) => p.id === window.location.hash.slice(1).split("/")[0]) ?? pages[0];
// address is #classroom/<subject id or "class">/<section>
const roomFromHash = () => window.location.hash.split("/")[1] ?? null;
const sectionFromHash = () => sections.find((x) => x.kind === window.location.hash.split("/")[2]) ?? null;

type Data = {
  students: Student[];
  records: AttendanceRecord[];
  subjects: Subject[];
  enrolled: Enrolment[];
  exams: Exam[];
  marks: MarkRow[];
};

/** Student and parent screen. Everything here is read-only (the database enforces it too). */
export function ParentView() {
  const { signOut, name } = useAuth();
  const [page, setPage] = useState<(typeof pages)[number]>(pages[0]);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState<string | null>(null); // null = search box closed
  const [section, setSection] = useState<(typeof sections)[number] | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const tab = page.title;

  // the page is kept in the address, so the phone's back button works
  useEffect(() => {
    const show = () => {
      setPage(fromHash());
      setSection(sectionFromHash());
      setRoom(roomFromHash());
      setSearch(null);
      window.scrollTo(0, 0);
    };
    show();
    window.addEventListener("hashchange", show);
    window.addEventListener("popstate", show);
    return () => {
      window.removeEventListener("hashchange", show);
      window.removeEventListener("popstate", show);
    };
  }, []);
  const [data, setData] = useState<Data | null>(null);
  const [kid, setKid] = useState("");

  useEffect(() => {
    void (async () => {
      const [s, a, sub, en, ex, m] = await Promise.all([
        cached<Student>("me:students", supabase.from("students").select("*").order("name")),
        cached<AttendanceRecord>("me:attendance", supabase.from("attendance").select("*").order("date", { ascending: false })),
        cached<Subject>("me:subjects", supabase.from("subjects").select("*").order("name")),
        cached<Enrolment>("me:enrolled", supabase.from("student_subjects").select("*")),
        cached<Exam>("me:exams", supabase.from("exams").select("*").order("exam_date", { ascending: false })),
        cached<MarkRow>("me:marks", supabase.from("marks").select("*")),
      ]);
      const c = await cached<{ id: string; name: string }>("me:classes", supabase.from("classes").select("id, name"));
      setClasses(c.data);
      setData({ students: s.data, records: a.data, subjects: sub.data, enrolled: en.data, exams: ex.data, marks: m.data });
    })();
  }, []);

  const me = data?.students.find((s) => s.id === kid) ?? data?.students[0];

  return (
    <div className="mx-auto min-h-screen max-w-lg pb-20">
      <header className="sticky top-0 z-20 flex min-h-14 items-center gap-4 bg-primary px-4 py-2 text-primary-foreground shadow">
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetTrigger aria-label="Menu">
            <Menu className="h-6 w-6" />
          </SheetTrigger>
          <SheetContent side="left" className="w-[82%] max-w-sm overflow-y-auto p-4">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div className="flex items-center gap-3 rounded-2xl bg-secondary p-4">
              <StudentAvatar photo={me?.photo} />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{me?.name ?? name}</p>
                {me && <p className="text-sm text-muted-foreground">Class {me.class_section} · Roll {me.roll_number}</p>}
                <p className="text-sm text-muted-foreground">SLR Tuition</p>
              </div>
            </div>
            <nav className="mt-4 border-t pt-2">
              {pages.map((p) => (
                <a key={p.id} href={`#${p.id}`} onClick={() => setMenu(false)}
                  aria-current={page.id === p.id ? "page" : undefined}
                  className={cn("flex items-center gap-5 px-2 py-3", page.id === p.id && "font-semibold text-primary")}>
                  <p.icon className="h-5 w-5" />
                  {p.id === "home" ? "Home" : p.title}
                </a>
              ))}
            </nav>
            <button onClick={signOut} className="mt-2 flex w-full items-center gap-5 border-t px-2 pt-4">
              <LogOut className="h-5 w-5 text-muted-foreground" /> Sign out
            </button>
          </SheetContent>
        </Sheet>
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">
          {page.id === "classroom" && section ? section.title : page.title}
        </h1>
        {page.id === "home" && (
          <button aria-label="Search" aria-expanded={search !== null}
            onClick={() => setSearch(search === null ? "" : null)}>
            <Search className="h-6 w-6" />
          </button>
        )}
        <a href="#notices" aria-label="Notices"><Bell className="h-6 w-6" /></a>
      </header>
      <main className="space-y-3 p-3">
        {!data ? (
          <p className="p-4 text-muted-foreground">Loading…</p>
        ) : page.id === "home" ? (
          <>
            {search !== null && (
              <Input autoFocus className="h-12 bg-card" placeholder="Search posts…" value={search}
                onChange={(e) => setSearch(e.target.value)} />
            )}
            <Posts search={search ?? ""} />
          </>
        ) : tab === "Notices" ? (
          <Posts kind="notice" />
        ) : !me ? (
          <>
            <Card className="p-4">Your record is not linked yet. Please ask the admin.</Card>
            {tab === "Profile" && <Card className="p-4"><ChangePassword onDone={() => {}} /></Card>}
          </>
        ) : (
          <>
            {data.students.length > 1 && (
              <select aria-label="Student" className="h-10 w-full rounded-md border border-input bg-popover px-2"
                value={me.id} onChange={(e) => setKid(e.target.value)}>
                {data.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {page.id === "classroom" ? (
              <Classroom
                own={classes.find((c) => c.name === me.class_section)}
                subjects={data.subjects.filter((s) =>
                  data.enrolled.some((e) => e.student_id === me.id && e.subject_id === s.id))}
                room={room}
                section={section}
              />
            ) : (
              <Tab tab={tab} me={me} data={data} />
            )}
          </>
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg border-t bg-card">
        {bar.map((b) => (
          <a key={b.id} href={`#${b.id}`} aria-current={page.id === b.id ? "page" : undefined}
            className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-xs",
              page.id === b.id ? "text-primary" : "text-muted-foreground")}>
            <b.icon className="h-6 w-6" />
            {b.label}
          </a>
        ))}
      </nav>
      <Toaster richColors position="top-center" />
    </div>
  );
}

function Classroom({ own, subjects, room, section }: {
  own?: { id: string; name: string };
  subjects: Subject[];
  room: string | null;
  section: (typeof sections)[number] | null;
}) {
  const [search, setSearch] = useState("");
  const subject = subjects.find((s) => s.id === room);
  const general = room === "class" ? own : undefined;

  if (!subject && !general) {
    const q = search.toLowerCase();
    const rooms = [
      ...subjects.map((s) => ({ id: s.id, title: s.name, sub: s.teacher_name ?? "No teacher yet" })),
      ...(own ? [{ id: "class", title: `Class ${own.name}`, sub: "For the whole class" }] : []),
    ].filter((r) => `${r.title} ${r.sub}`.toLowerCase().includes(q));
    return (
      <>
        <Input className="h-12 bg-card" placeholder="Search by subject or teacher…" value={search}
          onChange={(e) => setSearch(e.target.value)} />
        {!rooms.length && <Card className="p-4">Nothing found.</Card>}
        {rooms.map((r) => (
          <a key={r.id} href={`#classroom/${r.id}`} className="block">
            <Card className="p-4">
              <p className="text-lg font-medium">{r.title}</p>
              <p className="text-sm text-muted-foreground">{r.sub}</p>
            </Card>
          </a>
        ))}
      </>
    );
  }

  if (section) {
    return (
      <>
        <a href={`#classroom/${room}`} className="block text-link">← {subject?.name ?? `Class ${general?.name}`}</a>
        <Posts classId={general?.id} subjectId={subject?.id} kind={section.kind} />
      </>
    );
  }
  return (
    <>
      <a href="#classroom" className="block text-link">← All classrooms</a>
      <Card className="p-4">
        <p className="text-xl font-medium">{subject?.name ?? `Class ${general?.name}`}</p>
        {subject && <p className="text-muted-foreground">{subject.teacher_name ?? "No teacher yet"}</p>}
      </Card>
      {sections.map((x) => (
        <a key={x.kind} href={`#classroom/${room}/${x.kind}`} className="block">
          <Card className="flex items-center gap-4 p-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted">
              <x.icon className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold">{x.title}</span>
          </Card>
        </a>
      ))}
    </>
  );
}

const attended = (list: AttendanceRecord[]) => list.filter((r) => r.status !== "absent").length;
const percent = (list: AttendanceRecord[]) => Math.round((attended(list) / list.length) * 10000) / 100;

function Tab({ tab, me, data }: { tab: string; me: Student; data: Data }) {
  const [open, setOpen] = useState<string | null>(null);
  const ids = new Set(data.enrolled.filter((e) => e.student_id === me.id).map((e) => e.subject_id));
  const subjects = data.subjects.filter((s) => ids.has(s.id));
  const records = data.records.filter((r) => r.student_id === me.id);

  if (tab === "Attendance") {
    const general = records.filter((r) => !r.subject_id);
    const cards = [
      ...subjects.map((s) => ({ key: s.id, name: s.name, teacher: s.teacher_name, list: records.filter((r) => r.subject_id === s.id) })),
      ...(general.length ? [{ key: "general", name: "General attendance", teacher: null, list: general }] : []),
    ];
    return (
      <>
        <Card className="p-4">
          <p className="text-muted-foreground">Overall attendance</p>
          <p className={cn("text-3xl font-bold", records.length && percent(records) < 75 && "text-destructive")}>
            {records.length ? `${percent(records)}%` : "—"}
          </p>
          <p className="text-sm text-muted-foreground">{attended(records)} of {records.length} sessions attended</p>
        </Card>
        {!cards.length && <Card className="p-4">No subjects yet. Please ask the admin.</Card>}
        {cards.map((c) => (
          <Card key={c.key} className="p-4">
            <button className="flex w-full items-center gap-3 text-left" aria-expanded={open === c.key}
              onClick={() => setOpen(open === c.key ? null : c.key)}>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold">{c.name}</span>
                {c.teacher && <span className="block text-sm text-muted-foreground">{c.teacher}</span>}
                <span className="my-2 block h-2 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full bg-primary" style={{ width: c.list.length ? `${percent(c.list)}%` : 0 }} />
                </span>
                <span className="block text-sm text-muted-foreground">
                  {c.list.length ? `${attended(c.list)} of ${c.list.length} sessions` : "No sessions yet"}
                </span>
              </span>
              <span className="rounded-xl bg-secondary px-3 py-2 font-bold">{c.list.length ? `${percent(c.list)}%` : "—"}</span>
            </button>
            {open === c.key && (
              <ul className="mt-2 divide-y border-t text-sm">
                {c.list.slice(0, 40).map((r) => (
                  <li key={r.id ?? r.date} className="flex justify-between py-2">
                    <span>{format(parseISO(r.date), "EEE, dd MMM")}</span>
                    <span className={r.status === "absent" ? "text-destructive" : ""}>{r.status.toUpperCase()}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </>
    );
  }

  if (tab === "Exam Results") {
    const exams = data.exams.filter((x) => ids.has(x.subject_id));
    const declared = exams.filter((x) => x.declared).length;
    return (
      <>
        <p className="text-sm text-muted-foreground">{declared} declared · {exams.length - declared} pending</p>
        {!exams.length && <Card className="p-4">No tests yet.</Card>}
        {exams.map((x) => {
          const mark = data.marks.find((m) => m.exam_id === x.id && m.student_id === me.id);
          return (
            <Card key={x.id} className="flex gap-3 p-4">
              <Award className="h-7 w-7 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold">{x.title}</p>
                <p className="text-sm text-muted-foreground">
                  {subjects.find((s) => s.id === x.subject_id)?.name} · {format(parseISO(x.exam_date), "dd MMM yyyy")}
                </p>
                <p className={cn("mt-1 font-medium", x.declared ? "text-primary" : "text-muted-foreground")}>
                  {x.declared ? "Result declared" : "Not declared"}
                </p>
              </div>
              {x.declared && (
                <p className="text-right text-xl font-bold">
                  {mark ? `${mark.score}/${x.max_marks}` : "—"}
                </p>
              )}
            </Card>
          );
        })}
      </>
    );
  }

  if (tab === "Timetable") {
    const today = new Date().getDay();
    const week = Array.from({ length: 7 }, (_, i) => (today + i) % 7);
    const days = week.map((d, i) => ({
      title: i === 0 ? "Today" : i === 1 ? "Tomorrow" : DAYS[d],
      list: subjects.filter((s) => s.days.includes(d)).sort((a, b) => (a.start_time ?? "").localeCompare(b.start_time ?? "")),
    })).filter((d) => d.list.length);
    return (
      <>
        {!days.length && <Card className="p-4">No class times set yet.</Card>}
        {days.map((d) => (
          <section key={d.title} className="space-y-2">
            <h2 className="text-center font-bold uppercase text-muted-foreground">{d.title}</h2>
            {d.list.map((s) => (
              <Card key={s.id} className="p-4">
                <p className="text-xl">{s.name}</p>
                <p className="text-muted-foreground">{timing({ ...s })}</p>
                <p className="text-sm">Teacher: {s.teacher_name ?? "—"}</p>
                {s.venue && <p className="text-sm">Room: {s.venue}</p>}
              </Card>
            ))}
          </section>
        ))}
      </>
    );
  }

  const details = [
    ["Class", me.class_section], ["Roll no", me.roll_number], ["Parent name", me.parent_name],
    ["Phone", me.phone], ["Place", me.place], ["Subjects", subjects.map((s) => s.name).join(", ")],
  ];
  return (
    <>
      <Card className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <StudentAvatar photo={me.photo} />
          <p className="text-xl font-semibold">{me.name}</p>
        </div>
        <dl className="space-y-1">
          {details.map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <dt className="w-28 shrink-0 text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words">{v || "—"}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="p-4"><ChangePassword onDone={() => {}} /></Card>
    </>
  );
}
