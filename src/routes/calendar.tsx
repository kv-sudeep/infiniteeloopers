import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  addMonths, eachDayOfInterval, endOfMonth, format, getDay, isSameDay, startOfMonth,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";
import { DAYS, timing, type ClassRow } from "@/lib/timetable";

export const Route = createFileRoute("/calendar")({
  head: () => ({ meta: [{ title: "Calendar — SLR Tuition" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [picked, setPicked] = useState(() => new Date());
  const [classes, setClasses] = useState<ClassRow[]>([]);

  useEffect(() => {
    void cached<ClassRow>(
      "timetable",
      supabase.from("classes").select("id, name, days, start_time, end_time").order("start_time"),
    ).then(({ data }) => setClasses(data));
  }, []);

  const days = eachDayOfInterval({ start: month, end: endOfMonth(month) });
  const list = classes.filter((c) => c.days.includes(getDay(picked)));
  const future = picked > new Date();

  return (
    <AppShell title="Calendar">
      <Card className="p-3">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <p className="font-semibold">{format(month, "MMMM yyyy")}</p>
          <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {DAYS.map((d) => (
            <span key={d} className="py-1 text-xs text-muted-foreground">{d}</span>
          ))}
          {Array.from({ length: getDay(month) }, (_, i) => <span key={i} />)}
          {days.map((d) => {
            const on = isSameDay(d, picked);
            const hasClass = classes.some((c) => c.days.includes(getDay(d)));
            return (
              <button
                key={d.toISOString()}
                aria-pressed={on}
                aria-label={format(d, "d MMMM yyyy")}
                onClick={() => setPicked(d)}
                className={`rounded-lg py-1.5 ${on ? "bg-primary text-primary-foreground" : isSameDay(d, new Date()) ? "border border-primary" : ""}`}
              >
                {d.getDate()}
                <span className={`mx-auto block h-1 w-1 rounded-full ${hasClass ? "bg-current" : ""}`} />
              </button>
            );
          })}
        </div>
      </Card>
      <h2 className="py-2 font-semibold">{format(picked, "EEEE, dd MMM")}</h2>
      {!list.length && <p className="text-sm text-muted-foreground">No classes on this day.</p>}
      <div className="space-y-2">
        {list.map((c) => {
          const card = (
            <Card className="p-3">
              <p className="font-medium">{c.name}</p>
              <p className="text-sm text-muted-foreground">{timing(c)}</p>
            </Card>
          );
          return future ? (
            <div key={c.id}>{card}</div>
          ) : (
            <Link key={c.id} to="/attendance" className="block"
              search={{ class: c.name, date: format(picked, "yyyy-MM-dd") }}>
              {card}
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
