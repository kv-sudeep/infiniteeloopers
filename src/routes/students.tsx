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
import type { Student } from "@/lib/types";
import { exportToExcel, buildStudentsExport } from "@/lib/export";

export const Route = createFileRoute("/students")({
  head: () => ({ meta: [{ title: "Students — Attend" }] }),
  component: StudentsPage,
});

type FormState = {
  name: string;
  roll_number: string;
  class_section: string;
  email: string;
  phone: string;
};

const empty: FormState = {
  name: "",
  roll_number: "",
  class_section: "",
  email: "",
  phone: "",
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

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("students")
      .select("*")
      .order("roll_number");
    if (error) toast.error(error.message);
    else setStudents((data ?? []) as Student[]);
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
          }))
          .filter((r) => r.name && r.roll_number && r.class_section);
        if (!rows.length) {
          toast.error("No valid rows found. Need: name, roll_number, class_section");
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
      s.class_section.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Students"
      actions={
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
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> Add Student
          </Button>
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
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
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
                    <TableCell className="text-muted-foreground">{s.email ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{s.phone ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setConfirmDelete(s)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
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
              <Field label="Class / Section *">
                <Input
                  value={form.class_section}
                  onChange={(e) => setForm({ ...form, class_section: e.target.value })}
                  placeholder="e.g. CSE-A"
                />
              </Field>
            </div>
            <Field label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field label="Phone">
              <Input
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