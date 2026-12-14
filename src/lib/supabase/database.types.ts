export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type NovenaDayEntry = {
  theme: string;
  text: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          first_name: string;
          last_name: string;
          display_name: string | null;
          role: 'user' | 'admin';
          password_configured: boolean;
          reader_step: number;
          theme_pref: 'system' | 'light' | 'dark';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          first_name?: string;
          last_name?: string;
          display_name?: string | null;
          role?: 'user' | 'admin';
          password_configured?: boolean;
          reader_step?: number;
          theme_pref?: 'system' | 'light' | 'dark';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          first_name?: string;
          last_name?: string;
          display_name?: string | null;
          role?: 'user' | 'admin';
          password_configured?: boolean;
          reader_step?: number;
          theme_pref?: 'system' | 'light' | 'dark';
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      saints: {
        Row: {
          id: string;
          slug: string;
          name: string;
          subtitle: string | null;
          feast_month: number;
          feast_day: number;
          rank: string | null;
          lived: string | null;
          patron_of: string[];
          honours: string | null;
          teaser: string | null;
          background: string;
          life: string[];
          message_quote: string | null;
          message_source: string | null;
          message_text: string | null;
          portrait_path: string | null;
          portrait_has_thumb: boolean;
          portrait_alt: string;
          portrait_credit: string | null;
          portrait_pos_x: number;
          portrait_pos_y: number;
          tint_primary: string;
          tint_secondary: string;
          source_url: string | null;
          status: 'draft' | 'published';
          published_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          subtitle?: string | null;
          feast_month: number;
          feast_day: number;
          rank?: string | null;
          lived?: string | null;
          patron_of?: string[];
          honours?: string | null;
          teaser?: string | null;
          background?: string;
          life?: string[];
          message_quote?: string | null;
          message_source?: string | null;
          message_text?: string | null;
          portrait_path?: string | null;
          portrait_has_thumb?: boolean;
          portrait_alt?: string;
          portrait_credit?: string | null;
          portrait_pos_x?: number;
          portrait_pos_y?: number;
          tint_primary?: string;
          tint_secondary?: string;
          source_url?: string | null;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          subtitle?: string | null;
          feast_month?: number;
          feast_day?: number;
          rank?: string | null;
          lived?: string | null;
          patron_of?: string[];
          honours?: string | null;
          teaser?: string | null;
          background?: string;
          life?: string[];
          message_quote?: string | null;
          message_source?: string | null;
          message_text?: string | null;
          portrait_path?: string | null;
          portrait_has_thumb?: boolean;
          portrait_alt?: string;
          portrait_credit?: string | null;
          portrait_pos_x?: number;
          portrait_pos_y?: number;
          tint_primary?: string;
          tint_secondary?: string;
          source_url?: string | null;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      saint_prayers: {
        Row: {
          id: string;
          saint_id: string;
          slug: string;
          title: string;
          kind: string;
          note: string | null;
          text: string[];
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          saint_id: string;
          slug: string;
          title: string;
          kind?: string;
          note?: string | null;
          text: string[];
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          saint_id?: string;
          slug?: string;
          title?: string;
          kind?: string;
          note?: string | null;
          text?: string[];
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'saint_prayers_saint_id_fkey';
            columns: ['saint_id'];
            isOneToOne: false;
            referencedRelation: 'saints';
            referencedColumns: ['id'];
          },
        ];
      };
      saint_novenas: {
        Row: {
          id: string;
          saint_id: string;
          title: string;
          when_prayed: string | null;
          opening: string[];
          closing: string[];
          invocation: string;
          days: NovenaDayEntry[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          saint_id: string;
          title: string;
          when_prayed?: string | null;
          opening: string[];
          closing?: string[];
          invocation: string;
          days: NovenaDayEntry[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          saint_id?: string;
          title?: string;
          when_prayed?: string | null;
          opening?: string[];
          closing?: string[];
          invocation?: string;
          days?: NovenaDayEntry[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'saint_novenas_saint_id_fkey';
            columns: ['saint_id'];
            isOneToOne: true;
            referencedRelation: 'saints';
            referencedColumns: ['id'];
          },
        ];
      };
      daily_prayers: {
        Row: {
          id: string;
          slug: string;
          title: string;
          category: 'morning' | 'evening' | 'devotion' | 'common';
          kind: string;
          note: string | null;
          text: string[];
          sort_order: number;
          status: 'draft' | 'published';
          published_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          category: 'morning' | 'evening' | 'devotion' | 'common';
          kind?: string;
          note?: string | null;
          text: string[];
          sort_order?: number;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          category?: 'morning' | 'evening' | 'devotion' | 'common';
          kind?: string;
          note?: string | null;
          text?: string[];
          sort_order?: number;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_favourites: {
        Row: {
          user_id: string;
          saint_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          saint_id: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          saint_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_favourites_saint_id_fkey';
            columns: ['saint_id'];
            isOneToOne: false;
            referencedRelation: 'saints';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_favourites_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_novena_progress: {
        Row: {
          user_id: string;
          saint_id: string;
          completed_days: boolean[];
          intention: string | null;
          started_at: string;
          completed_at: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          saint_id: string;
          completed_days?: boolean[];
          intention?: string | null;
          started_at?: string;
          completed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          saint_id?: string;
          completed_days?: boolean[];
          intention?: string | null;
          started_at?: string;
          completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_novena_progress_saint_id_fkey';
            columns: ['saint_id'];
            isOneToOne: false;
            referencedRelation: 'saint_novenas';
            referencedColumns: ['saint_id'];
          },
          {
            foreignKeyName: 'user_novena_progress_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      standalone_novenas: {
        Row: {
          id: string;
          slug: string;
          title: string;
          subtitle: string | null;
          when_prayed: string | null;
          opening: string[];
          closing: string[];
          invocation: string;
          days: NovenaDayEntry[];
          sort_order: number;
          status: 'draft' | 'published';
          published_at: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          subtitle?: string | null;
          when_prayed?: string | null;
          opening: string[];
          closing?: string[];
          invocation: string;
          days: NovenaDayEntry[];
          sort_order?: number;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          subtitle?: string | null;
          when_prayed?: string | null;
          opening?: string[];
          closing?: string[];
          invocation?: string;
          days?: NovenaDayEntry[];
          sort_order?: number;
          status?: 'draft' | 'published';
          published_at?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_standalone_novena_progress: {
        Row: {
          user_id: string;
          novena_id: string;
          completed_days: boolean[];
          intention: string | null;
          started_at: string;
          completed_at: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          novena_id: string;
          completed_days?: boolean[];
          intention?: string | null;
          started_at?: string;
          completed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          novena_id?: string;
          completed_days?: boolean[];
          intention?: string | null;
          started_at?: string;
          completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_standalone_novena_progress_novena_id_fkey';
            columns: ['novena_id'];
            isOneToOne: false;
            referencedRelation: 'standalone_novenas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_standalone_novena_progress_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: {
        Args: { [_ in never]: never };
        Returns: boolean;
      };
      admin_save_saint: {
        Args: {
          p_saint: Json;
          p_prayers?: Json;
          p_novena?: Json | null;
        };
        Returns: {
          id: string;
          slug: string;
        };
      };
      get_saint_og_preview: {
        Args: {
          p_slug: string;
        };
        Returns: {
          slug: string;
          name: string;
          subtitle: string | null;
          feast_month: number;
          feast_day: number;
          teaser: string | null;
          fallback_excerpt: string | null;
          message_quote: string | null;
          message_source: string | null;
          portrait_path: string | null;
          tint_primary: string;
          tint_secondary: string;
        }[];
      };
      get_prayer_og_preview: {
        Args: {
          p_slug: string;
          p_saint_slug?: string | null;
        };
        Returns: {
          title: string | null;
          subtitle: string | null;
        }[];
      };
      get_standalone_novena_og_preview: {
        Args: {
          p_slug: string;
        };
        Returns: {
          slug: string;
          title: string;
          subtitle: string | null;
          when_prayed: string | null;
        }[];
      };
      get_catalog_version: {
        Args: { [_ in never]: never };
        Returns: {
          saints_count: number;
          saints_max_updated_at: string | null;
          daily_prayers_count: number;
          daily_prayers_max_updated_at: string | null;
          saint_prayers_count: number;
          saint_prayers_max_updated_at: string | null;
          saint_novenas_count: number;
          saint_novenas_max_updated_at: string | null;
          standalone_novenas_count: number;
          standalone_novenas_max_updated_at: string | null;
          latest_updated_at: string | null;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
