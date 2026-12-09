-- ====================================================================
-- JAY POLYMERS ERP - DATABASE SCHEMA MIGRATION 02: TRANSACTIONAL RPCs
-- ====================================================================

-- 1. Atomic Raw Material Stock Adjustment
CREATE OR REPLACE FUNCTION record_stock_adjustment(
    p_raw_material_id TEXT,
    p_adjustment_delta NUMERIC,
    p_reason TEXT,
    p_reference_id TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Admin',
    p_user_role TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rm RECORD;
    v_new_stock NUMERIC;
    v_ledger_id TEXT;
    v_audit_id TEXT;
BEGIN
    -- 1. Lock raw material row for atomic update
    SELECT id, code, name, unit_id, available_stock
    INTO v_rm
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    -- 2. Validate stock non-negativity
    v_new_stock := v_rm.available_stock + p_adjustment_delta;
    IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'Cannot adjust stock below 0. Current: %, adjustment: %', v_rm.available_stock, p_adjustment_delta;
    END IF;

    -- 3. Update raw material available stock
    UPDATE raw_materials
    SET available_stock = v_new_stock,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    -- 4. Record stock ledger entry
    v_ledger_id := 'led-' || gen_random_uuid();
    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta,
        balance_after, unit_id, reference_type, reference_id,
        reason, created_by, created_at
    ) VALUES (
        v_ledger_id, p_raw_material_id, 'Stock Adjustment', p_adjustment_delta,
        v_new_stock, v_rm.unit_id, 'Physical Adjustment', COALESCE(p_reference_id, 'ADJ-' || to_char(now(), 'YYYYMMDD-HH24MI')),
        p_reason, p_user_name, timezone('utc'::text, now())
    );

    -- 5. Record audit log
    v_audit_id := 'aud-' || gen_random_uuid();
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        v_audit_id, 'RawMaterial', p_raw_material_id, v_rm.code || ' (' || v_rm.name || ')',
        'STOCK_ADJUSTMENT',
        'Stock adjusted by ' || CASE WHEN p_adjustment_delta >= 0 THEN '+' ELSE '' END || p_adjustment_delta || '. New Balance: ' || v_new_stock || '. Reason: ' || p_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Stock adjustment recorded successfully',
        'raw_material_id', p_raw_material_id,
        'new_balance', v_new_stock,
        'ledger_id', v_ledger_id
    );
END;
$$;


-- 2. Atomic Material Receipt
CREATE OR REPLACE FUNCTION record_material_receipt(
    p_raw_material_id TEXT,
    p_quantity NUMERIC,
    p_supplier TEXT DEFAULT NULL,
    p_reference_id TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Store Team',
    p_user_role TEXT DEFAULT 'Purchase / Store User'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rm RECORD;
    v_new_stock NUMERIC;
    v_ledger_id TEXT;
    v_ref_id TEXT;
BEGIN
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Receipt quantity must be greater than zero. Received: %', p_quantity;
    END IF;

    -- Lock raw material
    SELECT id, code, name, unit_id, available_stock, default_supplier
    INTO v_rm
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    v_new_stock := v_rm.available_stock + p_quantity;
    v_ref_id := COALESCE(p_reference_id, 'GRN-' || to_char(now(), 'YYYYMMDD-HH24MI'));

    -- Update raw material stock and supplier if specified
    UPDATE raw_materials
    SET available_stock = v_new_stock,
        default_supplier = COALESCE(p_supplier, default_supplier),
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    -- Record stock ledger
    v_ledger_id := 'led-' || gen_random_uuid();
    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta,
        balance_after, unit_id, reference_type, reference_id,
        reason, created_by, created_at
    ) VALUES (
        v_ledger_id, p_raw_material_id, 'Material Receipt', p_quantity,
        v_new_stock, v_rm.unit_id, 'Goods Receipt Note', v_ref_id,
        COALESCE(p_reason, 'Material received from supplier ' || COALESCE(p_supplier, v_rm.default_supplier, 'Unknown')),
        p_user_name, timezone('utc'::text, now())
    );

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'Stock', p_raw_material_id, v_rm.code || ' (' || v_rm.name || ')',
        'STOCK_ADJUSTMENT',
        'Material Receipt recorded: +' || p_quantity || ' under ' || v_ref_id || '. New available: ' || v_new_stock,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Material receipt recorded successfully',
        'new_balance', v_new_stock,
        'ledger_id', v_ledger_id
    );
