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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      connected_devices: {
        Row: {
          created_at: string
          device_name: string
          id: string
          last_seen_at: string | null
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_name: string
          id?: string
          last_seen_at?: string | null
          platform: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_name?: string
          id?: string
          last_seen_at?: string | null
          platform?: string
          user_id?: string
        }
        Relationships: []
      }
      connected_platforms: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          platform: string
          settings: NonNullable<Json>
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          platform: string
          settings?: NonNullable<Json>
          workspace_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          platform?: string
          settings?: NonNullable<Json>
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "connected_platforms_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      constraints: {
        Row: {
          category: string
          created_at: string
          created_by: string
          description: string
          id: string
          is_hard: boolean
          source_platform: string
          source_reference: string | null
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by: string
          description?: string
          id?: string
          is_hard?: boolean
          source_platform?: string
          source_reference?: string | null
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          is_hard?: boolean
          source_platform?: string
          source_reference?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "constraints_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      context_packs: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          state_version: number
          target_platform: string
          task: string
          token_estimate: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          created_by: string
          id?: string
          state_version: number
          target_platform?: string
          task: string
          token_estimate?: number
          workspace_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          state_version?: number
          target_platform?: string
          task?: string
          token_estimate?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "context_packs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      decision_candidates: {
        Row: {
          category: string
          confidence: number | null
          created_at: string
          description: string
          id: string
          ingestion_event_id: string
          reason: string
          reviewed_at: string | null
          reviewed_by: string | null
          source_platform: string
          status: Database["public"]["Enums"]["candidate_status"]
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          confidence?: number | null
          created_at?: string
          description?: string
          id?: string
          ingestion_event_id: string
          reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_platform: string
          status?: Database["public"]["Enums"]["candidate_status"]
          title: string
          workspace_id: string
        }
        Update: {
          category?: string
          confidence?: number | null
          created_at?: string
          description?: string
          id?: string
          ingestion_event_id?: string
          reason?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_platform?: string
          status?: Database["public"]["Enums"]["candidate_status"]
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decision_candidates_ingestion_event_id_fkey"
            columns: ["ingestion_event_id"]
            isOneToOne: false
            referencedRelation: "ingestion_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decision_candidates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      decision_versions: {
        Row: {
          change_type: string
          changed_at: string
          changed_by: string | null
          decision_id: string
          id: string
          snapshot: NonNullable<Json>
          version: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          change_type: string
          changed_at?: string
          changed_by?: string | null
          decision_id: string
          id?: string
          snapshot: NonNullable<Json>
          version: number
          workspace_id: string
        }
        Update: {
          change_type?: string
          changed_at?: string
          changed_by?: string | null
          decision_id?: string
          id?: string
          snapshot?: NonNullable<Json>
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decision_versions_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decision_versions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      decisions: {
        Row: {
          category: string
          confidence: number | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string
          description: string
          id: string
          previous_decision_id: string | null
          reason: string
          source_conversation: string | null
          source_platform: string
          status: Database["public"]["Enums"]["decision_status"]
          title: string
          updated_at: string
          version: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          confidence?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by: string
          description?: string
          id?: string
          previous_decision_id?: string | null
          reason?: string
          source_conversation?: string | null
          source_platform?: string
          status?: Database["public"]["Enums"]["decision_status"]
          title: string
          updated_at?: string
          version?: number
          workspace_id: string
        }
        Update: {
          category?: string
          confidence?: number | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          previous_decision_id?: string | null
          reason?: string
          source_conversation?: string | null
          source_platform?: string
          status?: Database["public"]["Enums"]["decision_status"]
          title?: string
          updated_at?: string
          version?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "decisions_previous_decision_id_fkey"
            columns: ["previous_decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      drift_alerts: {
        Row: {
          candidate_id: string | null
          category: Database["public"]["Enums"]["drift_category"]
          created_at: string
          existing_decision_id: string | null
          explanation: string
          id: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          source_platform: string
          status: Database["public"]["Enums"]["drift_status"]
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          candidate_id?: string | null
          category: Database["public"]["Enums"]["drift_category"]
          created_at?: string
          existing_decision_id?: string | null
          explanation: string
          id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          source_platform?: string
          status?: Database["public"]["Enums"]["drift_status"]
          title: string
          workspace_id: string
        }
        Update: {
          candidate_id?: string | null
          category?: Database["public"]["Enums"]["drift_category"]
          created_at?: string
          existing_decision_id?: string | null
          explanation?: string
          id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          source_platform?: string
          status?: Database["public"]["Enums"]["drift_status"]
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drift_alerts_candidate_id_fkey"
            columns: ["candidate_id"]
            isOneToOne: false
            referencedRelation: "decision_candidates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drift_alerts_existing_decision_id_fkey"
            columns: ["existing_decision_id"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drift_alerts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      history_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          event_type: string
          id: string
          summary: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          event_type: string
          id?: string
          summary: string
          workspace_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          event_type?: string
          id?: string
          summary?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "history_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      implementation_items: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          source_reference: string | null
          status: string
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          id?: string
          source_reference?: string | null
          status?: string
          title: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          source_reference?: string | null
          status?: string
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "implementation_items_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      ingestion_events: {
        Row: {
          actor_id: string
          content_sha256: string
          created_at: string
          extraction_error: string | null
          extraction_status: string
          id: string
          idempotency_key_hash: string | null
          metadata: NonNullable<Json>
          source_conversation: string | null
          source_platform: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          content_sha256: string
          created_at?: string
          extraction_error?: string | null
          extraction_status?: string
          id?: string
          idempotency_key_hash?: string | null
          metadata?: NonNullable<Json>
          source_conversation?: string | null
          source_platform: string
          workspace_id: string
        }
        Update: {
          actor_id?: string
          content_sha256?: string
          created_at?: string
          extraction_error?: string | null
          extraction_status?: string
          id?: string
          idempotency_key_hash?: string | null
          metadata?: NonNullable<Json>
          source_conversation?: string | null
          source_platform?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingestion_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      open_questions: {
        Row: {
          context: string
          created_at: string
          created_by: string
          id: string
          question: string
          resolution: string | null
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          context?: string
          created_at?: string
          created_by: string
          id?: string
          question: string
          resolution?: string | null
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          context?: string
          created_at?: string
          created_by?: string
          id?: string
          question?: string
          resolution?: string | null
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_questions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      rejected_options: {
        Row: {
          description: string
          id: string
          reason: string
          rejected_at: string
          rejected_by: string
          source_platform: string
          source_reference: string | null
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          id?: string
          reason?: string
          rejected_at?: string
          rejected_by: string
          source_platform?: string
          source_reference?: string | null
          title: string
          workspace_id: string
        }
        Update: {
          description?: string
          id?: string
          reason?: string
          rejected_at?: string
          rejected_by?: string
          source_platform?: string
          source_reference?: string | null
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejected_options_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          invited_by: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          description: string
          goal: string
          id: string
          name: string
          owner_id: string
          state_version: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          goal?: string
          id?: string
          name: string
          owner_id: string
          state_version?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          goal?: string
          id?: string
          name?: string
          owner_id?: string
          state_version?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      continuum_auth_context_probe: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      accept_decision_candidate: {
        Args: { target_candidate_id: string }
        Returns: string
      }
      supersede_decision: {
        Args: {
          new_category: string
          new_description: string
          new_reason: string
          new_source_platform?: string
          new_title: string
          old_decision_id: string
        }
        Returns: string
      }
    }
    Enums: {
      candidate_status: "pending" | "accepted" | "dismissed"
      decision_status: "proposed" | "confirmed" | "rejected" | "superseded"
      drift_category:
        | "direct_contradiction"
        | "scope_drift"
        | "constraint_violation"
        | "decision_regression"
        | "potentially_outdated"
      drift_status:
        | "open"
        | "kept_existing"
        | "approved_change"
        | "dismissed"
        | "deferred"
      workspace_role: "editor" | "viewer"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      candidate_status: ["pending", "accepted", "dismissed"],
      decision_status: ["proposed", "confirmed", "rejected", "superseded"],
      drift_category: [
        "direct_contradiction",
        "scope_drift",
        "constraint_violation",
        "decision_regression",
        "potentially_outdated",
      ],
      drift_status: [
        "open",
        "kept_existing",
        "approved_change",
        "dismissed",
        "deferred",
      ],
      workspace_role: ["editor", "viewer"],
    },
  },
} as const
