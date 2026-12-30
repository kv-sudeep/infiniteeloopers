import { format, parseISO } from "date-fns";
import type { Student } from "./types";

/** wa.me link with the absence message filled in, or null if the number is unusable. */
export function absentMessageLink(s: Student, date: string) {
  let digits = (s.phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length < 11 || digits.length > 15) return null;
  const text =
    `Dear ${s.parent_name?.trim() || "Parent"}, ${s.name} was absent from SLR Tuition ` +
    `on ${format(parseISO(date), "dd MMM yyyy")} (class ${s.class_section}). - SLR Tuition`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
