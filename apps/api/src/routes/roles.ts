import { Router } from 'express';
import { db } from '../supabase.js';
import { requireAuth, requireRole } from '../auth.js';
import { normalizeMatrix } from '../rolePermissions.js';
import { invalidateRoleCache, loadRoles, publicRole, type RoleRow } from '../roleStore.js';

export const rolesRouter = Router();
rolesRouter.use(requireAuth);

const MIGRATION_HINT = 'Role Master is not set up. Run database/migrations/20261030000012_role_master.sql first.';

// Any signed-in user may read the roles: the browser needs the permission matrix to show the right screens.
rolesRouter.get('/', async (_req, res) => {
  try {
    const { rows } = await loadRoles();
    res.json({ roles: rows.map(publicRole) });
  } catch (e: any) {
    res.status(503).json({ error: { message: e.message } });
  }
});

rolesRouter.post('/', requireRole('Admin'), async (req, res) => {
  try {
    const { rows, tableMissing } = await loadRoles();
    if (tableMissing) {
      res.status(400).json({ error: { message: MIGRATION_HINT } });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const description = req.body?.description ? String(req.body.description).trim().slice(0, 250) : null;
    if (name.length < 2 || name.length > 50) {
      res.status(400).json({ error: { message: 'Role name must be 2 to 50 characters' } });
      return;
    }
    if (rows.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
      res.status(400).json({ error: { message: 'A role with this name already exists' } });
      return;
    }
    const { data, error } = await db
      .from('app_roles')
      .insert({ name, description, is_system: false, status: 'Active', permissions: normalizeMatrix(req.body?.permissions) })
      .select('*')
      .single();
    invalidateRoleCache();
    if (error) {
      res.status(400).json({ error: { message: error.message } });
      return;
    }
    res.status(201).json({ role: publicRole(data as RoleRow) });
  } catch (e: any) {
    res.status(503).json({ error: { message: e.message } });
  }
});

rolesRouter.patch('/:id', requireRole('Admin'), async (req, res) => {
  try {
    const { rows } = await loadRoles();
    const existing = rows.find((r) => r.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: { message: 'Role not found' } });
      return;
    }
    if (existing.name === 'Admin') {
      res.status(400).json({ error: { message: 'The Admin role always has full access and cannot be changed' } });
      return;
    }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const { description, status, permissions } = req.body || {};

    if (description !== undefined) updates.description = description ? String(description).trim().slice(0, 250) : null;

    if (status !== undefined) {
      if (!['Active', 'Inactive'].includes(status)) {
        res.status(400).json({ error: { message: 'Status must be Active or Inactive' } });
        return;
      }
      if (status === 'Inactive') {
        const { count } = await db
          .from('app_users')
          .select('id', { count: 'exact', head: true })
          .eq('role', existing.name)
          .eq('status', 'Active');
        if ((count || 0) > 0) {
          res.status(400).json({ error: { message: `${count} active user(s) still use this role. Reassign them first.` } });
          return;
        }
      }
      updates.status = status;
    }

    if (permissions !== undefined) {
      if (permissions === null) {
        // Only built-in roles can go back to "built-in rules"; a custom role has nothing to go back to
        if (!existing.is_system) {
          res.status(400).json({ error: { message: 'Only built-in roles can be reset to their defaults' } });
          return;
        }
        updates.permissions = null;
      } else {
        updates.permissions = normalizeMatrix(permissions);
      }
    }

    const { data, error } = await db.from('app_roles').update(updates).eq('id', existing.id).select('*').single();
    invalidateRoleCache();
    if (error) {
      res.status(400).json({ error: { message: error.message } });
      return;
    }
    res.json({ role: publicRole(data as RoleRow) });
  } catch (e: any) {
    res.status(503).json({ error: { message: e.message } });
  }
});

rolesRouter.delete('/:id', requireRole('Admin'), async (req, res) => {
  try {
    const { rows } = await loadRoles();
    const existing = rows.find((r) => r.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: { message: 'Role not found' } });
      return;
    }
    if (existing.is_system) {
      res.status(400).json({ error: { message: 'Built-in roles cannot be deleted' } });
      return;
    }
    const { count } = await db.from('app_users').select('id', { count: 'exact', head: true }).eq('role', existing.name);
    if ((count || 0) > 0) {
      res.status(400).json({ error: { message: `${count} user(s) are assigned to this role. Reassign them first.` } });
      return;
    }
    const { error } = await db.from('app_roles').delete().eq('id', existing.id);
    invalidateRoleCache();
    if (error) {
      res.status(400).json({ error: { message: error.message } });
      return;
    }
    res.json({ success: true });
  } catch (e: any) {
    res.status(503).json({ error: { message: e.message } });
  }
});
