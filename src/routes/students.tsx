import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import Papa from "papaparse";
import { Plus, Pencil, Trash2, Upload, Download, Search } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/auth/AuthGate";
import { cached } from "@/lib/offline";
import type { Student } from "@/lib/types";
import { exportToExcel, buildStudentsExport } from "@/lib/export";

export const Route = createFileRoute("/students")({
  head: () => ({ meta: [{ title: "Students — SLR Tuition" }] }),
  component: StudentsPage,
});

type FormState = {
  name: string;
  roll_number: string;
  class_section: string;
  email: string;
  phone: string;
  parent_name: string;
  place: string;
};

const empty: FormState = {
  name: "",
  roll_number: "",
  class_section: "",
  email: "",
  phone: "",
  parent_name: "",
  place: "",
};

function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<FormState>(empty);
  const [confirmDelete, setConfirmDelete] = useState<Student | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isAdmin = useAuth().role === "admin";
  const [classes, setClasses] = useState<string[]>([]);

  async function load() {
    setLoading(true);
    const [s, c] = await Promise.all([
      cached<Student>("students", supabase.from("students").select("*").order("roll_number")),
      cached<{ name: string }>("classes", supabase.from("classes").select("name").order("name")),
    ]);
    if (s.error) toast.error(s.error);
    setStudents(s.data);
    setClasses(c.data.map((x) => x.name));
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(empty);
    setOpen(true);
  }
  function openEdit(s: Student) {
    setEditing(s);
    setForm({
      name: s.name,
      roll_number: s.roll_number,
      class_section: s.class_section,
      email: s.email ?? "",
      phone: s.phone ?? "",
      parent_name: s.parent_name ?? "",
      place: s.place ?? "",
    });
    setOpen(true);
  }

  async function save() {
    if (!form.name.trim() || !form.roll_number.trim() || !form.class_section.trim()) {
      toast.error("Name, roll number, and class are required");
      return;
    }
    const payload = {
      name: form.name.trim(),
      roll_number: form.roll_number.trim(),
      class_section: form.class_section.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      parent_name: form.parent_name.trim() || null,
      place: form.place.trim() || null,
    };
    const { error } = editing
      ? await supabase.from("students").update(payload).eq("id", editing.id)
      : await supabase.from("students").insert(payload);
    if (error) {
      toast.error(
        error.code === "23505"
          ? "Roll number already exists"
          : error.message,
      );
      return;
    }
    toast.success(editing ? "Student updated" : "Student added");
    setOpen(false);
    void load();
  }

  async function remove(s: Student) {
    const { error } = await supabase.from("students").delete().eq("id", s.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Student deleted");
      void load();
    }
    setConfirmDelete(null);
  }

  function handleCsv(file: File) {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (res) => {
        const rows = res.data
          .map((r) => ({
            name: (r.name || r.Name || "").trim(),
            roll_number: (r.roll_number || r["Roll Number"] || r.roll || "").trim(),
            class_section: (r.class_section || r.Class || r.class || "").trim(),
            email: (r.email || r.Email || "").trim() || null,
            phone: (r.phone || r.Phone || "").trim() || null,
            parent_name: (r.parent_name || r["Parent Name"] || "").trim() || null,
            place: (r.place || r.Place || "").trim() || null,
          }))
          .filter((r) => r.name && r.roll_number && r.class_section);
        if (!rows.length) {
          toast.error("No valid rows found. Need: name, roll_number, class_section");
          return;
        }
        const names = [...new Set(rows.map((r) => r.class_section))];
        const added = await supabase
          .from("classes")
          .upsert(names.map((name) => ({ name })), { onConflict: "name", ignoreDuplicates: true });
        if (added.error) {
          toast.error(added.error.message);
          return;
        }
        const { error } = await supabase
          .from("students")
          .upsert(rows, { onConflict: "roll_number" });
        if (error) toast.error(error.message);
        else {
          toast.success(`Imported ${rows.length} students`);
          void load();
        }
      },
    });
  }

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    return (
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.roll_number.toLowerCase().includes(q) ||
      s.class_section.toLowerCase().includes(q) ||
      (s.place ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Students"
      actions={
        <>
          {isAdmin && (
            <>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCsv(f);
              e.target.value = "";
            }}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4" /> Import CSV
          </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToExcel(buildStudentsExport(students), "students", "Students")
            }
            disabled={!students.length}
          >
            <Download className="mr-2 h-4 w-4" /> Export
          </Button>
          {isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" /> Add Student
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, roll number, or class…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Card className="overflow-hidden border-border/60 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Roll No.</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Parent</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Place</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                    {students.length === 0
                      ? "No students yet. Add one or import a CSV."
                      : "No matches."}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-sm">{s.roll_number}</TableCell>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.class_section}</TableCell>
                    <TableCell className="text-muted-foreground">{s.parent_name ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.phone ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.place ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      {isAdmin && (
                        <>
                          <Button variant="ghost" size="icon" aria-label="Edit" onClick={() => openEdit(s)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Delete"
                            onClick={() => setConfirmDelete(s)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              {editing ? "Edit student" : "Add student"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <Field label="Name *">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Roll Number *">
                <Input
                  value={form.roll_number}
                  onChange={(e) => setForm({ ...form, roll_number: e.target.value })}
                />
              </Field>
              <Field label="Class *">
                <select
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={form.class_section}
                  onChange={(e) => setForm({ ...form, class_section: e.target.value })}
                >
                  <option value="">{classes.length ? "Choose…" : "Add a class first"}</option>
                  {classes.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Parent name">
              <Input
                value={form.parent_name}
                onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
              />
            </Field>
            <Field label="Place">
              <Input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Parent phone (WhatsApp)">
              <Input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Add student"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!confirmDelete}
        onOpenChange={(v) => !v && setConfirmDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete student?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDelete?.name} ({confirmDelete?.roll_number}) and all their
              attendance records will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmDelete && remove(confirmDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}