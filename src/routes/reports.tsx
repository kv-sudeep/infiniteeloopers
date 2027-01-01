import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format, subDays } from "date-fns";
import { Download, TrendingDown, Trophy } from "lucide-react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import { oneRowPerDay } from "@/lib/attendance";
import { supabase } from "@/integrations/supabase/client";
import type { AttendanceRecord, Student } from "@/lib/types";
import { exportToExcel, buildRangeExport } from "@/lib/export";

export const Route = createFileRoute("/reports")({
  head: () => ({ meta: [{ title: "Reports — SLR Tuition" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const [from, setFrom] = useState(format(subDays(new Date(), 30), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [classFilter, setClassFilter] = useState("all");
  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const [s, a] = await Promise.all([
      supabase.from("students").select("*").order("roll_number"),
      supabase
        .from("attendance")
        .select("*")
        .gte("date", from)
        .lte("date", to),
    ]);
    setStudents((s.data ?? []) as Student[]);
    setRecords(oneRowPerDay((a.data ?? []) as AttendanceRecord[]));
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [from, to]);

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => s.class_section))).sort(),
    [students],
  );

  const filteredStudents = useMemo(
    () =>
      classFilter === "all"
        ? students
        : students.filter((s) => s.class_section === classFilter),
    [students, classFilter],
  );

  const dateList = useMemo(() => {
    const out: string[] = [];
    const f = new Date(from);
    const t = new Date(to);
    for (let d = new Date(f); d <= t; d.setDate(d.getDate() + 1)) {
      out.push(format(d, "yyyy-MM-dd"));
    }
    return out;
  }, [from, to]);

  const studentRows = useMemo(() => {
    return filteredStudents
      .map((s) => {
        const recs = records.filter((r) => r.student_id === s.id);
        const present = recs.filter(
          (r) => r.status === "present" || r.status === "late",
        ).length;
        const total = dateList.length;
        const pct = total ? Math.round((present / total) * 100) : 0;
        return { student: s, present, total, pct };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [filteredStudents, records, dateList]);

  const top5 = studentRows.slice(0, 5);
  const low = studentRows.filter((r) => r.pct < 75).slice(0, 5);

  const trendData = useMemo(
    () =>
      dateList.map((d) => {
        const dayRecs = records.filter((r) => r.date === d);
        const filtered = dayRecs.filter((r) =>
          filteredStudents.some((s) => s.id === r.student_id),
        );
        const present = filtered.filter(
          (r) => r.status === "present" || r.status === "late",
        ).length;
        const pct = filteredStudents.length
          ? Math.round((present / filteredStudents.length) * 100)
          : 0;
        return { date: format(new Date(d), "MMM d"), pct };
      }),
    [dateList, records, filteredStudents],
  );

  function exportRange() {
    const filteredRecs = records.filter((r) =>
      filteredStudents.some((s) => s.id === r.student_id),
    );
    if (!filteredRecs.length) {
      toast.error("No records in this range");
      return;
    }
    exportToExcel(
      buildRangeExport(filteredStudents, filteredRecs),
      `attendance-${from}-to-${to}`,
      "Range",
    );
  }

  return (
    <AppShell
      title="Reports"
      actions={
        <Button variant="outline" size="sm" onClick={exportRange}>
          <Download className="mr-2 h-4 w-4" /> Export range
        </Button>
      }
    >
      <div className="space-y-5">
        <Card className="border-border/60 p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground">From</label>
              <Input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className="w-44"
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground">To</label>
              <Input
                type="date"
                value={to}
                min={from}
                max={format(new Date(), "yyyy-MM-dd")}
                onChange={(e) => setTo(e.target.value)}
                className="w-44"
              />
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
          </div>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Attendance trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                    }}
                    formatter={(v: number) => [`${v}%`, "Attendance"]}
                  />
                  <Bar isAnimationActive={false} dataKey="pct" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <Trophy className="h-4 w-4 text-warning" /> Top attendance
              </CardTitle>
            </CardHeader>
            <CardContent>
              {top5.length === 0 ? (
                <p className="text-sm text-muted-foreground">No data yet.</p>
              ) : (
                <ul className="space-y-2">
                  {top5.map((r) => (
                    <li
                      key={r.student.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>
                        {r.student.name}{" "}
                        <span className="text-muted-foreground">
                          · {r.student.roll_number}
                        </span>
                      </span>
                      <Badge className="bg-success text-success-foreground">{r.pct}%</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <TrendingDown className="h-4 w-4 text-destructive" /> At risk (&lt; 75%)
              </CardTitle>
            </CardHeader>
            <CardContent>
              {low.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Everyone is above 75%. 🎉
                </p>
              ) : (
                <ul className="space-y-2">
                  {low.map((r) => (
                    <li
                      key={r.student.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>
                        {r.student.name}{" "}
                        <span className="text-muted-foreground">
                          · {r.student.roll_number}
                        </span>
                      </span>
                      <Badge variant="destructive">{r.pct}%</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="overflow-hidden border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Student-wise attendance
            </CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Roll</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Days present</TableHead>
                <TableHead className="text-right">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : studentRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    No students.
                  </TableCell>
                </TableRow>
              ) : (
                studentRows.map((r) => (
                  <TableRow key={r.student.id}>
                    <TableCell className="font-mono text-sm">
                      {r.student.roll_number}
                    </TableCell>
                    <TableCell className="font-medium">{r.student.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.student.class_section}
                    </TableCell>
                    <TableCell className="text-right">
                      {r.present} / {r.total}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        className={
                          r.pct >= 75
                            ? "bg-success text-success-foreground"
                            : r.pct >= 50
                              ? "bg-warning text-warning-foreground"
                              : "bg-destructive text-destructive-foreground"
                        }
                      >
                        {r.pct}%
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    </AppShell>
  );
}