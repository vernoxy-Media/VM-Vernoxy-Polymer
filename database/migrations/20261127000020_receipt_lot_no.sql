-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 20: SYSTEM GENERATED LOT NUMBER
--
-- Adds raw_material_receipt_items.lot_no (LOT-001, LOT-002, ...), unique.
-- supplier_lot_no (the supplier's own number) is unchanged.
--
-- Run this BEFORE releasing the app version that uses it.
-- No existing data is changed: older receipt rows keep lot_no empty.
-- Safe to run more than once.
-- ====================================================================

ALTER TABLE public.raw_material_receipt_items
    ADD COLUMN IF NOT EXISTS lot_no TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_receipt_items_lot_no
    ON public.raw_material_receipt_items (lot_no);

-- The app proposes the number. If two users save at the same moment and propose the same one,
-- the second row gets the next free number instead of failing to save.
CREATE OR REPLACE FUNCTION public.trg_receipt_item_lot_no()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.lot_no IS NOT NULL THEN
        -- one lot number is checked at a time, until the saving transaction ends
        PERFORM pg_advisory_xact_lock(hashtext('raw_material_receipt_items.lot_no'));
        IF EXISTS (SELECT 1 FROM public.raw_material_receipt_items WHERE lot_no = NEW.lot_no) THEN
            SELECT 'LOT-' || CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END
            INTO NEW.lot_no
            FROM (
                SELECT COALESCE(MAX(substring(lot_no from '^LOT-(\d+)$')::int), 0) + 1 AS n
                FROM public.raw_material_receipt_items
            ) next_no;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS receipt_item_lot_no ON public.raw_material_receipt_items;
CREATE TRIGGER receipt_item_lot_no
    BEFORE INSERT ON public.raw_material_receipt_items
    FOR EACH ROW EXECUTE FUNCTION public.trg_receipt_item_lot_no();

-- Make the new column visible to the API immediately.
NOTIFY pgrst, 'reload schema';