END;
$$;


-- 3. Atomic Issue Material To Batch
CREATE OR REPLACE FUNCTION issue_material_to_batch(
    p_batch_id TEXT,
    p_raw_material_id TEXT,
    p_quantity NUMERIC,
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager'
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
    v_new_issued NUMERIC;
    v_new_balance_to_issue NUMERIC;
    v_issue_id TEXT;
BEGIN
    IF p_quantity <= 0 THEN
        RAISE EXCEPTION 'Issue quantity must be greater than zero. Received: %', p_quantity;
    END IF;

    -- Lock batch
    SELECT id, batch_no, status, grade_code, grade_name
    INTO v_batch
    FROM batches
    WHERE id = p_batch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Batch not found: %', p_batch_id;
    END IF;

    IF v_batch.status IN ('Completed', 'Cancelled') THEN
        RAISE EXCEPTION 'Cannot issue materials to a batch with status %', v_batch.status;
    END IF;

    -- Lock raw material
    SELECT id, code, name, unit_id, available_stock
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

    -- Lock batch raw material item
    SELECT id, final_required_qty, issued_qty, unit
    INTO v_brm
    FROM batch_raw_materials
    WHERE batch_id = p_batch_id AND raw_material_id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material % is not part of batch % formula', v_rm.code, v_batch.batch_no;
    END IF;

    -- Deduct stock
    v_new_stock := v_rm.available_stock - p_quantity;
    UPDATE raw_materials
    SET available_stock = v_new_stock,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    -- Update batch raw material
    v_new_issued := v_brm.issued_qty + p_quantity;
    v_new_balance_to_issue := GREATEST(0, v_brm.final_required_qty - v_new_issued);

    UPDATE batch_raw_materials
    SET issued_qty = v_new_issued,
        balance_to_issue = v_new_balance_to_issue
    WHERE id = v_brm.id;

    -- Insert stock ledger entry
    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta,
        balance_after, unit_id, reference_type, reference_id,
        reason, created_by, created_at
    ) VALUES (
        'led-' || gen_random_uuid(), p_raw_material_id, 'Issue to Batch', -p_quantity,
        v_new_stock, v_rm.unit_id, 'Production Batch', v_batch.batch_no,
        COALESCE(p_remarks, 'Issued to ' || v_batch.batch_no || ' (' || v_batch.grade_name || ')'),
        p_user_name, timezone('utc'::text, now())
    );

    -- Insert batch material issue entry
    v_issue_id := 'iss-' || gen_random_uuid();
    INSERT INTO batch_material_issues (
        id, batch_id, issue_date, raw_material_id,
        raw_material_name, raw_material_code, issue_qty,
        unit, remarks, issued_by, issued_at
    ) VALUES (
        v_issue_id, p_batch_id, to_char(now(), 'YYYY-MM-DD'), p_raw_material_id,
        v_rm.name, v_rm.code, p_quantity,
        v_brm.unit, p_remarks, p_user_name, timezone('utc'::text, now())
    );

    -- Update batch status to 'In Progress' if Draft or Planned
    IF v_batch.status IN ('Draft', 'Planned') THEN
        UPDATE batches
        SET status = 'In Progress',
            last_updated = timezone('utc'::text, now())
        WHERE id = p_batch_id;
    END IF;

    -- Record batch history
    INSERT INTO batch_history (
        id, batch_id, timestamp, action, user_name, details
    ) VALUES (
        'bhist-' || gen_random_uuid(), p_batch_id, timezone('utc'::text, now()),
        'Material Issued', p_user_name,
        'Issued ' || p_quantity || ' ' || v_brm.unit || ' of ' || v_rm.code || ' (' || v_rm.name || ')'
    );

    -- Record audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'Batch', p_batch_id, v_batch.batch_no,
        'ISSUE_MATERIAL',
        'Issued ' || p_quantity || ' ' || v_brm.unit || ' of ' || v_rm.code || '. Remaining balance to issue: ' || v_new_balance_to_issue,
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


