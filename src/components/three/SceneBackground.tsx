import { lazy, Suspense, useEffect, useState } from "react";

const Scene = lazy(() => import("./Scene"));

export function SceneBackground() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse at top, oklch(0.97 0.02 80) 0%, oklch(0.985 0.008 85) 60%)",
      }}
    >
      {mounted && (
        <Suspense fallback={null}>
          <div className="h-full w-full opacity-70">
            <Scene />
          </div>
        </Suspense>
      )}
    </div>
  );
}