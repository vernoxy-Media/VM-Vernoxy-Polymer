-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 23: LOT-WISE MATERIAL ISSUE PER PRODUCTION BATCH
--
--   * batch_material_issues.lot_no       the lot the material came from (empty = stock without a Lot No)
--   * batch_material_issues.batch_run_no production batch 1..N inside the Batch No
--   * issue_material_to_batch() saves both, and refuses more than a lot received
--
-- Everything else in issue_material_to_batch() is the same as in migration 06. Both new inputs are
-- optional, so the previous app version keeps working. Existing issues are not changed.
--
-- Run after migration 20, BEFORE releasing the app version that uses it.
-- Safe to run more than once.
-- ====================================================================

ALTER TABLE public.batch_material_issues
    ADD COLUMN IF NOT EXISTS lot_no TEXT,
    ADD COLUMN IF NOT EXISTS batch_run_no INTEGER CHECK (batch_run_no IS NULL OR batch_run_no > 0);

CREATE INDEX IF NOT EXISTS idx_batch_issues_lot_no ON public.batch_material_issues (lot_no);

-- Remember who may run the function today (it differs before and after migration 07)
SELECT set_config(
    'jp.issue_fn_public',
    COALESCE((
        SELECT bool_or(has_function_privilege('anon', p.oid, 'EXECUTE'))::text
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.proname = 'issue_material_to_batch'
    ), 'false'),
    false
);

