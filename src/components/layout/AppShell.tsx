import { useState, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  ArrowLeft, BarChart3, CalendarDays, KeyRound, BookOpen, ClipboardCheck, GraduationCap, Home, LayoutDashboard,
  LogOut, Menu, User, UserCog, Users,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChangePassword } from "@/components/auth/ChangePassword";
import { useAuth } from "@/components/auth/AuthGate";

const menu = [
  { heading: "Learning & Academics", items: [
    { title: "Home", url: "/", icon: Home },
    { title: "Class Attendance", url: "/today", icon: ClipboardCheck },
    { title: "Calendar", url: "/calendar", icon: CalendarDays },
    { title: "Classroom", url: "/classes", icon: BookOpen },
    { title: "Subjects & Marks", url: "/subjects", icon: GraduationCap },
    { title: "Students", url: "/students", icon: Users },
  ] },
  { heading: "Administration", items: [
    { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
    { title: "Reports", url: "/reports", icon: BarChart3 },
    { title: "Users", url: "/users", icon: UserCog },
  ] },
] as const;

const tabs = [
  { title: "Home", url: "/", icon: Home },
  { title: "Classroom", url: "/classes", icon: BookOpen },
  { title: "Attendance", url: "/today", icon: ClipboardCheck },
  { title: "Subjects", url: "/subjects", icon: GraduationCap },
  { title: "Students", url: "/students", icon: Users },
] as const;

export function AppShell({
  children,
  title,
  actions,
  back,
}: {
  children: ReactNode;
  title: string;
  actions?: ReactNode;
  back?: boolean;
}) {
  const { role, name, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 flex min-h-14 items-center gap-4 bg-primary px-4 py-2 text-primary-foreground shadow">
        {back ? (
          <button aria-label="Back" onClick={() => router.history.back()}>
            <ArrowLeft className="h-6 w-6" />
          </button>
        ) : (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger aria-label="Menu">
              <Menu className="h-6 w-6" />
            </SheetTrigger>
            <SheetContent side="left" className="w-[82%] max-w-sm overflow-y-auto p-4">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="flex items-center gap-3 rounded-2xl bg-secondary p-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-muted">
                  <User className="h-8 w-8 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{name}</p>
                  <p className="text-sm capitalize text-muted-foreground">{role}</p>
                  <p className="text-sm text-muted-foreground">SLR Tuition</p>
                </div>
              </div>
              {menu.map((group) => (
                <div key={group.heading} className="mt-4 border-t pt-3">
                  <p className="pb-1 text-sm font-semibold text-muted-foreground">{group.heading}</p>
                  {group.items
                    .filter((i) => role === "admin" || i.url !== "/users")
                    .map((i) => (
                      <Link
                        key={i.url}
                        to={i.url}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-5 px-2 py-3"
                      >
                        <i.icon className="h-5 w-5 text-muted-foreground" />
                        {i.title}
                      </Link>
                    ))}
                </div>
              ))}
              <button onClick={() => { setOpen(false); setChanging(true); }}
                className="mt-4 flex w-full items-center gap-5 border-t px-2 pt-4">
                <KeyRound className="h-5 w-5 text-muted-foreground" /> Change password
              </button>
              <button onClick={signOut} className="mt-4 flex w-full items-center gap-5 border-t px-2 pt-4">
                <LogOut className="h-5 w-5 text-muted-foreground" /> Sign out
              </button>
            </SheetContent>
          </Sheet>
        )}
        <h1 className="min-w-0 truncate text-xl font-semibold">{title}</h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 text-foreground">{actions}</div>
      </header>
      <main className="mx-auto max-w-3xl p-3">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card">
        {tabs.map((t) => (
          <Link
            key={t.url}
            to={t.url}
            className={`flex flex-1 flex-col items-center gap-1 py-2 text-xs ${path === t.url ? "text-primary" : "text-muted-foreground"}`}
          >
            <t.icon className="h-5 w-5" />
            {t.title}
          </Link>
        ))}
      </nav>
      <Dialog open={changing} onOpenChange={setChanging}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
          </DialogHeader>
          <ChangePassword onDone={() => setChanging(false)} />
        </DialogContent>
      </Dialog>
      <Toaster richColors position="top-center" />
    </div>
  );
}
