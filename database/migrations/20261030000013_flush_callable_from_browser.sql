-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 13: flush_all_database_data callable from the browser
--
-- Migrations 5/11/12 revoked EXECUTE from anon. When the app talks to the database directly
-- (no VITE_API_URL), the browser's RPC call was therefore rejected, the app fell back to
-- table-by-table deletes, and app_users (which has no delete policy) was never cleared.
--
-- This grants the function back so a flush from the app also deletes the users
-- (everyone except admin@jaypolymers.com).
--
-- NOTE: only for the direct-to-database QA setup. Running migration 7 (lock_down_for_api_server)
-- revokes this again, which is correct once the app uses the API server.
-- ====================================================================

GRANT EXECUTE ON FUNCTION public.flush_all_database_data() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
