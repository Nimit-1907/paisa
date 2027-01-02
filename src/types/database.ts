export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          variables?: Json
          query?: string
          operationName?: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      reminder_devices: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          session_id: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          session_id: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      reminders_sent: {
        Row: {
          due_on: string
          sent_at: string | null
          taken_at: string
          tries: number
          user_id: string
        }
        Insert: {
          due_on: string
          sent_at?: string | null
          taken_at?: string
          tries?: number
          user_id: string
        }
        Update: {
          due_on?: string
          sent_at?: string | null
          taken_at?: string
          tries?: number
          user_id?: string
        }
        Relationships: []
      }
      sms_account_hints: {
        Row: {
          account_id: string
          last4: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          last4: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          last4?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_account_hints_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sms_account_hints_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "sms_account_hints_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_inbox: {
        Row: {
          account_last4: string | null
          amount: number | null
          body: string
          body_hash: string
          decided_at: string | null
          direction: string | null
          happened_at: string
          id: string
          payee: string | null
          received_at: string
          ref: string | null
          sender: string | null
          status: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          account_last4?: string | null
          amount?: number | null
          body: string
          body_hash: string
          decided_at?: string | null
          direction?: string | null
          happened_at?: string
          id?: string
          payee?: string | null
          received_at?: string
          ref?: string | null
          sender?: string | null
          status?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          account_last4?: string | null
          amount?: number | null
          body?: string
          body_hash?: string
          decided_at?: string | null
          direction?: string | null
          happened_at?: string
          id?: string
          payee?: string | null
          received_at?: string
          ref?: string | null
          sender?: string | null
          status?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_inbox_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_links: {
        Row: {
          created_at: string
          last_received_at: string | null
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          last_received_at?: string | null
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          last_received_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      split_bills: {
        Row: {
          amount: number
          changed_by: string | null
          client_id: string | null
          created_at: string
          expense_id: string | null
          group_id: string
          id: string
          lent_id: string | null
          note: string
          paid_by: string
          spent_on: string
          split: string
          user_id: string | null
          version: number
        }
        Insert: {
          amount: number
          changed_by?: string | null
          client_id?: string | null
          created_at?: string
          expense_id?: string | null
          group_id: string
          id?: string
          lent_id?: string | null
          note: string
          paid_by: string
          spent_on: string
          split: string
          user_id?: string | null
          version?: number
        }
        Update: {
          amount?: number
          changed_by?: string | null
          client_id?: string | null
          created_at?: string
          expense_id?: string | null
          group_id?: string
          id?: string
          lent_id?: string | null
          note?: string
          paid_by?: string
          spent_on?: string
          split?: string
          user_id?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "split_bills_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "split_balances"
            referencedColumns: ["member_id"]
          },
          {
            foreignKeyName: "split_bills_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "split_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_bills_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_bills_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "split_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_bills_lent_id_fkey"
            columns: ["lent_id"]
            isOneToOne: false
            referencedRelation: "debt_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_bills_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "split_balances"
            referencedColumns: ["member_id"]
          },
          {
            foreignKeyName: "split_bills_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "split_members"
            referencedColumns: ["id"]
          },
        ]
      }
      split_groups: {
        Row: {
          created_at: string
          currency_code: string
          decimal_places: number
          id: string
          invite_token: string
          name: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          currency_code: string
          decimal_places: number
          id?: string
          invite_token?: string
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          currency_code?: string
          decimal_places?: number
          id?: string
          invite_token?: string
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      split_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          joined_at: string | null
          name: string
          upi_id: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          joined_at?: string | null
          name: string
          upi_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          joined_at?: string | null
          name?: string
          upi_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "split_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "split_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      split_settlements: {
        Row: {
          amount: number
          answer_client_id: string | null
          client_id: string | null
          created_at: string
          expense_id: string | null
          from_member: string
          got_back_id: string | null
          group_id: string
          id: string
          lent_id: string | null
          settled_on: string
          state: string
          to_member: string
          user_id: string | null
        }
        Insert: {
          amount: number
          answer_client_id?: string | null
          client_id?: string | null
          created_at?: string
          expense_id?: string | null
          from_member: string
          got_back_id?: string | null
          group_id: string
          id?: string
          lent_id?: string | null
          settled_on: string
          state?: string
          to_member: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          answer_client_id?: string | null
          client_id?: string | null
          created_at?: string
          expense_id?: string | null
          from_member?: string
          got_back_id?: string | null
          group_id?: string
          id?: string
          lent_id?: string | null
          settled_on?: string
          state?: string
          to_member?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "split_settlements_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_settlements_from_member_fkey"
            columns: ["from_member"]
            isOneToOne: false
            referencedRelation: "split_balances"
            referencedColumns: ["member_id"]
          },
          {
            foreignKeyName: "split_settlements_from_member_fkey"
            columns: ["from_member"]
            isOneToOne: false
            referencedRelation: "split_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_settlements_got_back_id_fkey"
            columns: ["got_back_id"]
            isOneToOne: false
            referencedRelation: "debt_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_settlements_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "split_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_settlements_lent_id_fkey"
            columns: ["lent_id"]
            isOneToOne: false
            referencedRelation: "debt_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_settlements_to_member_fkey"
            columns: ["to_member"]
            isOneToOne: false
            referencedRelation: "split_balances"
            referencedColumns: ["member_id"]
          },
          {
            foreignKeyName: "split_settlements_to_member_fkey"
            columns: ["to_member"]
            isOneToOne: false
            referencedRelation: "split_members"
            referencedColumns: ["id"]
          },
        ]
      }
      split_shares: {
        Row: {
          amount: number
          bill_id: string
          filled: boolean
          member_id: string
          parts: number | null
        }
        Insert: {
          amount: number
          bill_id: string
          filled?: boolean
          member_id: string
          parts?: number | null
        }
        Update: {
          amount?: number
          bill_id?: string
          filled?: boolean
          member_id?: string
          parts?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "split_shares_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "split_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_shares_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "split_balances"
            referencedColumns: ["member_id"]
          },
          {
            foreignKeyName: "split_shares_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "split_members"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_suggestion_dismissals: {
        Row: {
          created_at: string
          key: string
          user_id: string
        }
        Insert: {
          created_at?: string
          key: string
          user_id: string
        }
        Update: {
          created_at?: string
          key?: string
          user_id?: string
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      transaction_tags: {
        Row: {
          tag_id: string
          transaction_id: string
          user_id: string
        }
        Insert: {
          tag_id: string
          transaction_id: string
          user_id: string
        }
        Update: {
          tag_id?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_tags_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          archived: boolean
          credit_limit: number | null
          due_day: number | null
          created_at: string
          icon: string | null
          id: string
          include_in_total: boolean
          initial_balance: number
          name: string
          sort_order: number
          tint: string
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          credit_limit?: number | null
          due_day?: number | null
          created_at?: string
          icon?: string | null
          id?: string
          include_in_total?: boolean
          initial_balance?: number
          name: string
          sort_order?: number
          tint?: string
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          credit_limit?: number | null
          due_day?: number | null
          created_at?: string
          icon?: string | null
          id?: string
          include_in_total?: boolean
          initial_balance?: number
          name?: string
          sort_order?: number
          tint?: string
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          id: string
          month: string
          updated_at: string
          user_id: string
          rollover: boolean
        }
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          id?: string
          month: string
          updated_at?: string
          user_id: string
          rollover?: boolean
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          id?: string
          month?: string
          updated_at?: string
          user_id?: string
          rollover?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "category_usage"
            referencedColumns: ["category_id"]
          },
        ]
      }
      categories: {
        Row: {
          archived: boolean
          created_at: string
          icon: string | null
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          sort_order: number
          tint: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          created_at?: string
          icon?: string | null
          id?: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          sort_order?: number
          tint?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          created_at?: string
          icon?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          name?: string
          sort_order?: number
          tint?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      debt_movements: {
        Row: {
          account_id: string
          amount: number
          created_at: string
          due_on: string | null
          id: string
          kind: Database["public"]["Enums"]["debt_kind"]
          note: string | null
          occurred_at: string
          person_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          created_at?: string
          due_on?: string | null
          id?: string
          kind: Database["public"]["Enums"]["debt_kind"]
          note?: string | null
          occurred_at?: string
          person_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          created_at?: string
          due_on?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["debt_kind"]
          note?: string | null
          occurred_at?: string
          person_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debt_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "debt_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "debt_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debt_movements_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debt_movements_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people_balances"
            referencedColumns: ["person_id"]
          },
        ]
      }
      investment_entries: {
        Row: {
          amount: number
          created_at: string
          id: string
          investment_id: string
          account_id: string | null
          note: string | null
          occurred_on: string
          price: number | null
          scheduled: boolean
          type: Database["public"]["Enums"]["investment_entry_type"]
          units: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          investment_id: string
          account_id?: string | null
          note?: string | null
          occurred_on: string
          price?: number | null
          scheduled?: boolean
          type: Database["public"]["Enums"]["investment_entry_type"]
          units?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          investment_id?: string
          account_id?: string | null
          note?: string | null
          occurred_on?: string
          price?: number | null
          scheduled?: boolean
          type?: Database["public"]["Enums"]["investment_entry_type"]
          units?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_entries_investment_id_fkey"
            columns: ["investment_id"]
            isOneToOne: false
            referencedRelation: "investment_summary"
            referencedColumns: ["investment_id"]
          },
          {
            foreignKeyName: "investment_entries_investment_id_fkey"
            columns: ["investment_id"]
            isOneToOne: false
            referencedRelation: "investments"
            referencedColumns: ["id"]
          },
        ]
      }
      investment_goals: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          target_amount: number | null
          target_date: string | null
          tint: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          target_amount?: number | null
          target_date?: string | null
          tint?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          target_amount?: number | null
          target_date?: string | null
          tint?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      investments: {
        Row: {
          anchor_day: number | null
          closed_on: string | null
          created_at: string
          end_date: string | null
          folio: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"] | null
          goal_id: string | null
          id: string
          installments_total: number | null
          interest_rate: number | null
          interval_count: number | null
          kind: Database["public"]["Enums"]["investment_kind"]
          account_id: string | null
          last_run_on: string | null
          maturity_amount: number | null
          maturity_date: string | null
          name: string
          next_run_on: string | null
          note: string | null
          paused: boolean
          platform: string | null
          sched_amount: number | null
          skipped_dates: string[]
          start_date: string | null
          status: string
          tenure_months: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          anchor_day?: number | null
          closed_on?: string | null
          created_at?: string
          end_date?: string | null
          folio?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"] | null
          goal_id?: string | null
          id?: string
          installments_total?: number | null
          interest_rate?: number | null
          interval_count?: number | null
          kind: Database["public"]["Enums"]["investment_kind"]
          account_id?: string | null
          last_run_on?: string | null
          maturity_amount?: number | null
          maturity_date?: string | null
          name: string
          next_run_on?: string | null
          note?: string | null
          paused?: boolean
          platform?: string | null
          sched_amount?: number | null
          skipped_dates?: string[]
          start_date?: string | null
          status?: string
          tenure_months?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          anchor_day?: number | null
          closed_on?: string | null
          created_at?: string
          end_date?: string | null
          folio?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"] | null
          goal_id?: string | null
          id?: string
          installments_total?: number | null
          interest_rate?: number | null
          interval_count?: number | null
          kind?: Database["public"]["Enums"]["investment_kind"]
          account_id?: string | null
          last_run_on?: string | null
          maturity_amount?: number | null
          maturity_date?: string | null
          name?: string
          next_run_on?: string | null
          note?: string | null
          paused?: boolean
          platform?: string | null
          sched_amount?: number | null
          skipped_dates?: string[]
          start_date?: string | null
          status?: string
          tenure_months?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investments_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "investment_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      month_budgets: {
        Row: {
          amount: number
          created_at: string
          id: string
          month: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          month: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          month?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      people: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          currency_code: string
          currency_symbol: string
          decimal_places: number
          display_name: string | null
          first_record_seen: boolean
          haptics: boolean
          id: string
          last_recurring_check: string | null
          month_start_day: number
          password_attempt_window: string | null
          password_attempts: number
          show_paise: boolean
          theme: string | null
          timezone: string
          updated_at: string
          week_start: number
        }
        Insert: {
          created_at?: string
          currency_code?: string
          currency_symbol?: string
          decimal_places?: number
          display_name?: string | null
          first_record_seen?: boolean
          haptics?: boolean
          id: string
          last_recurring_check?: string | null
          month_start_day?: number
          password_attempt_window?: string | null
          password_attempts?: number
          show_paise?: boolean
          theme?: string | null
          timezone?: string
          updated_at?: string
          week_start?: number
        }
        Update: {
          created_at?: string
          currency_code?: string
          currency_symbol?: string
          decimal_places?: number
          display_name?: string | null
          first_record_seen?: boolean
          haptics?: boolean
          id?: string
          last_recurring_check?: string | null
          month_start_day?: number
          password_attempt_window?: string | null
          password_attempts?: number
          show_paise?: boolean
          theme?: string | null
          timezone?: string
          updated_at?: string
          week_start?: number
        }
        Relationships: []
      }
      recurring_rules: {
        Row: {
          account_id: string
          active: boolean
          amount: number
          anchor_day: number | null
          category_id: string | null
          created_at: string
          end_date: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          id: string
          interval_count: number
          last_run_on: string | null
          next_run_on: string
          note: string | null
          skipped_dates: string[]
          start_date: string
          to_account_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          active?: boolean
          amount: number
          anchor_day?: number | null
          category_id?: string | null
          created_at?: string
          end_date?: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          id?: string
          interval_count?: number
          last_run_on?: string | null
          next_run_on: string
          note?: string | null
          skipped_dates?: string[]
          start_date?: string
          to_account_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          active?: boolean
          amount?: number
          anchor_day?: number | null
          category_id?: string | null
          created_at?: string
          end_date?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          id?: string
          interval_count?: number
          last_run_on?: string | null
          next_run_on?: string
          note?: string | null
          skipped_dates?: string[]
          start_date?: string
          to_account_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "recurring_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "recurring_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "category_usage"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "recurring_rules_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "recurring_rules_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "recurring_rules_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          created_at: string
          id: string
          note: string | null
          payee: string | null
          occurred_at: string
          recurring_rule_id: string | null
          to_account_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          user_id: string
          worth_it: boolean | null
        }
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          payee?: string | null
          occurred_at?: string
          recurring_rule_id?: string | null
          to_account_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id: string
          worth_it?: boolean | null
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          payee?: string | null
          occurred_at?: string
          recurring_rule_id?: string | null
          to_account_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id?: string
          worth_it?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "category_usage"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "transactions_recurring_rule_id_fkey"
            columns: ["recurring_rule_id"]
            isOneToOne: false
            referencedRelation: "recurring_rule_usage"
            referencedColumns: ["rule_id"]
          },
          {
            foreignKeyName: "transactions_recurring_rule_id_fkey"
            columns: ["recurring_rule_id"]
            isOneToOne: false
            referencedRelation: "recurring_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "account_usage"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      split_balances: {
        Row: {
          group_id: string | null
          member_id: string | null
          name: string | null
          net: number | null
          paid: number | null
          received: number | null
          sent: number | null
          share: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "split_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "split_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      people_balances: {
        Row: {
          due_amount: number | null
          due_on: string | null
          last_at: string | null
          name: string | null
          owed: number | null
          person_id: string | null
          user_id: string | null
        }
        Relationships: []
      }
      account_balances: {
        Row: {
          account_id: string | null
          archived: boolean | null
          balance: number | null
          icon: string | null
          include_in_total: boolean | null
          initial_balance: number | null
          movement_count: number | null
          name: string | null
          sort_order: number | null
          type: Database["public"]["Enums"]["account_type"] | null
          user_id: string | null
        }
        Relationships: []
      }
      account_usage: {
        Row: {
          account_id: string | null
          recurring_rule_count: number | null
          transaction_count: number | null
          user_id: string | null
        }
        Insert: {
          account_id?: string | null
          recurring_rule_count?: never
          transaction_count?: never
          user_id?: string | null
        }
        Update: {
          account_id?: string | null
          recurring_rule_count?: never
          transaction_count?: never
          user_id?: string | null
        }
        Relationships: []
      }
      category_usage: {
        Row: {
          budget_count: number | null
          category_id: string | null
          recurring_rule_count: number | null
          transaction_count: number | null
          user_id: string | null
        }
        Insert: {
          budget_count?: never
          category_id?: string | null
          recurring_rule_count?: never
          transaction_count?: never
          user_id?: string | null
        }
        Update: {
          budget_count?: never
          category_id?: string | null
          recurring_rule_count?: never
          transaction_count?: never
          user_id?: string | null
        }
        Relationships: []
      }
      investment_summary: {
        Row: {
          entry_count: number | null
          invested: number | null
          investment_id: string | null
          last_entry_on: string | null
          net: number | null
          redeemed: number | null
          user_id: string | null
        }
        Relationships: []
      }
      recurring_rule_usage: {
        Row: {
          rule_id: string | null
          transaction_count: number | null
          user_id: string | null
        }
        Insert: {
          rule_id?: string | null
          transaction_count?: never
          user_id?: string | null
        }
        Update: {
          rule_id?: string | null
          transaction_count?: never
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      check_reminder_secret: {
        Args: { p_secret: string }
        Returns: undefined
      }
      ping_reminders: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      reminders_due: {
        Args: { p_now?: string }
        Returns: {
          due_on: string
          bills: Json
          user_id: string
          seconds_left: number
        }[]
      }
      save_reminder_device: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string }
        Returns: undefined
      }
      settle_reminders: {
        Args: { p_sent: Json; p_secret: string; p_gone: string[] }
        Returns: undefined
      }
      take_reminders: {
        Args: { p_secret: string }
        Returns: {
          bills: Json
          devices: Json
          currency_symbol: string
          due_on: string
          seconds_left: number
          decimal_places: number
          user_id: string
        }[]
      }
      create_split_group: {
        Args: { p_my_name: string; p_names?: string[]; p_name: string }
        Returns: string
      }
      rename_split_group: {
        Args: { p_name: string; p_group: string }
        Returns: undefined
      }
      delete_split_group: {
        Args: { p_group: string }
        Returns: undefined
      }
      renew_split_invite: {
        Args: { p_group: string }
        Returns: string
      }
      add_split_member: {
        Args: { p_group: string; p_name: string }
        Returns: string
      }
      set_split_upi: {
        Args: { p_member: string; p_upi: string }
        Returns: undefined
      }
      rename_split_member: {
        Args: { p_name: string; p_member: string }
        Returns: undefined
      }
      remove_split_member: {
        Args: { p_member: string }
        Returns: undefined
      }
      leave_split_group: {
        Args: { p_group: string }
        Returns: undefined
      }
      split_invite: {
        Args: { p_token: string }
        Returns: Json
      }
      join_split_group: {
        Args: { p_token: string; p_member?: string; p_name?: string }
        Returns: string
      }
      add_split_bill: {
        Args: {
          p_check?: boolean
          p_client_id?: string
          p_split: string
          p_group: string
          p_note: string
          p_amount: number
          p_spent_on: string
          p_paid_by: string
          p_occurred_at?: string
          p_category_id?: string
          p_account_id?: string
          p_shares: Json
        }
        Returns: string
      }
      edit_split_bill: {
        Args: {
          p_version?: number
          p_account_id?: string
          p_amount: number
          p_bill: string
          p_category_id?: string
          p_note: string
          p_occurred_at?: string
          p_paid_by: string
          p_shares: Json
          p_spent_on: string
          p_split: string
        }
        Returns: undefined
      }
      sms_link: { Args: { p_renew?: boolean }; Returns: string }
      remember_account: {
        Args: { p_account_id: string; p_last4: string }
        Returns: undefined
      }
      receive_sms: {
        Args: {
          p_amount?: string
          p_body: string
          p_day?: string
          p_direction?: string
          p_last4?: string
          p_payee?: string
          p_ref?: string
          p_sender?: string
          p_token: string
        }
        Returns: string
      }
      approve_sms: {
        Args: {
          p_account_id: string
          p_amount: number
          p_category_id: string
          p_id: string
          p_occurred_at?: string
          p_payee: string
          p_type: Database["public"]["Enums"]["transaction_type"]
        }
        Returns: string
      }
      delete_split_bill: {
        Args: { p_bill: string }
        Returns: undefined
      }
      settle_split: {
        Args: {
          p_check?: boolean
          p_client_id?: string
          p_occurred_at?: string
          p_to: string
          p_from: string
          p_group: string
          p_category_id?: string
          p_amount: number
          p_settled_on: string
          p_account_id?: string
        }
        Returns: string
      }
      delete_split_settlement: {
        Args: { p_settlement: string }
        Returns: undefined
      }
      answer_split_settlement: {
        Args: {
          p_settlement: string
          p_got: boolean
          p_account_id?: string
          p_occurred_at?: string
        }
        Returns: undefined
      }
      resend_split_settlement: {
        Args: { p_settlement: string }
        Returns: undefined
      }
      unpost_split_settlement: {
        Args: { p_settlement: string }
        Returns: undefined
      }
      is_split_member: {
        Args: { p_group: string }
        Returns: boolean
      }
      budget_carry: {
        Args: { p_category_id?: string; p_month: string }
        Returns: { carry: number; category_id: string }[]
      }
      merge_categories: { Args: { p_from: string; p_into: string }; Returns: Json }
      delete_transactions: { Args: { p_ids: string[] }; Returns: Json }
      move_transactions: {
        Args: { p_account_id: string; p_ids: string[] }
        Returns: Json
      }
      return_transactions: { Args: { p_moves: Json }; Returns: number }
      restore_transactions: { Args: { p_rows: Json }; Returns: number }
      backup_data: { Args: never; Returns: Json }
      app_lock_state: { Args: { p_token?: string }; Returns: Json }
      claim_fresh_unlock: { Args: never; Returns: string }
      unlock_app: { Args: { p_pin: string }; Returns: Json }
      lock_app: { Args: { p_token: string }; Returns: undefined }
      set_app_pin: { Args: { p_pin: string; p_current?: string }; Returns: Json }
      remove_app_pin: { Args: { p_current?: string }; Returns: Json }
      restore_backup: { Args: { p_backup: Json }; Returns: Json }
      recurring_candidates: {
        Args: never
        Returns: {
          account_id: string
          amounts: number[]
          category_id: string
          dates: string[]
          key: string
          label: string
          type: Database["public"]["Enums"]["transaction_type"]
        }[]
      }
      tag_totals: {
        Args: { p_to: string; p_from: string }
        Returns: {
          name: string
          tag_id: string
          expense_records: number
          income_records: number
          expense: number
          income: number
        }[]
      }
      payee_suggestions: {
        Args: { p_limit?: number }
        Returns: {
          used: number
          payee: string
        }[]
      }
      set_transaction_tags: {
        Args: { p_transaction_id: string; p_names: string[] }
        Returns: number
      }
      account_month_flow: {
        Args: { p_account_id: string; p_month: string }
        Returns: {
          money_out: number
          money_in: number
        }[]
      }
      adjust_account_balance: {
        Args: { p_account_id: string; p_target: number }
        Returns: number
      }
      assert_bucket: {
        Args: { p_bucket: string; p_from: string; p_to: string }
        Returns: undefined
      }
      assert_range: {
        Args: { p_to: string; p_from: string }
        Returns: undefined
      }
      balance_series: {
        Args: {
          p_account_id?: string
          p_bucket: string
          p_to: string
          p_from: string
        }
        Returns: {
          balance: number
          bucket_start: string
        }[]
      }
      budget_status: {
        Args: { p_category_id: string; p_occurred_at: string }
        Returns: {
          name: string
          budget: number | null
          spent: number
        }[]
      }
      bucket_starts: {
        Args: { p_from: string; p_to: string; p_bucket: string }
        Returns: string[]
      }
      budget_hints: {
        Args: { p_month: string }
        Returns: {
          three_month_average: number
          last_month: number
          category_id: string
        }[]
      }
      category_series: {
        Args: {
          p_bucket: string
          p_from: string
          p_kind: Database["public"]["Enums"]["category_kind"]
          p_to: string
        }
        Returns: {
          bucket_start: string
          category_id: string
          total: number
        }[]
      }
      category_totals: {
        Args: {
          p_kind: Database["public"]["Enums"]["category_kind"]
          p_to: string
          p_from: string
        }
        Returns: {
          tint: unknown
          icon: string
          name: string
          category_id: string
          total: number
        }[]
      }
      change_currency: {
        Args: { p_decimals: number; p_symbol: string; p_code: string }
        Returns: number
      }
      check_account_owner: {
        Args: { p_user_id: string; p_account_id: string }
        Returns: undefined
      }
      check_category_owner: {
        Args: {
          p_expected_kind?: Database["public"]["Enums"]["category_kind"]
          p_user_id: string
          p_category_id: string
        }
        Returns: undefined
      }
      claim_password_attempt: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      copy_budgets_from_previous_month: {
        Args: { p_month: string }
        Returns: number
      }
      default_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          icon: string
          tint: unknown
          sort_order: number
          name: string
          kind: Database["public"]["Enums"]["category_kind"]
        }[]
      }
      delete_own_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_recurring_rule: {
        Args: { p_delete_transactions?: boolean; p_rule_id: string }
        Returns: number
      }
      entry_defaults: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      local_day_range: {
        Args: { p_from: string; p_to: string }
        Returns: Record<string, unknown>
      }
      materialise_recurring: {
        Args: { p_rule_id: string; p_on: string }
        Returns: string
      }
      month_regret: {
        Args: { p_month: string }
        Returns: number
      }
      month_summary: {
        Args: { p_month: string }
        Returns: {
          net: number
          categories: Json
          total_expense: number
          total_income: number
          month_start: string
        }[]
      }
      note_memory: {
        Args: { p_limit?: number }
        Returns: {
          note: string
          type: Database["public"]["Enums"]["transaction_type"]
          category_id: string
          used: number
        }[]
      }
      note_suggestions: {
        Args: { p_limit?: number }
        Returns: {
          note: string
          used: number
        }[]
      }
      period_series: {
        Args: { p_bucket: string; p_from: string; p_to: string }
        Returns: {
          income: number
          expense: number
          bucket_start: string
        }[]
      }
      month_recurring_spent: {
        Args: { p_month: string }
        Returns: {
          category_id: string | null
          spent: number
        }[]
      }
      process_due_investments: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      process_due_recurring: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      quick_adds: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_name: string
          amount: number
          tint: unknown
          icon: string
          name: string
          category_id: string
          used: number
          account_id: string
        }[]
      }
      record_investment_payout: {
        Args: {
          p_investment_id: string
          p_amount: number
          p_on: string
          p_close?: boolean
        }
        Returns: string
      }
      recurrence_after: {
        Args: {
          p_interval: number
          p_from: string
          p_anchor_day: number
          p_start: string
          p_frequency: Database["public"]["Enums"]["recurrence_frequency"]
        }
        Returns: string
      }
      recurrence_occurrence: {
        Args:
          | {
              p_anchor_day: number
              p_start: string
              p_frequency: Database["public"]["Enums"]["recurrence_frequency"]
              p_interval: number
              p_n: number
            }
          | {
              p_start: string
              p_interval: number
              p_frequency: Database["public"]["Enums"]["recurrence_frequency"]
              p_n: number
            }
        Returns: string
      }
      reorder_accounts: {
        Args: { p_ids: string[] }
        Returns: number
      }
      reorder_categories: {
        Args: { p_ids: string[] }
        Returns: number
      }
      record_totals: {
        Args: {
          p_starts_at?: string
          p_ends_at?: string
          p_search?: string
          p_types?: Database["public"]["Enums"]["transaction_type"][]
          p_account_ids?: string[]
          p_category_ids?: string[]
          p_worth?: boolean
          p_min?: number
          p_max?: number
          p_tag_ids?: string[]
        }
        Returns: {
          income: number
          expense: number
          records: number
        }[]
      }
      run_scheduled_posting: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      record_debt: {
        Args: {
          p_person_id: string | null
          p_person_name: string | null
          p_kind: Database["public"]["Enums"]["debt_kind"]
          p_amount: number
          p_account_id: string
          p_occurred_at: string
          p_due_on: string | null
          p_note: string | null
        }
        Returns: string
      }
      settle_debt: {
        Args: { p_person_id: string; p_amount: number; p_account_id: string }
        Returns: number
      }
      search_matches: {
        Args: { p_pattern: string; p_amount?: number; p_limit?: number }
        Returns: {
          id: string
          reason: string
          occurred_at: string
          type: Database["public"]["Enums"]["transaction_type"]
          amount: number
        }[]
      }
      search_totals: {
        Args: { p_pattern: string; p_amount?: number }
        Returns: {
          match_count: number
          expense: number
          income: number
        }[]
      }
      session_is_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      set_budget: {
        Args: {
          p_amount: number
          p_month: string
          p_category_id: string
          p_apply_forward?: boolean
          p_horizon?: number
          p_rollover?: boolean
        }
        Returns: number
      }
      skip_investment_installment: {
        Args: { p_investment_id: string }
        Returns: string
      }
      skip_recurring_occurrence: {
        Args: { p_on: string; p_rule_id: string }
        Returns: string
      }
      update_settings: {
        Args: {
          p_symbol: string
          p_theme: string
          p_code: string
          p_week_start: number
          p_display_name: string
          p_decimals: number
          p_timezone: string
          p_month_start_day: number
        }
        Returns: number
      }
      user_timezone: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
    }
    Enums: {
      account_type:
        | "cash"
        | "bank"
        | "card"
        | "savings"
        | "wallet"
        | "other"
        | "loan"
      category_kind: "income" | "expense"
      debt_kind: "lent" | "borrowed" | "got_back" | "paid_back"
      investment_entry_type: "invest" | "redeem"
      investment_kind:
        | "sip"
        | "mutual_fund"
        | "rd"
        | "fd"
        | "stock"
        | "ppf"
        | "epf"
        | "nps"
        | "gold"
        | "crypto"
        | "other"
      recurrence_frequency: "daily" | "weekly" | "monthly" | "yearly"
      transaction_type: "income" | "expense" | "transfer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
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
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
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
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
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
    | { schema: keyof Database },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_type: ["cash", "bank", "card", "savings", "wallet", "other", "loan"],
      category_kind: ["income", "expense"],
      debt_kind: ["lent", "borrowed", "got_back", "paid_back"],
      investment_entry_type: ["invest", "redeem"],
      investment_kind: [
        "sip",
        "mutual_fund",
        "rd",
        "fd",
        "stock",
        "ppf",
        "epf",
        "nps",
        "gold",
        "crypto",
        "other",
      ],
      recurrence_frequency: ["daily", "weekly", "monthly", "yearly"],
      transaction_type: ["income", "expense", "transfer"],
    },
  },
} as const

