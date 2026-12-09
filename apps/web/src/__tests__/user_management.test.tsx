import { describe, it, expect, beforeEach, vi } from 'vitest';

// In-memory stand-in for the app_users database table
const { table, fakeSupabase } = vi.hoisted(() => {
  const table: any[] = [];
  const dup = (email: string, exceptId?: string) =>
    table.some((r) => r.email.toLowerCase() === email.toLowerCase() && r.id !== exceptId);
  const fakeSupabase = {
    from: () => {
      let op = 'select';
      let payload: any;
      let idEq: string | undefined;
      const b: any = {
        select: () => b,
        order: () => b,
        insert: (p: any) => ((op = 'insert'), (payload = p), b),
        update: (p: any) => ((op = 'update'), (payload = p), b),
        eq: (_c: string, v: string) => ((idEq = v), b),
        ilike: (_c: string, v: string) => ((idEq = v), b),
        single: () => b,
        maybeSingle: () => {
          op = 'maybeSingle';
          return b;
        },
        then: (res: any, rej: any) => {
          let out: any;
          if (op === 'insert') {
            if (dup(payload.email)) out = { data: null, error: { code: '23505', message: 'duplicate key' } };
            else {
              const row = { ...payload, id: payload.id || `usr-${table.length + 100}` };
              table.push(row);
              out = { data: row, error: null };
            }
          } else if (op === 'update') {
            const row = table.find((r) => r.id === idEq);
            if (!row) out = { data: null, error: { message: 'not found' } };
            else if (payload.email && dup(payload.email, idEq)) out = { data: null, error: { code: '23505', message: 'duplicate key' } };
            else out = { data: Object.assign(row, payload), error: null };
          } else if (op === 'maybeSingle') {
            const row = table.find((r) => r.id === idEq || (r.email && r.email.toLowerCase() === (idEq || '').toLowerCase()));
            out = { data: row || null, error: null };
          } else out = { data: table, error: null };
          return Promise.resolve(out).then(res, rej);
        }
      };
      return b;
    }
  };
  return { table, fakeSupabase };
});

vi.mock('../lib/database', () => ({
  supabase: fakeSupabase,
  isDatabaseConfigured: () => true
}));
vi.mock('../lib/apiClient', () => ({
  apiRequest: vi.fn(),
  isApiMode: () => false,
  setToken: vi.fn()
}));

import { PermissionService } from '../lib/permissions';
import { usersApi } from '../services/api/usersApi';
import { INITIAL_USERS } from '../lib/storage';
import { mapUserToDb } from '../services/api/mappers';

const dbUsers = () => usersApi.getUsers();

