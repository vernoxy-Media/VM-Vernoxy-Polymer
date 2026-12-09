-- ====================================================================
-- Migration: Add foreign key connection for suppliers
-- File: 20261024000009_connect_suppliers_schema.sql
-- Description:
-- Connects the `suppliers` table to:
--   1. `raw_material_receipts` via optional FK `supplier_id`
--   2. `raw_materials` via optional FK `default_supplier_id`
-- 
-- Safe & Non-Breaking:
--   - Uses NULLABLE foreign keys so all existing records and business logic
--     continue to function uninterrupted.
--   - Populates the IDs automatically based on existing supplier names.
--   - Automatically renders visual relationship connections in Supabase
--     Schema Visualizer!
-- ====================================================================

-- 1. Add supplier_id to raw_material_receipts
ALTER TABLE public.raw_material_receipts
ADD COLUMN IF NOT EXISTS supplier_id TEXT REFERENCES public.suppliers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_receipts_supplier_id ON public.raw_material_receipts(supplier_id);

-- Backfill existing receipts with matching supplier id
UPDATE public.raw_material_receipts r
SET supplier_id = s.id
FROM public.suppliers s
WHERE LOWER(TRIM(r.supplier_name)) = LOWER(TRIM(s.name))
  AND r.supplier_id IS NULL;

-- 2. Add default_supplier_id to raw_materials
ALTER TABLE public.raw_materials
ADD COLUMN IF NOT EXISTS default_supplier_id TEXT REFERENCES public.suppliers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_raw_materials_supplier_id ON public.raw_materials(default_supplier_id);

-- Backfill existing raw materials with matching supplier id
UPDATE public.raw_materials rm
SET default_supplier_id = s.id
FROM public.suppliers s
WHERE LOWER(TRIM(rm.default_supplier)) = LOWER(TRIM(s.name))
  AND rm.default_supplier_id IS NULL;
