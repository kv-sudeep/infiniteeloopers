import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Download, Search, MessageCircle, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth/AuthGate";
import { cached, pendingMarks, queueMarks, syncMarks, type Mark } from "@/lib/offline";
import { absentMessageLink } from "@/lib/whatsapp";
import type { AttendanceStatus, AttendanceRecord, Student, Subject, Enrolment } from "@/lib/types";
import { exportToExcel, buildDailyExport } from "@/lib/export";
import { StudentAvatar } from "@/components/Avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { clock } from "@/lib/timetable";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/attendance")({
  head: () => ({ meta: [{ title: "Attendance — SLR Tuition" }] }),
  validateSearch: (s: Record<string, unknown>): { class?: string; date?: string; subject?: string } => ({
    ...(typeof s.subject === "string" ? { subject: s.subject } : {}),
    ...(typeof s.class === "string" ? { class: s.class } : {}),
    ...(typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? { date: s.date } : {}),
  }),
  component: AttendancePage,
});

const box = "h-9 rounded-md border border-input bg-popover px-2 text-sm";

function AttendancePage() {
  const { userId, role } = useAuth();
  const [waiting, setWaiting] = useState(() => pendingMarks(userId).length);
  const [date, setDate] = useState(Route.useSearch().date ?? format(new Date(), "yyyy-MM-dd"));
  const [students, setStudents] = useState<Student[]>([]);
  const [rows, setRows] = useState<Mark[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [enrolled, setEnrolled] = useState<Enrolment[]>([]);
  const [classIds, setClassIds] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(Route.useSearch().subject ?? null);
  const [starts, setStarts] = useState<Record<string, string | null>>({});
  const [show, setShow] = useState("all");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>(Route.useSearch().class ?? "all");

  async function load() {
    setLoading(true);
    const [s, a, c, sub, en] = await Promise.all([
      cached<Student>("students", supabase.from("students").select("*").order("roll_number")),
      cached<AttendanceRecord>(
        `attendance:${date}`,
        supabase.from("attendance").select("*").eq("date", date),
      ),
      cached<{ id: string; name: string; start_time: string | null }>(
        "class-times",
        supabase.from("classes").select("id, name, start_time"),
      ),
      cached<Subject>("subjects", supabase.from("subjects").select("*").order("name")),
      cached<Enrolment>("enrolments", supabase.from("student_subjects").select("*")),
    ]);
    setStarts(Object.fromEntries(c.data.map((x) => [x.name, x.start_time])));
    setClassIds(Object.fromEntries(c.data.map((x) => [x.name, x.id])));
    setSubjects(sub.data);
    setEnrolled(en.data);
    if (s.error) toast.error(s.error);
    setStudents(s.data);
    // marks still waiting to be sent come last, so they win over the server copy
    setRows([...a.data, ...pendingMarks(userId).filter((m) => m.date === date)]);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [date]);

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => s.class_section))).sort(),
    [students],
  );

  // subjects this person may mark
  const mine = subjects.filter((x) => role === "admin" || x.teacher_id === userId);
  const options = mine.filter((x) => classFilter === "all" || x.class_id === classIds[classFilter]);
  const chosen = picked ?? (role === "teacher" ? (options[0]?.id ?? "") : "");
  const subject = options.find((x) => x.id === chosen) ?? null;
  const subjectId = subject?.id ?? null;
  const takes = new Set(enrolled.filter((e) => e.subject_id === subjectId).map((e) => e.student_id));

  const records: Record<string, AttendanceStatus> = {};
  const markedAt: Record<string, string> = {};
  rows
    .filter((m) => (m.subject_id ?? null) === subjectId)
    .forEach((m) => {
      records[m.student_id] = m.status;
      markedAt[m.student_id] = m.marked_at;
    });

  const visible = students.filter((s) => {
    if (subject ? !takes.has(s.id) : classFilter !== "all" && s.class_section !== classFilter) return false;
    if (show !== "all" && (records[s.id] ?? "unmarked") !== show) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.roll_number.toLowerCase().includes(q);
  });

  /** Saves on the phone first, then sends. Works without internet. */
  async function save(list: Student[], status: AttendanceStatus) {
    const marked_at = new Date().toISOString();
    const marks: Mark[] = list.map((s) => ({ student_id: s.id, subject_id: subjectId, date, status, marked_at }));
    setRows((prev) => [...prev, ...marks]);
    queueMarks(userId, marks);
    const { left, rejected } = await syncMarks(userId);
    setWaiting(left);
    if (rejected) {
      toast.error("The server refused some marks");
      void load();
    }
  }

  async function markAll(status: AttendanceStatus) {
    if (!visible.length) return;
    await save(visible, status);
    toast.success(`Marked ${visible.length} as ${status}`);
  }

  useEffect(() => {
    // a mark made while a send was running goes out on the next tick
    const t = setInterval(async () => {
      if (pendingMarks(userId).length) await syncMarks(userId);
      setWaiting(pendingMarks(userId).length);
    }, 5000);
    return () => clearInterval(t);
  }, [userId]);

  function doExport() {
    const recs: AttendanceRecord[] = Object.entries(records).map(([student_id, status]) => ({
      id: "",
      student_id,
      date,
      status,
      marked_at: "",
      subject_id: subjectId,
    }));
    const list = subject ? students.filter((s) => takes.has(s.id)) : students;
    const out = buildDailyExport(list, recs, date).map((r) => ({ ...r, Subject: subject?.name ?? "All" }));
    exportToExcel(out, `attendance-${date}`, "Daily");
  }

  const stats = {
    present: visible.filter((s) => records[s.id] === "present").length,
    late: visible.filter((s) => records[s.id] === "late").length,
    absent: visible.filter((s) => records[s.id] === "absent").length,
    unmarked: visible.filter((s) => !records[s.id]).length,
  };

  const onlyClass = classFilter === "all" ? null : classFilter;
  const start = subject?.start_time ?? (onlyClass ? starts[onlyClass] : null);
  // attendance saved more than 2 hours after the class starts counts as marked late
  const limitFor = (cls: string) =>
    starts[cls] ? new Date(new Date(`${date}T${starts[cls]}`).getTime() + 2 * 3600_000) : null;
  const limit = subject?.start_time
    ? new Date(new Date(`${date}T${subject.start_time}`).getTime() + 2 * 3600_000)
    : onlyClass ? limitFor(onlyClass) : null;

  return (
    <AppShell
      title={onlyClass ?? "Attendance"}
      back={!!Route.useSearch().class}
      actions={
        <Button variant="outline" size="sm" onClick={doExport} disabled={!students.length}>
          <Download className="mr-2 h-4 w-4" /> Export
        </Button>
      }
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 border-b pb-2">
          <input
            type="date"
            aria-label="Date"
            value={date}
            max={format(new Date(), "yyyy-MM-dd")}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="bg-transparent text-lg"
          />
          <span className="text-lg">{start ? clock(start) : "Time not set"}</span>
        </div>
        {!!options.length && (
          <select
            aria-label="Subject"
            value={subject?.id ?? ""}
            onChange={(e) => setPicked(e.target.value)}
            className="h-11 w-full rounded-md border border-input bg-popover px-2"
          >
            <option value="">Whole class (no subject)</option>
            {options.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        )}
        {limit && (
          <p className="border-b pb-2 text-sm">
            The time limit is {format(limit, "hh:mm a 'on' MMM dd, yyyy")}. Attendance taken later
            will be considered as Marked Late.
          </p>
        )}
        {waiting > 0 && (
          <p role="status" className="rounded-lg bg-warning/20 px-4 py-2 text-sm">
            {waiting} marks saved on this phone. They will be sent when internet is back.
          </p>
        )}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-11 pl-11"
              placeholder="Search students by name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Filter" className="relative">
                <SlidersHorizontal className="h-6 w-6" />
                {(show !== "all" || onlyClass) && (
                  <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-primary" />
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 space-y-3">
              <label className="grid gap-1 text-sm">
                Class
                <select
                  className={box}
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                >
                  <option value="all">All classes</option>
                  {classes.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                Show
                <select className={box} value={show} onChange={(e) => setShow(e.target.value)}>
                  <option value="all">All students</option>
                  <option value="unmarked">Not marked</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                </select>
              </label>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => markAll("present")}
              >
                Mark all present
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => markAll("absent")}
              >
                Mark all absent
              </Button>
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex flex-wrap gap-4 px-1 text-sm">
          <Stat label="Present" value={stats.present} tone="text-success" />
          <Stat label="Late" value={stats.late} tone="text-warning" />
          <Stat label="Absent" value={stats.absent} tone="text-destructive" />
          <Stat label="Unmarked" value={stats.unmarked} tone="text-muted-foreground" />
        </div>

        {loading ? (
          <p className="p-4 text-muted-foreground">Loading…</p>
        ) : !visible.length ? (
          <p className="p-4 text-center text-muted-foreground">No students to show.</p>
        ) : (
          visible.map((s) => {
            const status = records[s.id];
            const lim = limitFor(s.class_section);
            const late = status && lim && markedAt[s.id] && new Date(markedAt[s.id]) > lim;
            const link = status === "absent" ? absentMessageLink(s, date) : null;
            return (
              <Card key={s.id} data-student={s.name} className="flex items-center gap-2 px-2 py-1.5">
                <StudentAvatar photo={s.photo} small />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium uppercase">{s.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {s.roll_number}
                    {late && <span className="text-destructive"> · Marked late</span>}
                  </p>
                </div>
                {link && (
                  <a href={link} target="_blank" rel="noreferrer" title="Tell parent on WhatsApp"
                    aria-label={`WhatsApp parent of ${s.name}`} className="p-1 text-success">
                    <MessageCircle className="h-5 w-5" />
                  </a>
                )}
                {(["present", "late", "absent"] as const).map((st) => (
                  <button
                    key={st}
                    aria-label={st}
                    aria-pressed={status === st}
                    onClick={() => save([s], st)}
                    className={cn(
                      "h-8 w-8 shrink-0 rounded-full border bg-card text-xs font-semibold",
                      status === st && st === "present" && "border-success bg-success text-success-foreground",
                      status === st && st === "late" && "bg-warning text-warning-foreground",
                      status === st && st === "absent" && "border-destructive bg-destructive text-destructive-foreground",
                    )}
                  >
                    {st[0].toUpperCase()}
                  </button>
                ))}
              </Card>
            );
          })
        )}
      </div>
    </AppShell>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className={cn("font-serif text-xl", tone)}>{value}</span>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}
