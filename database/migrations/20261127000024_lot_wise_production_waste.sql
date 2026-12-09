-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 24: LOT-WISE PRODUCTION WASTE
--
--   * waste_records.lot_details: which raw material lots a production waste came from
--   * record_production_for_batch() saves it in the same transaction as the production entry
--
-- Everything else in record_production_for_batch() is the same as in migration 06. The new input is
-- optional, so the previous app version keeps working. Existing waste records are not changed.
--
-- Run after migration 23, BEFORE releasing the app version that uses it.
-- Safe to run more than once.
-- ====================================================================

ALTER TABLE public.waste_records
    ADD COLUMN IF NOT EXISTS lot_details JSONB;

-- Remember who may run the function today (it differs before and after migration 07)
SELECT set_config(
    'jp.production_fn_public',
    COALESCE((
        SELECT bool_or(has_function_privilege('anon', p.oid, 'EXECUTE'))::text
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'record_production_for_batch'
    ), 'false'),
    false
);

-- Two functions with the same name and optional inputs would make the call ambiguous, so the old one goes
DROP FUNCTION IF EXISTS public.record_production_for_batch(TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.record_production_for_batch(
    p_batch_id TEXT,
    p_production_date TEXT,
    p_produced_qty NUMERIC,
    p_waste_qty NUMERIC DEFAULT 0,
    p_waste_reason TEXT DEFAULT NULL,
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager',
    p_waste_id TEXT DEFAULT NULL,
    p_waste_no TEXT DEFAULT NULL,
    p_waste_lots JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_batch RECORD;
    v_new_produced NUMERIC;
    v_new_total_waste NUMERIC;
    v_actual_waste_pct NUMERIC;
    v_current_grade_stock NUMERIC := 0;
    v_new_grade_stock NUMERIC;
    v_waste_no TEXT;
    v_date TEXT;
    v_lot RECORD;
    v_lot_total NUMERIC := 0;
BEGIN
    IF p_produced_qty <= 0 THEN
        RAISE EXCEPTION 'Produced quantity must be greater than zero';
    END IF;
    IF p_waste_qty < 0 THEN
        RAISE EXCEPTION 'Waste quantity cannot be negative';
    END IF;

    SELECT * INTO v_batch FROM batches WHERE id = p_batch_id FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Batch not found: %', p_batch_id;
    END IF;

    IF v_batch.batch_type <> 'Main' THEN
        RAISE EXCEPTION 'Production entry is only recorded for Main batches';
    END IF;

    IF v_batch.status <> 'In Progress' THEN
        RAISE EXCEPTION 'Production can only be recorded for a batch that is In Progress (current status: %)', v_batch.status;
    END IF;

    -- Lot-wise waste: every lot must have been issued to this batch, and the lots add up to the waste
    IF p_waste_lots IS NOT NULL THEN
        FOR v_lot IN
            SELECT * FROM jsonb_to_recordset(p_waste_lots)
                AS x("rawMaterialId" TEXT, "lotNo" TEXT, quantity NUMERIC)
        LOOP
            IF v_lot.quantity IS NULL OR v_lot.quantity <= 0 THEN
                RAISE EXCEPTION 'Lot-wise waste quantity must be greater than zero';
            END IF;
            IF NOT EXISTS (
                SELECT 1 FROM batch_material_issues
                WHERE batch_id = p_batch_id AND raw_material_id = v_lot."rawMaterialId"
                  AND lot_no IS NOT DISTINCT FROM v_lot."lotNo"
            ) THEN
                RAISE EXCEPTION 'Lot % was not issued to batch %', COALESCE(v_lot."lotNo", 'Without Lot'), v_batch.batch_no;
            END IF;
            v_lot_total := v_lot_total + v_lot.quantity;
        END LOOP;
        IF abs(v_lot_total - p_waste_qty) > 0.0005 THEN
            RAISE EXCEPTION 'Lot-wise waste adds up to %, but the waste quantity is %', v_lot_total, p_waste_qty;
        END IF;
    END IF;

    v_date := COALESCE(p_production_date, to_char(now(), 'YYYY-MM-DD'));
    v_new_produced := v_batch.produced_qty + p_produced_qty;
    v_new_total_waste := v_batch.total_waste_qty + p_waste_qty;
    -- BRD Formula 4: Waste % = Waste Qty of the Batch / Required Quantity x 100
    v_actual_waste_pct := ROUND((v_new_total_waste / v_batch.required_quantity) * 100, 2);

    UPDATE batches
    SET produced_qty = v_new_produced,
        total_waste_qty = v_new_total_waste,
        actual_waste_percent = v_actual_waste_pct,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_batch_id;

    INSERT INTO batch_production_entries (
        id, batch_id, production_date, produced_qty, waste_qty, waste_reason, remarks, recorded_by, recorded_at
    ) VALUES (
        'prd-' || gen_random_uuid(), p_batch_id, v_date, p_produced_qty, p_waste_qty,
        p_waste_reason, p_remarks, p_user_name, timezone('utc'::text, now())
    );

    -- Grade Stock Ledger: running balance per (grade, customer)
    SELECT balance_after INTO v_current_grade_stock
    FROM grade_stock_ledger
    WHERE grade_id = v_batch.grade_id AND customer_name = v_batch.customer_name
    ORDER BY timestamp DESC, id DESC
    LIMIT 1;

    v_current_grade_stock := COALESCE(v_current_grade_stock, 0);
    v_new_grade_stock := v_current_grade_stock + p_produced_qty;

    INSERT INTO grade_stock_ledger (
        id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
        qty_in, qty_out, balance_after, unit, user_name, timestamp
    ) VALUES (
        'gsl-' || gen_random_uuid(), v_date, v_batch.grade_id, v_batch.grade_code, v_batch.grade_name,
        v_batch.customer_name, 'Production Entry', v_batch.batch_no,
        p_produced_qty, 0, v_new_grade_stock, v_batch.unit, p_user_name, timezone('utc'::text, now())
    );

    -- Production waste never enters Grade Stock (BRD 9.7); it is only recorded
    IF p_waste_qty > 0 THEN
        v_waste_no := COALESCE(
            p_waste_no,
            'WST-' || lpad((
                SELECT COALESCE(MAX(substring(waste_no from '^WST-(\d+)$')::int), 0) + 1 FROM waste_records
            )::text, 3, '0')
        );
        INSERT INTO waste_records (
            id, waste_no, waste_date, waste_type, grade_id, grade_code, grade_name, customer_name,
            batch_no, waste_quantity, unit, waste_reason, remarks, created_by, created_at, lot_details
        ) VALUES (
            COALESCE(p_waste_id, 'wst-rec-' || gen_random_uuid()), v_waste_no, v_date, 'Production Waste',
            v_batch.grade_id, v_batch.grade_code, v_batch.grade_name, v_batch.customer_name,
            v_batch.batch_no, p_waste_qty, v_batch.unit, COALESCE(p_waste_reason, 'Process Loss'),
            p_remarks, p_user_name, timezone('utc'::text, now()), p_waste_lots
        );
    END IF;

    INSERT INTO batch_history (id, batch_id, timestamp, action, user_name, details)
    VALUES (
        'bhist-' || gen_random_uuid(), p_batch_id, timezone('utc'::text, now()),
        'Production Entry Recorded', p_user_name,
        'Produced ' || p_produced_qty || ' ' || v_batch.unit || ', Waste: ' || p_waste_qty || ' ' || v_batch.unit
    );

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'Batch', p_batch_id, v_batch.batch_no, 'RECORD_PRODUCTION',
        'Recorded production entry: +' || p_produced_qty || ' ' || v_batch.unit || '. Total produced: ' || v_new_produced,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Production entry recorded successfully',
        'total_produced_qty', v_new_produced,
        'total_waste_qty', v_new_total_waste,
        'new_grade_stock', v_new_grade_stock
    );
END;
$$;

-- Give the new function the same access the old one had
DO $$
DECLARE
    f TEXT := 'public.record_production_for_batch(TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB)';
BEGIN
    IF current_setting('jp.production_fn_public', true) = 'true' THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', f);
    ELSE
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
END $$;

-- Make the new column and function visible to the API immediately.
NOTIFY pgrst, 'reload schema';
