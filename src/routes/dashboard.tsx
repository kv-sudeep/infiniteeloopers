import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Users,
  ClipboardCheck,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { oneRowPerDay } from "@/lib/attendance";
import { supabase } from "@/integrations/supabase/client";
import type { Student, AttendanceRecord } from "@/lib/types";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [{ title: "Dashboard — SLR Tuition" }],
  }),
  component: Dashboard,
});

function Dashboard() {
  const today = format(new Date(), "yyyy-MM-dd");
  const [students, setStudents] = useState<Student[]>([]);
  const [todayRecords, setTodayRecords] = useState<AttendanceRecord[]>([]);
  const [last7, setLast7] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const since = format(new Date(Date.now() - 6 * 86400000), "yyyy-MM-dd");
      const [s, t, w] = await Promise.all([
        supabase.from("students").select("*"),
        supabase.from("attendance").select("*").eq("date", today),
        supabase.from("attendance").select("*").gte("date", since),
      ]);
      setStudents((s.data ?? []) as Student[]);
      setTodayRecords(oneRowPerDay((t.data ?? []) as AttendanceRecord[]));
      setLast7(oneRowPerDay((w.data ?? []) as AttendanceRecord[]));
      setLoading(false);
    })();
  }, [today]);

  const present = todayRecords.filter((r) => r.status === "present").length;
  const late = todayRecords.filter((r) => r.status === "late").length;
  const absent = students.length - present - late;
  const pct = students.length
    ? Math.round(((present + late) / students.length) * 100)
    : 0;

  const chartData = useMemo(() => {
    const days: { date: string; label: string; pct: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = format(d, "yyyy-MM-dd");
      const dayRecords = last7.filter((r) => r.date === key);
      const dPresent = dayRecords.filter(
        (r) => r.status === "present" || r.status === "late",
      ).length;
      const dPct = students.length
        ? Math.round((dPresent / students.length) * 100)
        : 0;
      days.push({ date: key, label: format(d, "EEE"), pct: dPct });
    }
    return days;
  }, [last7, students.length]);

  const stats = [
    {
      label: "Total Students",
      value: students.length,
      icon: Users,
      tone: "text-primary bg-secondary",
    },
    {
      label: "Present Today",
      value: present,
      icon: ClipboardCheck,
      tone: "text-success bg-success/10",
    },
    {
      label: "Absent Today",
      value: Math.max(absent, 0),
      icon: AlertCircle,
      tone: "text-destructive bg-destructive/10",
    },
    {
      label: "Attendance %",
      value: `${pct}%`,
      icon: TrendingUp,
      tone: "text-warning bg-warning/15",
    },
  ];

  return (
    <AppShell title="Dashboard">
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">
            {format(new Date(), "EEEE, MMMM d, yyyy")}
          </p>
          <h2 className="mt-1 font-serif text-3xl tracking-tight">
            Welcome back
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="border-border/60 shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{s.label}</p>
                    <p className="mt-2 font-serif text-3xl">
                      {loading ? <Skeleton className="h-9 w-16" /> : s.value}
                    </p>
                  </div>
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${s.tone}`}
                  >
                    <s.icon className="h-5 w-5" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2 border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="font-serif text-xl">
                Last 7 days attendance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                    />
                    <XAxis
                      dataKey="label"
                      stroke="var(--muted-foreground)"
                      fontSize={12}
                    />
                    <YAxis
                      stroke="var(--muted-foreground)"
                      fontSize={12}
                      domain={[0, 100]}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        color: "var(--foreground)",
                      }}
                      formatter={(v: number) => [`${v}%`, "Attendance"]}
                    />
                    <Bar isAnimationActive={false} dataKey="pct" radius={[6, 6, 0, 0]}>
                      {chartData.map((d, i) => (
                        <Cell
                          key={i}
                          fill={
                            d.pct >= 75
                              ? "var(--success)"
                              : d.pct >= 50
                                ? "var(--warning)"
                                : "var(--destructive)"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60 shadow-sm">
            <CardHeader>
              <CardTitle className="font-serif text-xl">
                Today's breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Row label="Present" value={present} tone="bg-success" />
              <Row label="Late" value={late} tone="bg-warning" />
              <Row
                label="Absent"
                value={Math.max(absent, 0)}
                tone="bg-destructive"
              />
              <div className="border-t pt-4">
                <p className="text-xs text-muted-foreground">
                  Marked: {todayRecords.length} / {students.length}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className={`h-2.5 w-2.5 rounded-full ${tone}`} />
        <span className="text-sm">{label}</span>
      </div>
      <span className="font-serif text-lg">{value}</span>
    </div>
  );
}
