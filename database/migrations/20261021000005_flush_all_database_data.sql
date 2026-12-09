-- ====================================================================
-- RPC FUNCTION: flush_all_database_data
-- Drops all transactional & operational test data from PostgreSQL tables
-- ====================================================================

CREATE OR REPLACE FUNCTION flush_all_database_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- 1. Operational transactions (dispatches, production, batches, orders, enquiries)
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
    DELETE FROM audit_logs;

    -- 2. Receipts & Stock Ledgers
    DELETE FROM stock_ledger;

    -- 3. Customers
    DELETE FROM customers;

    -- 4. Recipes & Items
    DELETE FROM grade_recipe_items;
    DELETE FROM grade_recipes;

    -- 5. Finished Grades
    DELETE FROM grades;

    -- 6. Raw Materials
    DELETE FROM raw_materials;

    -- 7. Supporting Masters
    DELETE FROM waste_reasons;
    DELETE FROM grade_categories;
    DELETE FROM raw_material_categories;
    DELETE FROM units_of_measurement;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'All database tables successfully flushed and emptied'
    );
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM
    );
END;
$$;

-- Grant execution to anon and authenticated
GRANT EXECUTE ON FUNCTION flush_all_database_data() TO anon, authenticated;
