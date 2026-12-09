-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 14: DISPATCH "EDIT" PERMISSION
--
-- The Permission Matrix had no Edit column for Dispatch Management; editing a
-- Draft dispatch followed "Create". Edit is now its own permission.
--
-- To keep every saved role working exactly as before, any role that already
-- has Create on Dispatch Management is given Edit as well. An Admin can then
-- untick Edit in the Permission Matrix if a role should only create.
--
-- Built-in roles (permissions NULL) are not touched: Admin and Dispatch Team
-- keep Edit through the built-in rules.
-- Safe to run more than once.
-- ====================================================================

UPDATE public.app_roles
SET permissions = jsonb_set(
        permissions,
        '{dispatches}',
        (permissions -> 'dispatches') || '"canEdit"'::jsonb
    ),
    updated_at = timezone('utc'::text, now())
WHERE permissions IS NOT NULL
  AND jsonb_typeof(permissions -> 'dispatches') = 'array'
  AND (permissions -> 'dispatches') ? 'canCreate'
  AND NOT ((permissions -> 'dispatches') ? 'canEdit');
