-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 12: ROLE MASTER & PERMISSION MATRIX
--
-- Adds the app_roles table (role master + its permission matrix) and lets
-- app_users.role point at any role in it, not only the original five.
--
-- Backwards compatible by design:
--   * The 5 built-in roles are seeded with permissions = NULL, which means
--     "use the built-in rules exactly as they were". Nothing changes until an
--     Admin edits a role's matrix in User Management > Permission Matrix.
--   * Admin always keeps full access and cannot be edited or deleted.
--   * Existing users keep their current role untouched.
--
-- permissions JSON shape: { "<module>": ["canView", "canCreate", ...], ... }
-- Safe to run more than once.
-- ====================================================================

-- 1. Role master
CREATE TABLE IF NOT EXISTS public.app_roles (
    id TEXT PRIMARY KEY DEFAULT ('role-' || gen_random_uuid()),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    permissions JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Seed the five built-in roles (permissions NULL = built-in rules)
INSERT INTO public.app_roles (id, name, description, is_system, status, permissions)
VALUES
    ('role-admin', 'Admin', 'Full access to every module, users, roles and system settings.', TRUE, 'Active', NULL),
    ('role-store', 'Purchase / Store User', 'Raw materials, supplier and material receipts.', TRUE, 'Active', NULL),
    ('role-production', 'Production Manager', 'Grades, recipes, production batches and material issue.', TRUE, 'Active', NULL),
    ('role-sales', 'Sales User', 'Customers, enquiries and sales orders.', TRUE, 'Active', NULL),
    ('role-dispatch', 'Dispatch Team', 'Dispatch of finished goods against sales orders.', TRUE, 'Active', NULL)
ON CONFLICT (name) DO NOTHING;

-- 3. Users may now hold any role from the master. The old fixed list is replaced by a foreign key,
--    which also stops a role that still has users from being deleted.
ALTER TABLE public.app_users DROP CONSTRAINT IF EXISTS app_users_role_check;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'app_users_role_fkey'
    ) THEN
        ALTER TABLE public.app_users
            ADD CONSTRAINT app_users_role_fkey
            FOREIGN KEY (role) REFERENCES public.app_roles(name);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_app_roles_status ON public.app_roles(status);

-- 4. Row level security (same open policies the other app tables use in direct mode;
--    migration 07 removes them again when the API server is the only gateway)
ALTER TABLE public.app_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select for app_roles" ON public.app_roles;
CREATE POLICY "Allow select for app_roles" ON public.app_roles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert for app_roles" ON public.app_roles;
CREATE POLICY "Allow insert for app_roles" ON public.app_roles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update for app_roles" ON public.app_roles;
CREATE POLICY "Allow update for app_roles" ON public.app_roles FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow delete for app_roles" ON public.app_roles;
CREATE POLICY "Allow delete for app_roles" ON public.app_roles FOR DELETE USING (true);

NOTIFY pgrst, 'reload schema';

-- ====================================================================
-- ROLLBACK (only if no custom role is in use by any user)
-- ====================================================================
-- ALTER TABLE public.app_users DROP CONSTRAINT IF EXISTS app_users_role_fkey;
-- ALTER TABLE public.app_users ADD CONSTRAINT app_users_role_check CHECK (role IN (
--   'Admin','Purchase / Store User','Production Manager','Sales User','Dispatch Team'));
-- DROP TABLE IF EXISTS public.app_roles;
