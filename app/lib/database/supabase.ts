import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_API_KEY!;

export const supabase = createClient(supabaseUrl, supabaseKey);

// Types pour la base de données
export interface Database {
  public: {
    Tables: {
      parcels: {
        Row: {
          id: string;
          parcel_number: string;
          geometry: any; // PostGIS geometry
          area_m2: number;
          commune: string;
          arrondissement: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          parcel_number: string;
          geometry: any;
          area_m2?: number;
          commune: string;
          arrondissement: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          parcel_number?: string;
          geometry?: any;
          area_m2?: number;
          commune?: string;
          arrondissement?: string;
          created_at?: string;
        };
      };
      land_titles: {
        Row: {
          id: string;
          title_number: string;
          parcel_id: string;
          owner_name: string;
          issue_date: string;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          title_number: string;
          parcel_id: string;
          owner_name: string;
          issue_date: string;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          title_number?: string;
          parcel_id?: string;
          owner_name?: string;
          issue_date?: string;
          status?: string;
          created_at?: string;
        };
      };
      topographic_surveys: {
        Row: {
          id: string;
          survey_number: string;
          parcel_id: string;
          surveyor_id: string;
          status: string;
          geometry: any;
          accuracy_m: number;
          survey_date: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          survey_number: string;
          parcel_id: string;
          surveyor_id: string;
          status?: string;
          geometry?: any;
          accuracy_m?: number;
          survey_date: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          survey_number?: string;
          parcel_id?: string;
          surveyor_id?: string;
          status?: string;
          geometry?: any;
          accuracy_m?: number;
          survey_date?: string;
          created_at?: string;
        };
      };
      documents: {
        Row: {
          id: string;
          survey_id: string;
          file_path: string;
          file_type: string;
          file_size: number;
          metadata: any;
          created_at: string;
        };
        Insert: {
          id?: string;
          survey_id: string;
          file_path: string;
          file_type: string;
          file_size: number;
          metadata?: any;
          created_at?: string;
        };
        Update: {
          id?: string;
          survey_id?: string;
          file_path?: string;
          file_type?: string;
          file_size?: number;
          metadata?: any;
          created_at?: string;
        };
      };
      extracted_data: {
        Row: {
          id: string;
          survey_id: string;
          data_type: string;
          extracted_value: any;
          confidence_score: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          survey_id: string;
          data_type: string;
          extracted_value: any;
          confidence_score: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          survey_id?: string;
          data_type?: string;
          extracted_value?: any;
          confidence_score?: number;
          created_at?: string;
        };
      };
      chat_sessions: {
        Row: {
          id: string;
          user_id: string;
          session_data: any;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          session_data: any;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_data?: any;
          created_at?: string;
        };
      };
    };
  };
}
