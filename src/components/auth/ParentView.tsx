import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { Posts } from "@/components/Posts";
import type { AttendanceRecord, Student } from "@/lib/types";
import { ChangePassword } from "./ChangePassword";
import { useAuth } from "./AuthGate";

export function ParentView() {
  const { signOut } = useAuth();
  const [students, setStudents] = useState<Student[] | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);

  useEffect(() => {
    void (async () => {
      const [s, a] = await Promise.all([
        supabase.from("students").select("*").order("name"),
        supabase.from("attendance").select("*").order("date", { ascending: false }),
      ]);
      setStudents((s.data ?? []) as Student[]);
      setRecords((a.data ?? []) as AttendanceRecord[]);
    })();
  }, []);

  return (
    <div className="mx-auto min-h-screen max-w-lg space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-2xl">SLR Tuition</h1>
        <Button size="sm" variant="outline" onClick={signOut}>
          Sign out
        </Button>
      </div>
      {students === null ? (
        <p>Loading…</p>
      ) : !students.length ? (
        <Card className="p-4">Your record is not linked yet. Please ask the admin.</Card>
      ) : (
        students.map((s) => {
          const mine = records.filter((r) => r.student_id === s.id);
          const came = mine.filter((r) => r.status !== "absent").length;
          return (
            <Card key={s.id} className="space-y-2 p-4">
              <p className="font-serif text-xl">{s.name}</p>
              <p className="text-sm text-muted-foreground">
                Class {s.class_section} · Roll {s.roll_number}
              </p>
              <p className="text-3xl font-semibold">
                {mine.length ? `${Math.round((came / mine.length) * 100)}%` : "—"}
              </p>
              <p className="text-sm text-muted-foreground">
                Attended {came} of {mine.length} marked days
              </p>
              <ul className="divide-y text-sm">
                {mine.slice(0, 30).map((r) => (
                  <li key={r.date} className="flex justify-between py-2">
                    <span>{format(parseISO(r.date), "EEE, dd MMM")}</span>
                    <span
                      className={r.status === "absent" ? "text-destructive" : "text-foreground"}
                    >
                      {r.status.toUpperCase()}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })
      )}
      <h2 className="pt-2 text-lg font-semibold">Notices</h2>
      <Posts />
      <details>
        <summary className="py-2 font-semibold">Change password</summary>
        <ChangePassword onDone={() => {}} />
      </details>
    </div>
  );
}