describe('User Management Module', () => {
  beforeEach(() => {
    localStorage.clear();
    table.length = 0;
    table.push(...INITIAL_USERS.map((u) => mapUserToDb(u)));
  });

  describe('Access Control & Permissions', () => {
    it('grants access to user management exclusively to Admin', () => {
      expect(PermissionService.canAccessTab('Admin', 'users')).toBe(true);
      expect(PermissionService.canAccessTab('Purchase / Store User', 'users')).toBe(false);
      expect(PermissionService.canAccessTab('Production Manager', 'users')).toBe(false);
      expect(PermissionService.canAccessTab('Sales User', 'users')).toBe(false);
      expect(PermissionService.canAccessTab('Dispatch Team', 'users')).toBe(false);
    });

    it('authenticates admin with valid credentials', async () => {
      const authSuccess = await usersApi.authenticate('admin@jaypolymers.com', 'admin123');
      expect(authSuccess.success).toBe(true);
      expect(authSuccess.user?.email).toBe('admin@jaypolymers.com');
      expect(authSuccess.user?.role).toBe('Admin');

      const authFail = await usersApi.authenticate('admin@jaypolymers.com', 'wrongpassword');
      expect(authFail.success).toBe(false);
      expect(authFail.error).toMatch(/incorrect password/i);
    });
  });

  describe('User Validation & Creation', () => {
    it('validates mandatory fields on user creation', async () => {
      // Missing name
      const res1 = await usersApi.createUserDetailed({
        name: '',
        email: 'test@jaypolymers.com',
        role: 'Sales User',
        password: 'password123'
      });
      expect(res1.success).toBe(false);
      expect(res1.error).toMatch(/full name is required/i);

      // Invalid email
      const res2 = await usersApi.createUserDetailed({
        name: 'Test Person',
        email: 'invalid-email',
        role: 'Sales User',
        password: 'password123'
      });
      expect(res2.success).toBe(false);
      expect(res2.error).toMatch(/valid email/i);

      // Weak password (< 8 chars)
      const res3 = await usersApi.createUserDetailed({
        name: 'Test Person',
        email: 'test@jaypolymers.com',
        role: 'Sales User',
        password: 'short'
      });
      expect(res3.success).toBe(false);
      expect(res3.error).toMatch(/at least 8 characters/i);

      // Missing role
      const res4 = await usersApi.createUserDetailed({
        name: 'Test Person',
        email: 'test@jaypolymers.com',
        role: '' as any,
        password: 'password123'
      });
      expect(res4.success).toBe(false);
      expect(res4.error).toMatch(/role is required/i);
    });

    it('creates a new user successfully and auto-generates avatar initials', async () => {
      const res = await usersApi.createUserDetailed({
        name: 'Sunil Verma',
        email: 'sunil.verma@jaypolymers.com',
        role: 'Production Manager',
        password: 'securePassword123'
      });

      expect(res.success).toBe(true);
      expect(res.user).toBeDefined();
      expect(res.user?.name).toBe('Sunil Verma');
      expect(res.user?.email).toBe('sunil.verma@jaypolymers.com');
      expect(res.user?.avatar).toBe('SV');
      expect(res.user?.role).toBe('Production Manager');
      expect(res.user?.status).toBe('Active');

      // Saved in the database, and not in browser storage
      const users = await dbUsers();
      expect(users.some((u) => u.email === 'sunil.verma@jaypolymers.com')).toBe(true);
      expect(JSON.stringify(Object.entries(localStorage))).not.toContain('sunil.verma');
    });

    it('prevents duplicate user emails', async () => {
      const res1 = await usersApi.createUserDetailed({
        name: 'Duplicate Check',
        email: 'admin@jaypolymers.com', // Already in INITIAL_USERS
        role: 'Sales User',
        password: 'securePassword123'
      });

      expect(res1.success).toBe(false);
      expect(res1.error).toMatch(/already exists/i);
    });
  });

  describe('User Editing & Status Management', () => {
    it('updates user role and details', async () => {
      const users = await dbUsers();
      const targetUser = users.find((u) => u.email === 'sales@jaypolymers.com')!;

      const res = await usersApi.updateUser(targetUser.id, {
        name: 'Ankit Patel Updated',
        role: 'Dispatch Team'
      });

      expect(res.success).toBe(true);
      expect(res.user?.name).toBe('Ankit Patel Updated');
      expect(res.user?.role).toBe('Dispatch Team');

      // Verify persisted in the database
      const refreshedUsers = await dbUsers();
      const updatedUser = refreshedUsers.find((u) => u.id === targetUser.id);
      expect(updatedUser?.name).toBe('Ankit Patel Updated');
      expect(updatedUser?.role).toBe('Dispatch Team');
    });

    it('deactivates and reactivates a user without deleting them', async () => {
      const users = await dbUsers();
      const targetUser = users.find((u) => u.email === 'store@jaypolymers.com')!;

      // Deactivate
      const deactRes = await usersApi.toggleUserStatus(targetUser.id, 'Inactive');
      expect(deactRes.success).toBe(true);
      expect(deactRes.user?.status).toBe('Inactive');

      // Record still exists in the database
      let refreshed = await dbUsers();
      let found = refreshed.find((u) => u.id === targetUser.id);
      expect(found).toBeDefined();
      expect(found?.status).toBe('Inactive');

      // Reactivate
      const reactRes = await usersApi.toggleUserStatus(targetUser.id, 'Active');
      expect(reactRes.success).toBe(true);
      expect(reactRes.user?.status).toBe('Active');

      refreshed = await dbUsers();
      found = refreshed.find((u) => u.id === targetUser.id);
      expect(found?.status).toBe('Active');
    });

    it('updates password when requested', async () => {
      const users = await dbUsers();
      const targetUser = users.find((u) => u.email === 'dispatch@jaypolymers.com')!;

      const res = await usersApi.updateUser(targetUser.id, {
        password: 'brandNewPassword2026'
      });

      expect(res.success).toBe(true);
      expect(res.user?.password).toBe('brandNewPassword2026');
    });

    it('enforces email uniqueness when updating existing user', async () => {
      const users = await dbUsers();
      const targetUser = users.find((u) => u.email === 'sales@jaypolymers.com')!;

      // Attempt to change sales email to admin email
      const res = await usersApi.updateUser(targetUser.id, {
        email: 'admin@jaypolymers.com'
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/already exists/i);
    });
  });
});
