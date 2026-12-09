-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 18: SAFE OPENING STOCK
--
-- Adds set_opening_stock(): saves a raw material's details AND its opening stock
-- in one transaction. If anything fails, nothing is saved.
--
-- It refuses a material that already has stock or any stock history, also when
-- two users try at the same time (the material row is locked first).
--
-- Also allows only one "Opening Stock" ledger row per material.
--
-- Run this BEFORE releasing the app version that calls the function.
-- No existing data is changed. Safe to run more than once.
-- If migration 07 (lock down) is run after this one, run this one again.
-- ====================================================================

CREATE OR REPLACE FUNCTION public.set_opening_stock(
    p_raw_material_id TEXT,
    p_quantity NUMERIC,
    p_name TEXT,
    p_category_id TEXT,
    p_unit_id TEXT,
    p_reorder_level NUMERIC,
    p_description TEXT DEFAULT NULL,
    p_default_supplier TEXT DEFAULT NULL,
    p_storage_location TEXT DEFAULT NULL,
    p_remarks TEXT DEFAULT NULL,
    p_item_type TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'System'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rm RECORD;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Opening stock must be greater than zero';
    END IF;

    -- Lock the material: a second user waits here and then sees the ledger row of the first one
    SELECT id, code, unit_id, available_stock
    INTO v_rm
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    IF v_rm.available_stock <> 0 OR EXISTS (SELECT 1 FROM stock_ledger WHERE raw_material_id = p_raw_material_id) THEN
        RAISE EXCEPTION '% already has stock or stock history. Use Material Receipt.', v_rm.code;
    END IF;

    IF v_rm.unit_id <> p_unit_id AND EXISTS (SELECT 1 FROM grade_recipe_items WHERE raw_material_id = p_raw_material_id) THEN
        RAISE EXCEPTION 'The unit of % cannot change because recipes use it', v_rm.code;
    END IF;

    -- reserved_qty is deliberately not touched
    UPDATE raw_materials
    SET name = p_name,
        category_id = p_category_id,
        unit_id = p_unit_id,
        reorder_level = p_reorder_level,
        description = p_description,
        default_supplier = p_default_supplier,
        storage_location = p_storage_location,
        remarks = p_remarks,
        item_type = p_item_type,
        available_stock = p_quantity,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta, balance_after, unit_id,
        reference_type, reference_id, reason, created_by, created_at
    ) VALUES (
        'led-' || gen_random_uuid(), p_raw_material_id, 'Opening Stock', p_quantity, p_quantity, p_unit_id,
        'Initial Setup', 'OPENING', 'Initial setup stock registration', p_user_name, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object('success', true, 'new_balance', p_quantity);
END;
$$;


-- Give the new function the same access as record_stock_movement, so this works both
-- before and after the lock down of migration 07.
DO $$
DECLARE
    v_new CONSTANT TEXT := 'public.set_opening_stock(text,numeric,text,text,text,numeric,text,text,text,text,text,text)';
    v_old CONSTANT TEXT := 'public.record_stock_movement(text,numeric,text,text,text,text,text,text)';
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        RETURN; -- not a Supabase database
    END IF;

    IF has_function_privilege('anon', v_old, 'EXECUTE') THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role;', v_new);
    ELSE
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated;', v_new);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role;', v_new);
    END IF;
END $$;


-- Extra protection: one Opening Stock row per material.
-- If old data already has duplicates, the index is skipped (with a warning) and no data is changed.
DO $$
DECLARE
    v_duplicates INTEGER;
BEGIN
    SELECT count(*) INTO v_duplicates
    FROM (
        SELECT raw_material_id FROM public.stock_ledger
        WHERE movement_type = 'Opening Stock'
        GROUP BY raw_material_id
        HAVING count(*) > 1
    ) d;

    IF v_duplicates > 0 THEN
        RAISE WARNING '% material(s) already have more than one Opening Stock row. The unique index was NOT created. Check them, then run this migration again.', v_duplicates;
    ELSE
        CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_ledger_one_opening
            ON public.stock_ledger (raw_material_id)
            WHERE movement_type = 'Opening Stock';
    END IF;
END $$;

-- Make the new function visible to the API immediately.
NOTIFY pgrst, 'reload schema';
