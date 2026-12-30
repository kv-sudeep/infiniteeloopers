import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export function ChangePassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== again) {
      toast.error("The two passwords do not match");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    const done = error ? { error } : await supabase.rpc("password_changed");
    setBusy(false);
    if (done.error) toast.error(done.error.message);
    else {
      toast.success("Password changed");
      onDone();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Input type="password" required minLength={8} autoComplete="new-password"
        placeholder="New password (8 or more)" value={password}
        onChange={(e) => setPassword(e.target.value)} />
      <Input type="password" required minLength={8} autoComplete="new-password"
        placeholder="Type it again" value={again} onChange={(e) => setAgain(e.target.value)} />
      <Button type="submit" className="w-full" disabled={busy}>Change password</Button>
    </form>
  );
}
