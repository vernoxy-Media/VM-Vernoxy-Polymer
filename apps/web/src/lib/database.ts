import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { apiClient, isApiMode, API_URL } from './apiClient';

const dbUrl = import.meta.env.VITE_DATABASE_URL || import.meta.env.VITE_SUPABASE_URL;
const dbKey = import.meta.env.VITE_DATABASE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isDatabaseConfigured = (): boolean => {
  // API mode: the browser talks to the Jay Polymers API server and holds no database key
  if (isApiMode()) {
    return true;
  }
  if (!dbUrl || !dbKey) {
    return false;
  }
  if (
    dbUrl.includes('your-project-id') ||
    dbKey.includes('your-anon-key-here') ||
    dbUrl.trim() === '' ||
    dbKey.trim() === ''
  ) {
    return false;
  }
  return true;
};

// Backwards compatibility alias
export const isSupabaseConfigured = isDatabaseConfigured;

// Create database client
export const dbClient: SupabaseClient = isApiMode()
  ? (apiClient as unknown as SupabaseClient)
  : isDatabaseConfigured()
  ? createClient(dbUrl, dbKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    })
  : createClient('https://placeholder-project.supabase.co', 'placeholder-key', {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });

// Compatibility export
export const supabase = dbClient;

if (!isDatabaseConfigured()) {
  console.info(
    '%c[Database Backend] Running in Local Storage Fallback Mode.\nTo connect live cloud database, add .env with VITE_DATABASE_URL and VITE_DATABASE_KEY (or VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).',
    'color: #0ea5e9; font-weight: bold;'
  );
} else if (isApiMode()) {
  console.info('%c[Database Backend] Using API server: ' + API_URL, 'color: #10b981; font-weight: bold;');
} else {
  console.info(
    '%c[Database Backend] Connected to live database: ' + dbUrl,
    'color: #10b981; font-weight: bold;'
  );
}
