import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Posts } from "@/components/Posts";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "SLR Tuition" }] }),
  component: () => (
    <AppShell title="SLR Tuition">
      <Posts />
    </AppShell>
  ),
});
