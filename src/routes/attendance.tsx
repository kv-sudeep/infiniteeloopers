import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Download, Search, MessageCircle, SlidersHorizontal, Check, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth/AuthGate";
import { cached, pendingMarks, queueMarks, syncMarks, type Mark } from "@/lib/offline";
import { absentMessageLink } from "@/lib/whatsapp";
import type { AttendanceStatus, AttendanceRecord, Student } from "@/lib/types";
import { exportToExcel, buildDailyExport } from "@/lib/export";
import { StudentAvatar } from "@/components/Avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { clock } from "@/lib/timetable";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/attendance")({
  head: () => ({ meta: [{ title: "Attendance — SLR Tuition" }] }),
  validateSearch: (s: Record<string, unknown>): { class?: string } =>
    typeof s.class === "string" ? { class: s.class } : {},
  component: AttendancePage,
});

const box = "h-9 rounded-md border border-input bg-popover px-2 text-sm";

function AttendancePage() {
  const { userId } = useAuth();
  const [waiting, setWaiting] = useState(() => pendingMarks(userId).length);
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const [markedAt, setMarkedAt] = useState<Record<string, string>>({});
  const [starts, setStarts] = useState<Record<string, string | null>>({});
  const [show, setShow] = useState("all");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>(Route.useSearch().class ?? "all");

  async function load() {
    setLoading(true);
    const [s, a, c] = await Promise.all([
      cached<Student>("students", supabase.from("students").select("*").order("roll_number")),
      cached<AttendanceRecord>(
        `attendance:${date}`,
        supabase.from("attendance").select("*").eq("date", date),
      ),
      cached<{ name: string; start_time: string | null }>(
        "class-times",
        supabase.from("classes").select("name, start_time"),
      ),
    ]);
    setStarts(Object.fromEntries(c.data.map((x) => [x.name, x.start_time])));
    const times: Record<string, string> = {};
    a.data.forEach((r) => (times[r.student_id] = r.marked_at));
    pendingMarks(userId)
      .filter((m) => m.date === date)
      .forEach((m) => (times[m.student_id] = m.marked_at));
    setMarkedAt(times);
    if (s.error) toast.error(s.error);
    setStudents(s.data);
    const map: Record<string, AttendanceStatus> = {};
    a.data.forEach((r) => {
      map[r.student_id] = r.status;
    });
    // marks still waiting to be sent win over the server copy
    pendingMarks(userId)
      .filter((m) => m.date === date)
      .forEach((m) => (map[m.student_id] = m.status));
    setRecords(map);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [date]);

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => s.class_section))).sort(),
    [students],
  );

  const visible = students.filter((s) => {
    if (classFilter !== "all" && s.class_section !== classFilter) return false;
    if (show !== "all" && (records[s.id] ?? "unmarked") !== show) return false;
    const q = search.toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.roll_number.toLowerCase().includes(q);
  });

  /** Saves on the phone first, then sends. Works without internet. */
  async function save(list: Student[], status: AttendanceStatus) {
    const marked_at = new Date().toISOString();
    const marks: Mark[] = list.map((s) => ({ student_id: s.id, date, status, marked_at }));
    setRecords((prev) => ({ ...prev, ...Object.fromEntries(list.map((s) => [s.id, status])) }));
    queueMarks(userId, marks);
    setMarkedAt((prev) => ({ ...prev, ...Object.fromEntries(list.map((s) => [s.id, marked_at])) }));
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
    }));
    exportToExcel(buildDailyExport(students, recs, date), `attendance-${date}`, "Daily");
  }

  const stats = {
    present: visible.filter((s) => records[s.id] === "present").length,
    late: visible.filter((s) => records[s.id] === "late").length,
    absent: visible.filter((s) => records[s.id] === "absent").length,
    unmarked: visible.filter((s) => !records[s.id]).length,
  };

  const onlyClass = classFilter === "all" ? null : classFilter;
  const start = onlyClass ? starts[onlyClass] : null;
  // attendance saved more than 2 hours after the class starts counts as marked late
  const limitFor = (cls: string) =>
    starts[cls] ? new Date(new Date(`${date}T${starts[cls]}`).getTime() + 2 * 3600_000) : null;
  const limit = onlyClass ? limitFor(onlyClass) : null;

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
              <Card
                key={s.id}
                data-student={s.name}
                className="flex flex-wrap items-start gap-2 p-3"
              >
                <StudentAvatar photo={s.photo} small />
                <div className="min-w-0 flex-1">
                  <p className="font-medium uppercase">{s.name}</p>
                  <p className="text-muted-foreground">{s.roll_number}</p>
                  <p className="text-muted-foreground">{s.place || "---"}</p>
                  <p className="truncate text-muted-foreground">{s.email || "---"}</p>
                  {late && <p className="text-xs text-destructive">Marked late</p>}
                  {link && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`WhatsApp parent of ${s.name}`}
                      className="mt-1 inline-flex items-center gap-1 text-sm text-success"
                    >
                      <MessageCircle className="h-4 w-4" /> Tell parent
                    </a>
                  )}
                </div>
                <div className="flex gap-1.5 self-center text-center text-xs text-muted-foreground">
                  {(["present", "absent"] as const).map((st) => (
                    <div key={st}>
                      <button
                        aria-label={st}
                        aria-pressed={status === st}
                        onClick={() => save([s], st)}
                        className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-full border bg-card",
                          status === st &&
                            (st === "present"
                              ? "border-success bg-success text-success-foreground"
                              : "border-destructive bg-destructive text-destructive-foreground"),
                        )}
                      >
                        {status === st &&
                          (st === "present" ? (
                            <Check className="h-5 w-5" />
                          ) : (
                            <X className="h-5 w-5" />
                          ))}
                      </button>
                      <p className="mt-1 capitalize">{st}</p>
                    </div>
                  ))}
                  <div>
                    <select
                      aria-label="Other"
                      value={status === "late" ? "late" : ""}
                      onChange={(e) => e.target.value === "late" && save([s], "late")}
                      className={cn(
                        "h-10 w-[4.5rem] rounded-full border bg-card px-1 text-sm",
                        status === "late" && "bg-warning text-warning-foreground",
                      )}
                    >
                      <option value="">Select</option>
                      <option value="late">Late</option>
                    </select>
                    <p className="mt-1">Other</p>
                  </div>
                </div>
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
