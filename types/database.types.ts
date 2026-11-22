export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type UserLevel = 'Beginner' | 'Pro' | 'Master'
export type TaskStatus = 'active' | 'completed'
export type InventoryStatus = 'available' | 'used'
export type SessionStatus = 'running' | 'completed' | 'cancelled'

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          wallet_balance: number
          lifetime_points: number
          level: UserLevel
          last_bonus_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          wallet_balance?: number
          lifetime_points?: number
          level?: UserLevel
          last_bonus_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          wallet_balance?: number
          lifetime_points?: number
          level?: UserLevel
          last_bonus_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          id: string
          user_id: string
          title: string
          points: number
          scheduled_date: string
          start_time: string | null
          end_time: string | null
          status: TaskStatus
          completed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          points: number
          scheduled_date: string
          start_time?: string | null
          end_time?: string | null
          status?: TaskStatus
          completed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          points?: number
          scheduled_date?: string
          start_time?: string | null
          end_time?: string | null
          status?: TaskStatus
          completed_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      wallet_ledger: {
        Row: {
          id: string
          user_id: string
          type: string
          amount: number
          balance_after: number
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          amount: number
          balance_after: number
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          amount?: number
          balance_after?: number
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      inventory: {
        Row: {
          id: string
          user_id: string
          minutes: number
          points_paid: number
          status: InventoryStatus
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          minutes: number
          points_paid: number
          status?: InventoryStatus
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          minutes?: number
          points_paid?: number
          status?: InventoryStatus
          created_at?: string
        }
        Relationships: []
      }
      active_sessions: {
        Row: {
          id: string
          user_id: string
          started_at: string
          ends_at: string
          total_minutes: number
          points_paid: number
          status: SessionStatus
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          started_at: string
          ends_at: string
          total_minutes: number
          points_paid: number
          status?: SessionStatus
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          started_at?: string
          ends_at?: string
          total_minutes?: number
          points_paid?: number
          status?: SessionStatus
          created_at?: string
        }
        Relationships: []
      }
      daily_stats: {
        Row: {
          user_id: string
          stat_date: string
          points_earned: number
          target_met: boolean
        }
        Insert: {
          user_id: string
          stat_date: string
          points_earned?: number
        }
        Update: {
          user_id?: string
          stat_date?: string
          points_earned?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      complete_task_secure: {
        Args: {
          p_task_id: string
          p_user_id: string
        }
        Returns: Json
      }
      purchase_reward_secure: {
        Args: {
          p_user_id: string
          p_minutes: number
          p_cost: number
        }
        Returns: Json
      }
      start_session_secure: {
        Args: {
          p_user_id: string
          p_inventory_id: string
        }
        Returns: Json
      }
      claim_daily_bonus_secure: {
        Args: {
          p_user_id: string
          p_bonus_points?: number
        }
        Returns: Json
      }
    }
    Enums: {
      user_level: UserLevel
      task_status: TaskStatus
      inventory_status: InventoryStatus
      session_status: SessionStatus
    }
  }
}
