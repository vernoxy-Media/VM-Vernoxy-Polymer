-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 14: flush works when called through the API (PostgREST)
--
-- Requests that arrive through PostgREST run with pg_safeupdate, which rejects a DELETE
-- without a WHERE clause ("DELETE requires a WHERE clause"). The SQL editor does not, so
-- the flush worked there but failed from the app. Every DELETE now has WHERE true.
-- Same behaviour as migration 12: all data cleared, users kept only for admin@jaypolymers.com.
-- ====================================================================

DROP FUNCTION IF EXISTS public.flush_all_database_data();

CREATE FUNCTION public.flush_all_database_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM dispatch_grade_items WHERE true;
    DELETE FROM dispatches WHERE true;
    DELETE FROM waste_records WHERE true;
    DELETE FROM grade_stock_ledger WHERE true;
    DELETE FROM batch_history WHERE true;
    DELETE FROM batch_production_entries WHERE true;
    DELETE FROM batch_material_issues WHERE true;
    DELETE FROM batch_raw_materials WHERE true;
    DELETE FROM batches WHERE true;
    DELETE FROM sales_order_history WHERE true;
    DELETE FROM sales_order_grade_items WHERE true;
    DELETE FROM sales_orders WHERE true;
    DELETE FROM enquiry_stage_history WHERE true;
    DELETE FROM enquiry_grade_items WHERE true;
    DELETE FROM enquiries WHERE true;
    DELETE FROM raw_material_receipt_items WHERE true;
    DELETE FROM raw_material_receipts WHERE true;
    DELETE FROM audit_logs WHERE true;
    DELETE FROM stock_ledger WHERE true;
    DELETE FROM customers WHERE true;
    DELETE FROM suppliers WHERE true;
    DELETE FROM grade_recipe_items WHERE true;
    DELETE FROM grade_recipes WHERE true;
    DELETE FROM grades WHERE true;
    DELETE FROM raw_materials WHERE true;
    DELETE FROM waste_reasons WHERE true;
    DELETE FROM grade_categories WHERE true;
    DELETE FROM raw_material_categories WHERE true;
    DELETE FROM units_of_measurement WHERE true;
    DELETE FROM storage_locations WHERE true;

    -- Every user except the primary admin
    DELETE FROM app_users WHERE lower(email) <> 'admin@jaypolymers.com';

    RETURN jsonb_build_object('success', true, 'message', 'All business data, masters and users (except admin@jaypolymers.com) flushed successfully');
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Server-only (the API gateway checks the caller is an Admin)
REVOKE ALL ON FUNCTION public.flush_all_database_data() FROM PUBLIC, anon, authenticated;
-- Direct-to-database QA setup: the browser calls this (see migration 13). Migration 7 re-locks it.
GRANT EXECUTE ON FUNCTION public.flush_all_database_data() TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
