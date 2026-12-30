import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster } from "@/components/ui/sonner";
import { clearCache, pendingMarks, syncMarks } from "@/lib/offline";
import { ChangePassword } from "./ChangePassword";
import { ParentView } from "./ParentView";

export type Role = "pending" | "admin" | "teacher" | "parent" | "student";
const SUPER_ADMIN = "sudeep.kv.deep@gmail.com";
type Auth = { userId: string; name: string; role: Role; signOut: () => Promise<void> };

const Ctx = createContext<Auth | null>(null);
export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthGate");
  return v;
}

const ROLE_KEY = "slr-role:";

export function AuthGate({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [role, setRole] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [mustChange, setMustChange] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) =>
      setUserId(session?.user.id ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  async function loadRole(id: string) {
    const { data, error } = await supabase.from("profiles").select("role, full_name, email, must_change_password").eq("id", id).single();
    if (data) {
      localStorage.setItem(ROLE_KEY + id, data.role);
      setRole(data.role as Role);
      setMustChange(data.must_change_password);
      setName(data.full_name || data.email || "");
    } else {
      // offline: use the last known role (the database still checks every request)
      const saved = localStorage.getItem(ROLE_KEY + id) as Role | null;
      if (!saved && error) toast.error(error.message);
      setRole(saved ?? "pending");
    }
  }

  useEffect(() => {
    setRole(null);
    setMustChange(false);
    if (userId) void loadRole(userId);
  }, [userId]);

  // send attendance saved while offline
  useEffect(() => {
    if (!userId || (role !== "admin" && role !== "teacher")) return;
    const run = async () => {
      if (!pendingMarks(userId).length) return;
      const { left, rejected } = await syncMarks(userId);
      if (rejected) toast.error(`${rejected} saved marks were refused by the server`);
      else if (!left) toast.success("Offline attendance synced");
    };
    void run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [userId, role]);

  async function signOut() {
    await supabase.auth.signOut({ scope: "local" });
    clearCache();
    if (userId) localStorage.removeItem(ROLE_KEY + userId);
  }

  if (userId === undefined || (userId && !role)) {
    return <Center>Loading…</Center>;
  }
  if (!userId) return <Login />;
  if (mustChange) {
    return (
      <Center>
        <p className="font-serif text-xl">Set your own password</p>
        <p className="text-sm text-muted-foreground">Change the password the admin gave you.</p>
        <ChangePassword onDone={() => setMustChange(false)} />
        <Button variant="link" size="sm" onClick={signOut}>Sign out</Button>
      </Center>
    );
  }

  return (
    <Ctx.Provider value={{ userId, name, role: role!, signOut }}>
      {role === "pending" ? (
        <Center>
          <p className="font-serif text-xl">Waiting for approval</p>
          <p className="text-sm text-muted-foreground">
            Ask the SLR Tuition admin to approve your account.
          </p>
          <div className="flex justify-center gap-2">
            <Button size="sm" onClick={() => void loadRole(userId)}>
              Check again
            </Button>
            <Button size="sm" variant="outline" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </Center>
      ) : role === "parent" || role === "student" ? (
        <ParentView />
      ) : (
        children
      )}
    </Ctx.Provider>
  );
}

function Center({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm space-y-3 p-6 text-center">{children}</Card>
      <Toaster richColors position="top-center" />
    </div>
  );
}

function Login() {
  // "setup" is only for creating the single admin account the first time
  const [setup, setSetup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = setup
      ? await supabase.auth.signUp({ email: SUPER_ADMIN, password })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) toast.error(error.message);
    else if (setup && !data.session) toast.success("Check your email to confirm your account");
  }

  return (
    <Center>
      <p className="font-serif text-2xl">SLR Tuition</p>
      <p className="text-sm text-muted-foreground">{setup ? "Create the admin account" : "Sign in"}</p>
      <form onSubmit={submit} className="space-y-3 text-left">
        <div className="grid gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required readOnly={setup} value={setup ? SUPER_ADMIN : email}
            onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" required minLength={setup ? 8 : 6} value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {setup ? "Create account" : "Sign in"}
        </Button>
      </form>
      <Button variant="link" size="sm" onClick={() => setSetup(!setup)}>
        {setup ? "Back to sign in" : "First-time admin setup"}
      </Button>
    </Center>
  );
}
