export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      customers: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          phone: string;
          tax_id: string | null;
          workshop_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          phone: string;
          tax_id?: string | null;
          workshop_id: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          phone?: string;
          tax_id?: string | null;
          workshop_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      vehicles: {
        Row: {
          created_at: string;
          customer_id: string;
          id: string;
          last_mileage_km: number | null;
          make: string;
          model: string;
          plate: string;
          vin: string | null;
          workshop_id: string;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          customer_id: string;
          id?: string;
          last_mileage_km?: number | null;
          make: string;
          model: string;
          plate: string;
          vin?: string | null;
          workshop_id: string;
          year?: number | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          id?: string;
          last_mileage_km?: number | null;
          make?: string;
          model?: string;
          plate?: string;
          vin?: string | null;
          workshop_id?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "vehicles_customer_same_workshop_fkey";
            columns: ["customer_id", "workshop_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "workshop_id"];
          },
          {
            foreignKeyName: "vehicles_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      work_order_counters: {
        Row: {
          last_number: number;
          workshop_id: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          last_number: number;
          workshop_id: string;
          year: number;
        };
        Update: {
          last_number?: number;
          workshop_id?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "work_order_counters_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      work_order_lines: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          kind: Database["public"]["Enums"]["work_order_line_kind"];
          quantity_hundredths: number;
          reference: string | null;
          unit_price_cents: number;
          work_order_id: string;
          workshop_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          kind: Database["public"]["Enums"]["work_order_line_kind"];
          quantity_hundredths: number;
          reference?: string | null;
          unit_price_cents: number;
          work_order_id: string;
          workshop_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["work_order_line_kind"];
          quantity_hundredths?: number;
          reference?: string | null;
          unit_price_cents?: number;
          work_order_id?: string;
          workshop_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_order_lines_order_same_workshop_fkey";
            columns: ["work_order_id", "workshop_id"];
            isOneToOne: false;
            referencedRelation: "work_orders";
            referencedColumns: ["id", "workshop_id"];
          },
          {
            foreignKeyName: "work_order_lines_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      work_order_status_changes: {
        Row: {
          changed_at: string;
          id: number;
          status: Database["public"]["Enums"]["work_order_status"];
          work_order_id: string;
          workshop_id: string;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          id?: never;
          status: Database["public"]["Enums"]["work_order_status"];
          work_order_id: string;
          workshop_id: string;
        };
        Update: {
          changed_at?: string;
          id?: never;
          status?: Database["public"]["Enums"]["work_order_status"];
          work_order_id?: string;
          workshop_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_order_status_changes_order_same_workshop_fkey";
            columns: ["work_order_id", "workshop_id"];
            isOneToOne: false;
            referencedRelation: "work_orders";
            referencedColumns: ["id", "workshop_id"];
          },
          {
            foreignKeyName: "work_order_status_changes_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      work_orders: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          lower_mileage_confirmed: boolean;
          mileage_km: number;
          number: number;
          status: Database["public"]["Enums"]["work_order_status"];
          vehicle_id: string;
          workshop_id: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          lower_mileage_confirmed?: boolean;
          mileage_km: number;
          number: number;
          status?: Database["public"]["Enums"]["work_order_status"];
          vehicle_id: string;
          workshop_id: string;
          year: number;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          lower_mileage_confirmed?: boolean;
          mileage_km?: number;
          number?: number;
          status?: Database["public"]["Enums"]["work_order_status"];
          vehicle_id?: string;
          workshop_id?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: "work_orders_vehicle_same_workshop_fkey";
            columns: ["vehicle_id", "workshop_id"];
            isOneToOne: false;
            referencedRelation: "vehicles";
            referencedColumns: ["id", "workshop_id"];
          },
          {
            foreignKeyName: "work_orders_workshop_id_fkey";
            columns: ["workshop_id"];
            isOneToOne: false;
            referencedRelation: "workshops";
            referencedColumns: ["id"];
          },
        ];
      };
      workshops: {
        Row: {
          address: string | null;
          created_at: string;
          default_hourly_rate_cents: number | null;
          email: string | null;
          id: string;
          name: string;
          owner_id: string;
          phone: string | null;
          tax_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          default_hourly_rate_cents?: number | null;
          email?: string | null;
          id?: string;
          name?: string;
          owner_id: string;
          phone?: string | null;
          tax_id?: string | null;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          default_hourly_rate_cents?: number | null;
          email?: string | null;
          id?: string;
          name?: string;
          owner_id?: string;
          phone?: string | null;
          tax_id?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      change_work_order_status: {
        Args: {
          from_status: Database["public"]["Enums"]["work_order_status"];
          target_order_id: string;
          to_status: Database["public"]["Enums"]["work_order_status"];
        };
        Returns: undefined;
      };
      create_work_order: {
        Args: {
          confirm_lower_mileage?: boolean;
          order_description: string;
          order_mileage_km: number;
          target_vehicle_id: string;
        };
        Returns: string;
      };
      fold_for_search: { Args: { value: string }; Returns: string };
      is_valid_spanish_tax_id: { Args: { value: string }; Returns: boolean };
      search_customers: {
        Args: { name_term?: string; phone_digits?: string };
        Returns: {
          created_at: string;
          email: string | null;
          id: string;
          name: string;
          notes: string | null;
          phone: string;
          tax_id: string | null;
          workshop_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "customers";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      search_vehicles: {
        Args: { plate_term?: string };
        Returns: {
          created_at: string;
          customer_id: string;
          id: string;
          last_mileage_km: number | null;
          make: string;
          model: string;
          plate: string;
          vin: string | null;
          workshop_id: string;
          year: number | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "vehicles";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      work_order_status_locked: {
        Args: { status: Database["public"]["Enums"]["work_order_status"] };
        Returns: boolean;
      };
      work_order_status_transition_allowed: {
        Args: {
          from_status: Database["public"]["Enums"]["work_order_status"];
          to_status: Database["public"]["Enums"]["work_order_status"];
        };
        Returns: boolean;
      };
    };
    Enums: {
      work_order_line_kind: "labour" | "part";
      work_order_status: "quoted" | "approved" | "rejected" | "in_progress" | "ready" | "delivered";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      work_order_line_kind: ["labour", "part"],
      work_order_status: ["quoted", "approved", "rejected", "in_progress", "ready", "delivered"],
    },
  },
} as const;
