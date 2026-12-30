import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";
import { DAYS, timing, type ClassRow } from "@/lib/timetable";

export const Route = createFileRoute("/today")({
  head: () => ({ meta: [{ title: "Class Attendance — SLR Tuition" }] }),
  component: TodayPage,
});

function TodayPage() {
  const [classes, setClasses] = useState<ClassRow[] | null>(null);

  useEffect(() => {
    void cached<ClassRow>(
      "timetable",
      supabase.from("classes").select("id, name, days, start_time, end_time").order("start_time"),
    ).then(({ data, error }) => {
      if (error) toast.error(error);
      setClasses(data);
    });
  }, []);

  const today = new Date().getDay();
  const tomorrow = (today + 1) % 7;
  const all = classes ?? [];
  const sections = [
    { title: "Classes today", list: all.filter((c) => c.days.includes(today)) },
    { title: "Classes tomorrow", list: all.filter((c) => c.days.includes(tomorrow)) },
    { title: "Other classes", list: all.filter((c) => !c.days.includes(today) && !c.days.includes(tomorrow)) },
  ];

  return (
    <AppShell title="Class Attendance">
      {classes === null ? (
        <p className="p-4 text-muted-foreground">Loading…</p>
      ) : (
        sections.map((s) => (
          <section key={s.title} className="mb-4">
            <h2 className="py-2 text-center font-bold uppercase text-muted-foreground">{s.title}</h2>
            {!s.list.length && <p className="text-center text-sm text-muted-foreground">No classes</p>}
            <div className="space-y-2">
              {s.list.map((c) => (
                <Link key={c.id} to="/attendance" search={{ class: c.name }} className="block">
                  <Card className="p-4">
                    <p className="text-xl">{c.name}</p>
                    <p className="text-muted-foreground">
                      {s.title === "Other classes" && c.days.length
                        ? `${c.days.map((d) => DAYS[d]).join(", ")} · `
                        : ""}
                      {timing(c)}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))
      )}
    </AppShell>
  );
}
