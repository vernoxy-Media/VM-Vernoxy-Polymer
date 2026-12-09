// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Supplier "Materials Supplied"', () => {
  it('is the materials picked on the supplier form, for each supplier separately', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    const vendor = { contactPerson: 'Ravi Shah', mobile: '9876543210' };
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'Picked Vendor', materialCategoryIds: [w.rmCat], materialIds: [w.lldpe.id] }));
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'Empty Vendor' }));

    expect(sys.erp().getSupplierMaterialsSupplied('Picked Vendor').map((m) => m.id)).toEqual([w.lldpe.id]);
    expect(sys.erp().getSupplierMaterialsSupplied('Empty Vendor')).toEqual([]);
  });
});
