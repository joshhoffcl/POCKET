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
      ai_consents: {
        Row: {
          agreed_at: string
          feature: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string
          feature: string
          user_id?: string
          version: number
        }
        Update: {
          agreed_at?: string
          feature?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          space_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          space_id?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          space_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_conversations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          conversation_id: string
          created_at: string
          details: Json | null
          id: string
          position: number
          role: string
          text: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          details?: Json | null
          id?: string
          position?: never
          role: string
          text: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          position?: never
          role?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_requests: {
        Row: {
          created_at: string
          feature: string
          finished_at: string | null
          id: string
          input_tokens: number
          output_tokens: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature: string
          finished_at?: string | null
          id?: string
          input_tokens?: number
          output_tokens?: number
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          feature?: string
          finished_at?: string | null
          id?: string
          input_tokens?: number
          output_tokens?: number
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount: number
          archived_at: string | null
          category_id: string
          category_type: string
          created_at: string
          ends_on: string
          id: string
          name: string
          owner_id: string
          period: string
          starts_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          archived_at?: string | null
          category_id: string
          category_type?: never
          created_at?: string
          ends_on: string
          id?: string
          name: string
          owner_id?: string
          period?: string
          starts_on: string
          updated_at?: string
        }
        Update: {
          amount?: number
          archived_at?: string | null
          category_id?: string
          category_type?: never
          created_at?: string
          ends_on?: string
          id?: string
          name?: string
          owner_id?: string
          period?: string
          starts_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_category_type_fkey"
            columns: ["category_id", "category_type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
        ]
      }
      financial_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          changes: NonNullable<Json>
          created_at: string
          id: string
          owner_id: string
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changes: NonNullable<Json>
          created_at?: string
          id?: string
          owner_id: string
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          owner_id?: string
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      financial_transactions: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string
          occurred_on: string
          owner_id: string
          payment_method: string | null
          pocket_id: string | null
          title: string
          type: string
          updated_at: string
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string
          occurred_on: string
          owner_id?: string
          payment_method?: string | null
          pocket_id?: string | null
          title: string
          type: string
          updated_at?: string
          voided_at?: string | null
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string
          occurred_on?: string
          owner_id?: string
          payment_method?: string | null
          pocket_id?: string | null
          title?: string
          type?: string
          updated_at?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_transactions_category_id_type_fkey"
            columns: ["category_id", "type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
          {
            foreignKeyName: "financial_transactions_pocket_id_owner_id_fkey"
            columns: ["pocket_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "money_pockets"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      money_pockets: {
        Row: {
          allow_overspend: boolean
          archived_at: string | null
          color: string
          created_at: string
          description: string
          icon: string
          id: string
          name: string
          owner_id: string
          target_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_overspend?: boolean
          archived_at?: string | null
          color: string
          created_at?: string
          description?: string
          icon: string
          id?: string
          name: string
          owner_id?: string
          target_amount?: number | null
          updated_at?: string
        }
        Update: {
          allow_overspend?: boolean
          archived_at?: string | null
          color?: string
          created_at?: string
          description?: string
          icon?: string
          id?: string
          name?: string
          owner_id?: string
          target_amount?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      notification_settings: {
        Row: {
          muted: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          muted?: string[]
          user_id?: string
        }
        Update: {
          muted?: string[]
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          amount: number | null
          created_at: string
          dedupe_key: string | null
          entity_id: string | null
          from_date: string | null
          id: string
          read_at: string | null
          space_id: string | null
          text: string
          to_date: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount?: number | null
          created_at?: string
          dedupe_key?: string | null
          entity_id?: string | null
          from_date?: string | null
          id?: string
          read_at?: string | null
          space_id?: string | null
          text: string
          to_date?: string | null
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          amount?: number | null
          created_at?: string
          dedupe_key?: string | null
          entity_id?: string | null
          from_date?: string | null
          id?: string
          read_at?: string | null
          space_id?: string | null
          text?: string
          to_date?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      pocket_entries: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          entry_date: string
          from_pocket_id: string | null
          id: string
          note: string
          owner_id: string
          to_pocket_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          entry_date: string
          from_pocket_id?: string | null
          id?: string
          note?: string
          owner_id?: string
          to_pocket_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          from_pocket_id?: string | null
          id?: string
          note?: string
          owner_id?: string
          to_pocket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pocket_entries_from_pocket_id_owner_id_fkey"
            columns: ["from_pocket_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "money_pockets"
            referencedColumns: ["id", "owner_id"]
          },
          {
            foreignKeyName: "pocket_entries_to_pocket_id_owner_id_fkey"
            columns: ["to_pocket_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "money_pockets"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          created_at: string
          id: string
          image_hash: string
          owner_id: string
          reading: Json | null
          reference: string
          tax: number | null
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          image_hash: string
          owner_id?: string
          reading?: Json | null
          reference?: string
          tax?: number | null
          transaction_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_hash?: string
          owner_id?: string
          reading?: Json | null
          reference?: string
          tax?: number | null
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receipts_transaction_id_owner_id_fkey"
            columns: ["transaction_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "financial_transactions"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      recurring_occurrences: {
        Row: {
          created_at: string
          due_on: string
          id: string
          is_automatic: boolean
          owner_id: string
          problem: string | null
          recurring_id: string
          status: string
          transaction_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_on: string
          id?: string
          is_automatic?: boolean
          owner_id: string
          problem?: string | null
          recurring_id: string
          status?: string
          transaction_id?: string | null
        }
        Update: {
          created_at?: string
          due_on?: string
          id?: string
          is_automatic?: boolean
          owner_id?: string
          problem?: string | null
          recurring_id?: string
          status?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_occurrences_recurring_id_owner_id_fkey"
            columns: ["recurring_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "recurring_transactions"
            referencedColumns: ["id", "owner_id"]
          },
          {
            foreignKeyName: "recurring_occurrences_transaction_id_owner_id_fkey"
            columns: ["transaction_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "financial_transactions"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      recurring_transactions: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          ends_on: string | null
          every: number
          id: string
          is_automatic: boolean
          next_on: string | null
          next_step: number
          notes: string
          owner_id: string
          paused_at: string | null
          payment_method: string | null
          pocket_id: string | null
          remind_days: number
          starts_on: string
          title: string
          type: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          ends_on?: string | null
          every: number
          id: string
          is_automatic?: boolean
          next_on?: string | null
          next_step?: number
          notes?: string
          owner_id?: string
          paused_at?: string | null
          payment_method?: string | null
          pocket_id?: string | null
          remind_days?: number
          starts_on: string
          title: string
          type: string
          unit: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          ends_on?: string | null
          every?: number
          id?: string
          is_automatic?: boolean
          next_on?: string | null
          next_step?: number
          notes?: string
          owner_id?: string
          paused_at?: string | null
          payment_method?: string | null
          pocket_id?: string | null
          remind_days?: number
          starts_on?: string
          title?: string
          type?: string
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_category_id_type_fkey"
            columns: ["category_id", "type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
          {
            foreignKeyName: "recurring_transactions_pocket_id_owner_id_fkey"
            columns: ["pocket_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "money_pockets"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      savings_goal_entries: {
        Row: {
          amount: number
          corrects_id: string | null
          created_at: string
          created_by: string | null
          entry_date: string
          goal_id: string
          id: string
          note: string
          owner_id: string
          reverses_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          corrects_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date: string
          goal_id: string
          id?: string
          note?: string
          owner_id?: string
          reverses_id?: string | null
          type: string
        }
        Update: {
          amount?: number
          corrects_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          goal_id?: string
          id?: string
          note?: string
          owner_id?: string
          reverses_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "savings_goal_entries_goal_id_owner_id_fkey"
            columns: ["goal_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "owner_id"]
          },
          {
            foreignKeyName: "savings_goal_entries_reverses_id_goal_id_fkey"
            columns: ["reverses_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "savings_goal_entries_reverses_id_goal_id_fkey"
            columns: ["reverses_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
        ]
      }
      savings_goals: {
        Row: {
          archived_at: string | null
          category: string
          cover_path: string | null
          created_at: string
          description: string
          icon: string
          id: string
          name: string
          owner_id: string
          target_amount: number
          target_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category: string
          cover_path?: string | null
          created_at?: string
          description?: string
          icon: string
          id?: string
          name: string
          owner_id?: string
          target_amount: number
          target_date?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string
          cover_path?: string | null
          created_at?: string
          description?: string
          icon?: string
          id?: string
          name?: string
          owner_id?: string
          target_amount?: number
          target_date?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      savings_reminders: {
        Row: {
          amount: number | null
          created_at: string
          goal_id: string
          next_on: string
          owner_id: string
          starts_on: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          goal_id: string
          next_on: string
          owner_id?: string
          starts_on: string
          unit: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          goal_id?: string
          next_on?: string
          owner_id?: string
          starts_on?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_reminders_goal_id_owner_id_fkey"
            columns: ["goal_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      shared_activity_logs: {
        Row: {
          actor_id: string | null
          amount: number | null
          changes: Json | null
          created_at: string
          description: string
          entity_id: string | null
          id: string
          space_id: string
          subject_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount?: number | null
          changes?: Json | null
          created_at?: string
          description: string
          entity_id?: string | null
          id?: string
          space_id: string
          subject_id?: string | null
          type: string
        }
        Update: {
          actor_id?: string | null
          amount?: number | null
          changes?: Json | null
          created_at?: string
          description?: string
          entity_id?: string | null
          id?: string
          space_id?: string
          subject_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_activity_logs_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_activity_logs_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_budgets: {
        Row: {
          alert_level: number
          amount: number
          archived_at: string | null
          category_id: string
          category_type: string
          created_at: string
          created_by: string | null
          ends_on: string
          id: string
          name: string
          period: string
          space_id: string
          starts_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_level?: number
          amount: number
          archived_at?: string | null
          category_id: string
          category_type?: never
          created_at?: string
          created_by?: string | null
          ends_on: string
          id?: string
          name: string
          period?: string
          space_id: string
          starts_on: string
          updated_at?: string
        }
        Update: {
          alert_level?: number
          amount?: number
          archived_at?: string | null
          category_id?: string
          category_type?: never
          created_at?: string
          created_by?: string | null
          ends_on?: string
          id?: string
          name?: string
          period?: string
          space_id?: string
          starts_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_budgets_category_id_category_type_fkey"
            columns: ["category_id", "category_type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
          {
            foreignKeyName: "shared_budgets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_budgets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_expense_splits: {
        Row: {
          id: string
          member_id: string | null
          share: number
          space_id: string
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          member_id?: string | null
          share: number
          space_id: string
          transaction_id: string
        }
        Update: {
          id?: string
          member_id?: string | null
          share?: number
          space_id?: string
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_expense_splits_space_id_member_id_fkey"
            columns: ["space_id", "member_id"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
          {
            foreignKeyName: "shared_expense_splits_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transaction_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_expense_splits_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transactions"
            referencedColumns: ["id", "space_id"]
          },
        ]
      }
      shared_savings_goal_entries: {
        Row: {
          amount: number
          contributor_id: string | null
          corrects_id: string | null
          created_at: string
          created_by: string | null
          entry_date: string
          goal_id: string
          id: string
          note: string
          reverses_id: string | null
          space_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          contributor_id?: string | null
          corrects_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date: string
          goal_id: string
          id?: string
          note?: string
          reverses_id?: string | null
          space_id: string
          type: string
        }
        Update: {
          amount?: number
          contributor_id?: string | null
          corrects_id?: string | null
          created_at?: string
          created_by?: string | null
          entry_date?: string
          goal_id?: string
          id?: string
          note?: string
          reverses_id?: string | null
          space_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goals"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_reverses_id_goal_id_fkey"
            columns: ["reverses_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_reverses_id_goal_id_fkey"
            columns: ["reverses_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_space_id_contributor_id_fkey"
            columns: ["space_id", "contributor_id"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      shared_savings_goals: {
        Row: {
          archived_at: string | null
          category: string
          cover_path: string | null
          created_at: string
          created_by: string | null
          description: string
          icon: string
          id: string
          name: string
          space_id: string
          target_amount: number
          target_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          category: string
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          icon: string
          id?: string
          name: string
          space_id: string
          target_amount: number
          target_date?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          icon?: string
          id?: string
          name?: string
          space_id?: string
          target_amount?: number
          target_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_savings_goals_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_savings_goals_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_settlements: {
        Row: {
          amount: number
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          created_by: string | null
          from_member: string | null
          id: string
          note: string
          settled_on: string
          space_id: string
          to_member: string | null
          transaction_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          created_by?: string | null
          from_member?: string | null
          id?: string
          note?: string
          settled_on: string
          space_id: string
          to_member?: string | null
          transaction_id: string
        }
        Update: {
          amount?: number
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          created_by?: string | null
          from_member?: string | null
          id?: string
          note?: string
          settled_on?: string
          space_id?: string
          to_member?: string | null
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_settlements_space_id_from_member_fkey"
            columns: ["space_id", "from_member"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
          {
            foreignKeyName: "shared_settlements_space_id_to_member_fkey"
            columns: ["space_id", "to_member"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
          {
            foreignKeyName: "shared_settlements_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transaction_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_settlements_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transactions"
            referencedColumns: ["id", "space_id"]
          },
        ]
      }
      shared_space_invitations: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          responded_at: string | null
          role: string
          space_id: string
          status: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          responded_at?: string | null
          role: string
          space_id: string
          status?: string
          token_hash: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          responded_at?: string | null
          role?: string
          space_id?: string
          status?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_space_invitations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_space_invitations_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_space_members: {
        Row: {
          ended_at: string | null
          joined_at: string
          role: string
          space_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ended_at?: string | null
          joined_at?: string
          role: string
          space_id: string
          status?: string
          user_id: string
        }
        Update: {
          ended_at?: string | null
          joined_at?: string
          role?: string
          space_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_space_members_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_space_members_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_spaces: {
        Row: {
          archived_at: string | null
          cover_path: string | null
          created_at: string
          created_by: string | null
          currency: string
          description: string
          id: string
          name: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          name: string
          type: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          name?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      shared_transactions: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          created_by: string | null
          description: string
          id: string
          notes: string
          occurred_on: string
          paid_by: string | null
          space_id: string
          split_member_ids: string[] | null
          split_method: string | null
          split_weights: number[] | null
          title: string
          type: string
          updated_at: string
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          notes?: string
          occurred_on: string
          paid_by?: string | null
          space_id: string
          split_member_ids?: string[] | null
          split_method?: string | null
          split_weights?: number[] | null
          title: string
          type: string
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          notes?: string
          occurred_on?: string
          paid_by?: string | null
          space_id?: string
          split_member_ids?: string[] | null
          split_method?: string | null
          split_weights?: number[] | null
          title?: string
          type?: string
          updated_at?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_transactions_category_id_type_fkey"
            columns: ["category_id", "type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_paid_by_fkey"
            columns: ["space_id", "paid_by"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      suggestion_dismissals: {
        Row: {
          dismissed_at: string
          key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          dismissed_at?: string
          key: string
          user_id?: string
        }
        Update: {
          dismissed_at?: string
          key?: string
          user_id?: string
        }
        Relationships: []
      }
      summary_schedules: {
        Row: {
          created_at: string
          every: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          every: string
          kind: string
          user_id?: string
        }
        Update: {
          created_at?: string
          every?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      transaction_categories: {
        Row: {
          icon: string
          id: string
          name: string
          position: number
          type: string
        }
        ComputedFields: never
        Insert: {
          icon: string
          id?: string
          name: string
          position: number
          type: string
        }
        Update: {
          icon?: string
          id?: string
          name?: string
          position?: number
          type?: string
        }
        Relationships: []
      }
    }
    Views: {
      budget_summaries: {
        Row: {
          amount: number | null
          archived_at: string | null
          category_icon: string | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          ends_on: string | null
          id: string | null
          name: string | null
          period: string | null
          remaining: number | null
          share_used: number | null
          spent: number | null
          starts_on: string | null
          status: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      money_pocket_summaries: {
        Row: {
          allocated: number | null
          allow_overspend: boolean | null
          archived_at: string | null
          balance: number | null
          color: string | null
          created_at: string | null
          description: string | null
          has_history: boolean | null
          icon: string | null
          id: string | null
          name: string | null
          spent: number | null
          target_amount: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      my_space_invitations: {
        Row: {
          expires_at: string | null
          id: string | null
          invited_by_name: string | null
          role: string | null
          space_name: string | null
          space_type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      pocket_activity: {
        Row: {
          amount: number | null
          category_icon: string | null
          category_name: string | null
          created_at: string | null
          day: string | null
          id: string | null
          kind: string | null
          note: string | null
          other_pocket_id: string | null
          other_pocket_name: string | null
          pocket_id: string | null
          title: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      savings_goal_history: {
        Row: {
          amount: number | null
          cancelled_at: string | null
          corrects_id: string | null
          created_at: string | null
          entry_date: string | null
          goal_archived: boolean | null
          goal_id: string | null
          goal_name: string | null
          id: string | null
          note: string | null
          status: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "savings_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
        ]
      }
      savings_goal_summaries: {
        Row: {
          archived_at: string | null
          balance: number | null
          category: string | null
          cover_path: string | null
          created_at: string | null
          description: string | null
          entry_count: number | null
          icon: string | null
          id: string | null
          name: string | null
          progress: number | null
          remaining: number | null
          status: string | null
          target_amount: number | null
          target_date: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      shared_budget_summaries: {
        Row: {
          amount: number | null
          archived_at: string | null
          category_icon: string | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          ends_on: string | null
          id: string | null
          name: string | null
          period: string | null
          remaining: number | null
          share_used: number | null
          space_id: string | null
          spender_ids: string[] | null
          spent: number | null
          starts_on: string | null
          status: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_budgets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_budgets_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_debts: {
        Row: {
          amount: number | null
          expenses: number | null
          from_member: string | null
          space_id: string | null
          to_member: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_expense_splits_space_id_member_id_fkey"
            columns: ["space_id", "from_member"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      shared_goal_contributions: {
        Row: {
          amount: number | null
          contributor_id: string | null
          goal_id: string | null
          space_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goals"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_space_id_contributor_id_fkey"
            columns: ["space_id", "contributor_id"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      shared_goal_history: {
        Row: {
          amount: number | null
          cancelled_at: string | null
          contributor_id: string | null
          corrects_id: string | null
          created_at: string | null
          created_by: string | null
          entry_date: string | null
          goal_archived: boolean | null
          goal_id: string | null
          goal_name: string | null
          id: string | null
          note: string | null
          space_id: string | null
          status: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_history"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_corrects_id_goal_id_fkey"
            columns: ["corrects_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goal_entries"
            referencedColumns: ["id", "goal_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_goal_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_goal_id_space_id_fkey"
            columns: ["goal_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_savings_goals"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_savings_goal_entries_space_id_contributor_id_fkey"
            columns: ["space_id", "contributor_id"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
      shared_goal_summaries: {
        Row: {
          archived_at: string | null
          balance: number | null
          category: string | null
          cover_path: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          entry_count: number | null
          icon: string | null
          id: string | null
          name: string | null
          progress: number | null
          remaining: number | null
          space_id: string | null
          status: string | null
          target_amount: number | null
          target_date: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_savings_goals_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_savings_goals_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_space_people: {
        Row: {
          avatar_path: string | null
          ended_at: string | null
          full_name: string | null
          joined_at: string | null
          role: string | null
          space_id: string | null
          status: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      shared_space_summaries: {
        Row: {
          active_goals: number | null
          archived_at: string | null
          cover_path: string | null
          created_at: string | null
          currency: string | null
          description: string | null
          i_owe: number | null
          id: string | null
          member_count: number | null
          my_role: string | null
          name: string | null
          owed_to_me: number | null
          saved: number | null
          spent: number | null
          spent_this_month: number | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      shared_split_balances: {
        Row: {
          id: string | null
          member_id: string | null
          occurred_on: string | null
          outstanding: number | null
          paid_by: string | null
          settled: number | null
          share: number | null
          space_id: string | null
          title: string | null
          transaction_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_expense_splits_space_id_member_id_fkey"
            columns: ["space_id", "member_id"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
          {
            foreignKeyName: "shared_expense_splits_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transaction_summaries"
            referencedColumns: ["id", "space_id"]
          },
          {
            foreignKeyName: "shared_expense_splits_transaction_id_space_id_fkey"
            columns: ["transaction_id", "space_id"]
            isOneToOne: false
            referencedRelation: "shared_transactions"
            referencedColumns: ["id", "space_id"]
          },
        ]
      }
      shared_transaction_summaries: {
        Row: {
          amount: number | null
          category_icon: string | null
          category_id: string | null
          category_name: string | null
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string | null
          notes: string | null
          occurred_on: string | null
          outstanding: number | null
          paid_by: string | null
          space_id: string | null
          split_member_ids: string[] | null
          split_method: string | null
          split_weights: number[] | null
          status: string | null
          title: string | null
          type: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shared_transactions_category_id_type_fkey"
            columns: ["category_id", "type"]
            isOneToOne: false
            referencedRelation: "transaction_categories"
            referencedColumns: ["id", "type"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_space_summaries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "shared_spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_transactions_space_id_paid_by_fkey"
            columns: ["space_id", "paid_by"]
            isOneToOne: false
            referencedRelation: "shared_space_members"
            referencedColumns: ["space_id", "user_id"]
          },
        ]
      }
    }
    Functions: {
      account_files: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket: string
          path: string
        }[]
      }
      begin_ai_request: {
        Args: { consent_version: number; feature: string; needs: string[] }
        Returns: string
      }
      cancel_space_invitation: {
        Args: { invitation: string }
        Returns: undefined
      }
      confirm_receipt: {
        Args: {
          amount: number
          category_id: string
          notes: string
          occurred_on: string
          payment_method: string
          pocket_id: string
          receipt: string
          reference: string
          tax: number
          title: string
        }
        Returns: undefined
      }
      correct_goal_entry: {
        Args: {
          amount: number
          entry_date: string
          entry_id: string
          note?: string
          replacement_id: string
          type: string
        }
        Returns: undefined
      }
      correct_shared_goal_entry: {
        Args: {
          amount: number
          entry_date: string
          entry_id: string
          note?: string
          replacement_id: string
          type: string
        }
        Returns: undefined
      }
      create_money_pocket: {
        Args: {
          allow_overspend?: boolean
          color: string
          description?: string
          icon: string
          initial_amount?: number
          name: string
          pocket_id: string
          target_amount?: number
        }
        Returns: undefined
      }
      create_savings_goal: {
        Args: {
          category: string
          description?: string
          goal_id: string
          icon: string
          initial_amount?: number
          name: string
          target_amount: number
          target_date?: string
        }
        Returns: undefined
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      end_space_membership: {
        Args: { member: string; space: string }
        Returns: undefined
      }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      finish_ai_request: {
        Args: {
          answered: boolean
          request: string
          tokens_in: number
          tokens_out: number
        }
        Returns: undefined
      }
      insights_budgets: {
        Args: { category?: string; from_date: string; to_date: string }
        Returns: Json
      }
      insights_overview: {
        Args: {
          bucket: string
          from_date: string
          previous_from: string
          previous_to: string
          to_date: string
        }
        Returns: Json
      }
      insights_savings: {
        Args: {
          from_date: string
          goal?: string
          previous_from: string
          previous_to: string
          to_date: string
        }
        Returns: Json
      }
      insights_shared: {
        Args: {
          from_date: string
          previous_from: string
          previous_to: string
          space: string
          to_date: string
        }
        Returns: Json
      }
      insights_spending: {
        Args: {
          category?: string
          from_date: string
          previous_from: string
          previous_to: string
          to_date: string
        }
        Returns: Json
      }
      invite_to_space: {
        Args: { address: string; invited_role: string; space: string }
        Returns: string
      }
      money_position: {
        Args: Record<PropertyKey, never>
        Returns: {
          expenses: number
          in_goals: number
          in_pockets: number
          income: number
          unassigned: number
        }[]
      }
      preview_space_invitation: {
        Args: { token: string }
        Returns: {
          expires_at: string
          id: string
          invited_by_name: string
          role: string
          space_id: string
          space_name: string
          space_type: string
          state: string
        }[]
      }
      receipt_matches: {
        Args: {
          amount: number
          merchant: string
          occurred_on: string
          receipt: string
          reference: string
        }
        Returns: {
          matched_amount: number
          matched_on: string
          reason: string
          title: string
        }[]
      }
      record_occurrence: {
        Args: {
          amount: number
          category_id: string
          notes: string
          occurred_on: string
          occurrence: string
          payment_method: string
          pocket_id: string
          title: string
        }
        Returns: undefined
      }
      renew_space_invitation: { Args: { invitation: string }; Returns: string }
      respond_to_space_invitation: {
        Args: { accept: boolean; invitation: string }
        Returns: string
      }
      set_space_member_role: {
        Args: { member: string; new_role: string; space: string }
        Returns: undefined
      }
      today_in_manila: { Args: Record<PropertyKey, never>; Returns: string }
      transaction_totals: {
        Args: {
          category?: string
          from_date?: string
          search_pattern?: string
          to_date?: string
        }
        Returns: {
          expenses: number
          income: number
        }[]
      }
      transfer_space_ownership: {
        Args: { member: string; space: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
