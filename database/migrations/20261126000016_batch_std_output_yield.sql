-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 16: BATCH "STD OUTPUT" AND "EXPECTED YIELD %"
--
-- Both are filled on a batch from its recipe and can be changed for that
-- batch. The recipe itself is never changed.
--
-- The columns are optional. NULL means "not changed on this batch", and the
-- screens then show the recipe's value. Existing batches are not touched.
-- Safe to run more than once.
-- ====================================================================

ALTER TABLE public.batches
    ADD COLUMN IF NOT EXISTS std_output_kg_hr NUMERIC CHECK (std_output_kg_hr IS NULL OR std_output_kg_hr >= 0),
    ADD COLUMN IF NOT EXISTS expected_yield_pct NUMERIC CHECK (expected_yield_pct IS NULL OR (expected_yield_pct >= 0 AND expected_yield_pct <= 100));

-- Make the new columns visible to the API immediately.
NOTIFY pgrst, 'reload schema';
