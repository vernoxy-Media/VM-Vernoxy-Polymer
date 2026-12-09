-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 13: NOV 2026 CHANGE REQUEST
--
--   * Supplier Master: material categories the supplier can supply
--   * Customer Master: additional contacts and locations (the existing contact and
--     address columns stay and ARE the Primary Contact / Primary Address & Location)
--   * Material Receipt: optional Material Category
--   * Raw Material: item type (Glass Fibre). The Lot No shown in the list is derived from approved receipts
--   * Grade Master: Filler % (glass)
--   * Formulation (BOM) F1 / F2 feeder logic on the existing grade_recipes screen
--
-- 100% additive and safe to run more than once:
--   - every new column is nullable or has a default, so existing rows and screens keep working
--   - no table, column or constraint is dropped; one CHECK is only loosened (see section 6)
--   - existing recipes keep formula_type = 'QUANTITY' and run through the old code path unchanged
-- ====================================================================

-- 1. Supplier Master: raw material categories supplied (array of raw_material_categories.id)
ALTER TABLE public.suppliers
    ADD COLUMN IF NOT EXISTS material_category_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 2. Customer Master: extra contacts / locations (primary ones stay in the existing columns)
ALTER TABLE public.customers
    ADD COLUMN IF NOT EXISTS additional_contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS additional_locations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. Material Receipt: optional category
ALTER TABLE public.raw_material_receipts
    ADD COLUMN IF NOT EXISTS material_category_id TEXT;

-- 4. Raw Material: item type (Glass Fibre marker used by the formulation)
ALTER TABLE public.raw_materials
    ADD COLUMN IF NOT EXISTS item_type TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'raw_materials_item_type_check') THEN
        ALTER TABLE public.raw_materials
            ADD CONSTRAINT raw_materials_item_type_check
            CHECK (item_type IS NULL OR item_type IN ('GLASS_FIBRE'));
    END IF;
END $$;

-- 5. Grade Master: Filler % (glass). Optional.
ALTER TABLE public.grades
    ADD COLUMN IF NOT EXISTS filler_percent NUMERIC(6, 3);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grades_filler_percent_check') THEN
        ALTER TABLE public.grades
            ADD CONSTRAINT grades_filler_percent_check
            CHECK (filler_percent IS NULL OR (filler_percent >= 0 AND filler_percent <= 100));
    END IF;
END $$;

