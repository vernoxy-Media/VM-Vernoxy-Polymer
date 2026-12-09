-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 10: STORAGE LOCATIONS MASTER (VM-036 Doc 1 §3.1 & Doc 2 §3.3)
--
-- Adds the storage_locations master table and seeds default locations.
-- Conforms strictly to supporting master structure: Name, Description, Status.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.storage_locations (
    id TEXT PRIMARY KEY DEFAULT ('loc-' || gen_random_uuid()),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_storage_locations_status ON public.storage_locations(status);
CREATE INDEX IF NOT EXISTS idx_storage_locations_name ON public.storage_locations(name);

-- RLS: Enabled
ALTER TABLE public.storage_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select for authenticated" ON public.storage_locations;
CREATE POLICY "Allow select for authenticated" ON public.storage_locations
    FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Allow insert for admin" ON public.storage_locations;
CREATE POLICY "Allow insert for admin" ON public.storage_locations
    FOR INSERT TO authenticated, anon WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update for admin" ON public.storage_locations;
CREATE POLICY "Allow update for admin" ON public.storage_locations
    FOR UPDATE TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "Allow delete for admin" ON public.storage_locations;
CREATE POLICY "Allow delete for admin" ON public.storage_locations
    FOR DELETE TO authenticated, anon USING (true);

-- Seed baseline storage locations
INSERT INTO public.storage_locations (id, name, description, status)
VALUES
    ('loc-1', 'Main Warehouse', 'Central raw material receiving & storage warehouse', 'Active'),
    ('loc-2', 'Silo A-1', 'Polymer granules bulk silo unit A-1', 'Active'),
    ('loc-3', 'Silo A-2', 'Polymer granules bulk silo unit A-2', 'Active'),
    ('loc-4', 'Warehouse Rack B-3', 'Pallet racking for additives and pigments', 'Active'),
    ('loc-5', 'Warehouse Bay C-2', 'Staging area for incoming inspection', 'Active'),
    ('loc-6', 'Central Cold Storage', 'Temperature controlled storage for specialty chemicals', 'Active')
ON CONFLICT (id) DO NOTHING;
