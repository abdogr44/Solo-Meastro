import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Types for our database
export interface Topic {
  id: string
  name: string
  color: string
  created_at: string
  updated_at: string
}

export interface JournalEntryTopic {
  id: string
  journal_entry_id: string
  topic_id: string
  created_at: string
}

export interface JournalEntry {
  id: string
  user_id: string
  entry_date: string
  title: string
  content: string
  mood?: number
  accomplishment?: string
  challenge?: string
  gratitude?: string
  weekly_goal?: string
  habit_notes?: string
  created_at: string
  updated_at: string
  topics?: Topic[]
}

export interface User {
  id: string
  email: string
  created_at: string
}