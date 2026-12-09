import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';

// In-memory stand-in for the database (users, roles, audit log, ...)
const { tables, fakeSupabase, resetTables } = vi.hoisted(() => {
  const tables: Record<string, any[]> = { app_users: [], app_roles: [], audit_logs: [] };
  let seq = 0;
  const fakeSupabase = {
    from: (name: string) => {
      tables[name] = tables[name] || [];
      let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let payload: any;
      let head = false;
      let wantsCount = false;
      const filters: [string, any][] = [];
      let one = false;
      const match = (r: any) => filters.every(([c, v]) => r[c] === v);
      const b: any = {
        select: (_c?: string, opts?: any) => {
          if (opts?.head) head = true;
          if (opts?.count) wantsCount = true;
          return b;
        },
        order: () => b,
        insert: (p: any) => ((op = 'insert'), (payload = p), b),
        update: (p: any) => ((op = 'update'), (payload = p), b),
        delete: () => ((op = 'delete'), b),
        eq: (c: string, v: any) => (filters.push([c, v]), b),
        ilike: (c: string, v: any) => (filters.push([c, v]), b),
        single: () => ((one = true), b),
        maybeSingle: () => ((one = true), b),
        then: (res: any, rej: any) => {
          let out: any;
          if (op === 'insert') {
            const rows = (Array.isArray(payload) ? payload : [payload]).map((p) => ({ ...p, id: p.id || `${name}-${++seq}` }));
            if (name === 'app_roles' && rows.some((r) => tables.app_roles.some((x) => x.name.toLowerCase() === r.name.toLowerCase()))) {
              out = { data: null, error: { code: '23505', message: 'duplicate key value' } };
            } else {
              tables[name].push(...rows);
              out = { data: one ? rows[0] : rows, error: null };
            }
          } else if (op === 'update') {
            const rows = tables[name].filter(match);
            rows.forEach((r) => Object.assign(r, payload));
            out = { data: one ? rows[0] ?? null : rows, error: null };
          } else if (op === 'delete') {
            if (name === 'app_roles') {
              const target = tables.app_roles.find(match);
              if (target && tables.app_users.some((u) => u.role === target.name)) {
                out = { data: null, error: { code: '23503', message: 'violates foreign key constraint' } };
                return Promise.resolve(out).then(res, rej);
              }
            }
            tables[name] = tables[name].filter((r) => !match(r));
            out = { data: null, error: null };
          } else {
            const rows = tables[name].filter(match);
            out = head ? { data: null, count: rows.length, error: null } : { data: one ? rows[0] ?? null : rows, count: wantsCount ? rows.length : null, error: null };
          }
          return Promise.resolve(out).then(res, rej);
        }
      };
      return b;
    }
  };
  const resetTables = () => {
    Object.keys(tables).forEach((k) => (tables[k] = []));
    seq = 0;
  };
  return { tables, fakeSupabase, resetTables };
});

vi.mock('../lib/database', () => ({ supabase: fakeSupabase, isDatabaseConfigured: () => true }));
vi.mock('../lib/apiClient', () => ({
  apiRequest: vi.fn(),
  isApiMode: () => false,
  setToken: vi.fn(),
  clearToken: vi.fn(),
  getToken: () => null,
  UNAUTHORIZED_EVENT: 'jp:unauthorized'
}));

import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { UserManagementView } from '../features/users/UserManagementView';
import { PermissionService, BuiltInPermissionRules } from '../lib/permissions';
import { PermissionRegistry } from '../lib/permissionRegistry';
import { INITIAL_USERS, StorageService } from '../lib/storage';
import { mapUserToDb } from '../services/api/mappers';

const BUILT_IN_ROLES = [
  ['role-admin', 'Admin'],
  ['role-store', 'Purchase / Store User'],
  ['role-production', 'Production Manager'],
  ['role-sales', 'Sales User'],
  ['role-dispatch', 'Dispatch Team']
];

