import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createLogin } from "@/lib/create-user";
import { Card } from "@/components/ui/card";
import { useAuth, type Role } from "@/components/auth/AuthGate";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/users")({
  head: () => ({ meta: [{ title: "Users — SLR Tuition" }] }),
  component: UsersPage,
});

type Profile = { id: string; email: string | null; full_name: string | null; role: Role };
type Kid = { id: string; name: string; roll_number: string };
type LinkRow = { parent_id: string; student_id: string };

const box = "rounded-md border border-input bg-background px-2 py-1.5 text-sm";

function UsersPage() {
  const { role, userId } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [students, setStudents] = useState<Kid[]>([]);
  const [links, setLinks] = useState<LinkRow[]>([]);

  async function load() {
    const [u, s, l] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at"),
      supabase.from("students").select("id, name, roll_number").order("name"),
      supabase.from("parent_students").select("*"),
    ]);
    const error = u.error ?? s.error ?? l.error;
    if (error) toast.error(error.message);
    setUsers((u.data ?? []) as Profile[]);
    setStudents(s.data ?? []);
    setLinks(l.data ?? []);
  }
  useEffect(() => {
    if (role === "admin") void load();
  }, [role]);

  const blank = { name: "", email: "", password: "", role: "teacher" as Role, student: "" };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const made = await createLogin(form.email.trim(), form.password, form.name.trim());
      const { error } = await supabase
        .from("profiles")
        .update({ role: form.role, full_name: form.name.trim(), must_change_password: true })
        .eq("id", made.id);
      if (error) throw new Error(error.message);
      if (form.role !== "teacher" && form.student) {
        const link = await supabase.from("parent_students").insert({ parent_id: made.id, student_id: form.student });
        if (link.error) throw new Error(link.error.message);
      }
      toast.success(made.needsConfirm ? "Added. They must confirm from their email first." : "User added");
      setForm(blank);
    } catch (err) {
      toast.error((err as Error).message);
    }
    setBusy(false);
    void load();
  }

  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await q;
    if (error) toast.error(error.message);
    void load();
  }

  if (role !== "admin") {
    return (
      <AppShell title="Users">
        <p>Only the admin can manage users.</p>
      </AppShell>
    );
  }

  return (
    <AppShell title="Users">
      <div className="grid max-w-2xl gap-3">
        <Card className="p-4">
          <form onSubmit={addUser} className="grid gap-2">
            <p className="font-semibold">Add teacher or student</p>
            <Input required placeholder="Name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input required type="email" placeholder="Email" autoComplete="off" value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input required minLength={8} placeholder="First password (8 or more)" autoComplete="off"
              value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <select className={box} aria-label="Role" value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
              <option value="parent">Parent</option>
            </select>
            {form.role !== "teacher" && (
              <select className={box} aria-label="Student record" required value={form.student}
                onChange={(e) => setForm({ ...form, student: e.target.value })}>
                <option value="">Choose the student record…</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.roll_number})</option>
                ))}
              </select>
            )}
            <Button type="submit" disabled={busy}>Add user</Button>
          </form>
        </Card>
        {users.map((u) => (
          <Card key={u.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{u.full_name || u.email}</p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
              <select
                className={box}
                value={u.role}
                disabled={u.id === userId || u.role === "admin"}
                onChange={(e) =>
                  run(
                    supabase
                      .from("profiles")
                      .update({ role: e.target.value as Role })
                      .eq("id", u.id),
                  )
                }
              >
                <option value="pending">Not approved</option>
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
                <option value="parent">Parent</option>
                {u.role === "admin" && <option value="admin">Super admin</option>}
              </select>
            </div>
            {(u.role === "parent" || u.role === "student") && (
              <div className="flex flex-wrap items-center gap-2">
                {links
                  .filter((l) => l.parent_id === u.id)
                  .map((l) => (
                    <button
                      key={l.student_id}
                      className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm"
                      title="Remove link"
                      onClick={() => run(supabase.from("parent_students").delete().match(l))}
                    >
                      {students.find((s) => s.id === l.student_id)?.name}
                      <X className="h-3 w-3" />
                    </button>
                  ))}
                <select
                  className={box}
                  value=""
                  onChange={(e) =>
                    e.target.value &&
                    run(
                      supabase
                        .from("parent_students")
                        .upsert({ parent_id: u.id, student_id: e.target.value }),
                    )
                  }
                >
                  <option value="">+ Link a student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.roll_number})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
