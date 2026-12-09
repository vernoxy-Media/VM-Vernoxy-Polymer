-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 17: F1 % OF A BATCH
--
-- A batch takes F1 % from its recipe and may use a different F1 %
-- (F2 = 100 - F1). The recipe itself is never changed.
--
-- The column is optional. NULL means "same F1 % as the recipe".
-- Existing batches are not touched. Safe to run more than once.
-- ====================================================================

ALTER TABLE public.batches
    ADD COLUMN IF NOT EXISTS f1_pct NUMERIC CHECK (f1_pct IS NULL OR (f1_pct >= 0 AND f1_pct <= 100));

-- Make the new column visible to the API immediately.
NOTIFY pgrst, 'reload schema';
