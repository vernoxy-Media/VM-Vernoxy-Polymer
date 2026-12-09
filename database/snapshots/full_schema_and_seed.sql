-- ====================================================================
-- JAY POLYMERS ERP - DATABASE SCHEMA MIGRATION 01: TABLES & CONSTRAINTS
-- ====================================================================

-- 1. Enable required PostgreSQL extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Units of Measurement Master
CREATE TABLE IF NOT EXISTS units_of_measurement (
    id TEXT PRIMARY KEY DEFAULT ('unit-' || gen_random_uuid()),
    name TEXT NOT NULL UNIQUE,
    short_code TEXT NOT NULL UNIQUE,
    family TEXT NOT NULL CHECK (family IN ('Weight', 'Volume', 'Count')),
    factor_to_base NUMERIC(14, 6) NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Raw Material Categories Master
CREATE TABLE IF NOT EXISTS raw_material_categories (
    id TEXT PRIMARY KEY DEFAULT ('cat-rm-' || gen_random_uuid()),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. Grade Categories Master
CREATE TABLE IF NOT EXISTS grade_categories (
    id TEXT PRIMARY KEY DEFAULT ('cat-gr-' || gen_random_uuid()),
    name TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Raw Materials Entity
CREATE TABLE IF NOT EXISTS raw_materials (
    id TEXT PRIMARY KEY DEFAULT ('rm-' || gen_random_uuid()),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    category_id TEXT NOT NULL REFERENCES raw_material_categories(id) ON DELETE RESTRICT,
    unit_id TEXT NOT NULL REFERENCES units_of_measurement(id) ON DELETE RESTRICT,
    reorder_level NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
    available_stock NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (available_stock >= 0),
    reserved_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
    description TEXT,
    default_supplier TEXT,
    storage_location TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 6. Stock Ledger (Raw Material inventory movements)
CREATE TABLE IF NOT EXISTS stock_ledger (
    id TEXT PRIMARY KEY DEFAULT ('led-' || gen_random_uuid()),
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('Opening Stock', 'Material Receipt', 'Issue to Batch', 'Stock Adjustment')),
    quantity_delta NUMERIC(12, 3) NOT NULL,
    balance_after NUMERIC(12, 3) NOT NULL CHECK (balance_after >= 0),
    unit_id TEXT NOT NULL REFERENCES units_of_measurement(id) ON DELETE RESTRICT,
    reference_type TEXT,
    reference_id TEXT,
    reason TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 7. Finished Grades Master
CREATE TABLE IF NOT EXISTS grades (
    id TEXT PRIMARY KEY DEFAULT ('gr-' || gen_random_uuid()),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    category_id TEXT NOT NULL REFERENCES grade_categories(id) ON DELETE RESTRICT,
    unit_id TEXT NOT NULL REFERENCES units_of_measurement(id) ON DELETE RESTRICT,
    specifications TEXT,
    description TEXT,
    image_url TEXT,
    reorder_level NUMERIC(12, 3) DEFAULT 0 CHECK (reorder_level >= 0),
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    active_recipe_version TEXT,
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. Grade Recipes
CREATE TABLE IF NOT EXISTS grade_recipes (
    id TEXT PRIMARY KEY DEFAULT ('rec-' || gen_random_uuid()),
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    base_batch_quantity NUMERIC(12, 3) NOT NULL CHECK (base_batch_quantity > 0),
    base_batch_unit_id TEXT NOT NULL REFERENCES units_of_measurement(id) ON DELETE RESTRICT,
    wastage_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (wastage_percent >= 0),
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Active', 'Inactive')),
    remarks TEXT,
    variance_reason TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_grade_recipe_version UNIQUE (grade_id, version)
);

-- 9. Grade Recipe Items
CREATE TABLE IF NOT EXISTS grade_recipe_items (
    id TEXT PRIMARY KEY DEFAULT ('item-' || gen_random_uuid()),
    recipe_id TEXT NOT NULL REFERENCES grade_recipes(id) ON DELETE CASCADE,
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
    unit_id TEXT NOT NULL REFERENCES units_of_measurement(id) ON DELETE RESTRICT,
    percentage_of_batch NUMERIC(7, 3) NOT NULL DEFAULT 0,
    remarks TEXT,
    CONSTRAINT unique_recipe_raw_material UNIQUE (recipe_id, raw_material_id)
);

-- 10. Customers
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY DEFAULT ('cus-' || gen_random_uuid()),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    contact_person TEXT NOT NULL,
    mobile TEXT NOT NULL,
    email TEXT,
    billing_address TEXT NOT NULL,
    delivery_address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    gst_number TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 11. Enquiries
CREATE TABLE IF NOT EXISTS enquiries (
    id TEXT PRIMARY KEY DEFAULT ('enq-' || gen_random_uuid()),
    enquiry_no TEXT NOT NULL UNIQUE,
    enquiry_date TEXT NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    contact_person TEXT,
    enquiry_source TEXT CHECK (enquiry_source IN ('Phone', 'Email', 'Visit', 'Reference', 'Other') OR enquiry_source IS NULL),
    expected_delivery_date TEXT,
    stage TEXT NOT NULL DEFAULT 'New' CHECK (stage IN ('New', 'In Discussion', 'Quotation Sent', 'On Hold', 'Won', 'Lost')),
    follow_up_date TEXT,
    lost_reason TEXT,
    remarks TEXT,
    linked_sales_order_no TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 12. Enquiry Grade Items
CREATE TABLE IF NOT EXISTS enquiry_grade_items (
    id TEXT PRIMARY KEY DEFAULT ('enq-item-' || gen_random_uuid()),
    enquiry_id TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    required_quantity NUMERIC(12, 3) NOT NULL CHECK (required_quantity > 0),
    unit TEXT NOT NULL,
    active_recipe_version TEXT,
    special_requirement TEXT
);

-- 13. Enquiry Stage History
CREATE TABLE IF NOT EXISTS enquiry_stage_history (
    id TEXT PRIMARY KEY DEFAULT ('enq-hist-' || gen_random_uuid()),
    enquiry_id TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    changed_by TEXT NOT NULL,
    changed_by_role TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    remark TEXT,
    lost_reason TEXT
);

-- 14. Sales Orders
CREATE TABLE IF NOT EXISTS sales_orders (
    id TEXT PRIMARY KEY DEFAULT ('so-' || gen_random_uuid()),
    sales_order_no TEXT NOT NULL UNIQUE,
    sales_order_date TEXT NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    enquiry_id TEXT,
    enquiry_no TEXT,
    customer_po_no TEXT,
    customer_po_date TEXT,
    customer_po_copy JSONB,
    delivery_date TEXT NOT NULL,
    delivery_address TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Production', 'Partially Dispatched', 'Completed', 'Cancelled')),
    cancellation_reason TEXT,
    close_remark TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 15. Sales Order Grade Items
CREATE TABLE IF NOT EXISTS sales_order_grade_items (
    id TEXT PRIMARY KEY DEFAULT ('so-item-' || gen_random_uuid()),
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    active_recipe_version TEXT,
    ordered_qty NUMERIC(12, 3) NOT NULL CHECK (ordered_qty > 0),
    batch_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    dispatched_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    pending_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    line_delivery_date TEXT,
    remarks TEXT
);

-- 16. Sales Order History
CREATE TABLE IF NOT EXISTS sales_order_history (
    id TEXT PRIMARY KEY DEFAULT ('so-hist-' || gen_random_uuid()),
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    changed_by TEXT NOT NULL,
    changed_by_role TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    details TEXT NOT NULL
);

-- 17. Batches / Work Orders
CREATE TABLE IF NOT EXISTS batches (
    id TEXT PRIMARY KEY DEFAULT ('batch-' || gen_random_uuid()),
    batch_no TEXT NOT NULL UNIQUE,
    batch_date TEXT NOT NULL,
    batch_type TEXT NOT NULL CHECK (batch_type IN ('Trial', 'Main')),
    trial_version TEXT,
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT NOT NULL DEFAULT 'General Stock',
    sales_order_id TEXT,
    sales_order_no TEXT,
    required_quantity NUMERIC(12, 3) NOT NULL CHECK (required_quantity > 0),
    unit TEXT NOT NULL,
    recipe_id TEXT,
    recipe_version TEXT,
    planned_start_date TEXT,
    expected_completion_date TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Planned', 'In Progress', 'Completed', 'Cancelled')),
    produced_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (produced_qty >= 0),
    total_waste_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (total_waste_qty >= 0),
    actual_waste_percent NUMERIC(7, 3),
    trial_result TEXT CHECK (trial_result IN ('Accepted', 'Rejected') OR trial_result IS NULL),
    test_remarks TEXT,
    tested_by TEXT,
    result_date TEXT,
    created_recipe_id TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 18. Batch Raw Materials
CREATE TABLE IF NOT EXISTS batch_raw_materials (
    id TEXT PRIMARY KEY DEFAULT ('brm-' || gen_random_uuid()),
    batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    raw_material_code TEXT NOT NULL,
    raw_material_name TEXT NOT NULL,
    recipe_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    required_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    final_required_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    percentage_of_batch NUMERIC(7, 3) NOT NULL DEFAULT 0,
    available_stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
    result TEXT NOT NULL DEFAULT 'Sufficient',
    issued_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (issued_qty >= 0),
    balance_to_issue NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (balance_to_issue >= 0),
    unit TEXT NOT NULL,
    change_remark TEXT
);

-- 19. Batch Material Issues
CREATE TABLE IF NOT EXISTS batch_material_issues (
    id TEXT PRIMARY KEY DEFAULT ('iss-' || gen_random_uuid()),
    batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    issue_date TEXT NOT NULL,
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    raw_material_name TEXT NOT NULL,
    raw_material_code TEXT NOT NULL,
    issue_qty NUMERIC(12, 3) NOT NULL CHECK (issue_qty > 0),
    unit TEXT NOT NULL,
    remarks TEXT,
    issued_by TEXT NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 20. Batch Production Entries
CREATE TABLE IF NOT EXISTS batch_production_entries (
    id TEXT PRIMARY KEY DEFAULT ('prd-' || gen_random_uuid()),
    batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    production_date TEXT NOT NULL,
    produced_qty NUMERIC(12, 3) NOT NULL CHECK (produced_qty >= 0),
    waste_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (waste_qty >= 0),
    waste_reason TEXT,
    remarks TEXT,
    recorded_by TEXT NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 21. Batch History
CREATE TABLE IF NOT EXISTS batch_history (
    id TEXT PRIMARY KEY DEFAULT ('bhist-' || gen_random_uuid()),
    batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    action TEXT NOT NULL,
    user_name TEXT NOT NULL,
    details TEXT NOT NULL,
    formula_snapshot JSONB
);

-- 22. Grade Stock Ledger (Finished Goods inventory)
CREATE TABLE IF NOT EXISTS grade_stock_ledger (
    id TEXT PRIMARY KEY DEFAULT ('gsl-' || gen_random_uuid()),
    date TEXT NOT NULL,
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    customer_name TEXT NOT NULL DEFAULT 'General Stock',
    type TEXT NOT NULL CHECK (type IN ('Production Entry', 'Dispatch', 'Stock Waste', 'Stock Adjustment')),
    reference_no TEXT NOT NULL,
    qty_in NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (qty_in >= 0),
    qty_out NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (qty_out >= 0),
    balance_after NUMERIC(12, 3) NOT NULL CHECK (balance_after >= 0),
    unit TEXT NOT NULL,
    user_name TEXT NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 23. Waste Reason Master
CREATE TABLE IF NOT EXISTS waste_reasons (
    id TEXT PRIMARY KEY DEFAULT ('wst-reason-' || gen_random_uuid()),
    reason_name TEXT NOT NULL UNIQUE,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive'))
);

-- 24. Waste Records
CREATE TABLE IF NOT EXISTS waste_records (
    id TEXT PRIMARY KEY DEFAULT ('wst-rec-' || gen_random_uuid()),
    waste_no TEXT NOT NULL UNIQUE,
    waste_date TEXT NOT NULL,
    waste_type TEXT NOT NULL CHECK (waste_type IN ('Stock Waste', 'Production Waste')),
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    customer_name TEXT NOT NULL DEFAULT 'General Stock',
    batch_no TEXT,
    waste_quantity NUMERIC(12, 3) NOT NULL CHECK (waste_quantity > 0),
    unit TEXT NOT NULL,
    waste_reason TEXT NOT NULL,
    remarks TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    is_cancelled BOOLEAN NOT NULL DEFAULT false,
    cancelled_by TEXT,
    cancelled_reason TEXT,
    cancelled_at TIMESTAMPTZ
);

-- 25. Dispatches
CREATE TABLE IF NOT EXISTS dispatches (
    id TEXT PRIMARY KEY DEFAULT ('dsp-' || gen_random_uuid()),
    dispatch_no TEXT NOT NULL UNIQUE,
    dispatch_date TEXT NOT NULL,
    customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    customer_name TEXT NOT NULL,
    sales_order_id TEXT NOT NULL REFERENCES sales_orders(id) ON DELETE RESTRICT,
    sales_order_no TEXT NOT NULL,
    dispatch_type TEXT NOT NULL CHECK (dispatch_type IN ('Full Dispatch', 'Partial Dispatch')),
    delivery_address TEXT,
    vehicle_no TEXT,
    driver_name TEXT,
    driver_mobile TEXT,
    lr_challan_no TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Dispatched', 'Cancelled')),
    cancelled_reason TEXT,
    cancelled_by TEXT,
    cancelled_at TIMESTAMPTZ,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 26. Dispatch Grade Items
CREATE TABLE IF NOT EXISTS dispatch_grade_items (
    id TEXT PRIMARY KEY DEFAULT ('dspi-' || gen_random_uuid()),
    dispatch_id TEXT NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
    grade_id TEXT NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
    grade_code TEXT NOT NULL,
    grade_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    ordered_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    already_dispatched_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    pending_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    customer_stock_available NUMERIC(12, 3) NOT NULL DEFAULT 0,
    general_stock_available NUMERIC(12, 3) NOT NULL DEFAULT 0,
    dispatch_qty NUMERIC(12, 3) NOT NULL CHECK (dispatch_qty >= 0),
    taken_from_customer_stock NUMERIC(12, 3) NOT NULL DEFAULT 0,
    taken_from_general_stock NUMERIC(12, 3) NOT NULL DEFAULT 0
);

-- 27. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY DEFAULT ('aud-' || gen_random_uuid()),
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    entity_name TEXT NOT NULL,
    action TEXT NOT NULL,
    details TEXT NOT NULL,
    actor TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ====================================================================
-- PERFORMANCE INDEXES
-- ====================================================================
CREATE INDEX IF NOT EXISTS idx_raw_materials_code ON raw_materials(code);
CREATE INDEX IF NOT EXISTS idx_raw_materials_category ON raw_materials(category_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_rm_id ON stock_ledger(raw_material_id);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_created_at ON stock_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_grades_code ON grades(code);
CREATE INDEX IF NOT EXISTS idx_grade_recipes_grade_id ON grade_recipes(grade_id);
CREATE INDEX IF NOT EXISTS idx_grade_recipe_items_recipe_id ON grade_recipe_items(recipe_id);
CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(code);
CREATE INDEX IF NOT EXISTS idx_enquiries_customer_id ON enquiries(customer_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_stage ON enquiries(stage);
CREATE INDEX IF NOT EXISTS idx_sales_orders_customer_id ON sales_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_batches_grade_id ON batches(grade_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
CREATE INDEX IF NOT EXISTS idx_grade_stock_ledger_grade_customer ON grade_stock_ledger(grade_id, customer_name);
CREATE INDEX IF NOT EXISTS idx_waste_records_grade_id ON waste_records(grade_id);
CREATE INDEX IF NOT EXISTS idx_dispatches_sales_order ON dispatches(sales_order_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- ====================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================
DO $$ 
DECLARE
    tbl text;
    tables text[] := ARRAY[
        'units_of_measurement', 'raw_material_categories', 'grade_categories',
        'raw_materials', 'stock_ledger', 'grades', 'grade_recipes',
        'grade_recipe_items', 'customers', 'enquiries', 'enquiry_grade_items',
        'enquiry_stage_history', 'sales_orders', 'sales_order_grade_items',
        'sales_order_history', 'batches', 'batch_raw_materials',
        'batch_material_issues', 'batch_production_entries', 'batch_history',
        'grade_stock_ledger', 'waste_reasons', 'waste_records',
        'dispatches', 'dispatch_grade_items', 'audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        -- Drop existing permissive policies if re-running
        EXECUTE format('DROP POLICY IF EXISTS "Allow authenticated full access" ON %I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Allow anon full access" ON %I;', tbl);
        -- Allow authenticated and anon full read/write for application operations
        EXECUTE format('CREATE POLICY "Allow authenticated full access" ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true);', tbl);
        EXECUTE format('CREATE POLICY "Allow anon full access" ON %I FOR ALL TO anon USING (true) WITH CHECK (true);', tbl);
    END LOOP;
END $$;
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
-- ====================================================================
-- JAY POLYMERS ERP - DATABASE SCHEMA MIGRATION 03: SEED DATA
-- ====================================================================

-- 1. Units of Measurement
INSERT INTO units_of_measurement (id, name, short_code, family, factor_to_base, status) VALUES
('unit-kg', 'Kilogram', 'KG', 'Weight', 1.0, 'Active'),
('unit-mt', 'Metric Tonne', 'MT', 'Weight', 1000.0, 'Active'),
('unit-g', 'Gram', 'g', 'Weight', 0.001, 'Active'),
('unit-l', 'Litre', 'L', 'Volume', 1.0, 'Active'),
('unit-nos', 'Numbers / Bags', 'Nos', 'Count', 1.0, 'Active')
ON CONFLICT (id) DO NOTHING;

-- 2. Raw Material Categories
INSERT INTO raw_material_categories (id, name, description, status) VALUES
('cat-rm-polymer', 'Polymer', 'Base virgin polymer resins & pellets', 'Active'),
('cat-rm-additive', 'Additive', 'Masterbatches, stabilizers, UV & slip agents', 'Active'),
('cat-rm-filler', 'Filler', 'Mineral fillers, calcium carbonate, talc', 'Active'),
('cat-rm-pigment', 'Pigment', 'Color masterbatch & optical brighteners', 'Active')
ON CONFLICT (id) DO NOTHING;

-- 3. Grade Categories
INSERT INTO grade_categories (id, name, status) VALUES
('cat-gr-film', 'Polymer Film Grade', 'Active'),
('cat-gr-injection', 'Injection Moulding Grade', 'Active'),
('cat-gr-blow', 'Blow Moulding Grade', 'Active'),
('cat-gr-compound', 'Engineering Compound', 'Active')
ON CONFLICT (id) DO NOTHING;

-- 4. Raw Materials
INSERT INTO raw_materials (id, code, name, category_id, unit_id, reorder_level, available_stock, reserved_qty, default_supplier, storage_location, remarks, status) VALUES
('rm-001', 'RM-001', 'LLDPE Granules', 'cat-rm-polymer', 'unit-kg', 1000, 5250, 0, 'Reliance Industries Ltd', 'Silo A-1', 'Prime film grade extrusion resin', 'Active'),
('rm-005', 'RM-005', 'Masterbatch White', 'cat-rm-additive', 'unit-kg', 100, 650, 0, 'Clariant Chemicals', 'Warehouse Rack B-3', '70% TiO2 concentration rutile white', 'Active'),
('rm-007', 'RM-007', 'Calcium Carbonate', 'cat-rm-filler', 'unit-kg', 500, 3500, 0, '20 Microns Ltd', 'Warehouse Bay C-2', 'Surface treated micro-calcite filler', 'Active'),
('rm-010', 'RM-010', 'Anti Block Agent', 'cat-rm-additive', 'unit-kg', 50, 150, 0, 'Fine Organics', 'Chemical Store D-1', 'Natural silica based anti-blocking additive', 'Active'),
('rm-012', 'RM-012', 'HDPE Granules', 'cat-rm-polymer', 'unit-kg', 1000, 840, 100, 'GAIL India', 'Silo A-2', 'High molecular weight blow moulding grade', 'Active'),
('rm-015', 'RM-015', 'Slip Additive (Erucamide)', 'cat-rm-additive', 'unit-kg', 25, 0, 0, 'Croda Polymer Additives', 'Chemical Store D-2', 'Fast migrating slip agent', 'Active')
ON CONFLICT (id) DO NOTHING;

-- 5. Raw Material Stock Ledger Entries
INSERT INTO stock_ledger (id, raw_material_id, movement_type, quantity_delta, balance_after, unit_id, reference_type, reference_id, created_by) VALUES
('led-1', 'rm-001', 'Opening Stock', 5000, 5000, 'unit-kg', 'Initial System Migration', 'INIT-2026', 'Rajesh Sharma'),
('led-2', 'rm-001', 'Material Receipt', 250, 5250, 'unit-kg', 'Goods Receipt Note', 'GRN-4029', 'Store Team'),
('led-3', 'rm-005', 'Opening Stock', 650, 650, 'unit-kg', 'Initial System Migration', 'INIT-2026', 'Rajesh Sharma'),
('led-4', 'rm-007', 'Opening Stock', 3500, 3500, 'unit-kg', 'Initial System Migration', 'INIT-2026', 'Rajesh Sharma'),
('led-5', 'rm-010', 'Opening Stock', 150, 150, 'unit-kg', 'Initial System Migration', 'INIT-2026', 'Rajesh Sharma'),
('led-6', 'rm-012', 'Opening Stock', 1200, 1200, 'unit-kg', 'Initial System Migration', 'INIT-2026', 'Rajesh Sharma'),
('led-7', 'rm-012', 'Issue to Batch', -360, 840, 'unit-kg', 'Production Batch', 'BATCH-2026-081', 'Production Manager')
ON CONFLICT (id) DO NOTHING;

-- 6. Grades
INSERT INTO grades (id, code, name, category_id, unit_id, specifications, description, image_url, reorder_level, status, active_recipe_version) VALUES
('gr-001', 'GR-001', 'Film Grade – White', 'cat-gr-film', 'unit-kg', 'MFI: 2.0 g/10min, Density: 0.923 g/cc, Color: Gloss White (L* 94.2)', 'High tensile strength white masterbatch compounding recipe for multilayer blown film.', 'https://images.unsplash.com/photo-1590402494587-44b71d7772f6?auto=format&fit=crop&w=600&q=80', 2000, 'Active', 'V1'),
('gr-002', 'GR-002', 'Injection Grade – Black', 'cat-gr-injection', 'unit-kg', 'MFI: 12.0 g/10min, High impact copolymer, Jet Black', 'General purpose black injection moulding compound for crates and automotive parts.', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80', 1500, 'Active', NULL),
('gr-003', 'GR-003', 'Blow Moulding Grade – Natural', 'cat-gr-blow', 'unit-kg', 'High ESCR, Density: 0.954 g/cc, High melt strength', 'Bottle and container extrusion grade with excellent chemical resistance.', NULL, 1000, 'Active', NULL)
ON CONFLICT (id) DO NOTHING;

-- 7. Grade Recipes
INSERT INTO grade_recipes (id, grade_id, version, base_batch_quantity, base_batch_unit_id, wastage_percent, status, remarks, created_by) VALUES
('REC-001', 'gr-001', 'V1', 100, 'unit-kg', 0, 'Active', 'Approved standard baseline formula for Film Grade - White (100 KG base batch)', 'Rajesh Sharma (Admin)')
ON CONFLICT (id) DO NOTHING;

-- 8. Grade Recipe Items
INSERT INTO grade_recipe_items (id, recipe_id, raw_material_id, quantity, unit_id, percentage_of_batch, remarks) VALUES
('item-1', 'REC-001', 'rm-001', 90, 'unit-kg', 90, 'Base polymer matrix'),
('item-2', 'REC-001', 'rm-005', 5, 'unit-kg', 5, 'High opacity pigment concentrate'),
('item-3', 'REC-001', 'rm-007', 4, 'unit-kg', 4, 'Structural modifier & cooling aid'),
('item-4', 'REC-001', 'rm-010', 1, 'unit-kg', 1, 'Surface anti-tack slip modifier')
ON CONFLICT (id) DO NOTHING;

-- 9. Customers
INSERT INTO customers (id, code, name, contact_person, mobile, email, billing_address, delivery_address, city, state, pincode, gst_number, remarks, status) VALUES
('cus-001', 'CUS-001', 'Polypack Industries Ltd.', 'Amit Patel', '9876543210', 'orders@polypack.in', 'Plot 42, GIDC Vatva Industrial Area', 'Plot 42, GIDC Vatva Industrial Area', 'Ahmedabad', 'Gujarat', '382445', '24AAACP1234A1Z5', 'Key customer for high-clarity blown film grade', 'Active'),
('cus-002', 'CUS-002', 'Apex Extrusions Pvt. Ltd.', 'Vikas Malhotra', '9823012345', 'purchase@apexextrusions.com', 'Survey 118, Sachin GIDC Main Road', 'Survey 118, Sachin GIDC Main Road', 'Surat', 'Gujarat', '394230', '24AABCA5678B1Z2', 'Consistent buyer of natural compound grades', 'Active'),
('cus-003', 'CUS-003', 'National Polymers Corporation', 'Sunil Jain', '9811098765', 'sjain@natpolymers.co.in', 'Unit 4, MIDC Andheri East, Polymer Zone', 'Godown 12, Bhiwandi Logistics Park, Thane', 'Mumbai', 'Maharashtra', '400093', '27AAACN9012C1Z8', 'Major industrial packaging client', 'Active')
ON CONFLICT (id) DO NOTHING;

-- 10. Enquiries
INSERT INTO enquiries (id, enquiry_no, enquiry_date, customer_id, customer_name, contact_person, enquiry_source, expected_delivery_date, stage, follow_up_date, remarks, linked_sales_order_no, created_by) VALUES
('enq-001', 'ENQ-001', '2026-10-10', 'cus-001', 'Polypack Industries Ltd.', 'Amit Patel', 'Email', '2026-10-25', 'Won', '2026-10-18', 'Urgent delivery required for Diwali packaging run', 'SO-2026-0045', 'Rajesh Sharma'),
('enq-002', 'ENQ-002', '2026-10-12', 'cus-001', 'Polypack Industries Ltd.', 'Amit Patel', 'Phone', '2026-10-30', 'In Discussion', '2026-10-18', 'Sample required for trial test before bulk order', NULL, 'Sales User'),
('enq-003', 'ENQ-003', '2026-10-14', 'cus-002', 'Apex Extrusions Pvt. Ltd.', 'Vikas Malhotra', 'Visit', '2026-11-05', 'Quotation Sent', '2026-10-20', 'Met at plant, reviewing extrusion compound line', NULL, 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 11. Enquiry Items
INSERT INTO enquiry_grade_items (id, enquiry_id, grade_id, grade_code, grade_name, required_quantity, unit, active_recipe_version, special_requirement) VALUES
('item-001-1', 'enq-001', 'gr-001', 'GR-001', 'Film Grade – White', 2500, 'KG', 'V1', 'High gloss white, 25kg standard export sacks'),
('item-002-1', 'enq-002', 'gr-002', 'GR-002', 'Injection Grade – Black', 1200, 'KG', 'Not Available', 'Trial run test needed'),
('item-003-1', 'enq-003', 'gr-001', 'GR-001', 'Film Grade – White', 4500, 'KG', 'V1', 'MFI around 2.0 g/10min'),
('item-003-2', 'enq-003', 'gr-003', 'GR-003', 'Blow Moulding Grade – Natural', 1500, 'KG', 'Not Available', 'Moisture < 0.05%')
ON CONFLICT (id) DO NOTHING;

-- 12. Enquiry Stage History
INSERT INTO enquiry_stage_history (id, enquiry_id, stage, changed_by, changed_by_role, remark) VALUES
('hist-001-1', 'enq-001', 'New', 'Rajesh Sharma', 'Admin', 'Received enquiry via email with drawing specs'),
('hist-001-2', 'enq-001', 'In Discussion', 'Rajesh Sharma', 'Admin', 'Discussed quantity slabs and lead time'),
('hist-001-3', 'enq-001', 'Quotation Sent', 'Rajesh Sharma', 'Admin', 'Formal commercial quotation submitted'),
('hist-001-4', 'enq-001', 'Won', 'Rajesh Sharma', 'Admin', 'Purchase order received from client'),
('hist-002-1', 'enq-002', 'New', 'Sales User', 'Sales User', 'Customer called inquiring about black compounding'),
('hist-002-2', 'enq-002', 'In Discussion', 'Sales User', 'Sales User', 'Shared tech datasheet with production head'),
('hist-003-1', 'enq-003', 'New', 'Rajesh Sharma', 'Admin', 'Site visit meeting note'),
('hist-003-2', 'enq-003', 'Quotation Sent', 'Rajesh Sharma', 'Admin', 'Sent comprehensive quote for both grades')
ON CONFLICT (id) DO NOTHING;

-- 13. Sales Orders
INSERT INTO sales_orders (id, sales_order_no, sales_order_date, customer_id, customer_name, enquiry_id, enquiry_no, customer_po_no, customer_po_date, delivery_date, delivery_address, remarks, status, created_by) VALUES
('so-001', 'SO-001', '2026-10-12', 'cus-001', 'Polypack Industries Ltd.', 'enq-001', 'ENQ-001', 'PO-POLY-9921', '2026-10-11', '2026-10-25', 'Plot 42, GIDC Industrial Estate, Vatva, Ahmedabad, Gujarat - 382445', 'Dispatched 3,000 KG against 5,000 KG. Production for remaining completed.', 'Partially Dispatched', 'Rajesh Sharma'),
('so-002', 'SO-002', '2026-10-15', 'cus-003', 'Shree Krishna Polymers', NULL, NULL, NULL, NULL, '2026-10-28', 'Survey No. 118, Behind Ring Road Toll, Sanand, Gujarat - 382110', 'Recipe formulation in progress before scheduling main batch.', 'Open', 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 14. Sales Order Grade Items
INSERT INTO sales_order_grade_items (id, sales_order_id, grade_id, grade_code, grade_name, unit, active_recipe_version, ordered_qty, batch_qty, dispatched_qty, pending_qty, line_delivery_date, remarks) VALUES
('so-item-001-1', 'so-001', 'gr-001', 'GR-001', 'Film Grade – White', 'KG', 'V1', 5000, 5000, 3000, 2000, '2026-10-25', 'Direct delivery to plant gate 2'),
('so-item-002-1', 'so-002', 'gr-002', 'GR-002', 'Injection Moulding Grade – Blue', 'KG', 'V2', 2500, 0, 0, 2500, '2026-10-28', NULL)
ON CONFLICT (id) DO NOTHING;

-- 15. Sales Order History
INSERT INTO sales_order_history (id, sales_order_id, action, changed_by, changed_by_role, details) VALUES
('so-hist-1', 'so-001', 'Created', 'Rajesh Sharma', 'Admin', 'Sales Order created from won enquiry ENQ-001'),
('so-hist-2', 'so-001', 'Batch Linked', 'Rajesh Sharma', 'Admin', 'Main batch BATCH-2026-101 (5,000 KG) planned for production'),
('so-hist-3', 'so-001', 'Dispatch Recorded', 'Rajesh Sharma', 'Admin', 'Dispatched 3,000 KG under DSP-2026-088. Order status updated to Partially Dispatched.'),
('so-hist-2-1', 'so-002', 'Created', 'Rajesh Sharma', 'Admin', 'Direct sales order registered without enquiry')
ON CONFLICT (id) DO NOTHING;

-- 16. Waste Reasons
INSERT INTO waste_reasons (id, reason_name, description, status) VALUES
('wst-1', 'Off-Specification', 'Product did not meet technical quality parameters', 'Active'),
('wst-2', 'Spillage / Loss in Process', 'Material lost during machinery startup or handling', 'Active'),
('wst-3', 'Contamination', 'Foreign particle or foreign polymer batch contamination', 'Active'),
('wst-4', 'Damaged in Storage', 'Physical damage to pallet or packaging in godown', 'Active'),
('wst-5', 'Quality Rejection', 'Failed lab inspection tests', 'Active'),
('wst-6', 'Expired Stock', 'Crossed shelf-life stability period', 'Active'),
('wst-7', 'Other', 'Other unclassified operational reason (remarks required)', 'Active')
ON CONFLICT (id) DO NOTHING;

-- 17. Batches
INSERT INTO batches (id, batch_no, batch_date, batch_type, trial_version, grade_id, grade_code, grade_name, customer_id, customer_name, sales_order_id, sales_order_no, required_quantity, unit, recipe_id, recipe_version, status, produced_qty, total_waste_qty, trial_result, test_remarks, tested_by, result_date, created_by) VALUES
('batch-001', 'BT-001', '2026-10-10', 'Trial', 'T1', 'gr-001', 'GR-001', 'Film Grade – White', NULL, 'General Stock', NULL, NULL, 1, 'KG', NULL, 'V1', 'Completed', 0, 0, 'Rejected', 'Melt index acceptable but whiteness is low (needs more Masterbatch White).', 'Rajesh Sharma', '2026-10-10', 'Rajesh Sharma'),
('batch-002', 'BT-002', '2026-10-11', 'Trial', 'T2', 'gr-001', 'GR-001', 'Film Grade – White', NULL, 'General Stock', NULL, NULL, 1, 'KG', NULL, 'Trial T1 (Adjusted)', 'Completed', 0, 0, 'Accepted', 'Excellent whiteness, density within 0.92 g/cm3, tensile elongation passed.', 'Rajesh Sharma', '2026-10-11', 'Rajesh Sharma'),
('batch-003', 'BT-003', '2026-10-14', 'Main', '–', 'gr-001', 'GR-001', 'Film Grade – White', 'cus-001', 'ABC Packaging Pvt. Ltd.', 'so-001', 'SO-001', 5000, 'KG', 'REC-001', 'REC-001 V2', 'Completed', 4950, 50, NULL, NULL, NULL, NULL, 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 18. Batch Raw Materials
INSERT INTO batch_raw_materials (id, batch_id, raw_material_id, raw_material_code, raw_material_name, recipe_qty, required_qty, final_required_qty, percentage_of_batch, available_stock, result, issued_qty, balance_to_issue, unit) VALUES
('brm-1', 'batch-001', 'rm-001', 'RM-001', 'LLDPE Granules', 90, 0.9, 0.9, 90, 5250, 'Sufficient', 0.9, 0, 'KG'),
('brm-2', 'batch-001', 'rm-005', 'RM-005', 'Masterbatch White', 5, 0.05, 0.05, 5, 650, 'Sufficient', 0.05, 0, 'KG'),
('brm-31', 'batch-003', 'rm-001', 'RM-001', 'LLDPE Granules', 89, 4450, 4450, 89, 5800, 'Sufficient', 4450, 0, 'KG'),
('brm-32', 'batch-003', 'rm-005', 'RM-005', 'Masterbatch White', 6, 300, 300, 6, 350, 'Sufficient', 300, 0, 'KG'),
('brm-33', 'batch-003', 'rm-007', 'RM-007', 'Calcium Carbonate', 4, 200, 200, 4, 3300, 'Sufficient', 200, 0, 'KG'),
('brm-34', 'batch-003', 'rm-010', 'RM-010', 'Anti Block Agent', 1, 50, 50, 1, 100, 'Sufficient', 50, 0, 'KG')
ON CONFLICT (id) DO NOTHING;

-- 19. Grade Stock Ledger
INSERT INTO grade_stock_ledger (id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no, qty_in, qty_out, balance_after, unit, user_name) VALUES
('gsl-1', '2026-10-14', 'gr-001', 'GR-001', 'Film Grade – White', 'ABC Packaging Pvt. Ltd.', 'Production Entry', 'BT-003', 4950, 0, 4950, 'KG', 'Rajesh Sharma'),
('gsl-2', '2026-10-15', 'gr-001', 'GR-001', 'Film Grade – White', 'ABC Packaging Pvt. Ltd.', 'Dispatch', 'DSP-001', 0, 3000, 1950, 'KG', 'Rajesh Sharma'),
('gsl-3', '2026-10-16', 'gr-001', 'GR-001', 'Film Grade – White', 'ABC Packaging Pvt. Ltd.', 'Stock Waste', 'WST-001', 0, 20, 1930, 'KG', 'Rajesh Sharma'),
('gsl-4', '2026-10-12', 'gr-001', 'GR-001', 'Film Grade – White', 'General Stock', 'Production Entry', 'BT-000', 500, 0, 500, 'KG', 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 20. Waste Records
INSERT INTO waste_records (id, waste_no, waste_date, waste_type, grade_id, grade_code, grade_name, customer_name, waste_quantity, unit, waste_reason, remarks, created_by) VALUES
('wst-rec-1', 'WST-001', '2026-10-16', 'Stock Waste', 'gr-001', 'GR-001', 'Film Grade – White', 'ABC Packaging Pvt. Ltd.', 20, 'KG', 'Damaged in Storage', 'Water leakage in storage bay damaged bottom pallet', 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 21. Dispatches
INSERT INTO dispatches (id, dispatch_no, dispatch_date, customer_id, customer_name, sales_order_id, sales_order_no, dispatch_type, delivery_address, vehicle_no, driver_name, driver_mobile, lr_challan_no, remarks, status, created_by) VALUES
('dsp-001', 'DSP-001', '2026-10-15', 'cus-001', 'ABC Packaging Pvt. Ltd.', 'so-001', 'SO-001', 'Partial Dispatch', 'Plot 42, GIDC Industrial Estate, Vatva, Ahmedabad, Gujarat', 'GJ-01-XX-9821', 'Ramesh Patel', '9876543210', 'LR-2026-881', 'First partial consignment delivered', 'Dispatched', 'Rajesh Sharma')
ON CONFLICT (id) DO NOTHING;

-- 22. Dispatch Grade Items
INSERT INTO dispatch_grade_items (id, dispatch_id, grade_id, grade_code, grade_name, unit, ordered_qty, already_dispatched_qty, pending_qty, customer_stock_available, general_stock_available, dispatch_qty, taken_from_customer_stock, taken_from_general_stock) VALUES
('dspi-1', 'dsp-001', 'gr-001', 'GR-001', 'Film Grade – White', 'KG', 5000, 0, 5000, 4950, 500, 3000, 3000, 0)
ON CONFLICT (id) DO NOTHING;

-- 23. Audit Logs
INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role) VALUES
('aud-1', 'RawMaterial', 'rm-001', 'RM-001 (LLDPE Granules)', 'CREATE', 'Initial raw material master created with Opening Stock: 5,000 KG', 'Rajesh Sharma', 'Admin'),
('aud-2', 'Grade', 'gr-001', 'GR-001 (Film Grade – White)', 'CREATE', 'Grade master registered with unit: KG', 'Rajesh Sharma', 'Admin'),
('aud-3', 'GradeRecipe', 'REC-001', 'REC-001 (V1) for GR-001', 'ACTIVATE', 'Recipe V1 activated. Base Batch: 100 KG, 4 raw materials totaling 100 KG (100%)', 'Rajesh Sharma', 'Admin')
ON CONFLICT (id) DO NOTHING;

-- 24. App Users & Authentication Master
CREATE TABLE IF NOT EXISTS public.app_users (
    id TEXT PRIMARY KEY DEFAULT ('usr-' || gen_random_uuid()),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (
        'Admin',
        'Purchase / Store User',
        'Production Manager',
        'Sales User',
        'Dispatch Team'
    )),
    avatar TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select for all app_users" ON public.app_users;
CREATE POLICY "Allow select for all app_users" ON public.app_users FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert for app_users" ON public.app_users;
CREATE POLICY "Allow insert for app_users" ON public.app_users FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update for app_users" ON public.app_users;
CREATE POLICY "Allow update for app_users" ON public.app_users FOR UPDATE USING (true);

INSERT INTO public.app_users (id, name, email, password_hash, role, avatar, status)
VALUES
    ('usr-admin-1', 'Rajesh Sharma', 'admin@jaypolymers.com', 'admin123', 'Admin', 'RS', 'Active'),
    ('usr-sales-1', 'Ankit Patel', 'sales@jaypolymers.com', 'sales123', 'Sales User', 'AP', 'Active'),
    ('usr-prod-1', 'Vikram Singh', 'production@jaypolymers.com', 'prod123', 'Production Manager', 'VS', 'Active'),
    ('usr-store-1', 'Suresh Kumar', 'store@jaypolymers.com', 'store123', 'Purchase / Store User', 'SK', 'Active'),
    ('usr-dispatch-1', 'Mahesh Verma', 'dispatch@jaypolymers.com', 'dispatch123', 'Dispatch Team', 'MV', 'Active')
ON CONFLICT (email) DO UPDATE
SET
    name = EXCLUDED.name,
    password_hash = EXCLUDED.password_hash,
    role = EXCLUDED.role,
    avatar = EXCLUDED.avatar,
    status = EXCLUDED.status;


-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 06: INTEGRITY FIXES (BRD VM-036 alignment)
--
-- What this migration does
--   1. Adds the Raw Material Receipt tables (receipts were never stored in the DB).
--   2. Adds record_stock_movement()  - generic atomic raw-material stock change with the
--      correct movement type (used by receipt approval / cancellation).
--   3. Adds adjust_reserved_qty()    - atomic, clamped change of a material's Reserved Qty
--      (used when a batch is planned / edited / cancelled / completed).
--   4. Replaces issue_material_to_batch()
--        - blocks Draft, Completed and Cancelled batches (BRD 7.11)
--        - blocks issuing more than the Balance to Issue (BRD 7.7)
--        - releases Reserved Qty by the issued quantity, up to the reserved amount (BRD 7.7)
--   5. Replaces record_production_for_batch()
--        - only for Main batches that are In Progress
--        - uses the Grade's real unit (was hardcoded)
--        - accepts the waste number / id generated by the app so UI and DB agree
--   6. Replaces execute_dispatch()
--        - re-validates the Sales Order is still open and Pending Qty is not exceeded
--   7. Adds cancel_dispatch()        - restores Grade Stock and Sales Order quantities (BRD 10.7)
--   8. Replaces record_grade_waste() / record_grade_stock_adjustment()
--        - use the Grade's real unit (was hardcoded 'KG')
--        - record_grade_waste accepts the app-generated waste id / number
--
-- Safe to run more than once.
-- ====================================================================

-- --------------------------------------------------------------------
-- 1. Raw Material Receipt tables
-- --------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS raw_material_receipts (
    id TEXT PRIMARY KEY DEFAULT ('rcpt-' || gen_random_uuid()),
    receipt_no TEXT NOT NULL UNIQUE,
    receipt_date TEXT NOT NULL,
    supplier_name TEXT NOT NULL,
    supplier_invoice_no TEXT NOT NULL,
    vehicle_no TEXT,
    storage_location TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved', 'Cancelled')),
    approved_by TEXT,
    approved_at TIMESTAMPTZ,
    cancelled_reason TEXT,
    cancelled_by TEXT,
    cancelled_at TIMESTAMPTZ,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS raw_material_receipt_items (
    id TEXT PRIMARY KEY DEFAULT ('rcpti-' || gen_random_uuid()),
    receipt_id TEXT NOT NULL REFERENCES raw_material_receipts(id) ON DELETE CASCADE,
    raw_material_id TEXT NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    raw_material_code TEXT NOT NULL,
    raw_material_name TEXT NOT NULL,
    unit_id TEXT NOT NULL,
    unit TEXT NOT NULL,
    received_qty NUMERIC(12, 3) NOT NULL CHECK (received_qty > 0),
    rejected_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
    approved_qty NUMERIC(12, 3) NOT NULL CHECK (approved_qty >= 0),
    supplier_lot_no TEXT,
    remarks TEXT,
    CHECK (rejected_qty <= received_qty)
);

CREATE INDEX IF NOT EXISTS idx_receipts_status ON raw_material_receipts(status);
CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt ON raw_material_receipt_items(receipt_id);

DO $$
DECLARE
    tbl text;
    tables text[] := ARRAY['raw_material_receipts', 'raw_material_receipt_items'];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Allow authenticated full access" ON %I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Allow anon full access" ON %I;', tbl);
        EXECUTE format('CREATE POLICY "Allow authenticated full access" ON %I FOR ALL TO authenticated USING (true) WITH CHECK (true);', tbl);
        EXECUTE format('CREATE POLICY "Allow anon full access" ON %I FOR ALL TO anon USING (true) WITH CHECK (true);', tbl);
    END LOOP;
END $$;


-- --------------------------------------------------------------------
-- 2. record_stock_movement: generic atomic raw material stock change
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION record_stock_movement(
    p_raw_material_id TEXT,
    p_delta NUMERIC,
    p_movement_type TEXT,
    p_reference_type TEXT DEFAULT NULL,
    p_reference_id TEXT DEFAULT NULL,
    p_reason TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'System',
    p_user_role TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_rm RECORD;
    v_new_stock NUMERIC;
BEGIN
    IF p_movement_type NOT IN ('Opening Stock', 'Material Receipt', 'Issue to Batch', 'Stock Adjustment') THEN
        RAISE EXCEPTION 'Unsupported movement type: %', p_movement_type;
    END IF;

    SELECT id, code, name, unit_id, available_stock
    INTO v_rm
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    v_new_stock := v_rm.available_stock + p_delta;
    IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'Stock cannot go below zero for % (%). Current: %, change: %',
            v_rm.code, v_rm.name, v_rm.available_stock, p_delta;
    END IF;

    UPDATE raw_materials
    SET available_stock = v_new_stock,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    INSERT INTO stock_ledger (
        id, raw_material_id, movement_type, quantity_delta, balance_after, unit_id,
        reference_type, reference_id, reason, created_by, created_at
    ) VALUES (
        'led-' || gen_random_uuid(), p_raw_material_id, p_movement_type, p_delta, v_new_stock, v_rm.unit_id,
        p_reference_type, p_reference_id, p_reason, p_user_name, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object('success', true, 'new_balance', v_new_stock);
END;
$$;


-- --------------------------------------------------------------------
-- 3. adjust_reserved_qty: atomic, clamped change of Reserved Qty
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION adjust_reserved_qty(
    p_raw_material_id TEXT,
    p_delta NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_reserved NUMERIC;
    v_new NUMERIC;
BEGIN
    SELECT reserved_qty INTO v_reserved
    FROM raw_materials
    WHERE id = p_raw_material_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Raw material not found: %', p_raw_material_id;
    END IF;

    v_new := GREATEST(0, v_reserved + p_delta);

    UPDATE raw_materials
    SET reserved_qty = v_new,
        last_updated = timezone('utc'::text, now())
    WHERE id = p_raw_material_id;

    RETURN jsonb_build_object('success', true, 'reserved_qty', v_new);
END;
$$;


-- --------------------------------------------------------------------
-- 4. issue_material_to_batch (replaced)
-- --------------------------------------------------------------------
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
    v_new_reserved NUMERIC;
    v_new_issued NUMERIC;
    v_new_balance_to_issue NUMERIC;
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
        issue_qty, unit, remarks, issued_by, issued_at
    ) VALUES (
        'iss-' || gen_random_uuid(), p_batch_id, to_char(now(), 'YYYY-MM-DD'), p_raw_material_id,
        v_rm.name, v_rm.code, p_quantity, v_brm.unit, p_remarks, p_user_name, timezone('utc'::text, now())
    );

    IF v_batch.status = 'Planned' THEN
        UPDATE batches
        SET status = 'In Progress',
            last_updated = timezone('utc'::text, now())
        WHERE id = p_batch_id;
    END IF;

    INSERT INTO batch_history (id, batch_id, timestamp, action, user_name, details)
    VALUES (
        'bhist-' || gen_random_uuid(), p_batch_id, timezone('utc'::text, now()),
        'Material Issued', p_user_name,
        'Issued ' || p_quantity || ' ' || v_brm.unit || ' of ' || v_rm.code || ' (' || v_rm.name || ')'
    );

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'Batch', p_batch_id, v_batch.batch_no, 'ISSUE_MATERIAL',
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


-- --------------------------------------------------------------------
-- 5. record_production_for_batch (replaced)
-- --------------------------------------------------------------------
DROP FUNCTION IF EXISTS record_production_for_batch(TEXT, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION record_production_for_batch(
    p_batch_id TEXT,
    p_production_date TEXT,
    p_produced_qty NUMERIC,
    p_waste_qty NUMERIC DEFAULT 0,
    p_waste_reason TEXT DEFAULT NULL,
    p_remarks TEXT DEFAULT NULL,
    p_user_name TEXT DEFAULT 'Production Manager',
    p_user_role TEXT DEFAULT 'Production Manager',
    p_waste_id TEXT DEFAULT NULL,
    p_waste_no TEXT DEFAULT NULL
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
            batch_no, waste_quantity, unit, waste_reason, remarks, created_by, created_at
        ) VALUES (
            COALESCE(p_waste_id, 'wst-rec-' || gen_random_uuid()), v_waste_no, v_date, 'Production Waste',
            v_batch.grade_id, v_batch.grade_code, v_batch.grade_name, v_batch.customer_name,
            v_batch.batch_no, p_waste_qty, v_batch.unit, COALESCE(p_waste_reason, 'Process Loss'),
            p_remarks, p_user_name, timezone('utc'::text, now())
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


-- --------------------------------------------------------------------
-- 6. execute_dispatch (replaced): re-validates Sales Order and Pending Qty
-- --------------------------------------------------------------------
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
    v_soi RECORD;
    v_cust_stock NUMERIC;
    v_gen_stock NUMERIC;
    v_take_cust NUMERIC;
    v_take_gen NUMERIC;
    v_all_completed BOOLEAN := true;
BEGIN
    SELECT * INTO v_dispatch FROM dispatches WHERE id = p_dispatch_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Dispatch record not found: %', p_dispatch_id;
    END IF;
    IF v_dispatch.status <> 'Draft' THEN
        RAISE EXCEPTION 'Only Draft dispatches can be executed. Current status: %', v_dispatch.status;
    END IF;

    SELECT * INTO v_so FROM sales_orders WHERE id = v_dispatch.sales_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Linked sales order not found: %', v_dispatch.sales_order_id;
    END IF;
    -- BRD 10.8: a Cancelled / Completed Sales Order cannot be dispatched
    IF v_so.status IN ('Cancelled', 'Completed') THEN
        RAISE EXCEPTION 'Cannot dispatch against a % Sales Order (%)', v_so.status, v_so.sales_order_no;
    END IF;

    FOR v_item IN (SELECT * FROM dispatch_grade_items WHERE dispatch_id = p_dispatch_id AND dispatch_qty > 0) LOOP
        SELECT * INTO v_soi
        FROM sales_order_grade_items
        WHERE sales_order_id = v_dispatch.sales_order_id AND grade_id = v_item.grade_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Grade % is not part of Sales Order %', v_item.grade_code, v_so.sales_order_no;
        END IF;

        -- BRD 10.8: Dispatch Qty cannot be more than the Pending Qty (re-checked at execution time)
        IF v_item.dispatch_qty > v_soi.pending_qty THEN
            RAISE EXCEPTION 'Dispatch quantity % exceeds the current Pending Qty % for %',
                v_item.dispatch_qty, v_soi.pending_qty, v_item.grade_code;
        END IF;

        SELECT COALESCE((
            SELECT balance_after FROM grade_stock_ledger
            WHERE grade_id = v_item.grade_id AND customer_name = v_dispatch.customer_name
            ORDER BY timestamp DESC, id DESC LIMIT 1), 0)
        INTO v_cust_stock;

        SELECT COALESCE((
            SELECT balance_after FROM grade_stock_ledger
            WHERE grade_id = v_item.grade_id AND customer_name = 'General Stock'
            ORDER BY timestamp DESC, id DESC LIMIT 1), 0)
        INTO v_gen_stock;

        IF (v_cust_stock + v_gen_stock) < v_item.dispatch_qty THEN
            RAISE EXCEPTION 'Insufficient grade stock for % (%). Available: %, Requested: %',
                v_item.grade_code, v_item.grade_name, (v_cust_stock + v_gen_stock), v_item.dispatch_qty;
        END IF;

        -- Customer stock first, then General Stock (BRD 10.4)
        v_take_cust := LEAST(v_cust_stock, v_item.dispatch_qty);
        v_take_gen := v_item.dispatch_qty - v_take_cust;

        IF v_take_cust > 0 THEN
            INSERT INTO grade_stock_ledger (
                id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
                qty_in, qty_out, balance_after, unit, user_name, timestamp
            ) VALUES (
                'gsl-' || gen_random_uuid(), v_dispatch.dispatch_date, v_item.grade_id, v_item.grade_code,
                v_item.grade_name, v_dispatch.customer_name, 'Dispatch', v_dispatch.dispatch_no,
                0, v_take_cust, v_cust_stock - v_take_cust, v_item.unit, p_user_name, timezone('utc'::text, now())
            );
        END IF;

        IF v_take_gen > 0 THEN
            INSERT INTO grade_stock_ledger (
                id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
                qty_in, qty_out, balance_after, unit, user_name, timestamp
            ) VALUES (
                'gsl-' || gen_random_uuid(), v_dispatch.dispatch_date, v_item.grade_id, v_item.grade_code,
                v_item.grade_name, 'General Stock', 'Dispatch', v_dispatch.dispatch_no,
                0, v_take_gen, v_gen_stock - v_take_gen, v_item.unit, p_user_name, timezone('utc'::text, now())
            );
        END IF;

        UPDATE dispatch_grade_items
        SET taken_from_customer_stock = v_take_cust,
            taken_from_general_stock = v_take_gen,
            pending_qty = v_soi.pending_qty,
            already_dispatched_qty = v_soi.dispatched_qty
        WHERE id = v_item.id;

        UPDATE sales_order_grade_items
        SET dispatched_qty = dispatched_qty + v_item.dispatch_qty,
            pending_qty = GREATEST(0, ordered_qty - (dispatched_qty + v_item.dispatch_qty))
        WHERE id = v_soi.id;
    END LOOP;

    IF EXISTS (
        SELECT 1 FROM sales_order_grade_items
        WHERE sales_order_id = v_dispatch.sales_order_id AND pending_qty > 0
    ) THEN
        v_all_completed := false;
    END IF;

    UPDATE sales_orders
    SET status = CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END,
        last_updated = timezone('utc'::text, now())
    WHERE id = v_dispatch.sales_order_id;

    INSERT INTO sales_order_history (id, sales_order_id, action, changed_by, changed_by_role, timestamp, details)
    VALUES (
        'so-hist-' || gen_random_uuid(), v_dispatch.sales_order_id, 'Dispatch Recorded',
        p_user_name, p_user_role, timezone('utc'::text, now()),
        'Consignment dispatched under ' || v_dispatch.dispatch_no || '. Order status: ' ||
        CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END
    );

    UPDATE dispatches
    SET status = 'Dispatched',
        last_updated = timezone('utc'::text, now())
    WHERE id = p_dispatch_id;

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'Dispatch', p_dispatch_id, v_dispatch.dispatch_no, 'DISPATCH',
        'Dispatch ' || v_dispatch.dispatch_no || ' executed successfully for ' || v_dispatch.customer_name ||
        ' (' || v_dispatch.sales_order_no || ')',
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Dispatch executed successfully',
        'sales_order_status', CASE WHEN v_all_completed THEN 'Completed' ELSE 'Partially Dispatched' END
    );
END;
$$;


-- --------------------------------------------------------------------
-- 7. cancel_dispatch: restores Grade Stock and Sales Order quantities
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cancel_dispatch(
    p_dispatch_id TEXT,
    p_reason TEXT,
    p_user_name TEXT DEFAULT 'Admin',
    p_user_role TEXT DEFAULT 'Admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_dispatch RECORD;
    v_item RECORD;
    v_bal NUMERIC;
    v_any_dispatched BOOLEAN;
    v_has_batches BOOLEAN;
    v_new_status TEXT;
BEGIN
    IF p_reason IS NULL OR btrim(p_reason) = '' THEN
        RAISE EXCEPTION 'A cancellation reason is required';
    END IF;

    SELECT * INTO v_dispatch FROM dispatches WHERE id = p_dispatch_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Dispatch record not found: %', p_dispatch_id;
    END IF;
    IF v_dispatch.status = 'Cancelled' THEN
        RAISE EXCEPTION 'Dispatch % is already cancelled', v_dispatch.dispatch_no;
    END IF;

    IF v_dispatch.status = 'Dispatched' THEN
        -- BRD 10.7: a Dispatched record can be cancelled only by the Admin
        IF p_user_role <> 'Admin' THEN
            RAISE EXCEPTION 'Only an Admin can cancel a Dispatched record';
        END IF;

        FOR v_item IN (SELECT * FROM dispatch_grade_items WHERE dispatch_id = p_dispatch_id) LOOP
            IF v_item.taken_from_customer_stock > 0 THEN
                SELECT COALESCE((SELECT balance_after FROM grade_stock_ledger
                    WHERE grade_id = v_item.grade_id AND customer_name = v_dispatch.customer_name
                    ORDER BY timestamp DESC, id DESC LIMIT 1), 0) INTO v_bal;
                INSERT INTO grade_stock_ledger (
                    id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
                    qty_in, qty_out, balance_after, unit, user_name, timestamp
                ) VALUES (
                    'gsl-' || gen_random_uuid(), to_char(now(), 'YYYY-MM-DD'), v_item.grade_id, v_item.grade_code,
                    v_item.grade_name, v_dispatch.customer_name, 'Stock Adjustment', 'CANCEL-' || v_dispatch.dispatch_no,
                    v_item.taken_from_customer_stock, 0, v_bal + v_item.taken_from_customer_stock,
                    v_item.unit, p_user_name, timezone('utc'::text, now())
                );
            END IF;

            IF v_item.taken_from_general_stock > 0 THEN
                SELECT COALESCE((SELECT balance_after FROM grade_stock_ledger
                    WHERE grade_id = v_item.grade_id AND customer_name = 'General Stock'
                    ORDER BY timestamp DESC, id DESC LIMIT 1), 0) INTO v_bal;
                INSERT INTO grade_stock_ledger (
                    id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
                    qty_in, qty_out, balance_after, unit, user_name, timestamp
                ) VALUES (
                    'gsl-' || gen_random_uuid(), to_char(now(), 'YYYY-MM-DD'), v_item.grade_id, v_item.grade_code,
                    v_item.grade_name, 'General Stock', 'Stock Adjustment', 'CANCEL-' || v_dispatch.dispatch_no,
                    v_item.taken_from_general_stock, 0, v_bal + v_item.taken_from_general_stock,
                    v_item.unit, p_user_name, timezone('utc'::text, now())
                );
            END IF;

            UPDATE sales_order_grade_items
            SET dispatched_qty = GREATEST(0, dispatched_qty - v_item.dispatch_qty),
                pending_qty = ordered_qty - GREATEST(0, dispatched_qty - v_item.dispatch_qty)
            WHERE sales_order_id = v_dispatch.sales_order_id AND grade_id = v_item.grade_id;
        END LOOP;

        SELECT EXISTS (SELECT 1 FROM sales_order_grade_items
            WHERE sales_order_id = v_dispatch.sales_order_id AND dispatched_qty > 0) INTO v_any_dispatched;
        SELECT EXISTS (SELECT 1 FROM batches
            WHERE sales_order_id = v_dispatch.sales_order_id AND batch_type = 'Main'
              AND status IN ('Planned', 'In Progress', 'Completed')) INTO v_has_batches;

        v_new_status := CASE
            WHEN v_any_dispatched THEN 'Partially Dispatched'
            WHEN v_has_batches THEN 'In Production'
            ELSE 'Open'
        END;

        UPDATE sales_orders
        SET status = v_new_status, last_updated = timezone('utc'::text, now())
        WHERE id = v_dispatch.sales_order_id AND status <> 'Cancelled';
    END IF;

    UPDATE dispatches
    SET status = 'Cancelled',
        cancelled_reason = p_reason,
        cancelled_by = p_user_name,
        cancelled_at = timezone('utc'::text, now()),
        last_updated = timezone('utc'::text, now())
    WHERE id = p_dispatch_id;

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'Dispatch', p_dispatch_id, v_dispatch.dispatch_no, 'CANCEL',
        'Dispatch ' || v_dispatch.dispatch_no || ' cancelled. Reason: ' || p_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object('success', true, 'message', 'Dispatch cancelled');
END;
$$;


-- --------------------------------------------------------------------
-- 8. record_grade_waste / record_grade_stock_adjustment (replaced): real unit
-- --------------------------------------------------------------------
DROP FUNCTION IF EXISTS record_grade_waste(TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT);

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
    p_user_role TEXT DEFAULT 'Production Manager',
    p_waste_id TEXT DEFAULT NULL,
    p_waste_no TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_grade RECORD;
    v_unit TEXT;
    v_current_stock NUMERIC := 0;
    v_new_stock NUMERIC;
    v_waste_id TEXT;
    v_waste_no TEXT;
    v_date TEXT;
BEGIN
    IF p_waste_quantity <= 0 THEN
        RAISE EXCEPTION 'Waste quantity must be greater than zero. Received: %', p_waste_quantity;
    END IF;

    SELECT id, code, name, unit_id INTO v_grade FROM grades WHERE id = p_grade_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Grade not found: %', p_grade_id;
    END IF;
    SELECT short_code INTO v_unit FROM units_of_measurement WHERE id = v_grade.unit_id;
    v_unit := COALESCE(v_unit, 'KG');
    v_date := COALESCE(p_waste_date, to_char(now(), 'YYYY-MM-DD'));

    IF p_waste_type = 'Stock Waste' THEN
        SELECT COALESCE((SELECT balance_after FROM grade_stock_ledger
            WHERE grade_id = p_grade_id AND customer_name = p_customer_name
            ORDER BY timestamp DESC, id DESC LIMIT 1), 0) INTO v_current_stock;

        IF v_current_stock < p_waste_quantity THEN
            RAISE EXCEPTION 'Cannot record waste exceeding available stock. Available: %, Waste: %',
                v_current_stock, p_waste_quantity;
        END IF;
        v_new_stock := v_current_stock - p_waste_quantity;
    END IF;

    v_waste_id := COALESCE(p_waste_id, 'wst-rec-' || gen_random_uuid());
    v_waste_no := COALESCE(
        p_waste_no,
        'WST-' || lpad((
            SELECT COALESCE(MAX(substring(waste_no from '^WST-(\d+)$')::int), 0) + 1 FROM waste_records
        )::text, 3, '0')
    );

    INSERT INTO waste_records (
        id, waste_no, waste_date, waste_type, grade_id, grade_code, grade_name, customer_name,
        batch_no, waste_quantity, unit, waste_reason, remarks, created_by, created_at
    ) VALUES (
        v_waste_id, v_waste_no, v_date, p_waste_type, p_grade_id, v_grade.code, v_grade.name,
        p_customer_name, p_batch_no, p_waste_quantity, v_unit, p_waste_reason, p_remarks,
        p_user_name, timezone('utc'::text, now())
    );

    IF p_waste_type = 'Stock Waste' THEN
        INSERT INTO grade_stock_ledger (
            id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
            qty_in, qty_out, balance_after, unit, user_name, timestamp
        ) VALUES (
            'gsl-' || gen_random_uuid(), v_date, p_grade_id, v_grade.code, v_grade.name, p_customer_name,
            'Stock Waste', v_waste_no, 0, p_waste_quantity, v_new_stock, v_unit, p_user_name,
            timezone('utc'::text, now())
        );
    END IF;

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'WasteRecord', v_waste_id, v_waste_no, 'RECORD_WASTE',
        'Recorded ' || p_waste_type || ': ' || p_waste_quantity || ' ' || v_unit || ' of ' || v_grade.name ||
        ' for ' || p_customer_name || '. Reason: ' || p_waste_reason,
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
    v_unit TEXT;
    v_current_stock NUMERIC := 0;
    v_new_stock NUMERIC;
BEGIN
    SELECT id, code, name, unit_id INTO v_grade FROM grades WHERE id = p_grade_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Grade not found: %', p_grade_id;
    END IF;
    SELECT short_code INTO v_unit FROM units_of_measurement WHERE id = v_grade.unit_id;
    v_unit := COALESCE(v_unit, 'KG');

    SELECT COALESCE((SELECT balance_after FROM grade_stock_ledger
        WHERE grade_id = p_grade_id AND customer_name = p_customer_name
        ORDER BY timestamp DESC, id DESC LIMIT 1), 0) INTO v_current_stock;

    v_new_stock := v_current_stock + p_adjustment_delta;
    IF v_new_stock < 0 THEN
        RAISE EXCEPTION 'Cannot adjust grade stock below 0. Current: %, adjustment: %',
            v_current_stock, p_adjustment_delta;
    END IF;

    INSERT INTO grade_stock_ledger (
        id, date, grade_id, grade_code, grade_name, customer_name, type, reference_no,
        qty_in, qty_out, balance_after, unit, user_name, timestamp
    ) VALUES (
        'gsl-' || gen_random_uuid(), to_char(now(), 'YYYY-MM-DD'), p_grade_id, v_grade.code, v_grade.name,
        p_customer_name, 'Stock Adjustment',
        COALESCE(p_reference_no, 'ADJ-' || to_char(now(), 'YYYYMMDD-HH24MI')),
        CASE WHEN p_adjustment_delta >= 0 THEN p_adjustment_delta ELSE 0 END,
        CASE WHEN p_adjustment_delta < 0 THEN ABS(p_adjustment_delta) ELSE 0 END,
        v_new_stock, v_unit, p_user_name, timezone('utc'::text, now())
    );

    INSERT INTO audit_logs (id, entity_type, entity_id, entity_name, action, details, actor, actor_role, created_at)
    VALUES (
        'aud-' || gen_random_uuid(), 'GradeStock', p_grade_id, v_grade.name || ' (' || p_customer_name || ')',
        'STOCK_ADJUSTMENT',
        'Grade Stock adjustment: ' || CASE WHEN p_adjustment_delta >= 0 THEN '+' ELSE '' END ||
        p_adjustment_delta || ' ' || v_unit || '. New balance: ' || v_new_stock || ' ' || v_unit || '. Reason: ' || p_reason,
        p_user_name, p_user_role, timezone('utc'::text, now())
    );

    RETURN jsonb_build_object('success', true, 'message', 'Grade stock adjusted successfully', 'new_balance', v_new_stock);
END;
$$;


-- --------------------------------------------------------------------
-- 9. flush_all_database_data (replaced): also clears the new receipt tables
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION flush_all_database_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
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
    DELETE FROM audit_logs;
    DELETE FROM raw_material_receipt_items;
    DELETE FROM raw_material_receipts;
    DELETE FROM stock_ledger;
    DELETE FROM customers;
    DELETE FROM grade_recipe_items;
    DELETE FROM grade_recipes;
    DELETE FROM grades;
    DELETE FROM raw_materials;
    DELETE FROM waste_reasons;
    DELETE FROM grade_categories;
    DELETE FROM raw_material_categories;
    DELETE FROM units_of_measurement;

    RETURN jsonb_build_object('success', true, 'message', 'All database tables successfully flushed and emptied');
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION flush_all_database_data() TO anon, authenticated;


-- --------------------------------------------------------------------
-- 10. cascade_customer_rename: Grade Stock, batches, dispatches, waste, orders and enquiries
--     store the customer NAME, so a rename must follow through or stock is orphaned.
-- --------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cascade_customer_rename(
    p_old_name TEXT,
    p_new_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_new_name IS NULL OR btrim(p_new_name) = '' THEN
        RAISE EXCEPTION 'New customer name is required';
    END IF;
    IF lower(btrim(p_new_name)) = 'general stock' THEN
        RAISE EXCEPTION '"General Stock" is reserved and cannot be used as a customer name';
    END IF;

    UPDATE grade_stock_ledger SET customer_name = p_new_name WHERE customer_name = p_old_name;
    UPDATE waste_records      SET customer_name = p_new_name WHERE customer_name = p_old_name;
    UPDATE batches            SET customer_name = p_new_name WHERE customer_name = p_old_name;
    UPDATE dispatches         SET customer_name = p_new_name WHERE customer_name = p_old_name;
    UPDATE sales_orders       SET customer_name = p_new_name WHERE customer_name = p_old_name;
    UPDATE enquiries          SET customer_name = p_new_name WHERE customer_name = p_old_name;

    RETURN jsonb_build_object('success', true);
END;
$$;


-- Make the API layer pick up the new / replaced functions straight away
NOTIFY pgrst, 'reload schema';
