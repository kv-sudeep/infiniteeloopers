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
  subject_id: string | null;
}
export interface Subject {
  id: string;
  name: string;
  class_id: string;
  teacher_id: string | null;
  teacher_name: string | null;
  days: number[];
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
}
export interface Enrolment {
  student_id: string;
  subject_id: string;
}
export interface Exam {
  id: string;
  subject_id: string;
  title: string;
  exam_date: string;
  max_marks: number;
  declared: boolean;
}
export interface MarkRow {
  exam_id: string;
  student_id: string;
  score: number;
}
