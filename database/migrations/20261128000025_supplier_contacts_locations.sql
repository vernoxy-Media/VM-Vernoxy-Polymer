-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 25: SUPPLIER ADDITIONAL CONTACTS AND LOCATIONS
--
-- The supplier's own contact and address columns stay and are the primary ones.
-- These two columns hold the extra contacts / locations, like on customers.
--
-- Run this BEFORE releasing the app version that uses it.
-- No existing data is changed. Safe to run more than once.
-- ====================================================================

ALTER TABLE public.suppliers
    ADD COLUMN IF NOT EXISTS additional_contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS additional_locations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Make the new columns visible to the API immediately.
NOTIFY pgrst, 'reload schema';
