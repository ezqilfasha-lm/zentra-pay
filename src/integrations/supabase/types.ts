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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          message: string
          target_role: string
          title: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          message?: string
          target_role?: string
          title: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          message?: string
          target_role?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_logs: {
        Row: {
          clock_in: string
          clock_out: string | null
          company_id: string
          created_at: string
          employee_id: string
          id: string
          method: string
          total_hours: number | null
          user_id: string
        }
        Insert: {
          clock_in?: string
          clock_out?: string | null
          company_id: string
          created_at?: string
          employee_id: string
          id?: string
          method?: string
          total_hours?: number | null
          user_id: string
        }
        Update: {
          clock_in?: string
          clock_out?: string | null
          company_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          method?: string
          total_hours?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      backups: {
        Row: {
          company_id: string | null
          created_at: string
          file_name: string
          file_size: number | null
          format: string
          id: string
          status: string
          storage_path: string
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          file_name: string
          file_size?: number | null
          format?: string
          id?: string
          status?: string
          storage_path: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          file_name?: string
          file_size?: number | null
          format?: string
          id?: string
          status?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backups_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string
          created_at: string
          id: string
          name: string
          registration_number: string
          settings: Json
        }
        Insert: {
          address?: string
          created_at?: string
          id?: string
          name: string
          registration_number?: string
          settings?: Json
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          name?: string
          registration_number?: string
          settings?: Json
        }
        Relationships: []
      }
      custom_roles: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          permissions: Json
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          permissions?: Json
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          permissions?: Json
        }
        Relationships: [
          {
            foreignKeyName: "custom_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          allowances: number
          bank_account: string
          bank_name: string
          basic_salary: number
          company_id: string | null
          created_at: string
          custom_pay_items: Json | null
          custom_role_id: string | null
          date_joined: string | null
          date_of_birth: string | null
          deleted: boolean
          department: string
          eis_number: string
          email: string | null
          employee_no: string
          epf_number: string
          ic_number: string
          id: string
          is_foreign_worker: boolean
          is_permanent_resident: boolean
          name: string
          position: string
          skbbk_opted_out: boolean
          socso_number: string
          status: string
          tax_number: string
          updated_at: string
          user_id: string
        }
        Insert: {
          allowances?: number
          bank_account?: string
          bank_name?: string
          basic_salary?: number
          company_id?: string | null
          created_at?: string
          custom_pay_items?: Json | null
          custom_role_id?: string | null
          date_joined?: string | null
          date_of_birth?: string | null
          deleted?: boolean
          department?: string
          eis_number?: string
          email?: string | null
          employee_no?: string
          epf_number?: string
          ic_number: string
          id?: string
          is_foreign_worker?: boolean
          is_permanent_resident?: boolean
          name: string
          position?: string
          skbbk_opted_out?: boolean
          socso_number?: string
          status?: string
          tax_number?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allowances?: number
          bank_account?: string
          bank_name?: string
          basic_salary?: number
          company_id?: string | null
          created_at?: string
          custom_pay_items?: Json | null
          custom_role_id?: string | null
          date_joined?: string | null
          date_of_birth?: string | null
          deleted?: boolean
          department?: string
          eis_number?: string
          email?: string | null
          employee_no?: string
          epf_number?: string
          ic_number?: string
          id?: string
          is_foreign_worker?: boolean
          is_permanent_resident?: boolean
          name?: string
          position?: string
          skbbk_opted_out?: boolean
          socso_number?: string
          status?: string
          tax_number?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_custom_role_id_fkey"
            columns: ["custom_role_id"]
            isOneToOne: false
            referencedRelation: "custom_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          approved_by: string | null
          company_id: string
          created_at: string
          employee_id: string
          end_date: string
          id: string
          leave_type: string
          reason: string | null
          start_date: string
          status: string
          user_id: string
        }
        Insert: {
          approved_by?: string | null
          company_id: string
          created_at?: string
          employee_id: string
          end_date: string
          id?: string
          leave_type?: string
          reason?: string | null
          start_date: string
          status?: string
          user_id: string
        }
        Update: {
          approved_by?: string | null
          company_id?: string
          created_at?: string
          employee_id?: string
          end_date?: string
          id?: string
          leave_type?: string
          reason?: string | null
          start_date?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      module_permissions: {
        Row: {
          created_at: string
          has_access: boolean
          id: string
          module: string
          user_id: string
        }
        Insert: {
          created_at?: string
          has_access?: boolean
          id?: string
          module: string
          user_id: string
        }
        Update: {
          created_at?: string
          has_access?: boolean
          id?: string
          module?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_runs: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
          month: number
          status: string
          user_id: string
          year: number
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
          month: number
          status?: string
          user_id: string
          year: number
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
          month?: number
          status?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payslips: {
        Row: {
          company_id: string | null
          created_at: string
          deductions: Json
          earnings: Json
          employee_details: Json | null
          employee_id: string
          employer_contributions: Json
          gross_pay: number
          id: string
          net_pay: number
          payroll_run_id: string
          total_deductions: number
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          deductions?: Json
          earnings?: Json
          employee_details: Json | null
          employee_id: string
          employer_contributions?: Json
          gross_pay?: number
          id?: string
          net_pay?: number
          payroll_run_id: string
          total_deductions?: number
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          deductions?: Json
          earnings?: Json
          employee_details?: Json | null
          employee_id?: string
          employer_contributions?: Json
          gross_pay?: number
          id?: string
          net_pay?: number
          payroll_run_id?: string
          total_deductions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payslips_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payslips_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payslips_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_address: string
          company_id: string | null
          company_name: string
          company_registration: string
          created_at: string
          custom_statutory_rates: Json | null
          email: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          company_address?: string
          company_id?: string | null
          company_name?: string
          company_registration?: string
          created_at?: string
          custom_statutory_rates?: Json | null
          email?: string
          id: string
          name?: string
          updated_at?: string
        }
        Update: {
          company_address?: string
          company_id?: string | null
          company_name?: string
          company_registration?: string
          created_at?: string
          custom_statutory_rates?: Json | null
          email?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      export_company_backup: { Args: { _company_id: string }; Returns: Json }
      get_user_company_id: { Args: { _user_id: string }; Returns: string }
      list_login_companies: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      restore_company_backup: { Args: { _company_id: string; _payload: Json }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "super_admin"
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
      app_role: ["admin", "moderator", "user", "super_admin"],
    },
  },
} as const
