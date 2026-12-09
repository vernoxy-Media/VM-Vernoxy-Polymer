-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 26: SAVE A NEW BATCH IN ONE TRANSACTION
--
--   * create_batch_with_details() inserts the batch, its raw material rows and its first history
--     rows together: either all of them are saved or none (before, a batch could be saved without
--     its raw materials when the second insert failed).
--
-- The rows are the same ones the app inserted before; a column left out of the input keeps its
-- default, exactly like the previous separate inserts. Existing batches are not changed.
-- Until this migration is run, the app keeps saving the old way, so it can be run before or after
-- releasing the app. Safe to run more than once.
-- ====================================================================

-- Inserts one JSON object as a row of one of the three batch tables. Only the keys that are columns
-- of the table are used, so every other column keeps its default. Internal: nobody may call it directly.
CREATE OR REPLACE FUNCTION public.jp_insert_batch_row(p_table TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_cols TEXT;
    v_result JSONB;
BEGIN
    IF p_table NOT IN ('batches', 'batch_raw_materials', 'batch_history') THEN
        RAISE EXCEPTION 'Table % is not allowed here', p_table;
    END IF;
    IF p_row IS NULL OR jsonb_typeof(p_row) <> 'object' THEN
        RAISE EXCEPTION 'A row for % must be a JSON object', p_table;
    END IF;

    SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
      INTO v_cols
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = p_table
       AND p_row ? c.column_name;

    IF v_cols IS NULL THEN
        RAISE EXCEPTION 'The row for % has no known columns', p_table;
    END IF;

    EXECUTE format(
        'INSERT INTO public.%1$I AS t (%2$s) SELECT %2$s FROM jsonb_populate_record(NULL::public.%1$I, $1) RETURNING to_jsonb(t.*)',
        p_table, v_cols
    ) INTO v_result USING p_row;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.jp_insert_batch_row(TEXT, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_batch_with_details(
    p_batch JSONB,
    p_raw_materials JSONB DEFAULT '[]'::jsonb,
    p_history JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_batch JSONB;
    v_batch_id TEXT;
    v_row JSONB;
BEGIN
    v_batch := public.jp_insert_batch_row('batches', p_batch);
    v_batch_id := v_batch ->> 'id';

    -- the child rows always belong to the batch just saved
    FOR v_row IN SELECT * FROM jsonb_array_elements(COALESCE(p_raw_materials, '[]'::jsonb)) LOOP
        PERFORM public.jp_insert_batch_row('batch_raw_materials', v_row || jsonb_build_object('batch_id', v_batch_id));
    END LOOP;

    FOR v_row IN SELECT * FROM jsonb_array_elements(COALESCE(p_history, '[]'::jsonb)) LOOP
        PERFORM public.jp_insert_batch_row('batch_history', v_row || jsonb_build_object('batch_id', v_batch_id));
    END LOOP;

    RETURN v_batch;
END;
$$;

-- Same access as the other batch functions: open to the browser before migration 07, API server only after it
DO $$
DECLARE
    f TEXT := 'public.create_batch_with_details(JSONB, JSONB, JSONB)';
    v_public BOOLEAN := COALESCE((
        SELECT bool_or(has_function_privilege('anon', p.oid, 'EXECUTE'))
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'issue_material_to_batch'
    ), false);
BEGIN
    IF v_public THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', f);
    ELSE
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
END $$;

-- Make the new function visible to the API immediately.
NOTIFY pgrst, 'reload schema';
