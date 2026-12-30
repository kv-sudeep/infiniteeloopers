import { type ReactNode } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { Toaster } from "@/components/ui/sonner";
import { SceneBackground } from "@/components/three/SceneBackground";
import { SceneSettingsPanel } from "@/components/three/SceneSettingsPanel";

export function AppShell({
  children,
  title,
  actions,
}: {
  children: ReactNode;
  title: string;
  actions?: ReactNode;
}) {
  return (
    <SidebarProvider>
      <SceneBackground />
      <div className="relative flex min-h-screen w-full bg-transparent">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center gap-3 py-2 border-b border-border/60 bg-background/60 px-4 backdrop-blur-xl md:px-6">
            <SidebarTrigger />
            <h1 className="font-serif text-xl">{title}</h1>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {actions}
            <SceneSettingsPanel />
          </div>
          </header>
          <main className="flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
        <Toaster richColors position="top-right" />
      </div>
    </SidebarProvider>
  );
}