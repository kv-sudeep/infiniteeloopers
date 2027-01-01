import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/components/auth/AuthGate";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";
import type { Subject } from "@/lib/types";
import { DAYS, timing, type ClassRow } from "@/lib/timetable";

export const Route = createFileRoute("/classes")({
  head: () => ({ meta: [{ title: "Classroom — SLR Tuition" }] }),
  component: ClassesPage,
});

type Row = ClassRow & { students: { count: number }[] };
const blank = { id: "", name: "", days: [] as number[], start_time: "", end_time: "" };

function ClassesPage() {
  const { role, userId } = useAuth();
  const isAdmin = role === "admin";
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<typeof blank | null>(null);

  async function load() {
    const { data, error } = await cached<Row>(
      "classroom",
      supabase.from("classes").select("id, name, days, start_time, end_time, students(count)").order("name"),
    );
    if (error) toast.error(error);
    setRows(data);
    const s = await cached<Subject>("classroom-subjects", supabase.from("subjects").select("*").order("name"));
    setSubjects(s.data);
  }
  useEffect(() => {
    void load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !form.name.trim()) return;
    const values = {
      name: form.name.trim(),
      days: form.days,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
    };
    const { error } = form.id
      ? await supabase.from("classes").update(values).eq("id", form.id)
      : await supabase.from("classes").insert(values);
    if (error) {
      toast.error(error.code === "23505" ? "Class already exists" : error.message);
      return;
    }
    setForm(null);
    void load();
  }

  async function remove(c: Row) {
    if (c.students[0]?.count) {
      toast.error("Move or delete this class's students first");
      return;
    }
    if (!window.confirm(`Delete class ${c.name} and its posts?`)) return;
    const { error } = await supabase.from("classes").delete().eq("id", c.id);
    if (error) toast.error(error.message);
    else void load();
  }

  const q = search.toLowerCase();
  const shown = rows.filter((c) => c.name.toLowerCase().includes(q));
  const classOf = (id: string) => rows.find((c) => c.id === id)?.name ?? "";
  const shownSubjects = subjects.filter((s) =>
    (isAdmin || s.teacher_id === userId) &&
    `${s.name} ${classOf(s.class_id)} ${s.teacher_name ?? ""}`.toLowerCase().includes(q));

  return (
    <AppShell title="Classroom">
      <div className="space-y-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-12 bg-card pl-11" placeholder="Search by subject, class, teacher…" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!!shownSubjects.length && <h2 className="font-semibold text-muted-foreground">Subjects</h2>}
        {shownSubjects.map((s) => (
          <Link key={s.id} to="/subject/$id" params={{ id: s.id }} className="block">
            <Card className="p-4">
              <p className="truncate text-lg font-medium">{s.name}</p>
              <p className="text-sm text-muted-foreground">
                {classOf(s.class_id)} · {s.teacher_name ?? "No teacher yet"}
              </p>
            </Card>
          </Link>
        ))}
        <h2 className="font-semibold text-muted-foreground">Classes</h2>
        {isAdmin && (
          <Button onClick={() => setForm(blank)}>
            <Plus className="mr-2 h-4 w-4" /> Add class
          </Button>
        )}
        {!shown.length && <p className="p-4 text-center text-muted-foreground">No classes.</p>}
        {shown.map((c) => (
          <Card key={c.id} className="flex items-center gap-2 p-4">
            <Link to="/class/$id" params={{ id: c.id }} className="min-w-0 flex-1">
              <p className="truncate text-lg font-medium">{c.name}</p>
              <p className="text-sm text-muted-foreground">
                {c.students[0]?.count ?? 0} students · {timing(c)}
              </p>
            </Link>
            {isAdmin && (
              <>
                <Button variant="ghost" size="icon" aria-label="Edit class"
                  onClick={() => setForm({ id: c.id, name: c.name, days: c.days,
                    start_time: c.start_time?.slice(0, 5) ?? "", end_time: c.end_time?.slice(0, 5) ?? "" })}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Delete class" onClick={() => remove(c)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </>
            )}
          </Card>
        ))}
      </div>

      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit class" : "Add class"}</DialogTitle>
          </DialogHeader>
          {form && (
            <form onSubmit={save} className="space-y-3">
              <Input required placeholder="Class name, e.g. 8th A" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Label>Class days</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((d, i) => (
                  <Button key={d} type="button" size="sm" aria-pressed={form.days.includes(i)}
                    variant={form.days.includes(i) ? "default" : "outline"}
                    onClick={() => setForm({ ...form, days: form.days.includes(i)
                      ? form.days.filter((x) => x !== i) : [...form.days, i].sort() })}>
                    {d}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="from">Starts</Label>
                  <Input id="from" type="time" value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="to">Ends</Label>
                  <Input id="to" type="time" value={form.end_time}
                    onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
                </div>
              </div>
              <Button type="submit" className="w-full">Save</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
