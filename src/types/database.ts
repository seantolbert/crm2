
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "attachments": {
                  Row: {
                    "attachment_type": string,"business_id": string,"created_at": string,"file_name": string,"file_size": number | null,"id": string,"mime_type": string | null,"storage_path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_type"?: string,"business_id": string,"created_at"?: string,"file_name": string,"file_size"?: number | null,"id"?: string,"mime_type"?: string | null,"storage_path": string,"user_id"?: string
                  }
                  Update: {
                    "attachment_type"?: string,"business_id"?: string,"created_at"?: string,"file_name"?: string,"file_size"?: number | null,"id"?: string,"mime_type"?: string | null,"storage_path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "attachments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "attachments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "address": string | null,"city": string | null,"created_at": string,"description": string | null,"geocoded_at": string | null,"google_place_id": string | null,"id": string,"import_id": string | null,"improvement_opportunities": NonNullable<Json>,"industry": string | null,"last_contacted_at": string | null,"latitude": number | null,"longitude": number | null,"name": string,"notes": string | null,"phone": string | null,"phone_digits": string | null,"postal_code": string | null,"priority": string | null,"source": string | null,"state": string | null,"status": string,"target_product_id": string | null,"updated_at": string,"user_id": string,"visited_at": string | null,"website": string | null,"website_assessed_at": string | null,"website_assessment_status": string,"website_domain": string | null,"website_issues": NonNullable<Json>,"website_score": number | null,"website_summary": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"description"?: string | null,"geocoded_at"?: string | null,"google_place_id"?: string | null,"id"?: string,"import_id"?: string | null,"improvement_opportunities"?: NonNullable<Json>,"industry"?: string | null,"last_contacted_at"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name": string,"notes"?: string | null,"phone"?: string | null,"phone_digits"?: never,"postal_code"?: string | null,"priority"?: string | null,"source"?: string | null,"state"?: string | null,"status"?: string,"target_product_id"?: string | null,"updated_at"?: string,"user_id"?: string,"visited_at"?: string | null,"website"?: string | null,"website_assessed_at"?: string | null,"website_assessment_status"?: string,"website_domain"?: never,"website_issues"?: NonNullable<Json>,"website_score"?: number | null,"website_summary"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"city"?: string | null,"created_at"?: string,"description"?: string | null,"geocoded_at"?: string | null,"google_place_id"?: string | null,"id"?: string,"import_id"?: string | null,"improvement_opportunities"?: NonNullable<Json>,"industry"?: string | null,"last_contacted_at"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"notes"?: string | null,"phone"?: string | null,"phone_digits"?: never,"postal_code"?: string | null,"priority"?: string | null,"source"?: string | null,"state"?: string | null,"status"?: string,"target_product_id"?: string | null,"updated_at"?: string,"user_id"?: string,"visited_at"?: string | null,"website"?: string | null,"website_assessed_at"?: string | null,"website_assessment_status"?: string,"website_domain"?: never,"website_issues"?: NonNullable<Json>,"website_score"?: number | null,"website_summary"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "businesses_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "imports"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "businesses_target_product_fk"
      columns: ["target_product_id","user_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "became_client_at": string,"business_id": string,"created_at": string,"id": string,"notes": string | null,"onboarding_status": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "became_client_at"?: string,"business_id": string,"created_at"?: string,"id"?: string,"notes"?: string | null,"onboarding_status"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "became_client_at"?: string,"business_id"?: string,"created_at"?: string,"id"?: string,"notes"?: string | null,"onboarding_status"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "clients_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "clients_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "business_id": string,"created_at": string,"email": string | null,"id": string,"is_primary": boolean,"name": string,"notes": string | null,"phone": string | null,"preferred_contact_method": string | null,"role": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"is_primary"?: boolean,"name": string,"notes"?: string | null,"phone"?: string | null,"preferred_contact_method"?: string | null,"role"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"is_primary"?: boolean,"name"?: string,"notes"?: string | null,"phone"?: string | null,"preferred_contact_method"?: string | null,"role"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "contacts_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "contacts_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"deal_stage_history": {
                  Row: {
                    "business_id": string,"changed_at": string,"deal_id": string,"from_stage": string | null,"id": string,"interaction_id": string | null,"to_stage": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"changed_at"?: string,"deal_id": string,"from_stage"?: string | null,"id"?: string,"interaction_id"?: string | null,"to_stage": string,"user_id"?: string
                  }
                  Update: {
                    "business_id"?: string,"changed_at"?: string,"deal_id"?: string,"from_stage"?: string | null,"id"?: string,"interaction_id"?: string | null,"to_stage"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_stage_history_deal_id_business_id_user_id_fkey"
      columns: ["deal_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id","business_id","user_id"]
    }
                  ]
                },"deals": {
                  Row: {
                    "business_id": string,"closed_at": string | null,"created_at": string,"created_by_interaction_id": string | null,"expected_close_date": string | null,"id": string,"lost_reason": string | null,"monthly_recurring_value": number,"notes": string | null,"one_time_value": number,"probability": number | null,"product_id": string | null,"recurring_ends_at": string | null,"service_type": string | null,"stage": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"closed_at"?: string | null,"created_at"?: string,"created_by_interaction_id"?: string | null,"expected_close_date"?: string | null,"id"?: string,"lost_reason"?: string | null,"monthly_recurring_value"?: number,"notes"?: string | null,"one_time_value"?: number,"probability"?: number | null,"product_id"?: string | null,"recurring_ends_at"?: string | null,"service_type"?: string | null,"stage"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "business_id"?: string,"closed_at"?: string | null,"created_at"?: string,"created_by_interaction_id"?: string | null,"expected_close_date"?: string | null,"id"?: string,"lost_reason"?: string | null,"monthly_recurring_value"?: number,"notes"?: string | null,"one_time_value"?: number,"probability"?: number | null,"product_id"?: string | null,"recurring_ends_at"?: string | null,"service_type"?: string | null,"stage"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deals_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "deals_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "deals_product_fk"
      columns: ["product_id","user_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"imports": {
                  Row: {
                    "created_at": string,"created_count": number,"errors": NonNullable<Json>,"file_name": string,"id": string,"merged_count": number,"row_count": number,"skipped_count": number,"ungeocoded_count": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_count"?: number,"errors"?: NonNullable<Json>,"file_name": string,"id"?: string,"merged_count"?: number,"row_count"?: number,"skipped_count"?: number,"ungeocoded_count"?: number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_count"?: number,"errors"?: NonNullable<Json>,"file_name"?: string,"id"?: string,"merged_count"?: number,"row_count"?: number,"skipped_count"?: number,"ungeocoded_count"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"interactions": {
                  Row: {
                    "business_id": string,"client_request_id": string | null,"contact_id": string | null,"created_at": string,"deal_id": string | null,"id": string,"interaction_type": string,"notes": string | null,"occurred_at": string,"outcome": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"client_request_id"?: string | null,"contact_id"?: string | null,"created_at"?: string,"deal_id"?: string | null,"id"?: string,"interaction_type": string,"notes"?: string | null,"occurred_at"?: string,"outcome"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "business_id"?: string,"client_request_id"?: string | null,"contact_id"?: string | null,"created_at"?: string,"deal_id"?: string | null,"id"?: string,"interaction_type"?: string,"notes"?: string | null,"occurred_at"?: string,"outcome"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "interactions_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "interactions_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "interactions_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "interactions_contact_id_business_id_user_id_fkey"
      columns: ["contact_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","business_id","user_id"]
    },{
      foreignKeyName: "interactions_deal_id_business_id_user_id_fkey"
      columns: ["deal_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id","business_id","user_id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"business_id": string,"created_at": string,"deal_id": string | null,"external_payment_id": string | null,"id": string,"paid_at": string | null,"payment_method": string | null,"payment_type": string,"refunded_amount": number,"refunded_at": string | null,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"business_id": string,"created_at"?: string,"deal_id"?: string | null,"external_payment_id"?: string | null,"id"?: string,"paid_at"?: string | null,"payment_method"?: string | null,"payment_type"?: string,"refunded_amount"?: number,"refunded_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Update: {
                    "amount"?: number,"business_id"?: string,"created_at"?: string,"deal_id"?: string | null,"external_payment_id"?: string | null,"id"?: string,"paid_at"?: string | null,"payment_method"?: string | null,"payment_type"?: string,"refunded_amount"?: number,"refunded_at"?: string | null,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "payments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "payments_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "payments_deal_id_business_id_user_id_fkey"
      columns: ["deal_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id","business_id","user_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active": boolean,"color": string | null,"created_at": string,"id": string,"kind": string,"monthly_value": number,"name": string,"one_time_value": number,"pitch": string | null,"place_types": (string)[],"search_terms": (string)[],"short_name": string | null,"sort_order": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"color"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"monthly_value"?: number,"name": string,"one_time_value"?: number,"pitch"?: string | null,"place_types"?: (string)[],"search_terms"?: (string)[],"short_name"?: string | null,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "active"?: boolean,"color"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"monthly_value"?: number,"name"?: string,"one_time_value"?: number,"pitch"?: string | null,"place_types"?: (string)[],"search_terms"?: (string)[],"short_name"?: string | null,"sort_order"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"proposals": {
                  Row: {
                    "accepted_at": string | null,"amount": number | null,"business_id": string,"created_at": string,"deal_id": string,"expires_at": string | null,"id": string,"notes": string | null,"recurring_amount": number | null,"sent_at": string | null,"status": string,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"amount"?: number | null,"business_id": string,"created_at"?: string,"deal_id": string,"expires_at"?: string | null,"id"?: string,"notes"?: string | null,"recurring_amount"?: number | null,"sent_at"?: string | null,"status"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"amount"?: number | null,"business_id"?: string,"created_at"?: string,"deal_id"?: string,"expires_at"?: string | null,"id"?: string,"notes"?: string | null,"recurring_amount"?: number | null,"sent_at"?: string | null,"status"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "proposals_deal_id_business_id_user_id_fkey"
      columns: ["deal_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id","business_id","user_id"]
    }
                  ]
                },"prospect_searches": {
                  Row: {
                    "added": number,"found": number,"id": string,"product_id": string | null,"requests": number,"searched_at": string,"town": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added"?: number,"found"?: number,"id"?: string,"product_id"?: string | null,"requests"?: number,"searched_at"?: string,"town": string,"user_id"?: string
                  }
                  Update: {
                    "added"?: number,"found"?: number,"id"?: string,"product_id"?: string | null,"requests"?: number,"searched_at"?: string,"town"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prospect_searches_product_id_user_id_fkey"
      columns: ["product_id","user_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"route_stops": {
                  Row: {
                    "business_id": string,"created_at": string,"id": string,"notes": string | null,"route_id": string,"status": string,"stop_order": number,"user_id": string,"visited_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"id"?: string,"notes"?: string | null,"route_id": string,"status"?: string,"stop_order": number,"user_id"?: string,"visited_at"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"id"?: string,"notes"?: string | null,"route_id"?: string,"status"?: string,"stop_order"?: number,"user_id"?: string,"visited_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "route_stops_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "route_stops_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "route_stops_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "route_stops_route_id_user_id_fkey"
      columns: ["route_id","user_id"]
isOneToOne: false
      referencedRelation: "routes"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"routes": {
                  Row: {
                    "created_at": string,"id": string,"name": string | null,"notes": string | null,"route_date": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"notes"?: string | null,"route_date": string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string | null,"notes"?: string | null,"route_date"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tasks": {
                  Row: {
                    "automation_key": string | null,"business_id": string | null,"completed_at": string | null,"created_at": string,"deal_id": string | null,"description": string | null,"due_at": string | null,"id": string,"priority": string | null,"status": string,"task_type": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "automation_key"?: string | null,"business_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deal_id"?: string | null,"description"?: string | null,"due_at"?: string | null,"id"?: string,"priority"?: string | null,"status"?: string,"task_type"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "automation_key"?: string | null,"business_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deal_id"?: string | null,"description"?: string | null,"due_at"?: string | null,"id"?: string,"priority"?: string | null,"status"?: string,"task_type"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_list"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "tasks_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "business_pipeline"
      referencedColumns: ["business_id","user_id"]
    },{
      foreignKeyName: "tasks_business_id_user_id_fkey"
      columns: ["business_id","user_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "tasks_deal_id_business_id_user_id_fkey"
      columns: ["deal_id","business_id","user_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id","business_id","user_id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "created_at": string,"default_city": string | null,"default_deal_value": number,"default_monthly_value": number,"default_state": string | null,"display_name": string | null,"field_hours": number,"start_address": string | null,"start_latitude": number | null,"start_longitude": number | null,"timezone": string,"travel_mode": string,"updated_at": string,"user_id": string,"visit_minutes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_city"?: string | null,"default_deal_value"?: number,"default_monthly_value"?: number,"default_state"?: string | null,"display_name"?: string | null,"field_hours"?: number,"start_address"?: string | null,"start_latitude"?: number | null,"start_longitude"?: number | null,"timezone"?: string,"travel_mode"?: string,"updated_at"?: string,"user_id"?: string,"visit_minutes"?: number
                  }
                  Update: {
                    "created_at"?: string,"default_city"?: string | null,"default_deal_value"?: number,"default_monthly_value"?: number,"default_state"?: string | null,"display_name"?: string | null,"field_hours"?: number,"start_address"?: string | null,"start_latitude"?: number | null,"start_longitude"?: number | null,"timezone"?: string,"travel_mode"?: string,"updated_at"?: string,"user_id"?: string,"visit_minutes"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "business_activity": {
                  Row: {
                    "amount": number | null,"body": string | null,"business_id": string | null,"from_stage": string | null,"id": string | null,"interaction_type": string | null,"kind": string | null,"occurred_at": string | null,"outcome": string | null,"title": string | null,"to_stage": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"business_list": {
                  Row: {
                    "address": string | null,"city": string | null,"created_at": string,"google_place_id": string | null,"id": string,"import_id": string | null,"industry": string | null,"last_contacted_at": string | null,"last_interaction_at": string | null,"last_interaction_type": string | null,"latitude": number | null,"longitude": number | null,"name": string,"next_task_due_at": string | null,"next_task_id": string | null,"next_task_title": string | null,"phone": string | null,"postal_code": string | null,"primary_deal_id": string | null,"priority": string | null,"source": string | null,"stage": string | null,"state": string | null,"status": string,"target_product_id": string | null,"updated_at": string,"user_id": string,"visited_at": string | null,"website": string | null,"website_assessment_status": string,"website_score": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "businesses_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "imports"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "businesses_target_product_fk"
      columns: ["target_product_id","user_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"business_pipeline": {
                  Row: {
                    "business_id": string,"open_deal_count": number | null,"primary_deal_id": string | null,"stage": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_route_stop":
{ Args: { "p_business_id": string,"p_route_date"?: string }; Returns: Json
                           },
"analytics_series":
{ Args: { "p_from": string,"p_kind": string,"p_to": string }; Returns: {
              "label": string,"secondary": number,"value": number
            }[]
                           },
"analytics_summary":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"complete_task":
{ Args: { "p_task_id": string }; Returns: {
              "automation_key": string | null,
"business_id": string | null,
"completed_at": string | null,
"created_at": string,
"deal_id": string | null,
"description": string | null,
"due_at": string | null,
"id": string,
"priority": string | null,
"status": string,
"task_type": string,
"title": string,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_route":
{ Args: { "p_business_ids": (string)[],"p_name"?: string,"p_route_date": string }; Returns: string
                           },
"dashboard_metrics":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"import_businesses":
{ Args: { "p_import": Json }; Returns: Json
                           },
"log_interaction":
{ Args: { "p_business_id": string,"p_client_request_id"?: string,"p_contact_id"?: string,"p_deal_id"?: string,"p_follow_up_at"?: string,"p_follow_up_title"?: string,"p_interaction_type": string,"p_notes"?: string,"p_occurred_at"?: string,"p_outcome"?: string,"p_stage"?: string }; Returns: Json
                           },
"remove_route_stop":
{ Args: { "p_stop_id": string }; Returns: undefined
                           },
"reopen_task":
{ Args: { "p_task_id": string }; Returns: {
              "automation_key": string | null,
"business_id": string | null,
"completed_at": string | null,
"created_at": string,
"deal_id": string | null,
"description": string | null,
"due_at": string | null,
"id": string,
"priority": string | null,
"status": string,
"task_type": string,
"title": string,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"reorder_route_stops":
{ Args: { "p_route_id": string,"p_stop_ids": (string)[] }; Returns: undefined
                           },
"send_proposal":
{ Args: { "p_proposal_id": string }; Returns: {
              "accepted_at": string | null,
"amount": number | null,
"business_id": string,
"created_at": string,
"deal_id": string,
"expires_at": string | null,
"id": string,
"notes": string | null,
"recurring_amount": number | null,
"sent_at": string | null,
"status": string,
"title": string | null,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "proposals"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_business_stage":
{ Args: { "p_business_id": string,"p_lost_reason"?: string,"p_stage": string }; Returns: string
                           },
"set_deal_stage":
{ Args: { "p_deal_id": string,"p_lost_reason"?: string,"p_stage": string }; Returns: {
              "business_id": string,
"closed_at": string | null,
"created_at": string,
"created_by_interaction_id": string | null,
"expected_close_date": string | null,
"id": string,
"lost_reason": string | null,
"monthly_recurring_value": number,
"notes": string | null,
"one_time_value": number,
"probability": number | null,
"product_id": string | null,
"recurring_ends_at": string | null,
"service_type": string | null,
"stage": string,
"title": string,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "deals"
        isOneToOne: true
        isSetofReturn: false
      } },
"stage_rank":
{ Args: { "p_stage": string }; Returns: number
                           },
"undo_interaction":
{ Args: { "p_interaction_id": string }; Returns: undefined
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
