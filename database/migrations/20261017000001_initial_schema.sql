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
