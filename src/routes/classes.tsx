import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/auth/AuthGate";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/classes")({
  head: () => ({ meta: [{ title: "Classes — SLR Tuition" }] }),
  component: ClassesPage,
});

type Row = { id: string; name: string; students: { count: number }[] };

function ClassesPage() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("classes")
      .select("id, name, students(count)")
      .order("name");
    if (error) toast.error(error.message);
    else setRows(data as unknown as Row[]);
  }
  useEffect(() => {
    void load();
  }, []);

  function done(error: { code?: string; message: string } | null, ok: string) {
    if (error) toast.error(error.code === "23505" ? "Class already exists" : error.message);
    else {
      toast.success(ok);
      void load();
    }
    return !error;
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.from("classes").insert({ name: name.trim() });
    if (done(error, "Class added")) setName("");
  }

  async function rename(c: Row) {
    const next = window.prompt("New class name", c.name)?.trim();
    if (!next || next === c.name) return;
    const { error } = await supabase.from("classes").update({ name: next }).eq("id", c.id);
    done(error, "Class renamed");
  }

  async function remove(c: Row) {
    if (c.students[0]?.count) {
      toast.error("Move or delete this class's students first");
      return;
    }
    if (!window.confirm(`Delete class ${c.name}?`)) return;
    const { error } = await supabase.from("classes").delete().eq("id", c.id);
    done(error, "Class deleted");
  }

  return (
    <AppShell title="Classes">
      <div className="space-y-4">
        {isAdmin && (
          <form onSubmit={add} className="flex max-w-md gap-2">
            <Input
              placeholder="New class, e.g. 8th A"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit">
              <Plus className="mr-2 h-4 w-4" /> Add class
            </Button>
          </form>
        )}
        {!rows.length && <p className="text-muted-foreground">No classes yet.</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <Card key={c.id} className="glass flex items-center justify-between p-4">
              <Link to="/students" className="min-w-0">
                <p className="truncate font-serif text-xl">{c.name}</p>
                <p className="text-sm text-muted-foreground">
                  {c.students[0]?.count ?? 0} students
                </p>
              </Link>
              {isAdmin && (
                <div className="flex shrink-0">
                  <Button variant="ghost" size="icon" aria-label="Rename" onClick={() => rename(c)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => remove(c)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
