import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Download, CalendarIcon, Search, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth/AuthGate";
import { cached, pendingMarks, queueMarks, syncMarks, type Mark } from "@/lib/offline";
import { absentMessageLink } from "@/lib/whatsapp";
import type { AttendanceStatus, AttendanceRecord, Student } from "@/lib/types";
import { exportToExcel, buildDailyExport } from "@/lib/export";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/attendance")({
  head: () => ({ meta: [{ title: "Attendance — SLR Tuition" }] }),
  validateSearch: (s: Record<string, unknown>): { class?: string } =>
    typeof s.class === "string" ? { class: s.class } : {},
  component: AttendancePage,
});

function AttendancePage() {
  const { userId } = useAuth();
  const [waiting, setWaiting] = useState(() => pendingMarks(userId).length);
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<string>(Route.useSearch().class ?? "all");

  async function load() {
    setLoading(true);
    const [s, a] = await Promise.all([
      cached<Student>("students", supabase.from("students").select("*").order("roll_number")),
      cached<AttendanceRecord>(
        `attendance:${date}`,
        supabase.from("attendance").select("*").eq("date", date),
      ),
    ]);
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
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.roll_number.toLowerCase().includes(q)
    );
  });

  /** Saves on the phone first, then sends. Works without internet. */
  async function save(list: Student[], status: AttendanceStatus) {
    const marked_at = new Date().toISOString();
    const marks: Mark[] = list.map((s) => ({ student_id: s.id, date, status, marked_at }));
    setRecords((prev) => ({ ...prev, ...Object.fromEntries(list.map((s) => [s.id, status])) }));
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
    const recs: AttendanceRecord[] = Object.entries(records).map(
      ([student_id, status]) => ({
        id: "",
        student_id,
        date,
        status,
        marked_at: "",
      }),
    );
    exportToExcel(
      buildDailyExport(students, recs, date),
      `attendance-${date}`,
      "Daily",
    );
  }

  const stats = {
    present: visible.filter((s) => records[s.id] === "present").length,
    late: visible.filter((s) => records[s.id] === "late").length,
    absent: visible.filter((s) => records[s.id] === "absent").length,
    unmarked: visible.filter((s) => !records[s.id]).length,
  };

  return (
    <AppShell
      title="Attendance"
      actions={
        <Button variant="outline" size="sm" onClick={doExport} disabled={!students.length}>
          <Download className="mr-2 h-4 w-4" /> Export day
        </Button>
      }
    >
      <div className="space-y-5">
        {waiting > 0 && (
          <p role="status" className="rounded-lg bg-warning/20 px-4 py-2 text-sm">
            {waiting} marks saved on this phone. They will be sent when internet is back.
          </p>
        )}
        <Card className="border-border/60 p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground">Date</label>
              <div className="relative">
                <CalendarIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="date"
                  value={date}
                  max={format(new Date(), "yyyy-MM-dd")}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-44 pl-9"
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground">Class</label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All classes</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grow gap-1.5">
              <label className="text-xs text-muted-foreground">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Name or roll number"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => markAll("present")}>
                Mark all present
              </Button>
              <Button variant="outline" size="sm" onClick={() => markAll("absent")}>
                Mark all absent
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-4 border-t pt-4 text-sm">
            <Stat label="Present" value={stats.present} tone="text-success" />
            <Stat label="Late" value={stats.late} tone="text-warning" />
            <Stat label="Absent" value={stats.absent} tone="text-destructive" />
            <Stat
              label="Unmarked"
              value={stats.unmarked}
              tone="text-muted-foreground"
            />
          </div>
        </Card>

        <Card className="overflow-hidden border-border/60 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Roll</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Class</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-muted-foreground">
                    No students. Add some on the Students page first.
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((s) => {
                  const status = records[s.id];
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono text-sm">{s.roll_number}</TableCell>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{s.class_section}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1.5">
                          {status === "absent" &&
                            (absentMessageLink(s, date) ? (
                              <a
                                href={absentMessageLink(s, date)!}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`WhatsApp parent of ${s.name}`}
                                title="Send WhatsApp to parent"
                                className="flex h-8 w-8 items-center justify-center rounded-md border text-success"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">No phone</span>
                            ))}
                          <StatusButton
                            label="P"
                            active={status === "present"}
                            tone="success"
                            onClick={() => save([s], "present")}
                          />
                          <StatusButton
                            label="L"
                            active={status === "late"}
                            tone="warning"
                            onClick={() => save([s], "late")}
                          />
                          <StatusButton
                            label="A"
                            active={status === "absent"}
                            tone="destructive"
                            onClick={() => save([s], "absent")}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>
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

function StatusButton({
  label,
  active,
  tone,
  onClick,
}: {
  label: string;
  active: boolean;
  tone: "success" | "warning" | "destructive";
  onClick: () => void;
}) {
  const styles = {
    success: active
      ? "bg-success text-success-foreground border-success"
      : "hover:bg-success/10 hover:border-success/30 hover:text-success",
    warning: active
      ? "bg-warning text-warning-foreground border-warning"
      : "hover:bg-warning/15 hover:border-warning/40 hover:text-warning",
    destructive: active
      ? "bg-destructive text-destructive-foreground border-destructive"
      : "hover:bg-destructive/10 hover:border-destructive/30 hover:text-destructive",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 w-9 rounded-md border border-border text-sm font-semibold transition-colors",
        styles[tone],
      )}
    >
      {label}
    </button>
  );
}