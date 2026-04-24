import { useSyncExternalStore } from "react";

export type SceneSettings = {
  enabled: boolean;
  intensity: number; // 0..1, controls opacity + count
  speed: number; // 0..2, animation speed multiplier
};

const STORAGE_KEY = "scene-settings-v1";
const DEFAULTS: SceneSettings = { enabled: true, intensity: 0.7, speed: 1 };

let state: SceneSettings = DEFAULTS;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) state = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}
}

function emit() {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }
  listeners.forEach((l) => l());
}

export function setSceneSettings(patch: Partial<SceneSettings>) {
  state = { ...state, ...patch };
  emit();
}

export function getSceneSettings() {
  return state;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSceneSettings() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => DEFAULTS,
  );
}