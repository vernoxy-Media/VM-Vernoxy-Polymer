import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../supabase.js';
import { forgetAccount, requireAuth, requireRole } from '../auth.js';
import { checkAssignableRole } from '../roleStore.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

const generateAvatarInitials = (name: string): string => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return String(name || '').trim().slice(0, 2).toUpperCase() || 'U';
};

const publicUser = (row: any) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  avatar: row.avatar || undefined,
  status: row.status || 'Active'
});

// Password hashes never leave the server.
usersRouter.get('/', async (_req, res) => {
  const { data, error } = await db.from('app_users').select('id,name,email,role,avatar,status').order('created_at', { ascending: false }); // newest first
  if (error) {
    res.status(500).json({ error: { message: error.message } });
    return;
  }
  res.json({ users: (data || []).map(publicUser) });
});

usersRouter.post('/', requireRole('Admin'), async (req, res) => {
  const { name, email, password, role, avatar } = req.body || {};
  if (!name || !email || !password || !role) {
    res.status(400).json({ error: { message: 'name, email, password and a valid role are required' } });
    return;
  }
  const roleCheck = await checkAssignableRole(role);
  if (!roleCheck.ok) {
    res.status(400).json({ error: { message: roleCheck.message } });
    return;
  }
  if (String(password).length < 8) {
    res.status(400).json({ error: { message: 'Password must be at least 8 characters' } });
    return;
  }
  const { data, error } = await db
    .from('app_users')
    .insert({
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      password_hash: await bcrypt.hash(String(password), 10),
      role,
      avatar: avatar || generateAvatarInitials(name),
      status: 'Active'
    })
    .select('id,name,email,role,avatar,status')
    .single();
  if (error) {
    res.status(400).json({ error: { message: error.message } });
    return;
  }
  res.status(201).json({ user: publicUser(data) });
});

usersRouter.patch('/:id', requireRole('Admin'), async (req, res) => {
  const { id } = req.params;
  const { name, email, role, avatar, status, password } = req.body || {};

  const { data: existing, error: findError } = await db
    .from('app_users')
    .select('id,name,email,role,avatar,status')
    .eq('id', id)
    .single();

  if (findError || !existing) {
    res.status(404).json({ error: { message: 'User not found' } });
    return;
  }

  const updates: Record<string, any> = {
    updated_at: new Date().toISOString()
  };

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (!trimmedName) {
      res.status(400).json({ error: { message: 'User name cannot be empty' } });
      return;
    }
    updates.name = trimmedName;
    if (avatar === undefined && !existing.avatar) {
      updates.avatar = generateAvatarInitials(trimmedName);
    }
  }

  if (avatar !== undefined) {
    updates.avatar = String(avatar).trim() || generateAvatarInitials(updates.name || existing.name);
  }

  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({ error: { message: 'A valid email address is required' } });
      return;
    }
    if (cleanEmail !== existing.email.toLowerCase()) {
      const { data: dup } = await db
        .from('app_users')
        .select('id')
        .ilike('email', cleanEmail)
        .neq('id', id)
        .maybeSingle();

      if (dup) {
        res.status(400).json({ error: { message: 'A user with this email address already exists' } });
        return;
      }
      updates.email = cleanEmail;
    }
  }

  if (role !== undefined) {
    // Only checked when the role actually changes, so users on a since-deactivated role can still be edited
    if (role !== existing.role) {
      const roleCheck = await checkAssignableRole(role);
      if (!roleCheck.ok) {
        res.status(400).json({ error: { message: roleCheck.message } });
        return;
      }
    }
    if (existing.role === 'Admin' && role !== 'Admin') {
      if (req.user?.id === existing.id) {
        res.status(400).json({ error: { message: 'You cannot remove your own Admin role.' } });
        return;
      }
      const { count } = await db
        .from('app_users')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'Admin')
        .eq('status', 'Active');
      if ((count || 0) <= 1) {
        res.status(400).json({ error: { message: 'Cannot demote the last active Admin user.' } });
        return;
      }
    }
    updates.role = role;
  }

  if (status !== undefined) {
    if (!['Active', 'Inactive'].includes(status)) {
      res.status(400).json({ error: { message: 'Status must be Active or Inactive' } });
      return;
    }
    if (status === 'Inactive') {
      if (req.user?.id === existing.id) {
        res.status(400).json({ error: { message: 'You cannot deactivate your own account.' } });
        return;
      }
      if (existing.role === 'Admin') {
        const { count } = await db
          .from('app_users')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'Admin')
          .eq('status', 'Active');
        if ((count || 0) <= 1) {
          res.status(400).json({ error: { message: 'Cannot deactivate the last active Admin user.' } });
          return;
        }
      }
    }
    updates.status = status;
  }

  if (password !== undefined && password !== null && String(password).trim() !== '') {
    if (String(password).length < 8) {
      res.status(400).json({ error: { message: 'Password must be at least 8 characters' } });
      return;
    }
    updates.password_hash = await bcrypt.hash(String(password), 10);
  }

  const { data, error } = await db
    .from('app_users')
    .update(updates)
    .eq('id', id)
    .select('id,name,email,role,avatar,status')
    .single();

  if (error) {
    res.status(400).json({ error: { message: error.message } });
    return;
  }

  // a new role or status counts on this user's very next request
  forgetAccount(String(id));
  res.json({ user: publicUser(data) });
});
