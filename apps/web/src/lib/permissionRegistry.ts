import type { PermissionMatrix, RoleRecord } from '../types';
import { normalizeMatrix } from './permissionCatalog';

/**
 * Holds the permission matrices loaded from the Role Master so the (synchronous) PermissionService can
 * look them up from anywhere without every screen having to be rewritten.
 *
 * A role that is not in here (or whose matrix is null) simply uses the built-in rules.
 */
const matrices = new Map<string, PermissionMatrix>();

export const PermissionRegistry = {
  /** Replace everything with the latest roles from the database. */
  setRoles(roles: RoleRecord[]): void {
    matrices.clear();
    roles.forEach((r) => {
      // Admin is always built in and locked; roles without an explicit matrix use the built-in rules
      if (r.name === 'Admin' || !r.permissions) return;
      matrices.set(r.name, normalizeMatrix(r.permissions));
    });
  },

  getMatrix(role: string): PermissionMatrix | null {
    return matrices.get(role) ?? null;
  },

  clear(): void {
    matrices.clear();
  }
};
