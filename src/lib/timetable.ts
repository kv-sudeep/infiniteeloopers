export type ClassRow = {
  id: string;
  name: string;
  days: number[];
  start_time: string | null;
  end_time: string | null;
};

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function clock(t: string | null) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function timing(c: ClassRow) {
  return c.start_time ? `${clock(c.start_time)} - ${clock(c.end_time)}` : "Time not set";
}
