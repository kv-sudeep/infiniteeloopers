import * as XLSX from "xlsx";
import { format } from "date-fns";
import type { Student, AttendanceRecord } from "./types";

export function exportToExcel(
  rows: Record<string, string | number>[],
  filename: string,
  sheetName = "Sheet1",
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function buildDailyExport(
  students: Student[],
  records: AttendanceRecord[],
  date: string,
) {
  const map = new Map(records.map((r) => [r.student_id, r.status]));
  return students.map((s) => ({
    "Roll Number": s.roll_number,
    Name: s.name,
    Class: s.class_section,
    Date: date,
    Status: (map.get(s.id) ?? "absent").toUpperCase(),
  }));
}

export function buildRangeExport(
  students: Student[],
  records: AttendanceRecord[],
) {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  return records
    .map((r) => {
      const s = studentMap.get(r.student_id);
      if (!s) return null;
      return {
        Date: r.date,
        "Roll Number": s.roll_number,
        Name: s.name,
        Class: s.class_section,
        Status: r.status.toUpperCase(),
        "Marked At": format(new Date(r.marked_at), "yyyy-MM-dd HH:mm"),
      };
    })
    .filter(Boolean) as Record<string, string>[];
}

export function buildStudentsExport(students: Student[]) {
  return students.map((s) => ({
    "Roll Number": s.roll_number,
    Name: s.name,
    Class: s.class_section,
    Email: s.email ?? "",
    Phone: s.phone ?? "",
    "Parent Name": s.parent_name ?? "",
    Place: s.place ?? "",
  }));
}