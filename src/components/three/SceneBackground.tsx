import { lazy, Suspense, useEffect, useState } from "react";
import { useSceneSettings } from "@/lib/scene-settings";

const Scene = lazy(() => import("./Scene"));

export function SceneBackground() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { enabled, intensity } = useSceneSettings();

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 100% 0%, #ffd9c7 0%, transparent 45%), radial-gradient(circle at 0% 100%, #c5c9f5 0%, transparent 55%), linear-gradient(135deg, #cfe6fb 0%, #e9e4fa 50%, #f8e1ee 100%)",
      }}
    >
      {mounted && enabled && (
        <Suspense fallback={null}>
          <div
            className="h-full w-full transition-opacity duration-500"
            style={{ opacity: 0.3 + intensity * 0.7 }}
          >
            <Scene />
          </div>
        </Suspense>
      )}
    </div>
  );
}