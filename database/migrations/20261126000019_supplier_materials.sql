-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 19: MATERIALS A SUPPLIER SUPPLIES
--
-- Adds suppliers.material_ids: the raw materials (array of raw_materials.id)
-- this supplier supplies, next to the existing material_category_ids.
--
-- Run this BEFORE releasing the app version that uses it.
-- No existing data is changed. Safe to run more than once.
-- ====================================================================

ALTER TABLE public.suppliers
    ADD COLUMN IF NOT EXISTS material_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Make the new column visible to the API immediately.
NOTIFY pgrst, 'reload schema';
