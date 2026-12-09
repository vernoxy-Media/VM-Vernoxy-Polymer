// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { PermissionRegistry } from '../lib/permissionRegistry';
import { PermissionService } from '../lib/permissions';

const ok = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(true);
const fail = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(false);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Batch create / cancel check the role, not only the buttons', () => {
  it('a Sales User cannot create or cancel a batch', async () => {
    const admin = bootstrap('Admin');
    const w = await buildBrdWorld(admin);
    const base = { batchType: 'Main' as const, gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' as const };
    ok(await admin.call((c) => c.createBatch(base)));
    const batchId = admin.erp().batches[0].id;

    const sales = admin.reopenAs('Sales User');
    fail(await sales.call((c) => c.createBatch(base)));
    fail(await sales.call((c) => c.createBatchForSalesOrder(w.so.id, w.grade.id, 100, 50)));
    fail(await sales.call((c) => c.cancelBatch(batchId, 'x')));
    expect(sales.erp().batches).toHaveLength(1);
    expect(sales.erp().batches[0].status).toBe('Draft');
  });

  it('Sales Orders "Full" does not allow a batch while Production is only "View"', async () => {
    const admin = bootstrap('Admin');
    const w = await buildBrdWorld(admin);
    const sales = admin.reopenAs('Sales User');
    PermissionRegistry.setRoles([
      {
        id: 'r-sales',
        name: 'Sales User',
        isSystem: true,
        status: 'Active',
        permissions: { 'sales-orders': ['canView', 'canEdit', 'canCreateBatch'], batches: ['canView'] }
      } as any
    ]);
    expect(PermissionService.canCreateBatchFromSalesOrder('Sales User')).toBe(false);
    fail(await sales.call((c) => c.createBatchForSalesOrder(w.so.id, w.grade.id, 100, 50)));
    expect(sales.erp().batches).toHaveLength(0);
    PermissionRegistry.clear();
  });

  it('a Production Manager can create from both places and cancel', async () => {
    const admin = bootstrap('Admin');
    const w = await buildBrdWorld(admin);

    const prod = admin.reopenAs('Production Manager');
    ok(await prod.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    ok(await prod.call((c) => c.createBatchForSalesOrder(w.so.id, w.grade.id, 100, 50)));
    ok(await prod.call((c) => c.cancelBatch(prod.erp().batches[0].id, 'x')));
    expect(prod.erp().batches).toHaveLength(2);
  });
});
