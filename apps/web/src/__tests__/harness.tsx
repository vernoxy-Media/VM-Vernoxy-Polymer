import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { vi } from 'vitest';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider, useErp } from '../context/ErpContext';
import { StorageService } from '../lib/storage';
import { UserRole } from '../types';

/**
 * Drives the REAL providers. Time is faked (Date only) because many ids are Date.now() based, so
 * tick() moves the clock forward between actions.
 */
export const tick = (ms = 7) => vi.setSystemTime(new Date(Date.now() + ms));

export function bootstrap(role: UserRole = 'Admin', opts: { keepData?: boolean } = {}) {
  if (!opts.keepData) {
    localStorage.clear();
    StorageService.flushAllData(); // start from an empty system (no demo data)
  }
  StorageService.saveSessionUser({
    id: 'u-test',
    name: `Test ${role}`,
    email: 'test@example.com',
    role,
    avatar: 'TT'
  } as any);

  if (!opts.keepData) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-21T10:00:00'));
  }

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ToastProvider>
      <AuthProvider>
        <ErpProvider>{children}</ErpProvider>
      </AuthProvider>
    </ToastProvider>
  );
  const hook = renderHook(() => useErp(), { wrapper });
  const erp = () => hook.result.current;

  /** Runs one context action inside act() and returns its result. */
  async function call<T>(fn: (c: ReturnType<typeof erp>) => T): Promise<T> {
    let out!: T;
    await act(async () => {
      out = fn(erp());
    });
    tick();
    return out;
  }

  /** Same saved data, different logged-in role (permissions are enforced per role). */
  const reopenAs = (newRole: UserRole) => {
    hook.unmount();
    return bootstrap(newRole, { keepData: true });
  };

  return { hook, erp, call, reopenAs };
}

export type Sys = ReturnType<typeof bootstrap>;

/**
 * Builds the master data of the BRD example (VM-036 doc 2, Chapter 11.3):
 * LLDPE 5,250 KG, Masterbatch 650, CaCO3 3,500, AntiBlock 150, Film Grade - White, recipe V2 89/6/4/1 per 100 KG,
 * customer ABC Packaging, Sales Order SO-001 for 5,000 KG.
 */
export async function buildBrdWorld(sys: Sys, opts: { masterbatchInGrams?: boolean } = {}) {
  const { call, erp } = sys;
  await call((c) => c.saveUnit({ name: 'Kilogram', shortCode: 'KG', family: 'Weight', factorToBase: 1 }));
  await call((c) => c.saveUnit({ name: 'Metric Tonne', shortCode: 'MT', family: 'Weight', factorToBase: 1000 }));
  await call((c) => c.saveUnit({ name: 'Gram', shortCode: 'G', family: 'Weight', factorToBase: 0.001 }));
  const unit = (code: string) => erp().units.find((u) => u.shortCode === code)!.id;

  await call((c) => c.saveRmCategory({ name: 'Polymer' }));
  await call((c) => c.saveGradeCategory({ name: 'Polymer' }));
  await call((c) => c.saveWasteReason({ reasonName: 'Spillage / Loss in Process' }));
  await call((c) => c.saveWasteReason({ reasonName: 'Damaged in Storage' }));
  const rmCat = erp().rmCategories[0].id;
  const grCat = erp().gradeCategories[0].id;

  const mk = async (name: string, opening: number, reorder = 100) => {
    await call((c) =>
      c.createRawMaterial({ name, categoryId: rmCat, unitId: unit('KG'), reorderLevel: reorder, openingStock: opening })
    );
    return erp().rawMaterials.find((m) => m.name === name)!;
  };
  const lldpe = await mk('LLDPE Granules', 5250, 1000);
  const master = await mk('Masterbatch White', 650, 100);
  const caco3 = await mk('Calcium Carbonate', 3500, 100);
  const anti = await mk('Anti Block Agent', 150, 20);

  await call((c) =>
    c.createGrade({ name: 'Film Grade - White', categoryId: grCat, unitId: unit('KG'), reorderLevel: 500 })
  );
  const grade = erp().grades[0];

  const items = [
    { rawMaterialId: lldpe.id, quantity: 89, unitId: unit('KG') },
    opts.masterbatchInGrams
      ? { rawMaterialId: master.id, quantity: 6000, unitId: unit('G') } // 6,000 g = 6 KG per 100 KG
      : { rawMaterialId: master.id, quantity: 6, unitId: unit('KG') },
    { rawMaterialId: caco3.id, quantity: 4, unitId: unit('KG') },
    { rawMaterialId: anti.id, quantity: 1, unitId: unit('KG') }
  ];
  const rec = await call((c) =>
    c.createRecipe({ gradeId: grade.id, baseBatchQuantity: 100, baseBatchUnitId: unit('KG'), status: 'Active', items })
  );
  if (!(rec as any).success) throw new Error('recipe creation failed: ' + JSON.stringify(rec));

  await call((c) =>
    c.createCustomer({
      name: 'ABC Packaging Pvt. Ltd.',
      contactPerson: 'A. Shah',
      mobile: '9876543210',
      billingAddress: 'Ahmedabad'
    })
  );
  const customer = erp().customers[0];

  const delivery = '2026-11-30';
  const so = await call((c) =>
    c.createSalesOrder({
      customerId: customer.id,
      deliveryDate: delivery,
      items: [{ gradeId: grade.id, orderedQty: 5000 }]
    })
  );
  if (!(so as any).success) throw new Error('SO creation failed: ' + JSON.stringify(so));

  return { unit, rmCat, grCat, lldpe, master, caco3, anti, grade, customer, so: erp().salesOrders[0] };
}

export const rm = (sys: Sys, id: string) => sys.erp().rawMaterials.find((m) => m.id === id)!;
export const gradeStock = (sys: Sys, gradeId: string, customerName: string) =>
  sys.erp().gradeStockLedger.find((l) => l.gradeId === gradeId && l.customerName === customerName)?.balanceAfter ?? 0;
