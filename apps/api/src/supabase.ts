import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

// The only place in the whole system that holds the database key.
export const db = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});
