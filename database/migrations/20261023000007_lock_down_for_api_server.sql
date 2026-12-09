-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 07: LOCK THE DATABASE DOWN FOR THE API SERVER
--
-- Run this ONLY AFTER the API server (server/) is deployed and the frontend is using VITE_API_URL.
--
-- Before this migration the browser held the public (anon) key and could read or change every table and
-- call every function. After it, only the API server (which holds the service_role key, and therefore
-- bypasses row level security) can reach the data. The browser keeps no database access at all.
--
-- WARNING: after running this, the old "direct to Supabase" mode (frontend without VITE_API_URL) stops
-- working. To go back, run the "ROLLBACK" block at the bottom.
-- Safe to run more than once.
-- ====================================================================

-- 1. Row level security ON for every table in public, and remove every policy
--    (no policy = no access for anon / authenticated; service_role bypasses RLS)
DO $$
DECLARE
    t RECORD;
    p RECORD;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.tablename);
        FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t.tablename LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', p.policyname, t.tablename);
        END LOOP;
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', t.tablename);
    END LOOP;
END $$;

-- 2. Database functions: only the API server may execute them
DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN
        SELECT p.oid::regprocedure AS sig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
            'record_stock_movement', 'record_stock_adjustment', 'adjust_reserved_qty',
            'issue_material_to_batch', 'record_production_for_batch',
            'record_grade_waste', 'cancel_grade_waste', 'record_grade_stock_adjustment',
            'execute_dispatch', 'cancel_dispatch', 'cascade_customer_rename',
            'flush_all_database_data'
          )
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated;', f.sig);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role;', f.sig);
    END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';


-- ====================================================================
-- ROLLBACK (run only if you need the old direct-to-Supabase mode back)
-- ====================================================================
-- DO $$
-- DECLARE t RECORD;
-- BEGIN
--     FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
--         EXECUTE format('GRANT ALL ON TABLE public.%I TO anon, authenticated;', t.tablename);
--         EXECUTE format('DROP POLICY IF EXISTS "Allow anon full access" ON public.%I;', t.tablename);
--         EXECUTE format('CREATE POLICY "Allow anon full access" ON public.%I FOR ALL TO anon USING (true) WITH CHECK (true);', t.tablename);
--     END LOOP;
-- END $$;
-- GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