-- Two functions with the same name and optional inputs would make the call ambiguous, so the old one goes
DROP FUNCTION IF EXISTS public.issue_material_to_batch(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.issue_material_to_batch(
    p_batch_id TEXT,
    p_raw_material_id TEXT,
    p_quantity NUMERIC,
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager',
    p_lot_no TEXT DEFAULT NULL,
    p_batch_run_no INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_batch RECORD;
    v_rm RECORD;
    v_brm RECORD;
    v_new_stock NUMERIC;
    v_new_reserved NUMERIC;
    v_new_issued NUMERIC;
    v_new_balance_to_issue NUMERIC;
    v_lot_received NUMERIC;
    v_lot_issued NUMERIC;
    v_trace TEXT;
BEGIN
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Issue quantity must be greater than zero. Received: %', p_quantity;
    END IF;

    SELECT id, batch_no, status, grade_code, grade_name
    INTO v_batch
    FROM batches
    WHERE id = p_batch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Batch not found: %', p_batch_id;
    END IF;

    -- BRD 7.11: material cannot be issued from a Batch in Draft or Cancelled status
    IF v_batch.status IN ('Draft', 'Cancelled', 'Completed') THEN
        RAISE EXCEPTION 'Cannot issue materials to a batch with status %', v_batch.status;
    END IF;

    SELECT id, code, name, unit_id, available_stock, reserved_qty
    INTO v_rm
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    IF v_rm.available_stock < p_quantity THEN
        RAISE EXCEPTION 'Insufficient stock for % (%). Available: %, Requested: %',
            v_rm.code, v_rm.name, v_rm.available_stock, p_quantity;
    END IF;

    -- A lot cannot give more than its Approved receipt brought in (the material row above is locked,
    -- so two users cannot take the same lot quantity at the same moment)
    IF p_lot_no IS NOT NULL THEN
        SELECT SUM(i.approved_qty) INTO v_lot_received
        FROM raw_material_receipt_items i
        JOIN raw_material_receipts r ON r.id = i.receipt_id
        WHERE i.lot_no = p_lot_no AND i.raw_material_id = p_raw_material_id AND r.status = 'Approved';

        IF v_lot_received IS NULL THEN
            RAISE EXCEPTION 'Lot % is not an approved lot of %', p_lot_no, v_rm.code;
        END IF;

        SELECT COALESCE(SUM(issue_qty), 0) INTO v_lot_issued
        FROM batch_material_issues
        WHERE lot_no = p_lot_no AND raw_material_id = p_raw_material_id;

        IF v_lot_issued + p_quantity > v_lot_received THEN
            RAISE EXCEPTION 'Lot % has only % left. Requested: %',
                p_lot_no, v_lot_received - v_lot_issued, p_quantity;
        END IF;
    END IF;

    SELECT id, final_required_qty, issued_qty, balance_to_issue, unit
    INTO v_brm
    FROM batch_raw_materials
    WHERE batch_id = p_batch_id AND raw_material_id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material % is not part of batch % formula', v_rm.code, v_batch.batch_no;
    END IF;

    -- BRD 7.7: cannot issue more than the Balance to Issue
    IF p_quantity > v_brm.balance_to_issue THEN
        RAISE EXCEPTION 'Issue quantity % exceeds the balance to issue % for %',
            p_quantity, v_brm.balance_to_issue, v_rm.code;
    END IF;

    v_new_stock := v_rm.available_stock - p_quantity;
    -- BRD 7.7: Reserved Qty decreases by the same quantity (up to the reserved amount)
    v_new_reserved := GREATEST(0, v_rm.reserved_qty - p_quantity);

    UPDATE raw_materials
    SET available_stock = v_new_stock,
        reserved_qty = v_new_reserved,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    v_new_issued := v_brm.issued_qty + p_quantity;
    v_new_balance_to_issue := GREATEST(0, v_brm.final_required_qty - v_new_issued);

    UPDATE batch_raw_materials
    SET issued_qty = v_new_issued,
        balance_to_issue = v_new_balance_to_issue
    WHERE id = v_brm.id;

    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta, balance_after, unit_id,
        reference_type, reference_id, reason, created_by, created_at
    ) VALUES (
        'led-' || gen_random_uuid(), p_raw_material_id, 'Issue to Batch', -p_quantity, v_new_stock, v_rm.unit_id,
        'Issue to Batch', v_batch.batch_no,
        COALESCE(p_remarks, 'Issued to Batch ' || v_batch.batch_no),
        p_user_name, timezone('utc'::text, now())
    );

    INSERT INTO batch_material_issues (
        id, batch_id, issue_date, raw_material_id, raw_material_name, raw_material_code,
        issue_qty, unit, remarks, issued_by, issued_at, lot_no, batch_run_no
    ) VALUES (
        'iss-' || gen_random_uuid(), p_batch_id, to_char(now(), 'YYYY-MM-DD'), p_raw_material_id,
        v_rm.name, v_rm.code, p_quantity, v_brm.unit, p_remarks, p_user_name, timezone('utc'::text, now()),
        p_lot_no, p_batch_run_no
    );

    IF v_batch.status = 'Planned' THEN
        UPDATE batches
        SET status = 'In Progress',
            last_updated = timezone('utc'::text, now())
        WHERE id = p_batch_id;
    END IF;

    v_trace := COALESCE(' from lot ' || p_lot_no, '') || COALESCE(' (production batch ' || p_batch_run_no || ')', '');

    INSERT INTO batch_history (id, batch_id, timestamp, action, user_name, details)
    VALUES (
        'bhist-' || gen_random_uuid(), p_batch_id, timezone('utc'::text, now()),
        'Material Issued', p_user_name,
        'Issued ' || p_quantity || ' ' || v_brm.unit || ' of ' || v_rm.code || ' (' || v_rm.name || ')' || v_trace
    );

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'Batch', p_batch_id, v_batch.batch_no, 'ISSUE_MATERIAL',
        'Issued ' || p_quantity || ' ' || v_brm.unit || ' of ' || v_rm.code || v_trace || '. Remaining balance to issue: ' || v_new_balance_to_issue,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Material issued successfully',
        'issued_qty', v_new_issued,
        'balance_to_issue', v_new_balance_to_issue,
        'remaining_stock', v_new_stock
    );
END;
$$;

-- Give the new function the same access the old one had
DO $$
DECLARE
    f TEXT := 'public.issue_material_to_batch(TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, INTEGER)';
BEGIN
    IF current_setting('jp.issue_fn_public', true) = 'true' THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', f);
    ELSE
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
    END IF;
END $$;

-- Make the new columns and function visible to the API immediately.
NOTIFY pgrst, 'reload schema';
