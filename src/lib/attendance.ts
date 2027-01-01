import type { AttendanceRecord } from "./types";

/** One row per student per day (present in any subject counts), for day-based reports. */
export function oneRowPerDay(records: AttendanceRecord[]) {
  const rank = { present: 2, late: 1, absent: 0 };
  const best = new Map<string, AttendanceRecord>();
  for (const r of records) {
    const key = `${r.student_id}|${r.date}`;
    const old = best.get(key);
    if (!old || rank[r.status] > rank[old.status]) best.set(key, r);
  }
  return [...best.values()];
}
