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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: number
          new_values: Json | null
          old_values: Json | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          new_values?: Json | null
          old_values?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          new_values?: Json | null
          old_values?: Json | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          code: string
          description: string | null
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          description?: string | null
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          description?: string | null
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      classification_rules: {
        Row: {
          category_code: string
          created_at: string
          id: number
          is_active: boolean
          match_on: Database["public"]["Enums"]["match_target"]
          pattern: string
          priority: number
          purpose_code: string
        }
        Insert: {
          category_code: string
          created_at?: string
          id?: never
          is_active?: boolean
          match_on: Database["public"]["Enums"]["match_target"]
          pattern: string
          priority?: number
          purpose_code: string
        }
        Update: {
          category_code?: string
          created_at?: string
          id?: never
          is_active?: boolean
          match_on?: Database["public"]["Enums"]["match_target"]
          pattern?: string
          priority?: number
          purpose_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "classification_rules_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "classification_rules_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
        ]
      }
      documents: {
        Row: {
          category_code: string
          code_status: Database["public"]["Enums"]["code_status"]
          confirmed_at: string | null
          confirmed_by: string | null
          description: string | null
          doc_year: number
          document_code: string
          document_date: string | null
          drive_file_id: string
          id: string
          missing_fields: string[]
          office_code: string
          purpose_code: string
          record_status: Database["public"]["Enums"]["record_status"]
          registered_at: string
          registered_by: string | null
          search_vector: unknown
          sequence_no: number
          title: string | null
          updated_at: string
        }
        Insert: {
          category_code: string
          code_status?: Database["public"]["Enums"]["code_status"]
          confirmed_at?: string | null
          confirmed_by?: string | null
          description?: string | null
          doc_year: number
          document_code: string
          document_date?: string | null
          drive_file_id: string
          id?: string
          missing_fields?: string[]
          office_code?: string
          purpose_code: string
          record_status?: Database["public"]["Enums"]["record_status"]
          registered_at?: string
          registered_by?: string | null
          search_vector?: unknown
          sequence_no: number
          title?: string | null
          updated_at?: string
        }
        Update: {
          category_code?: string
          code_status?: Database["public"]["Enums"]["code_status"]
          confirmed_at?: string | null
          confirmed_by?: string | null
          description?: string | null
          doc_year?: number
          document_code?: string
          document_date?: string | null
          drive_file_id?: string
          id?: string
          missing_fields?: string[]
          office_code?: string
          purpose_code?: string
          record_status?: Database["public"]["Enums"]["record_status"]
          registered_at?: string
          registered_by?: string | null
          search_vector?: unknown
          sequence_no?: number
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "documents_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_drive_file_id_fkey"
            columns: ["drive_file_id"]
            isOneToOne: true
            referencedRelation: "drive_files"
            referencedColumns: ["drive_file_id"]
          },
          {
            foreignKeyName: "documents_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "documents_registered_by_fkey"
            columns: ["registered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_config: {
        Row: {
          configured_by: string | null
          drive_mode: Database["public"]["Enums"]["drive_mode"] | null
          excluded_folder_ids: string[]
          google_account_email: string | null
          id: number
          last_synced_at: string | null
          poll_interval_minutes: number
          refresh_token_secret_id: string | null
          root_id: string | null
          root_name: string | null
          start_page_token: string | null
          status: string
          status_message: string | null
          updated_at: string
        }
        Insert: {
          configured_by?: string | null
          drive_mode?: Database["public"]["Enums"]["drive_mode"] | null
          excluded_folder_ids?: string[]
          google_account_email?: string | null
          id?: number
          last_synced_at?: string | null
          poll_interval_minutes?: number
          refresh_token_secret_id?: string | null
          root_id?: string | null
          root_name?: string | null
          start_page_token?: string | null
          status?: string
          status_message?: string | null
          updated_at?: string
        }
        Update: {
          configured_by?: string | null
          drive_mode?: Database["public"]["Enums"]["drive_mode"] | null
          excluded_folder_ids?: string[]
          google_account_email?: string | null
          id?: number
          last_synced_at?: string | null
          poll_interval_minutes?: number
          refresh_token_secret_id?: string | null
          root_id?: string | null
          root_name?: string | null
          start_page_token?: string | null
          status?: string
          status_message?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drive_config_configured_by_fkey"
            columns: ["configured_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_files: {
        Row: {
          app_properties_synced: boolean
          created_time: string | null
          drive_file_id: string
          first_seen_at: string
          folder_path: string | null
          is_trashed: boolean
          last_sync_id: number | null
          mime_type: string | null
          modified_time: string | null
          name: string
          parent_id: string | null
          registration_status: Database["public"]["Enums"]["reg_status"]
          removed_at: string | null
          size_bytes: number | null
          web_view_link: string | null
        }
        Insert: {
          app_properties_synced?: boolean
          created_time?: string | null
          drive_file_id: string
          first_seen_at?: string
          folder_path?: string | null
          is_trashed?: boolean
          last_sync_id?: number | null
          mime_type?: string | null
          modified_time?: string | null
          name: string
          parent_id?: string | null
          registration_status?: Database["public"]["Enums"]["reg_status"]
          removed_at?: string | null
          size_bytes?: number | null
          web_view_link?: string | null
        }
        Update: {
          app_properties_synced?: boolean
          created_time?: string | null
          drive_file_id?: string
          first_seen_at?: string
          folder_path?: string | null
          is_trashed?: boolean
          last_sync_id?: number | null
          mime_type?: string | null
          modified_time?: string | null
          name?: string
          parent_id?: string | null
          registration_status?: Database["public"]["Enums"]["reg_status"]
          removed_at?: string | null
          size_bytes?: number | null
          web_view_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drive_files_last_sync_id_fkey"
            columns: ["last_sync_id"]
            isOneToOne: false
            referencedRelation: "sync_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_folders: {
        Row: {
          folder_id: string
          folder_path: string
          is_excluded: boolean
          is_removed: boolean
          name: string
          parent_id: string | null
        }
        Insert: {
          folder_id: string
          folder_path: string
          is_excluded?: boolean
          is_removed?: boolean
          name: string
          parent_id?: string | null
        }
        Update: {
          folder_id?: string
          folder_path?: string
          is_excluded?: boolean
          is_removed?: boolean
          name?: string
          parent_id?: string | null
        }
        Relationships: []
      }
      generated_reports: {
        Row: {
          created_at: string
          document_id: string | null
          duration_ms: number | null
          error_message: string | null
          generated_at: string | null
          generated_by: string
          id: string
          input_values: Json
          output_drive_file_id: string | null
          purpose_code: string | null
          related_document_ids: string[]
          status: string
          template_id: string
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_id?: string | null
          duration_ms?: number | null
          error_message?: string | null
          generated_at?: string | null
          generated_by: string
          id?: string
          input_values?: Json
          output_drive_file_id?: string | null
          purpose_code?: string | null
          related_document_ids?: string[]
          status?: string
          template_id: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_id?: string | null
          duration_ms?: number | null
          error_message?: string | null
          generated_at?: string | null
          generated_by?: string
          id?: string
          input_values?: Json
          output_drive_file_id?: string | null
          purpose_code?: string | null
          related_document_ids?: string[]
          status?: string
          template_id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_reports_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_reports_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "incomplete_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_reports_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_reports_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "generated_reports_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      ocr_results: {
        Row: {
          created_at: string
          drive_file_id: string
          extracted_text: string | null
          id: string
          language: string | null
          requested_by: string | null
          status: string | null
        }
        Insert: {
          created_at?: string
          drive_file_id: string
          extracted_text?: string | null
          id?: string
          language?: string | null
          requested_by?: string | null
          status?: string | null
        }
        Update: {
          created_at?: string
          drive_file_id?: string
          extracted_text?: string | null
          id?: string
          language?: string | null
          requested_by?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ocr_results_drive_file_id_fkey"
            columns: ["drive_file_id"]
            isOneToOne: false
            referencedRelation: "drive_files"
            referencedColumns: ["drive_file_id"]
          },
          {
            foreignKeyName: "ocr_results_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          last_login_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      purposes: {
        Row: {
          code: string
          description: string | null
          group_name: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          description?: string | null
          group_name: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          description?: string | null
          group_name?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      report_templates: {
        Row: {
          category_code: string
          created_at: string
          created_by: string | null
          google_doc_id: string
          id: string
          is_active: boolean
          name: string
          output_folder_id: string
          purpose_code: string | null
          report_type: string
          updated_at: string
        }
        Insert: {
          category_code: string
          created_at?: string
          created_by?: string | null
          google_doc_id: string
          id?: string
          is_active?: boolean
          name: string
          output_folder_id: string
          purpose_code?: string | null
          report_type: string
          updated_at?: string
        }
        Update: {
          category_code?: string
          created_at?: string
          created_by?: string | null
          google_doc_id?: string
          id?: string
          is_active?: boolean
          name?: string
          output_folder_id?: string
          purpose_code?: string | null
          report_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_templates_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "report_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_templates_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
        ]
      }
      required_field_rules: {
        Row: {
          category_code: string
          field_name: string
          id: number
          is_required: boolean
        }
        Insert: {
          category_code: string
          field_name: string
          id?: never
          is_required?: boolean
        }
        Update: {
          category_code?: string
          field_name?: string
          id?: never
          is_required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "required_field_rules_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
        ]
      }
      sequence_counters: {
        Row: {
          category_code: string
          doc_year: number
          last_value: number
          purpose_code: string
        }
        Insert: {
          category_code: string
          doc_year: number
          last_value: number
          purpose_code: string
        }
        Update: {
          category_code?: string
          doc_year?: number
          last_value?: number
          purpose_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "sequence_counters_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "sequence_counters_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
        ]
      }
      sync_runs: {
        Row: {
          error_message: string | null
          files_added: number
          files_removed: number
          files_seen: number
          files_updated: number
          finished_at: string | null
          full_rescan: boolean
          id: number
          started_at: string
          status: string
          trigger: Database["public"]["Enums"]["sync_trigger"]
          triggered_by: string | null
          warning: string | null
        }
        Insert: {
          error_message?: string | null
          files_added?: number
          files_removed?: number
          files_seen?: number
          files_updated?: number
          finished_at?: string | null
          full_rescan?: boolean
          id?: never
          started_at?: string
          status?: string
          trigger: Database["public"]["Enums"]["sync_trigger"]
          triggered_by?: string | null
          warning?: string | null
        }
        Update: {
          error_message?: string | null
          files_added?: number
          files_removed?: number
          files_seen?: number
          files_updated?: number
          finished_at?: string | null
          full_rescan?: boolean
          id?: never
          started_at?: string
          status?: string
          trigger?: Database["public"]["Enums"]["sync_trigger"]
          triggered_by?: string | null
          warning?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sync_runs_triggered_by_fkey"
            columns: ["triggered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      template_fields: {
        Row: {
          data_type: string
          id: string
          is_required: boolean
          label: string
          placeholder: string
          sort_order: number
          source: Database["public"]["Enums"]["field_source"]
          source_key: string | null
          template_id: string
        }
        Insert: {
          data_type?: string
          id?: string
          is_required?: boolean
          label: string
          placeholder: string
          sort_order?: number
          source?: Database["public"]["Enums"]["field_source"]
          source_key?: string | null
          template_id: string
        }
        Update: {
          data_type?: string
          id?: string
          is_required?: boolean
          label?: string
          placeholder?: string
          sort_order?: number
          source?: Database["public"]["Enums"]["field_source"]
          source_key?: string | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_fields_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "report_templates"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      dashboard_summary: {
        Row: {
          incomplete_records: number | null
          needs_classification: number | null
          provisional_codes: number | null
          reports_this_month: number | null
          total_documents: number | null
        }
        Relationships: []
      }
      incomplete_documents: {
        Row: {
          category_code: string | null
          code_status: Database["public"]["Enums"]["code_status"] | null
          document_code: string | null
          id: string | null
          missing_fields: string[] | null
          purpose_code: string | null
          registered_at: string | null
          title: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_category_code_fkey"
            columns: ["category_code"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "documents_purpose_code_fkey"
            columns: ["purpose_code"]
            isOneToOne: false
            referencedRelation: "purposes"
            referencedColumns: ["code"]
          },
        ]
      }
    }
    Functions: {
      app_role: {
        Args: never
        Returns: Database["public"]["Enums"]["user_role"]
      }
      auth_user_id_by_email: { Args: { p_email: string }; Returns: string }
      auto_register_file: {
        Args: { p_drive_file_id: string }
        Returns: Database["public"]["Enums"]["reg_status"]
      }
      begin_sync_run: {
        Args: {
          p_full_rescan?: boolean
          p_trigger: Database["public"]["Enums"]["sync_trigger"]
        }
        Returns: number
      }
      classify_file: {
        Args: { p_folder_path: string; p_name: string; p_text?: string }
        Returns: {
          category_code: string
          purpose_code: string
          rule_id: number
        }[]
      }
      confirm_document: {
        Args: { p_document_id: string; p_expected_updated_at: string }
        Returns: {
          category_code: string
          code_status: Database["public"]["Enums"]["code_status"]
          confirmed_at: string | null
          confirmed_by: string | null
          description: string | null
          doc_year: number
          document_code: string
          document_date: string | null
          drive_file_id: string
          id: string
          missing_fields: string[]
          office_code: string
          purpose_code: string
          record_status: Database["public"]["Enums"]["record_status"]
          registered_at: string
          registered_by: string | null
          search_vector: unknown
          sequence_no: number
          title: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      correct_document_code: {
        Args: {
          p_category: string
          p_document_id: string
          p_expected_updated_at: string
          p_purpose: string
        }
        Returns: {
          category_code: string
          code_status: Database["public"]["Enums"]["code_status"]
          confirmed_at: string | null
          confirmed_by: string | null
          description: string | null
          doc_year: number
          document_code: string
          document_date: string | null
          drive_file_id: string
          id: string
          missing_fields: string[]
          office_code: string
          purpose_code: string
          record_status: Database["public"]["Enums"]["record_status"]
          registered_at: string
          registered_by: string | null
          search_vector: unknown
          sequence_no: number
          title: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dashboard_breakdown: {
        Args: never
        Returns: {
          code: string
          kind: string
          name: string
          total: number
        }[]
      }
      exclude_file: {
        Args: { p_drive_file_id: string }
        Returns: {
          app_properties_synced: boolean
          created_time: string | null
          drive_file_id: string
          first_seen_at: string
          folder_path: string | null
          is_trashed: boolean
          last_sync_id: number | null
          mime_type: string | null
          modified_time: string | null
          name: string
          parent_id: string | null
          registration_status: Database["public"]["Enums"]["reg_status"]
          removed_at: string | null
          size_bytes: number | null
          web_view_link: string | null
        }
        SetofOptions: {
          from: "*"
          to: "drive_files"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      finish_sync_run: {
        Args: {
          p_error: string
          p_run_id: number
          p_succeeded: boolean
          p_token: string
          p_warning: string
        }
        Returns: undefined
      }
      generate_document_code: {
        Args: {
          p_category: string
          p_office?: string
          p_purpose: string
          p_year: number
        }
        Returns: {
          code: string
          seq: number
        }[]
      }
      get_drive_refresh_token: { Args: never; Returns: string }
      invoke_scheduled_sync: { Args: never; Returns: number }
      is_admin: { Args: never; Returns: boolean }
      is_staff_or_admin: { Args: never; Returns: boolean }
      is_system: { Args: never; Returns: boolean }
      mark_app_properties_written: {
        Args: { p_drive_file_id: string }
        Returns: undefined
      }
      mark_drive_needs_reconnect: {
        Args: { p_message: string }
        Returns: undefined
      }
      pending_app_properties: {
        Args: { p_limit: number }
        Returns: {
          document_code: string
          drive_file_id: string
        }[]
      }
      register_document: {
        Args: {
          p_category: string
          p_code_status?: Database["public"]["Enums"]["code_status"]
          p_description?: string
          p_document_date?: string
          p_drive_file_id: string
          p_purpose: string
          p_title?: string
        }
        Returns: {
          category_code: string
          code_status: Database["public"]["Enums"]["code_status"]
          confirmed_at: string | null
          confirmed_by: string | null
          description: string | null
          doc_year: number
          document_code: string
          document_date: string | null
          drive_file_id: string
          id: string
          missing_fields: string[]
          office_code: string
          purpose_code: string
          record_status: Database["public"]["Enums"]["record_status"]
          registered_at: string
          registered_by: string | null
          search_vector: unknown
          sequence_no: number
          title: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "documents"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      require_staff: { Args: never; Returns: undefined }
      require_system: { Args: never; Returns: undefined }
      save_report_template: {
        Args: { p_fields: Json; p_id: string; p_template: Json }
        Returns: {
          category_code: string
          created_at: string
          created_by: string | null
          google_doc_id: string
          id: string
          is_active: boolean
          name: string
          output_folder_id: string
          purpose_code: string | null
          report_type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "report_templates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      search_documents: {
        Args: {
          p_category?: string
          p_code_status?: Database["public"]["Enums"]["code_status"]
          p_desc?: boolean
          p_doc_from?: string
          p_doc_to?: string
          p_include_removed?: boolean
          p_limit?: number
          p_offset?: number
          p_purpose?: string
          p_query?: string
          p_record_status?: Database["public"]["Enums"]["record_status"]
          p_reg_from?: string
          p_reg_to?: string
          p_sort?: string
        }
        Returns: {
          category_code: string
          code_status: Database["public"]["Enums"]["code_status"]
          description: string
          document_code: string
          document_date: string
          drive_file_id: string
          file_name: string
          folder_path: string
          id: string
          mime_type: string
          missing_fields: string[]
          purpose_code: string
          record_status: Database["public"]["Enums"]["record_status"]
          registered_at: string
          registration_status: Database["public"]["Enums"]["reg_status"]
          title: string
          total_count: number
          updated_at: string
          web_view_link: string
        }[]
      }
      set_drive_refresh_token: {
        Args: { p_email: string; p_token: string }
        Returns: undefined
      }
      set_sync_invoke_secrets: {
        Args: { p_key: string; p_url: string }
        Returns: undefined
      }
      sync_due: { Args: never; Returns: boolean }
      sync_mark_missing: {
        Args: { p_run_id: number; p_seen: string[] }
        Returns: number
      }
      sync_mark_removed: {
        Args: { p_ids: string[]; p_run_id: number }
        Returns: number
      }
      sync_progress: {
        Args: {
          p_added: number
          p_removed: number
          p_run_id: number
          p_seen: number
          p_updated: number
        }
        Returns: undefined
      }
      sync_refresh_tree: { Args: { p_run_id: number }; Returns: number }
      sync_replace_folders: { Args: { p_seen: string[] }; Returns: undefined }
      sync_upsert_files: {
        Args: { p_files: Json; p_run_id: number }
        Returns: {
          added: number
          registered: number
          removed: number
          updated: number
        }[]
      }
      sync_upsert_folders: { Args: { p_folders: Json }; Returns: undefined }
    }
    Enums: {
      code_status: "provisional" | "confirmed"
      drive_mode: "shared_drive" | "folder"
      field_source: "user_input" | "document" | "system"
      match_target: "filename" | "folder_path" | "ocr_text"
      record_status: "complete" | "incomplete"
      reg_status: "unclassified" | "registered" | "excluded" | "removed"
      sync_trigger: "initial" | "scheduled" | "manual"
      user_role: "admin" | "staff" | "viewer"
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
      code_status: ["provisional", "confirmed"],
      drive_mode: ["shared_drive", "folder"],
      field_source: ["user_input", "document", "system"],
      match_target: ["filename", "folder_path", "ocr_text"],
      record_status: ["complete", "incomplete"],
      reg_status: ["unclassified", "registered", "excluded", "removed"],
      sync_trigger: ["initial", "scheduled", "manual"],
      user_role: ["admin", "staff", "viewer"],
    },
  },
} as const
