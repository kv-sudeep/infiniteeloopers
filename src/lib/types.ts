export type AttendanceStatus = "present" | "absent" | "late";

export interface Student {
  id: string;
  name: string;
  roll_number: string;
  class_section: string;
  email: string | null;
  phone: string | null;
  parent_name: string | null;
  place: string | null;
  photo: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  date: string;
  status: AttendanceStatus;
  marked_at: string;
}