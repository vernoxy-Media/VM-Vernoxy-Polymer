-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 21: BATCH SIZE
--
-- Adds batches.batch_size: the quantity processed in each batch, in the batch unit.
-- Total Batches = required_quantity / batch_size is calculated, not stored.
-- The database also refuses a Required Quantity that is not divisible by the Batch Size.
--
-- The column is optional: existing batches keep it empty and are not touched.
-- Run this BEFORE releasing the app version that uses it.
-- Safe to run more than once.
-- ====================================================================

ALTER TABLE public.batches
    ADD COLUMN IF NOT EXISTS batch_size NUMERIC(12, 3);

ALTER TABLE public.batches DROP CONSTRAINT IF EXISTS batches_batch_size_check;
ALTER TABLE public.batches
    ADD CONSTRAINT batches_batch_size_check
    CHECK (batch_size IS NULL OR (batch_size > 0 AND mod(required_quantity, batch_size) = 0));

-- Make the new column visible to the API immediately.
NOTIFY pgrst, 'reload schema';
