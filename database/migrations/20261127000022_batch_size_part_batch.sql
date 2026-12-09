-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 22: ALLOW A SMALLER LAST BATCH
--
-- The Required Quantity no longer has to be divisible by the Batch Size:
-- 1000 KG at 75 KG = 14 batches (13 x 75 KG + 1 x 25 KG).
-- Replaces the check of migration 21. The Batch Size must still be above 0
-- and not more than the Required Quantity.
--
-- Run after migration 21, BEFORE releasing the app version that uses it.
-- No data is changed. Safe to run more than once.
-- ====================================================================

ALTER TABLE public.batches DROP CONSTRAINT IF EXISTS batches_batch_size_check;
ALTER TABLE public.batches
    ADD CONSTRAINT batches_batch_size_check
    CHECK (batch_size IS NULL OR (batch_size > 0 AND batch_size <= required_quantity));

NOTIFY pgrst, 'reload schema';
