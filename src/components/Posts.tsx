import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Megaphone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/components/auth/AuthGate";
import { supabase } from "@/integrations/supabase/client";
import { cached } from "@/lib/offline";

export type Kind = "notice" | "coursework" | "resource" | "assignment";
type Post = {
  id: string;
  class_id: string | null;
  kind: Kind;
  title: string;
  body: string | null;
  link: string | null;
  author_id: string;
  author_name: string | null;
  created_at: string;
  classes: { name: string } | null;
  subjects: { name: string } | null;
};

/** Feed of posts. Without classId it is the home page (all posts the user may see). */
export function Posts({ classId, subjectId, kind, search = "" }: {
  classId?: string;
  subjectId?: string;
  kind?: Kind;
  search?: string;
}) {
  const { role, userId, name } = useAuth();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", body: "", link: "" });
  const staff = role === "admin" || role === "teacher";

  async function load() {
    let q = supabase
      .from("posts")
      .select("*, classes(name), subjects(name)")
      .order("created_at", { ascending: false })
      .limit(50);
    if (classId) q = q.eq("class_id", classId).is("subject_id", null);
    if (subjectId) q = q.eq("subject_id", subjectId);
    if (kind) q = q.eq("kind", kind);
    const { data, error } = await cached<Post>(`posts:${subjectId ?? classId ?? "all"}:${kind ?? "all"}`, q);
    if (error) toast.error(error);
    setPosts(data);
  }
  useEffect(() => {
    void load();
  }, [classId, subjectId, kind]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("posts").insert({
      title: form.title.trim(),
      body: form.body.trim() || null,
      link: form.link.trim() || null,
      class_id: classId ?? null,
      subject_id: subjectId ?? null,
      kind: kind ?? "notice",
      author_name: name,
    });
    if (error) {
      toast.error(error.code === "23514" ? "Link must start with http:// or https://" : error.message);
      return;
    }
    setForm({ title: "", body: "", link: "" });
    setOpen(false);
    void load();
  }

  async function remove(p: Post) {
    if (!window.confirm(`Delete "${p.title}"?`)) return;
    const { error } = await supabase.from("posts").delete().eq("id", p.id);
    if (error) toast.error(error.message);
    else void load();
  }

  const q = search.trim().toLowerCase();
  const shown = posts?.filter((p) =>
    `${p.title} ${p.body ?? ""} ${p.author_name ?? ""} ${p.subjects?.name ?? ""} ${p.classes?.name ?? ""}`
      .toLowerCase().includes(q));

  return (
    <div className="space-y-2">
      {!shown ? (
        <p className="p-4 text-muted-foreground">Loading…</p>
      ) : !shown.length ? (
        <p className="p-4 text-center text-muted-foreground">{q ? "Nothing found." : "Nothing posted yet."}</p>
      ) : (
        shown.map((p) => (
          <Card key={p.id} className="p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Megaphone className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-link">{p.subjects?.name ?? p.classes?.name ?? "SLR Tuition"}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}
                </p>
              </div>
              {(role === "admin" || (role === "teacher" && p.author_id === userId)) && (
                <Button variant="ghost" size="icon" aria-label="Delete post" onClick={() => remove(p)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
            <p className="mt-3 text-lg font-semibold">{p.title}</p>
            {p.body && <p className="mt-1 whitespace-pre-wrap break-words">{p.body}</p>}
            {p.link && (
              <a href={p.link} target="_blank" rel="noreferrer" className="mt-2 block text-link">
                Open link
              </a>
            )}
            {p.author_name && (
              <p className="mt-3 text-sm text-muted-foreground">Posted by {p.author_name}</p>
            )}
          </Card>
        ))
      )}
      {staff && (
        <>
          <Button
            aria-label="New post"
            className="fixed bottom-20 right-4 z-10 h-14 w-14 rounded-full shadow-lg"
            onClick={() => setOpen(true)}
          >
            <Plus className="h-7 w-7" />
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New post</DialogTitle>
              </DialogHeader>
              <form onSubmit={add} className="space-y-3">
                <Input required placeholder="Title" value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <Textarea rows={5} placeholder="Message" value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })} />
                <Input type="url" placeholder="Link (optional)" value={form.link}
                  onChange={(e) => setForm({ ...form, link: e.target.value })} />
                <Button type="submit" className="w-full">Post</Button>
              </form>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
