-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 11: flush_all_database_data covers EVERY table
--
-- Earlier versions missed storage_locations (added in migration 10), so the
-- locations came back after a flush. The function is dropped and recreated
-- (migration 8 tried to change its return type json/jsonb, which
-- CREATE OR REPLACE cannot do). It returns jsonb { success, message | error }.
-- app_users is intentionally NOT cleared.
-- ====================================================================

DROP FUNCTION IF EXISTS public.flush_all_database_data();

CREATE FUNCTION public.flush_all_database_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM dispatch_grade_items;
    DELETE FROM dispatches;
    DELETE FROM waste_records;
    DELETE FROM grade_stock_ledger;
    DELETE FROM batch_history;
    DELETE FROM batch_production_entries;
    DELETE FROM batch_material_issues;
    DELETE FROM batch_raw_materials;
    DELETE FROM batches;
    DELETE FROM sales_order_history;
    DELETE FROM sales_order_grade_items;
    DELETE FROM sales_orders;
    DELETE FROM enquiry_stage_history;
    DELETE FROM enquiry_grade_items;
    DELETE FROM enquiries;
    DELETE FROM raw_material_receipt_items;
    DELETE FROM raw_material_receipts;
    DELETE FROM audit_logs;
    DELETE FROM stock_ledger;
    DELETE FROM customers;
    DELETE FROM suppliers;
    DELETE FROM grade_recipe_items;
    DELETE FROM grade_recipes;
    DELETE FROM grades;
    DELETE FROM raw_materials;
    DELETE FROM waste_reasons;
    DELETE FROM grade_categories;
    DELETE FROM raw_material_categories;
    DELETE FROM units_of_measurement;
    DELETE FROM storage_locations;

    RETURN jsonb_build_object('success', true, 'message', 'All business data, transactions, inventory ledgers, and masters flushed successfully');
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Server-only (the API gateway checks the caller is an Admin)
REVOKE ALL ON FUNCTION public.flush_all_database_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.flush_all_database_data() TO service_role;

NOTIFY pgrst, 'reload schema';