-- 4. Atomic Record Production For Batch
CREATE OR REPLACE FUNCTION record_production_for_batch(
    p_batch_id TEXT,
    p_production_date TEXT,
    p_produced_qty NUMERIC,
    p_waste_qty NUMERIC DEFAULT 0,
    p_waste_reason TEXT DEFAULT NULL,
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager'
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
    v_entry_id TEXT;
    v_waste_no TEXT;
    v_last_stock_row RECORD;
BEGIN
    IF p_produced_qty < 0 OR p_waste_qty < 0 THEN
        RAISE EXCEPTION 'Quantities cannot be negative';
    END IF;

    -- Lock batch
    SELECT *
    INTO v_batch
    FROM batches
    WHERE id = p_batch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Batch not found: %', p_batch_id;
    END IF;

    IF v_batch.status IN ('Draft', 'Cancelled') THEN
        RAISE EXCEPTION 'Cannot record production for a batch with status %', v_batch.status;
    END IF;

    -- Update batch produced and waste totals
    v_new_produced := v_batch.produced_qty + p_produced_qty;
    v_new_total_waste := v_batch.total_waste_qty + p_waste_qty;
    IF v_batch.required_quantity > 0 THEN
        v_actual_waste_pct := ROUND((v_new_total_waste / v_batch.required_quantity) * 100, 3);
    END IF;

    UPDATE batches
    SET produced_qty = v_new_produced,
        total_waste_qty = v_new_total_waste,
        actual_waste_percent = v_actual_waste_pct,
        status = CASE WHEN status = 'Planned' THEN 'In Progress' ELSE status END,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_batch_id;

    -- Record production entry
    v_entry_id := 'prd-' || gen_random_uuid();
    INSERT INTO batch_production_entries (
        id, batch_id, production_date, produced_qty,
        waste_qty, waste_reason, remarks, recorded_by, recorded_at
    ) VALUES (
        v_entry_id, p_batch_id, COALESCE(p_production_date, to_char(now(), 'YYYY-MM-DD')),
        p_produced_qty, p_waste_qty, p_waste_reason, p_remarks,
        p_user_name, timezone('utc'::text, now())
    );

    -- Grade Stock Ledger: compute running balance for (grade_id, customer_name)
    SELECT balance_after INTO v_last_stock_row
    FROM grade_stock_ledger
    WHERE grade_id = v_batch.grade_id AND customer_name = v_batch.customer_name
    ORDER BY timestamp DESC, id DESC
    LIMIT 1;

    IF v_last_stock_row.balance_after IS NOT NULL THEN
        v_current_grade_stock := v_last_stock_row.balance_after;
    END IF;

    v_new_grade_stock := v_current_grade_stock + p_produced_qty;

    INSERT INTO grade_stock_ledger (
        id, date, grade_id, grade_code, grade_name, customer_name,
        type, reference_no, qty_in, qty_out, balance_after,
        unit, user_name, timestamp
    ) VALUES (
        'gsl-' || gen_random_uuid(), COALESCE(p_production_date, to_char(now(), 'YYYY-MM-DD')),
        v_batch.grade_id, v_batch.grade_code, v_batch.grade_name, v_batch.customer_name,
        'Production Entry', v_batch.batch_no, p_produced_qty, 0, v_new_grade_stock,
        v_batch.unit, p_user_name, timezone('utc'::text, now())
    );

    -- If waste was recorded, also log in waste_records
    IF p_waste_qty > 0 THEN
        v_waste_no := 'WST-' || to_char(now(), 'YYMMDD') || '-' || substr(gen_random_uuid()::text, 1, 4);
        INSERT INTO waste_records (
            id, waste_no, waste_date, waste_type, grade_id, grade_code,
            grade_name, customer_name, batch_no, waste_quantity,
            unit, waste_reason, remarks, created_by, created_at
        ) VALUES (
            'wst-rec-' || gen_random_uuid(), v_waste_no, COALESCE(p_production_date, to_char(now(), 'YYYY-MM-DD')),
            'Production Waste', v_batch.grade_id, v_batch.grade_code,
            v_batch.grade_name, v_batch.customer_name, v_batch.batch_no,
            p_waste_qty, v_batch.unit, COALESCE(p_waste_reason, 'Process Loss'),
            p_remarks, p_user_name, timezone('utc'::text, now())
        );
    END IF;

    -- If linked to sales order, update sales order status if Open
    IF v_batch.sales_order_id IS NOT NULL THEN
        UPDATE sales_orders
        SET status = 'In Production',
            last_updated = timezone('utc'::text, now())
        WHERE id = v_batch.sales_order_id AND status = 'Open';
    END IF;

    -- Batch history
    INSERT INTO batch_history (
        id, batch_id, timestamp, action, user_name, details
    ) VALUES (
        'bhist-' || gen_random_uuid(), p_batch_id, timezone('utc'::text, now()),
        'Production Recorded', p_user_name,
        'Produced ' || p_produced_qty || ' ' || v_batch.unit || ', Waste: ' || p_waste_qty || ' ' || v_batch.unit
    );

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'Batch', p_batch_id, v_batch.batch_no,
        'RECORD_PRODUCTION',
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


-- 5. Atomic Execute Dispatch
CREATE OR REPLACE FUNCTION execute_dispatch(
    p_dispatch_id TEXT,
    p_user_name TEXT DEFAULT 'Dispatch Team',
    p_user_role TEXT DEFAULT 'Dispatch Team'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_dispatch RECORD;
    v_item RECORD;
    v_so RECORD;
    v_last_stock_cust RECORD;
    v_last_stock_gen RECORD;
    v_cust_stock NUMERIC := 0;
    v_gen_stock NUMERIC := 0;
    v_all_completed BOOLEAN := true;
BEGIN
    -- Lock dispatch
    SELECT *
    INTO v_dispatch
    FROM dispatches
    WHERE id = p_dispatch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Dispatch record not found: %', p_dispatch_id;
    END IF;

    IF v_dispatch.status != 'Draft' THEN
        RAISE EXCEPTION 'Only Draft dispatches can be executed. Current status: %', v_dispatch.status;
    END IF;

    -- Lock linked sales order
    SELECT *
    INTO v_so
    FROM sales_orders
    WHERE id = v_dispatch.sales_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Linked sales order not found: %', v_dispatch.sales_order_id;
    END IF;

    -- Process each dispatch item
    FOR v_item IN (SELECT * FROM dispatch_grade_items WHERE dispatch_id = p_dispatch_id) LOOP
        -- Check customer stock
        SELECT balance_after INTO v_last_stock_cust
        FROM grade_stock_ledger
        WHERE grade_id = v_item.grade_id AND customer_name = v_dispatch.customer_name
        ORDER BY timestamp DESC, id DESC
        LIMIT 1;

        v_cust_stock := COALESCE(v_last_stock_cust.balance_after, 0);

        -- Check general stock
        SELECT balance_after INTO v_last_stock_gen
        FROM grade_stock_ledger
        WHERE grade_id = v_item.grade_id AND customer_name = 'General Stock'
        ORDER BY timestamp DESC, id DESC
        LIMIT 1;

        v_gen_stock := COALESCE(v_last_stock_gen.balance_after, 0);

        IF (v_cust_stock + v_gen_stock) < v_item.dispatch_qty THEN
            RAISE EXCEPTION 'Insufficient grade stock for % (%). Available: %, Requested: %',
                v_item.grade_code, v_item.grade_name, (v_cust_stock + v_gen_stock), v_item.dispatch_qty;
        END IF;

        -- Deduct from customer stock first
        DECLARE
            v_take_cust NUMERIC := LEAST(v_cust_stock, v_item.dispatch_qty);
            v_take_gen NUMERIC := v_item.dispatch_qty - v_take_cust;
            v_new_cust_bal NUMERIC := v_cust_stock - v_take_cust;
            v_new_gen_bal NUMERIC := v_gen_stock - v_take_gen;
        BEGIN
            IF v_take_cust > 0 THEN
                INSERT INTO grade_stock_ledger (
                    id, date, grade_id, grade_code, grade_name, customer_name,
                    type, reference_no, qty_in, qty_out, balance_after,
                    unit, user_name, timestamp
                ) VALUES (
                    'gsl-' || gen_random_uuid(), v_dispatch.dispatch_date,
                    v_item.grade_id, v_item.grade_code, v_item.grade_name, v_dispatch.customer_name,
                    'Dispatch', v_dispatch.dispatch_no, 0, v_take_cust, v_new_cust_bal,
                    v_item.unit, p_user_name, timezone('utc'::text, now())
                );
            END IF;

            IF v_take_gen > 0 THEN
                INSERT INTO grade_stock_ledger (
                    id, date, grade_id, grade_code, grade_name, customer_name,
                    type, reference_no, qty_in, qty_out, balance_after,
                    unit, user_name, timestamp
                ) VALUES (
                    'gsl-' || gen_random_uuid(), v_dispatch.dispatch_date,
                    v_item.grade_id, v_item.grade_code, v_item.grade_name, 'General Stock',
                    'Dispatch', v_dispatch.dispatch_no, 0, v_take_gen, v_new_gen_bal,
                    v_item.unit, p_user_name, timezone('utc'::text, now())
                );
            END IF;

            -- Update dispatch grade item recorded split
            UPDATE dispatch_grade_items
            SET taken_from_customer_stock = v_take_cust,
                taken_from_general_stock = v_take_gen
            WHERE id = v_item.id;

            -- Update sales order grade item dispatched and pending quantities
            UPDATE sales_order_grade_items
            SET dispatched_qty = dispatched_qty + v_item.dispatch_qty,
                pending_qty = GREATEST(0, ordered_qty - (dispatched_qty + v_item.dispatch_qty))
            WHERE sales_order_id = v_dispatch.sales_order_id AND grade_id = v_item.grade_id;
        END;
    END LOOP;

    -- Check if sales order is now fully fulfilled
    IF EXISTS (
        SELECT 1 FROM sales_order_grade_items
        WHERE sales_order_id = v_dispatch.sales_order_id AND pending_qty > 0
    ) THEN
        v_all_completed := false;
    END IF;

    -- Update sales order status
    UPDATE sales_orders
    SET status = CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END,
        last_updated = timezone('utc'::text, now())
    WHERE id = v_dispatch.sales_order_id;

    -- Sales order history log
    INSERT INTO sales_order_history (
        id, sales_order_id, action, changed_by, changed_by_role, timestamp, details
    ) VALUES (
        'so-hist-' || gen_random_uuid(), v_dispatch.sales_order_id,
        'Dispatch Recorded', p_user_name, p_user_role, timezone('utc'::text, now()),
        'Consignment dispatched under ' || v_dispatch.dispatch_no || '. Order status: ' || CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END
    );

    -- Update dispatch status to Dispatched
    UPDATE dispatches
    SET status = 'Dispatched',
        last_updated = timezone('utc'::text, now())
    WHERE id = p_dispatch_id;

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'Dispatch', p_dispatch_id, v_dispatch.dispatch_no,
        'DISPATCH',
        'Dispatch ' || v_dispatch.dispatch_no || ' executed successfully for ' || v_dispatch.customer_name || ' (' || v_dispatch.sales_order_no || ')',
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Dispatch executed successfully',
        'sales_order_status', CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END
    );
END;
$$;


-- 6. Atomic Record Grade Waste
CREATE OR REPLACE FUNCTION record_grade_waste(
    p_waste_date TEXT,
    p_waste_type TEXT,
    p_grade_id TEXT,
    p_customer_name TEXT,
    p_batch_no TEXT DEFAULT NULL,
    p_waste_quantity NUMERIC DEFAULT 0,
    p_waste_reason TEXT DEFAULT 'Other',
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_grade RECORD;
    v_last_stock RECORD;
    v_current_stock NUMERIC := 0;
    v_new_stock NUMERIC;
    v_waste_id TEXT;
    v_waste_no TEXT;
BEGIN
    IF p_waste_quantity <= 0 THEN
        RAISE EXCEPTION 'Waste quantity must be greater than zero. Received: %', p_waste_quantity;
    END IF;

    -- Lock grade
    SELECT id, code, name, unit_id
    INTO v_grade
    FROM grades
    WHERE id = p_grade_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Grade not found: %', p_grade_id;
    END IF;

    -- Check available stock for Stock Waste
    IF p_waste_type = 'Stock Waste' THEN
        SELECT balance_after INTO v_last_stock
        FROM grade_stock_ledger
        WHERE grade_id = p_grade_id AND customer_name = p_customer_name
        ORDER BY timestamp DESC, id DESC
        LIMIT 1;

        v_current_stock := COALESCE(v_last_stock.balance_after, 0);

        IF v_current_stock < p_waste_quantity THEN
            RAISE EXCEPTION 'Cannot record waste exceeding available stock. Available: %, Waste: %',
                v_current_stock, p_waste_quantity;
        END IF;

        v_new_stock := v_current_stock - p_waste_quantity;
    END IF;

    v_waste_id := 'wst-rec-' || gen_random_uuid();
    v_waste_no := 'WST-' || to_char(now(), 'YYMMDD') || '-' || substr(gen_random_uuid()::text, 1, 4);

    -- Insert waste record
    INSERT INTO waste_records (
        id, waste_no, waste_date, waste_type, grade_id, grade_code,
        grade_name, customer_name, batch_no, waste_quantity,
        unit, waste_reason, remarks, created_by, created_at
    ) VALUES (
        v_waste_id, v_waste_no, COALESCE(p_waste_date, to_char(now(), 'YYYY-MM-DD')),
        p_waste_type, p_grade_id, v_grade.code,
        v_grade.name, p_customer_name, p_batch_no, p_waste_quantity,
        'KG', p_waste_reason, p_remarks, p_user_name, timezone('utc'::text, now())
    );

    -- If Stock Waste, deduct from grade_stock_ledger
    IF p_waste_type = 'Stock Waste' THEN
        INSERT INTO grade_stock_ledger (
            id, date, grade_id, grade_code, grade_name, customer_name,
            type, reference_no, qty_in, qty_out, balance_after,
            unit, user_name, timestamp
        ) VALUES (
            'gsl-' || gen_random_uuid(), COALESCE(p_waste_date, to_char(now(), 'YYYY-MM-DD')),
            p_grade_id, v_grade.code, v_grade.name, p_customer_name,
            'Stock Waste', v_waste_no, 0, p_waste_quantity, v_new_stock,
            'KG', p_user_name, timezone('utc'::text, now())
        );
    END IF;

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'WasteRecord', v_waste_id, v_waste_no,
        'RECORD_WASTE',
        'Recorded ' || p_waste_type || ': ' || p_waste_quantity || ' KG of ' || v_grade.name || ' for ' || p_customer_name || '. Reason: ' || p_waste_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Waste record created successfully',
        'waste_id', v_waste_id,
        'waste_no', v_waste_no
    );
END;
$$;


-- 7. Atomic Cancel Grade Waste
CREATE OR REPLACE FUNCTION cancel_grade_waste(
    p_waste_id TEXT,
    p_cancel_reason TEXT,
    p_user_name TEXT DEFAULT 'Admin',
    p_user_role TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_waste RECORD;
    v_last_stock RECORD;
    v_current_stock NUMERIC := 0;
    v_new_stock NUMERIC;
BEGIN
    SELECT *
    INTO v_waste
    FROM waste_records
    WHERE id = p_waste_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Waste record not found: %', p_waste_id;
    END IF;

    IF v_waste.is_cancelled THEN
        RAISE EXCEPTION 'Waste record % is already cancelled', v_waste.waste_no;
    END IF;

    -- Mark waste record as cancelled
    UPDATE waste_records
    SET is_cancelled = true,
        cancelled_by = p_user_name,
        cancelled_reason = p_cancel_reason,
        cancelled_at = timezone('utc'::text, now())
    WHERE id = p_waste_id;

    -- If it was Stock Waste, restore the stock in ledger
    IF v_waste.waste_type = 'Stock Waste' THEN
        SELECT balance_after INTO v_last_stock
        FROM grade_stock_ledger
        WHERE grade_id = v_waste.grade_id AND customer_name = v_waste.customer_name
        ORDER BY timestamp DESC, id DESC
        LIMIT 1;

        v_current_stock := COALESCE(v_last_stock.balance_after, 0);
        v_new_stock := v_current_stock + v_waste.waste_quantity;

        INSERT INTO grade_stock_ledger (
            id, date, grade_id, grade_code, grade_name, customer_name,
            type, reference_no, qty_in, qty_out, balance_after,
            unit, user_name, timestamp
        ) VALUES (
            'gsl-' || gen_random_uuid(), to_char(now(), 'YYYY-MM-DD'),
            v_waste.grade_id, v_waste.grade_code, v_waste.grade_name, v_waste.customer_name,
            'Stock Adjustment', 'Cancel ' || v_waste.waste_no, v_waste.waste_quantity, 0, v_new_stock,
            v_waste.unit, p_user_name, timezone('utc'::text, now())
        );
    END IF;

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'WasteRecord', p_waste_id, v_waste.waste_no,
        'CANCEL',
        'Waste record ' || v_waste.waste_no || ' cancelled by ' || p_user_name || '. Reason: ' || p_cancel_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Waste record cancelled successfully'
    );
END;
$$;


-- 8. Atomic Grade Stock Adjustment
CREATE OR REPLACE FUNCTION record_grade_stock_adjustment(
    p_grade_id TEXT,
    p_customer_name TEXT,
    p_adjustment_delta NUMERIC,
    p_reason TEXT,
    p_reference_no TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Admin',
    p_user_role TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_grade RECORD;
    v_last_stock RECORD;
    v_current_stock NUMERIC := 0;
    v_new_stock NUMERIC;
    v_qty_in NUMERIC := 0;
    v_qty_out NUMERIC := 0;
BEGIN
    SELECT id, code, name, unit_id
    INTO v_grade
    FROM grades
    WHERE id = p_grade_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Grade not found: %', p_grade_id;
    END IF;

    SELECT balance_after INTO v_last_stock
    FROM grade_stock_ledger
    WHERE grade_id = p_grade_id AND customer_name = p_customer_name
    ORDER BY timestamp DESC, id DESC
    LIMIT 1;

    v_current_stock := COALESCE(v_last_stock.balance_after, 0);
    v_new_stock := v_current_stock + p_adjustment_delta;

    IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'Cannot adjust grade stock below 0. Current: %, adjustment: %',
            v_current_stock, p_adjustment_delta;
    END IF;

    IF p_adjustment_delta >= 0 THEN
        v_qty_in := p_adjustment_delta;
    ELSE
        v_qty_out := ABS(p_adjustment_delta);
    END IF;

    INSERT INTO grade_stock_ledger (
        id, date, grade_id, grade_code, grade_name, customer_name,
        type, reference_no, qty_in, qty_out, balance_after,
        unit, user_name, timestamp
    ) VALUES (
        'gsl-' || gen_random_uuid(), to_char(now(), 'YYYY-MM-DD'),
        p_grade_id, v_grade.code, v_grade.name, p_customer_name,
        'Stock Adjustment', COALESCE(p_reference_no, 'ADJ-' || to_char(now(), 'YYYYMMDD-HH24MI')),
        v_qty_in, v_qty_out, v_new_stock,
        'KG', p_user_name, timezone('utc'::text, now())
    );

    -- Audit log
    INSERT INTO audit_logs (
        id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at
    ) VALUES (
        'aud-' || gen_random_uuid(), 'GradeStock', p_grade_id, v_grade.name || ' (' || p_customer_name || ')',
        'STOCK_ADJUSTMENT',
        'Grade Stock adjustment: ' || CASE WHEN p_adjustment_delta >= 0 THEN '+' ELSE '' END || p_adjustment_delta || ' KG. New balance: ' || v_new_stock || ' KG. Reason: ' || p_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Grade stock adjusted successfully',
        'new_balance', v_new_stock
    );
END;
$$;
