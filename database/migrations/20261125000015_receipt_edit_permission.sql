-- ====================================================================
-- JAY POLYMERS ERP - MIGRATION 15: MATERIAL RECEIPTS "EDIT" PERMISSION
--
-- Editing a Draft receipt used to follow "Create". It now follows "Edit".
-- To keep every saved role working exactly as before, any role that already
-- has Create on Material Receipts is given Edit as well. An Admin can then
-- untick Edit in the Permission Matrix if a role should only create.
--
-- Built-in roles (permissions NULL) are not touched.
-- Safe to run more than once.
-- ====================================================================

UPDATE public.app_roles
SET permissions = jsonb_set(
        permissions,
        '{rm-receipts}',
        (permissions -> 'rm-receipts') || '"canEdit"'::jsonb
    ),
    updated_at = timezone('utc'::text, now())
WHERE permissions IS NOT NULL
  AND jsonb_typeof(permissions -> 'rm-receipts') = 'array'
  AND (permissions -> 'rm-receipts') ? 'canCreate'
  AND NOT ((permissions -> 'rm-receipts') ? 'canEdit');
