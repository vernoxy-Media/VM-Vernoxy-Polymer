-- ====================================================================
-- JAY POLYMERS ERP - DATABASE SCHEMA MIGRATION 04: USERS & AUTH
-- ====================================================================

-- 1. Create app_users table
CREATE TABLE IF NOT EXISTS public.app_users (
    id TEXT PRIMARY KEY DEFAULT ('usr-' || gen_random_uuid()),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (
        'Admin',
        'Purchase / Store User',
        'Production Manager',
        'Sales User',
        'Dispatch Team'
    )),
    avatar TEXT,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Enable Row Level Security (RLS) but allow authenticated & anon operations for application access
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow select for all app_users" ON public.app_users;
CREATE POLICY "Allow select for all app_users"
    ON public.app_users FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow insert for app_users" ON public.app_users;
CREATE POLICY "Allow insert for app_users"
    ON public.app_users FOR INSERT
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update for app_users" ON public.app_users;
CREATE POLICY "Allow update for app_users"
    ON public.app_users FOR UPDATE
    USING (true);

-- 3. Seed Default System Users
INSERT INTO public.app_users (id, name, email, password_hash, role, avatar, status)
VALUES
    ('usr-admin-1', 'Rajesh Sharma', 'admin@jaypolymers.com', 'admin123', 'Admin', 'RS', 'Active'),
    ('usr-sales-1', 'Ankit Patel', 'sales@jaypolymers.com', 'sales123', 'Sales User', 'AP', 'Active'),
    ('usr-prod-1', 'Vikram Singh', 'production@jaypolymers.com', 'prod123', 'Production Manager', 'VS', 'Active'),
    ('usr-store-1', 'Suresh Kumar', 'store@jaypolymers.com', 'store123', 'Purchase / Store User', 'SK', 'Active'),
    ('usr-dispatch-1', 'Mahesh Verma', 'dispatch@jaypolymers.com', 'dispatch123', 'Dispatch Team', 'MV', 'Active')
ON CONFLICT (email) DO UPDATE
SET
    name = EXCLUDED.name,
    password_hash = EXCLUDED.password_hash,
    role = EXCLUDED.role,
    avatar = EXCLUDED.avatar,
    status = EXCLUDED.status;
