import { supabase, isDatabaseConfigured } from '../../lib/database';
import { apiRequest, isApiMode } from '../../lib/apiClient';
import { PermissionMatrix, RoleRecord } from '../../types';
import { mapRoleFromDb } from './mappers';
import { normalizeMatrix } from '../../lib/permissionCatalog';

type Result = { success: boolean; role?: RoleRecord; error?: string };

const MIGRATION_HINT =
  'The Role Master table is not set up yet. Run database/migrations/20261030000012_role_master.sql in the database first.';

const isMissingTable = (err: any) =>
  err?.code === '42P01' ||
  err?.code === 'PGRST205' ||
  /app_roles/i.test(err?.message || '') && /not exist|find the table|schema cache/i.test(err?.message || '');

export const rolesApi = {
  /**
   * All roles. Returns [] when the Role Master table is not there yet, so the app keeps working
   * with the five built-in roles exactly as before.
   */
  async getRoles(): Promise<RoleRecord[]> {
    if (isApiMode()) {
      const { status, json } = await apiRequest('/roles', { method: 'GET' });
      if (status !== 200) return [];
      return ((json?.roles as any[]) || []).map(mapRoleFromDb);
    }
    if (!isDatabaseConfigured()) return [];

    const { data, error } = await supabase.from('app_roles').select('*').order('name');
    if (error) {
      if (!isMissingTable(error)) console.warn('Could not fetch app_roles:', error.message);
      return [];
    }
    return (data || []).map(mapRoleFromDb);
  },

  async createRole(input: {
    name: string;
    description?: string;
    permissions: PermissionMatrix;
  }): Promise<Result> {
    const name = input.name.trim();
    const body = {
      name,
      description: input.description?.trim() || null,
      permissions: normalizeMatrix(input.permissions)
    };

    if (isApiMode()) {
      const { status, json } = await apiRequest('/roles', { method: 'POST', body });
      if (status === 201 && json?.role) return { success: true, role: mapRoleFromDb(json.role) };
      return { success: false, error: json?.error?.message || 'Failed to create the role on the server' };
    }
    if (!isDatabaseConfigured()) return { success: false, error: 'Database is not connected.' };

    const { data, error } = await supabase
      .from('app_roles')
      .insert({ ...body, is_system: false, status: 'Active' })
      .select()
      .single();
    if (error) {
      if (isMissingTable(error)) return { success: false, error: MIGRATION_HINT };
      if (error.code === '23505' || /duplicate|unique/i.test(error.message)) {
        return { success: false, error: 'A role with this name already exists' };
      }
      return { success: false, error: error.message };
    }
    return { success: true, role: mapRoleFromDb(data) };
  },

  /**
   * Update description, status and/or permissions. `permissions: null` resets a built-in role to its
   * built-in rules. The name never changes (users point at it).
   */
  async updateRole(
    id: string,
    updates: { description?: string; status?: 'Active' | 'Inactive'; permissions?: PermissionMatrix | null }
  ): Promise<Result> {
    const body: Record<string, unknown> = {};
    if (updates.description !== undefined) body.description = updates.description.trim() || null;
    if (updates.status !== undefined) body.status = updates.status;
    if (updates.permissions !== undefined) {
      body.permissions = updates.permissions === null ? null : normalizeMatrix(updates.permissions);
    }

    if (isApiMode()) {
      const { status, json } = await apiRequest(`/roles/${id}`, { method: 'PATCH', body });
      if (status >= 200 && status < 300 && json?.role) return { success: true, role: mapRoleFromDb(json.role) };
      return { success: false, error: json?.error?.message || 'Failed to update the role on the server' };
    }
    if (!isDatabaseConfigured()) return { success: false, error: 'Database is not connected.' };

    const { data, error } = await supabase
      .from('app_roles')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) {
      if (isMissingTable(error)) return { success: false, error: MIGRATION_HINT };
      return { success: false, error: error.message };
    }
    return { success: true, role: mapRoleFromDb(data) };
  },

  async deleteRole(id: string): Promise<{ success: boolean; error?: string }> {
    if (isApiMode()) {
      const { status, json } = await apiRequest(`/roles/${id}`, { method: 'DELETE' });
      if (status >= 200 && status < 300) return { success: true };
      return { success: false, error: json?.error?.message || 'Failed to delete the role on the server' };
    }
    if (!isDatabaseConfigured()) return { success: false, error: 'Database is not connected.' };

    const { error } = await supabase.from('app_roles').delete().eq('id', id);
    if (error) {
      if (error.code === '23503' || /foreign key|violates/i.test(error.message)) {
        return { success: false, error: 'This role is assigned to users. Reassign them first.' };
      }
      return { success: false, error: error.message };
    }
    return { success: true };
  }
};
