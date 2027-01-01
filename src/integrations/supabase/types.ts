export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      attendance: {
        Row: {
          date: string
          id: string
          marked_at: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          subject_id: string | null
        }
        Insert: {
          date: string
          id?: string
          marked_at?: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
          subject_id?: string | null
        }
        Update: {
          date?: string
          id?: string
          marked_at?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: { id: string; name: string; class_id: string; teacher_id: string | null; teacher_name: string | null; days: number[]; start_time: string | null; end_time: string | null; venue: string | null }
        Insert: { id?: string; name: string; class_id: string; teacher_id?: string | null; teacher_name?: string | null; days?: number[]; start_time?: string | null; end_time?: string | null; venue?: string | null }
        Update: { id?: string; name?: string; class_id?: string; teacher_id?: string | null; teacher_name?: string | null; days?: number[]; start_time?: string | null; end_time?: string | null; venue?: string | null }
        Relationships: []
      }
      student_subjects: {
        Row: { student_id: string; subject_id: string }
        Insert: { student_id: string; subject_id: string }
        Update: { student_id?: string; subject_id?: string }
        Relationships: []
      }
      exams: {
        Row: { id: string; subject_id: string; title: string; exam_date: string; max_marks: number; declared: boolean }
        Insert: { id?: string; subject_id: string; title: string; exam_date?: string; max_marks: number; declared?: boolean }
        Update: { id?: string; subject_id?: string; title?: string; exam_date?: string; max_marks?: number; declared?: boolean }
        Relationships: []
      }
      marks: {
        Row: { exam_id: string; student_id: string; score: number }
        Insert: { exam_id: string; student_id: string; score: number }
        Update: { exam_id?: string; student_id?: string; score?: number }
        Relationships: []
      }
      classes: {
        Row: { id: string; name: string; created_at: string; days: number[]; start_time: string | null; end_time: string | null }
        Insert: { id?: string; name: string; created_at?: string; days?: number[]; start_time?: string | null; end_time?: string | null }
        Update: { id?: string; name?: string; created_at?: string; days?: number[]; start_time?: string | null; end_time?: string | null }
        Relationships: []
      }
      posts: {
        Row: { id: string; class_id: string | null; subject_id: string | null; kind: string; title: string; body: string | null; link: string | null; author_id: string; author_name: string | null; created_at: string }
        Insert: { id?: string; class_id?: string | null; subject_id?: string | null; kind?: string; title: string; body?: string | null; link?: string | null; author_id?: string; author_name?: string | null; created_at?: string }
        Update: { id?: string; class_id?: string | null; subject_id?: string | null; kind?: string; title?: string; body?: string | null; link?: string | null; author_id?: string; author_name?: string | null; created_at?: string }
        Relationships: []
      }
      profiles: {
        Row: { id: string; email: string | null; full_name: string | null; role: "pending" | "admin" | "teacher" | "parent" | "student"; created_at: string; must_change_password: boolean }
        Insert: { id?: string; email?: string | null; full_name?: string | null; role?: "pending" | "admin" | "teacher" | "parent" | "student"; created_at?: string; must_change_password?: boolean }
        Update: { id?: string; email?: string | null; full_name?: string | null; role?: "pending" | "admin" | "teacher" | "parent" | "student"; created_at?: string; must_change_password?: boolean }
        Relationships: []
      }
      parent_students: {
        Row: { parent_id: string; student_id: string }
        Insert: { parent_id?: string; student_id?: string }
        Update: { parent_id?: string; student_id?: string }
        Relationships: []
      }
      students: {
        Row: {
          class_section: string
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          parent_name: string | null
          place: string | null
          photo: string | null
          roll_number: string
          updated_at: string
        }
        Insert: {
          class_section: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          parent_name?: string | null
          place?: string | null
          photo?: string | null
          roll_number: string
          updated_at?: string
        }
        Update: {
          class_section?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          parent_name?: string | null
          place?: string | null
          photo?: string | null
          roll_number?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      password_changed: { Args: never; Returns: undefined }
    }
    Enums: {
      attendance_status: "present" | "absent" | "late"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_status: ["present", "absent", "late"],
    },
  },
} as const