-- 6. Formulation (BOM) header / lines
--    formula_type 'QUANTITY' = the existing kg-quantity recipe (all current rows)
--    formula_type 'F1F2'     = new % of F1 recipe
--    The legacy status column (Draft / Active / Inactive) is kept in step with formula_status so batches,
--    activation and deactivate checks keep working exactly as before:
--      DRAFT, TRIAL -> Draft | APPROVED -> Active | OBSOLETE -> Inactive
ALTER TABLE public.grade_recipes
    ADD COLUMN IF NOT EXISTS formula_type TEXT NOT NULL DEFAULT 'QUANTITY',
    ADD COLUMN IF NOT EXISTS formula_no TEXT,
    ADD COLUMN IF NOT EXISTS formula_status TEXT,
    ADD COLUMN IF NOT EXISTS f1_pct NUMERIC(7, 3),
    ADD COLUMN IF NOT EXISTS f2_pct NUMERIC(7, 3),
    ADD COLUMN IF NOT EXISTS glass_item_id TEXT REFERENCES public.raw_materials(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS std_batch_kg NUMERIC(10, 3),
    ADD COLUMN IF NOT EXISTS std_output_kg_hr NUMERIC(10, 3),
    ADD COLUMN IF NOT EXISTS expected_yield_pct NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS reason_for_change TEXT,
    ADD COLUMN IF NOT EXISTS prepared_by TEXT,
    ADD COLUMN IF NOT EXISTS approved_by TEXT,
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grade_recipes_formula_type_check') THEN
        ALTER TABLE public.grade_recipes
            ADD CONSTRAINT grade_recipes_formula_type_check CHECK (formula_type IN ('QUANTITY', 'F1F2'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grade_recipes_formula_status_check') THEN
        ALTER TABLE public.grade_recipes
            ADD CONSTRAINT grade_recipes_formula_status_check
            CHECK (formula_status IS NULL OR formula_status IN ('DRAFT', 'TRIAL', 'APPROVED', 'OBSOLETE'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grade_recipes_f1_pct_check') THEN
        ALTER TABLE public.grade_recipes
            ADD CONSTRAINT grade_recipes_f1_pct_check
            CHECK (f1_pct IS NULL OR (f1_pct >= 0 AND f1_pct <= 100));
    END IF;
END $$;

ALTER TABLE public.grade_recipe_items
    ADD COLUMN IF NOT EXISTS feeder TEXT,
    ADD COLUMN IF NOT EXISTS pct_of_f1 NUMERIC(9, 3),
    ADD COLUMN IF NOT EXISTS pct_of_total NUMERIC(9, 4),
    ADD COLUMN IF NOT EXISTS qty_per_kg NUMERIC(12, 6),
    ADD COLUMN IF NOT EXISTS is_system_line BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS seq INTEGER;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grade_recipe_items_feeder_check') THEN
        ALTER TABLE public.grade_recipe_items
            ADD CONSTRAINT grade_recipe_items_feeder_check CHECK (feeder IS NULL OR feeder IN ('F1', 'F2'));
    END IF;
END $$;

-- The glass line of a grade with F1 = 100 has quantity 0. Only the lower bound is loosened
-- (> 0 becomes >= 0); the application still requires > 0 for every quantity recipe line.
DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.grade_recipe_items'::regclass
          AND contype = 'c'
          AND (conname = 'grade_recipe_items_quantity_check'
               OR pg_get_constraintdef(oid) ~* 'quantity >[[:space:]]*[(]?0')
    LOOP
        EXECUTE format('ALTER TABLE public.grade_recipe_items DROP CONSTRAINT %I', c.conname);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'grade_recipe_items_quantity_nonneg_check') THEN
        ALTER TABLE public.grade_recipe_items
            ADD CONSTRAINT grade_recipe_items_quantity_nonneg_check CHECK (quantity >= 0);
    END IF;
END $$;

-- 7. Server-side calculation for F1/F2 formulas (CR BR-03, BR-12, T-12).
--    Whatever the browser posts for F2 %, % of total and qty per kg is ignored and recomputed here.
--    Legacy 'QUANTITY' recipes are not touched at all.
CREATE OR REPLACE FUNCTION public.trg_recipe_f1f2_header()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.formula_type = 'F1F2' THEN
        IF NEW.f1_pct IS NULL THEN
            RAISE EXCEPTION 'F1 %% is required for a formulation.';
        END IF;
        NEW.f2_pct := ROUND(100 - NEW.f1_pct, 3);
        IF TG_OP = 'UPDATE' AND OLD.formula_type = 'F1F2' AND OLD.formula_status = 'APPROVED'
           AND NEW.f1_pct IS DISTINCT FROM OLD.f1_pct THEN
            RAISE EXCEPTION 'An approved formulation is locked. Copy it to a new version to change F1 %%.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recipe_f1f2_header ON public.grade_recipes;
CREATE TRIGGER recipe_f1f2_header
    BEFORE INSERT OR UPDATE ON public.grade_recipes
    FOR EACH ROW EXECUTE FUNCTION public.trg_recipe_f1f2_header();

CREATE OR REPLACE FUNCTION public.trg_recipe_f1f2_item()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    h RECORD;
BEGIN
    SELECT formula_type, formula_status, f1_pct, f2_pct
    INTO h
    FROM public.grade_recipes
    WHERE id = NEW.recipe_id;

    IF FOUND AND h.formula_type = 'F1F2' THEN
        IF TG_OP = 'UPDATE' AND h.formula_status = 'APPROVED'
           AND (NEW.pct_of_f1 IS DISTINCT FROM OLD.pct_of_f1) THEN
            RAISE EXCEPTION 'An approved formulation is locked. Copy it to a new version to change %% of F1.';
        END IF;
        IF NEW.feeder = 'F2' THEN
            NEW.pct_of_f1 := NULL;
            NEW.pct_of_total := ROUND(h.f2_pct, 4);
        ELSE
            NEW.feeder := 'F1';
            NEW.pct_of_total := ROUND(COALESCE(NEW.pct_of_f1, 0) * h.f1_pct / 100, 4);
        END IF;
        NEW.qty_per_kg := ROUND(NEW.pct_of_total / 100, 6);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS recipe_f1f2_item ON public.grade_recipe_items;
CREATE TRIGGER recipe_f1f2_item
    BEFORE INSERT OR UPDATE ON public.grade_recipe_items
    FOR EACH ROW EXECUTE FUNCTION public.trg_recipe_f1f2_item();

NOTIFY pgrst, 'reload schema';

-- ====================================================================
-- ROLLBACK
-- ====================================================================
-- DROP TRIGGER IF EXISTS recipe_f1f2_item ON public.grade_recipe_items;
-- DROP TRIGGER IF EXISTS recipe_f1f2_header ON public.grade_recipes;
-- DROP FUNCTION IF EXISTS public.trg_recipe_f1f2_item();
-- DROP FUNCTION IF EXISTS public.trg_recipe_f1f2_header();
-- ALTER TABLE public.grade_recipe_items DROP COLUMN IF EXISTS feeder, DROP COLUMN IF EXISTS pct_of_f1,
--   DROP COLUMN IF EXISTS pct_of_total, DROP COLUMN IF EXISTS qty_per_kg, DROP COLUMN IF EXISTS is_system_line,
--   DROP COLUMN IF EXISTS seq;
-- ALTER TABLE public.grade_recipes DROP COLUMN IF EXISTS formula_type, DROP COLUMN IF EXISTS formula_no,
--   DROP COLUMN IF EXISTS formula_status, DROP COLUMN IF EXISTS f1_pct, DROP COLUMN IF EXISTS f2_pct,
--   DROP COLUMN IF EXISTS glass_item_id, DROP COLUMN IF EXISTS std_batch_kg, DROP COLUMN IF EXISTS std_output_kg_hr,
--   DROP COLUMN IF EXISTS expected_yield_pct, DROP COLUMN IF EXISTS reason_for_change,
--   DROP COLUMN IF EXISTS prepared_by, DROP COLUMN IF EXISTS approved_by, DROP COLUMN IF EXISTS approved_at;
-- ALTER TABLE public.grades DROP COLUMN IF EXISTS filler_percent;
-- ALTER TABLE public.raw_materials DROP COLUMN IF EXISTS item_type;
-- ALTER TABLE public.raw_material_receipts DROP COLUMN IF EXISTS material_category_id;
-- ALTER TABLE public.customers DROP COLUMN IF EXISTS additional_contacts, DROP COLUMN IF EXISTS additional_locations;
-- ALTER TABLE public.suppliers DROP COLUMN IF EXISTS material_category_ids;
-- ====================================================================
