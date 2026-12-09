-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 08: SUPPLIER MANAGEMENT (VM-036 Doc 2 §2)
--
-- Adds the suppliers master table and seeds baseline supplier data.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.suppliers (
    id TEXT PRIMARY KEY DEFAULT ('sup-' || gen_random_uuid()),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL UNIQUE,
    contact_person TEXT NOT NULL,
    mobile TEXT NOT NULL,
    email TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    gst_number TEXT,
    payment_terms TEXT,
    remarks TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_suppliers_status ON public.suppliers(status);
CREATE INDEX IF NOT EXISTS idx_suppliers_code ON public.suppliers(code);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON public.suppliers(name);

-- RLS: Enabled
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

-- If API server mode (Migration 07) is active, service_role has full access.
-- If direct Supabase mode is active, allow read/write according to policy:
DROP POLICY IF EXISTS "Allow select for authenticated" ON public.suppliers;
CREATE POLICY "Allow select for authenticated" ON public.suppliers
    FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Allow insert for store and admin" ON public.suppliers;
CREATE POLICY "Allow insert for store and admin" ON public.suppliers
    FOR INSERT TO authenticated, anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update for store and admin" ON public.suppliers;
CREATE POLICY "Allow update for store and admin" ON public.suppliers
    FOR UPDATE TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Allow delete for admin" ON public.suppliers;
CREATE POLICY "Allow delete for admin" ON public.suppliers
    FOR DELETE TO authenticated, anon USING (true);

-- Seed Baseline Suppliers (matching Raw Materials Default Suppliers)
INSERT INTO public.suppliers (id, code, name, contact_person, mobile, email, address, city, state, pincode, gst_number, payment_terms, remarks, status)
VALUES
('sup-001', 'SUP-001', 'Reliance Industries Ltd', 'Rajesh Varma', '9820011223', 'polymers.sales@ril.com', 'Maker Chambers IV, Nariman Point', 'Mumbai', 'Maharashtra', '400021', '27AAACR5055K1Z1', '30 days', 'Primary virgin polymer granules supplier', 'Active'),
('sup-002', 'SUP-002', 'Clariant Chemicals', 'Ketan Parikh', '9825098765', 'ketan.parikh@clariant.com', 'Reliable Tech Park, Airoli', 'Navi Mumbai', 'Maharashtra', '400708', '27AAACC2020L1Z4', '45 days', 'Masterbatch and colorant specialist', 'Active'),
('sup-003', 'SUP-003', '20 Microns Ltd', 'Mahesh Joshi', '9879123456', 'sales@20microns.com', '307, Regent Tower, Race Course', 'Vadodara', 'Gujarat', '390007', '24AAACT1234F1Z8', '30 days', 'Micro-calcite and mineral fillers', 'Active'),
('sup-004', 'SUP-004', 'Fine Organics', 'Nilesh Shah', '9833054321', 'info@fineorganics.com', 'Fine House, Anandji Lane, Ghatkopar East', 'Mumbai', 'Maharashtra', '400077', '27AAACF8899M1Z2', '30 days', 'Speciality polymer additives and anti-block agents', 'Active'),
('sup-005', 'SUP-005', 'GAIL India', 'Sanjay Mehra', '9810012398', 'polymers@gail.co.in', '16, Bhikaiji Cama Place, R.K. Puram', 'New Delhi', 'Delhi', '110066', '07AAACG0545C1Z3', '15 days', 'Blow moulding and extrusion HDPE grades', 'Active'),
('sup-006', 'SUP-006', 'Croda Polymer Additives', 'Anand Kulkarni', '9820543219', 'anand.kulkarni@croda.com', 'Plot 1/1, TTC Industrial Area, Thane Belapur Road', 'Navi Mumbai', 'Maharashtra', '400705', '27AAACC4321N1Z5', '30 days', 'Fast migrating slip agent and anti-static additives', 'Active')
ON CONFLICT (code) DO NOTHING;

-- Update flush function to also clear suppliers
CREATE OR REPLACE FUNCTION flush_all_database_data()
RETURNS json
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

    RETURN json_build_object(
        'success', true,
        'message', 'All business data, transactions, inventory ledgers, and masters flushed successfully'
    );
END;
$$;
