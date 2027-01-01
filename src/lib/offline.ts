import { supabase } from "@/integrations/supabase/client";
import type { AttendanceStatus } from "@/lib/types";

export type Mark = {
  student_id: string;
  subject_id?: string | null; // empty = whole class
  date: string;
  status: AttendanceStatus;
  marked_at: string;
};

const markKey = (m: Mark) => `${m.student_id}|${m.date}|${m.subject_id ?? ""}`;
const QUEUE = "slr-queue:";
const CACHE = "slr-cache:";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

/** Returns fresh rows when online, else the last saved copy. */
export async function cached<T>(
  key: string,
  query: PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<{ data: T[]; error: string | null }> {
  const { data, error } = await query;
  if (!error) {
    write(CACHE + key, data ?? []);
    return { data: (data ?? []) as T[], error: null };
  }
  const saved = read<T[] | null>(CACHE + key, null);
  return saved ? { data: saved, error: null } : { data: [], error: error.message };
}

export function pendingMarks(userId: string): Mark[] {
  return read<Mark[]>(QUEUE + userId, []);
}

export function queueMarks(userId: string, marks: Mark[]) {
  const map = new Map(pendingMarks(userId).map((m) => [markKey(m), m]));
  marks.forEach((m) => map.set(markKey(m), m));
  write(QUEUE + userId, [...map.values()]);
}

let running: Promise<{ left: number; rejected: number }> | null = null;

/** Sends saved marks to the server. Marks stay on the phone until the server accepts them. */
export function syncMarks(userId: string) {
  running ??= send(userId).finally(() => (running = null));
  return running;
}

async function send(userId: string) {
  const batch = pendingMarks(userId);
  if (!batch.length) return { left: 0, rejected: 0 };
  const upsert = (rows: Mark[]) =>
    supabase.from("attendance").upsert(
      rows.map((m) => ({ ...m, subject_id: m.subject_id ?? null })),
      { onConflict: "student_id,date,subject_id" },
    );

  const done: Mark[] = [];
  let rejected = 0;
  const { error } = await upsert(batch);
  if (!error) done.push(...batch);
  else if (error.code) {
    // The server answered: find the bad rows so they do not block the rest.
    for (const m of batch) {
      const res = await upsert([m]);
      if (!res.error) done.push(m);
      // deleted student, or no permission: retrying can never succeed
      else if (res.error.code === "23503" || res.error.code === "42501") {
        done.push(m);
        rejected++;
      }
    }
  }
  const sent = new Set(done.map((m) => `${markKey(m)}|${m.marked_at}`));
  const left = pendingMarks(userId).filter(
    (m) => !sent.has(`${markKey(m)}|${m.marked_at}`),
  );
  write(QUEUE + userId, left);
  return { left: left.length, rejected };
}

/** Removes saved student details (used on sign out). Unsent marks are kept. */
export function clearCache() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(CACHE))
    .forEach((k) => localStorage.removeItem(k));
}
