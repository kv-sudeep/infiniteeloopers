import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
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
        {users.map((u) => (
          <Card key={u.id} className="glass space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{u.full_name || u.email}</p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
              <select
                className={box}
                value={u.role}
                disabled={u.id === userId}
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
                <option value="parent">Parent</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            {u.role === "parent" && (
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
                  <option value="">+ Link a child</option>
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
