import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BookOpen, ClipboardCheck, FileText, Files } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/card";
import { Posts, type Kind } from "@/components/Posts";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";
import type { Subject } from "@/lib/types";

export const Route = createFileRoute("/subject/$id")({
  head: () => ({ meta: [{ title: "Classroom — SLR Tuition" }] }),
  component: SubjectRoom,
});

const sections: { kind: Kind; title: string; icon: typeof BookOpen }[] = [
  { kind: "coursework", title: "Course Work", icon: BookOpen },
  { kind: "resource", title: "Resources", icon: Files },
  { kind: "assignment", title: "Assignments", icon: FileText },
];

function Tile({ title, icon: Icon }: { title: string; icon: typeof BookOpen }) {
  return (
    <Card className="flex items-center gap-4 p-4 text-left">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <Icon className="h-5 w-5" />
      </span>
      <span className="text-lg font-semibold">{title}</span>
    </Card>
  );
}

function SubjectRoom() {
  const { id } = Route.useParams();
  const [row, setRow] = useState<Subject | null>(null);
  const [open, setOpen] = useState<Kind | null>(null);

  useEffect(() => {
    void cached<Subject>(`subject:${id}`, supabase.from("subjects").select("*").eq("id", id))
      .then(({ data }) => setRow(data[0] ?? null));
  }, [id]);

  const current = sections.find((s) => s.kind === open);

  return (
    <AppShell title={current?.title ?? "Classroom"} back>
      {row && (
        <Card className="mb-3 p-4">
          <p className="text-xl font-medium">{row.name}</p>
          <p className="text-muted-foreground">{row.teacher_name ?? "No teacher yet"}</p>
        </Card>
      )}
      {current ? (
        <>
          <button className="mb-2 text-link" onClick={() => setOpen(null)}>
            ← All sections
          </button>
          <Posts subjectId={id} kind={current.kind} />
        </>
      ) : (
        <div className="space-y-2">
          {sections.map((s) => (
            <button key={s.kind} className="block w-full" onClick={() => setOpen(s.kind)}>
              <Tile title={s.title} icon={s.icon} />
            </button>
          ))}
          <Link to="/attendance" search={{ subject: id }} className="block">
            <Tile title="Attendance" icon={ClipboardCheck} />
          </Link>
        </div>
      )}
    </AppShell>
  );
}