const mount = async () => {
  render(
    <ToastProvider>
      <AuthProvider>
        <UserManagementView />
      </AuthProvider>
    </ToastProvider>
  );
  await screen.findByRole('tab', { name: /roles/i });
};

const openTab = async (name: RegExp) => {
  fireEvent.click(screen.getByRole('tab', { name }));
};

const createRole = async (name: string) => {
  await openTab(/^roles$/i);
  fireEvent.click(await screen.findByRole('button', { name: /add role/i }));
  const nameInput = await screen.findByLabelText(/role name/i);
  fireEvent.change(nameInput, { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: /create role/i }));
  await screen.findByRole('heading', { name: /permission matrix/i });
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  PermissionRegistry.clear();
  resetTables();
  tables.app_users.push(...INITIAL_USERS.map((u) => mapUserToDb(u)));
  tables.app_roles.push(
    ...BUILT_IN_ROLES.map(([id, name]) => ({ id, name, description: `${name} role`, is_system: true, status: 'Active', permissions: null }))
  );
  StorageService.saveSessionUser(INITIAL_USERS.find((u) => u.role === 'Admin')!);
});

describe('Role Master', () => {
  it('lists the five built-in roles, marked Built-in, with their user counts', async () => {
    await mount();
    await openTab(/^roles$/i);
    for (const [, name] of BUILT_IN_ROLES) expect(await screen.findByText(name)).toBeTruthy();
    expect(screen.getAllByText('Built-in').filter((el) => el.tagName !== 'OPTION').length).toBe(5);
    // the Admin row has no deactivate / delete buttons
    expect(screen.queryByRole('button', { name: /deactivate admin/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /delete admin/i })).toBeNull();
  });

  it('creates a custom role and opens its Permission Matrix', async () => {
    await mount();
    await createRole('Quality Inspector');
    const saved = tables.app_roles.find((r) => r.name === 'Quality Inspector');
    expect(saved).toBeTruthy();
    expect(saved.is_system).toBe(false);
    expect(screen.getByRole('columnheader', { name: /quality inspector/i }).getAttribute('aria-current')).toBe('true');
  });

  it('refuses a duplicate role name', async () => {
    await mount();
    await openTab(/^roles$/i);
    fireEvent.click(await screen.findByRole('button', { name: /add role/i }));
    fireEvent.change(await screen.findByLabelText(/role name/i), { target: { value: 'sales user' } });
    fireEvent.click(screen.getByRole('button', { name: /create role/i }));
    expect(await screen.findByText(/already exists/i)).toBeTruthy();
    expect(tables.app_roles.length).toBe(5);
  });

  it('will not delete a built-in role or a role that still has users', async () => {
    await mount();
    await createRole('Quality Inspector');
    // give the role a user
    tables.app_users.push({ id: 'u-qi', name: 'Q I', email: 'qi@x.com', role: 'Quality Inspector', status: 'Active', password_hash: 'x' });
    await openTab(/^roles$/i);
    await screen.findByText('Quality Inspector');
    expect(screen.queryByRole('button', { name: /delete sales user/i })).toBeNull(); // built-in: no delete button
    cleanup();
    await mount();
    await openTab(/^roles$/i);
    fireEvent.click(await screen.findByRole('button', { name: /delete quality inspector/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^delete role$/i }));
    await waitFor(() => expect(tables.app_roles.some((r) => r.name === 'Quality Inspector')).toBe(true));
  });

  it('deletes an unused custom role', async () => {
    await mount();
    await createRole('Temp Role');
    await openTab(/^roles$/i);
    fireEvent.click(await screen.findByRole('button', { name: /delete temp role/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^delete role$/i }));
    await waitFor(() => expect(tables.app_roles.some((r) => r.name === 'Temp Role')).toBe(false));
  });
});

const pick = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const level = (label: string) => (screen.getByLabelText(label) as HTMLSelectElement).value;

