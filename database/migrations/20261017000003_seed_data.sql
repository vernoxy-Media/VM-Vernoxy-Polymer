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
