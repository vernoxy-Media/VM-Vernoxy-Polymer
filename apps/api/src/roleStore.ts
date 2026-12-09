import { db } from './supabase.js';
import { normalizeMatrix, type PermissionMatrix } from './rolePermissions.js';

export interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  status: 'Active' | 'Inactive';
  permissions: PermissionMatrix | null;
  created_at?: string;
  updated_at?: string;
}

export const BUILT_IN_ROLE_NAMES = ['Admin', 'Purchase / Store User', 'Production Manager', 'Sales User', 'Dispatch Team'];

// Roles are read on every request that needs a permission check, so keep them for a few seconds.
// Saving a role clears the cache, so an Admin's change is effective immediately on this server.
const TTL_MS = 15_000;
let cache: { at: number; rows: RoleRow[]; tableMissing: boolean } | null = null;

export const invalidateRoleCache = (): void => {
  cache = null;
};

const isMissingTable = (err: { code?: string; message?: string } | null) =>
  !!err && (err.code === '42P01' || err.code === 'PGRST205' || /app_roles/i.test(err.message || '') && /not exist|schema cache/i.test(err.message || ''));

/**
 * All roles. When the Role Master table has not been created yet, returns an empty list and the server keeps
 * using the built-in role rules. Any other database error is thrown so permissions fail closed instead of
 * silently falling back to rules that may be more generous than what the Admin configured.
 */
export const loadRoles = async (): Promise<{ rows: RoleRow[]; tableMissing: boolean }> => {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;
  const { data, error } = await db.from('app_roles').select('*').order('name');
  if (error) {
    if (isMissingTable(error)) {
      cache = { at: Date.now(), rows: [], tableMissing: true };
      return cache;
    }
    throw new Error(`Could not read roles: ${error.message}`);
  }
  cache = { at: Date.now(), rows: (data || []) as RoleRow[], tableMissing: false };
  return cache;
};

/**
 * The saved permission matrix of a role, or null when the built-in rules apply
 * (Admin, built-in roles that were never edited, or Role Master not set up).
 */
export const getRoleMatrix = async (roleName: string): Promise<PermissionMatrix | null> => {
  if (roleName === 'Admin') return null;
  const { rows } = await loadRoles();
  const row = rows.find((r) => r.name === roleName);
  return row && row.permissions ? normalizeMatrix(row.permissions) : null;
};

/** Can this role name be given to a user? (Active role from Role Master, or one of the 5 built-ins if it is not set up.) */
export const checkAssignableRole = async (name: unknown): Promise<{ ok: true } | { ok: false; message: string }> => {
  if (typeof name !== 'string' || !name.trim()) return { ok: false, message: 'A role is required' };
  const { rows, tableMissing } = await loadRoles();
  if (tableMissing || rows.length === 0) {
    return BUILT_IN_ROLE_NAMES.includes(name)
      ? { ok: true }
      : { ok: false, message: `Invalid role. Allowed roles: ${BUILT_IN_ROLE_NAMES.join(', ')}` };
  }
  const row = rows.find((r) => r.name === name);
  if (!row) return { ok: false, message: `Unknown role "${name}"` };
  if (row.status !== 'Active') return { ok: false, message: `The role "${name}" is inactive and cannot be assigned` };
  return { ok: true };
};

export const publicRole = (row: RoleRow) => ({
  id: row.id,
  name: row.name,
  description: row.description || undefined,
  is_system: row.is_system,
  status: row.status,
  permissions: row.permissions
});