describe('Permission Matrix', () => {
  it('assigns permissions to a custom role and they take effect', async () => {
    await mount();
    await createRole('Quality Inspector');

    expect(PermissionService.getCustomerPermission('Quality Inspector').canView).toBe(false);

    pick('Customers: Quality Inspector', 'edit'); // Edit = View + Create + Edit
    pick('Sales Orders: Quality Inspector', 'view');
    fireEvent.click(screen.getByRole('button', { name: /save permissions/i }));

    await waitFor(() =>
      expect(tables.app_roles.find((r) => r.name === 'Quality Inspector').permissions.customers).toEqual(['canView', 'canCreate', 'canEdit'])
    );
    const saved = tables.app_roles.find((r) => r.name === 'Quality Inspector').permissions;
    expect(saved['sales-orders']).toEqual(['canView']);
    expect(saved.batches).toEqual([]);

    // the permission service now follows the matrix
    await waitFor(() => expect(PermissionService.getCustomerPermission('Quality Inspector').canCreate).toBe(true));
    expect(PermissionService.getCustomerPermission('Quality Inspector').canEdit).toBe(true);
    expect(PermissionService.getCustomerPermission('Quality Inspector').canDeactivate).toBe(false);
    expect(PermissionService.canAccessTab('Quality Inspector', 'customers')).toBe(true);
    expect(PermissionService.canAccessTab('Quality Inspector', 'batches')).toBe(false);
    expect(PermissionService.canAccessTab('Quality Inspector', 'users')).toBe(false);
  });

  it('the cell dropdown sets None / View / Full', async () => {
    await mount();
    await createRole('Quality Inspector');
    const cell = 'Grade Recipes & Calculator: Quality Inspector';
    pick(cell, 'full');
    expect(level(cell)).toBe('full');
    pick(cell, 'view');
    expect(level(cell)).toBe('view');
    pick(cell, 'none');
    expect(level(cell)).toBe('none');
    // there is no Custom choice any more
    const options = Array.from((screen.getByLabelText(cell) as HTMLSelectElement).options).map((o) => o.value);
    expect(options).toEqual(['none', 'view', 'edit', 'full']);
  });

  it('can grant Dispatch Edit without Dispatch or Cancel', async () => {
    await mount();
    await createRole('Quality Inspector');
    pick('Dispatch Management: Quality Inspector', 'edit');
    fireEvent.click(screen.getByRole('button', { name: /save permissions/i }));
    await waitFor(() =>
      expect(tables.app_roles.find((r) => r.name === 'Quality Inspector').permissions.dispatches).toEqual(['canView', 'canCreate', 'canEdit'])
    );
    await waitFor(() => expect(PermissionService.getDispatchPermission('Quality Inspector').canEdit).toBe(true));
    expect(PermissionService.getDispatchPermission('Quality Inspector').canDispatch).toBe(false);
  });

  it('every module offers None / View / Edit / Full', async () => {
    await mount();
    await createRole('Quality Inspector');
    for (const mod of ['Enquiries', 'FG Stock & Waste', 'Customers', 'Dispatch Management']) {
      const options = Array.from((screen.getByLabelText(mod + ': Quality Inspector') as HTMLSelectElement).options).map((o) => o.value);
      expect(options).toEqual(['none', 'view', 'edit', 'full']);
    }
    // Enquiries: Edit and Full grant the same, and the chosen level stays visible
    pick('Enquiries: Quality Inspector', 'edit');
    expect(level('Enquiries: Quality Inspector')).toBe('edit');
    // FG Stock & Waste: Edit = View + Record Waste
    pick('FG Stock & Waste: Quality Inspector', 'edit');
    fireEvent.click(screen.getByRole('button', { name: /save permissions/i }));
    await waitFor(() => expect(tables.app_roles.find((r) => r.name === 'Quality Inspector').permissions['grade-stock']).toEqual(['canView', 'canRecordWaste']));
    expect(tables.app_roles.find((r) => r.name === 'Quality Inspector').permissions.enquiries).toEqual(['canView', 'canCreate', 'canEdit']);
  });

  it('shows Admin as locked with no way to edit', async () => {
    await mount();
    await openTab(/permission matrix/i);
    expect(((await screen.findByLabelText('Customers: Admin')) as HTMLSelectElement).disabled).toBe(true);
    expect(level('Customers: Admin')).toBe('full');
    const adminOptions = Array.from((screen.getByLabelText('Customers: Admin') as HTMLSelectElement).options).map((o) => o.value);
    expect(adminOptions).not.toContain('custom');
  });

  it('a built-in role starts from its real default permissions', async () => {
    await mount();
    await openTab(/permission matrix/i);
    // Sales User: customers full, dispatches view only, no batches create
    await waitFor(() => expect(level('Customers: Sales User')).toBe('full'));
    expect(level('Dispatch Management: Sales User')).toBe('view');
    expect(level('Production (Batches): Sales User')).not.toBe('full');
  });

  it('editing a built-in role is saved and the rest of its rules stay as before', async () => {
    await mount();
    await openTab(/permission matrix/i);
    await waitFor(() => expect(level('Customers: Sales User')).toBe('full'));

    pick('Customers: Sales User', 'edit'); // drops Deactivate only
    fireEvent.click(screen.getByRole('button', { name: /save permissions/i }));
    await waitFor(() => expect(tables.app_roles.find((r) => r.name === 'Sales User').permissions).not.toBeNull());
    await waitFor(() => expect(PermissionService.getCustomerPermission('Sales User').canDeactivate).toBe(false));
    // everything else about Sales User stayed as before
    expect(PermissionService.getCustomerPermission('Sales User').canCreate).toBe(true);
    expect(PermissionService.getSalesOrderPermission('Sales User').canClose).toBe(true);
  });

  it('changes several roles and saves them together; Discard drops them', async () => {
    await mount();
    await openTab(/permission matrix/i);
    await waitFor(() => expect(level('Customers: Sales User')).toBe('full'));
    pick('Customers: Sales User', 'view');
    pick('Customers: Dispatch Team', 'full');
    expect(screen.getByText(/unsaved changes in 2 roles/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^discard$/i }));
    expect(screen.getByText(/no changes to save/i)).toBeTruthy();
    expect(level('Customers: Sales User')).toBe('full');

    pick('Customers: Sales User', 'view');
    pick('Customers: Dispatch Team', 'full');
    fireEvent.click(screen.getByRole('button', { name: /save permissions/i }));
    await waitFor(() => expect(tables.app_roles.find((r) => r.name === 'Sales User').permissions.customers).toEqual(['canView']));
    await waitFor(() => expect(tables.app_roles.find((r) => r.name === 'Dispatch Team').permissions).not.toBeNull());
  });
});

describe('Users keep working', () => {
  it('the Users tab is still the first screen and shows the existing users', async () => {
    await mount();
    expect(await screen.findByText('Add User')).toBeTruthy();
    expect(await screen.findByText('Rajesh Sharma')).toBeTruthy();
  });

  it('a user can be given a custom role from the Add User form', async () => {
    await mount();
    await createRole('Quality Inspector');
    await openTab(/^users$/i);
    fireEvent.click(await screen.findByRole('button', { name: /add user/i }));
    const select = await screen.findByDisplayValue('Select Role...').catch(() => screen.getByRole('combobox', { name: /role/i }));
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.value);
    expect(options).toContain('Quality Inspector');
    expect(options).toContain('Admin');
  });
});

describe('User Management remembers its tab', () => {
  it('stays on the Permission Matrix after a page refresh', async () => {
    await mount();
    await openTab(/permission matrix/i);
    await screen.findByRole('heading', { name: /permission matrix/i });
    cleanup(); // a refresh: the screen is built again from scratch
    await mount();
    expect(await screen.findByRole('heading', { name: /permission matrix/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /permission matrix/i }).getAttribute('aria-selected')).toBe('true');
  });
});
