import { describe, it, expect, vi, afterEach } from 'vitest';
import { bootstrap, buildBrdWorld, rm, gradeStock } from './harness';
import { PermissionService } from '../lib/permissions';
import { todayLocal, summarizeGradeLedger, isValidGstNumber } from '../lib/domainServices';

vi.mock('../services/api/usersApi', () => ({
  usersApi: {
    seedUsersIfEmpty: async () => {},
    getUsers: async () => [],
    authenticate: async () => ({ success: false }),
    createUser: async () => null
  }
}));

afterEach(() => {
  vi.useRealTimers();
});

const ok = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(true);
const fail = (r: any) => {
  expect(r?.success, JSON.stringify(r)).toBe(false);
};

describe('Sales Order <-> Batch linkage (VM-036 6.1, 6.6, 7.9)', () => {
  it('only Main batches count, status follows Planned / In Progress, cancel reverses it', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);

    // A Trial batch linked to the order is a sample: no Batch Qty, no status change
    ok(await call((c) => c.createBatch({ batchType: 'Trial', gradeId: w.grade.id, salesOrderId: w.so.id, requiredQuantity: 10, status: 'Draft' })));
    expect(erp().salesOrders[0].items[0].batchQty).toBe(0);
    expect(erp().salesOrders[0].status).toBe('Open');
    expect(erp().salesOrders[0].linkedBatches.length).toBe(1);

    // A Draft Main batch counts towards Batch Qty but does not start production
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, salesOrderId: w.so.id, requiredQuantity: 5000, status: 'Draft' })));
    expect(erp().salesOrders[0].items[0].batchQty).toBe(5000);
    expect(erp().salesOrders[0].status).toBe('Open');

    // Planning it starts production and reserves material
    const main = erp().batches.find((b) => b.batchType === 'Main')!;
    ok(await call((c) => c.planBatch(main.id)));
    expect(erp().salesOrders[0].status).toBe('In Production');
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(4450);

    // Cancelling it reverses everything
    ok(await call((c) => c.cancelBatch(main.id, 'customer changed mind')));
    expect(erp().salesOrders[0].status).toBe('Open');
    expect(erp().salesOrders[0].items[0].batchQty).toBe(0);
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(0);
    expect(erp().salesOrders[0].linkedBatches.find((l) => l.id === main.id)!.status).toBe('Cancelled');
  });

  it('batch must use a grade that is in the Sales Order, and not a cancelled order', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.createGrade({ name: 'Other Grade', categoryId: w.grCat, unitId: w.unit('KG') }));
    const other = erp().grades.find((g) => g.name === 'Other Grade')!;
    await call((c) => c.createBatch({ batchType: 'Trial', gradeId: other.id, salesOrderId: w.so.id, requiredQuantity: 1, status: 'Draft', replaceFormula: true, customRawMaterials: [{ rawMaterialId: w.lldpe.id, finalRequiredQty: 1 }] }))
      .then(fail);
    ok(await call((c) => c.cancelSalesOrder(w.so.id, 'test')));
    await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, salesOrderId: w.so.id, requiredQuantity: 100, status: 'Draft' })).then(fail);
  });

  it('a Sales Order with open batches cannot be cancelled until they are dealt with', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, salesOrderId: w.so.id, requiredQuantity: 5000, status: 'Draft' })));
    fail(await call((c) => c.cancelSalesOrder(w.so.id, 'x')));
    ok(await call((c) => c.cancelBatch(erp().batches[0].id)));
    ok(await call((c) => c.cancelSalesOrder(w.so.id, 'x')));
    expect(erp().salesOrders[0].status).toBe('Cancelled');
  });
});

describe('Trial workflow for a NEW grade (VM-036 7.5)', () => {
  it('trial without recipe -> rejected -> next trial -> accepted -> draft recipe (REC-nnn, scaled to 100)', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.createGrade({ name: 'Injection Grade - Black', categoryId: w.grCat, unitId: w.unit('KG') }));
    const g2 = erp().grades.find((g) => g.name === 'Injection Grade - Black')!;

    // T1: nothing to copy, the user enters the materials (this used to be impossible)
    ok(await call((c) =>
      c.createBatch({
        batchType: 'Trial',
        gradeId: g2.id,
        requiredQuantity: 1,
        status: 'Draft',
        replaceFormula: true,
        customRawMaterials: [
          { rawMaterialId: w.lldpe.id, finalRequiredQty: 0.9 },
          { rawMaterialId: w.master.id, finalRequiredQty: 0.05 },
          { rawMaterialId: w.caco3.id, finalRequiredQty: 0.04 },
          { rawMaterialId: w.anti.id, finalRequiredQty: 0.01 }
        ]
      })
    ));
    const t1 = erp().batches[0];
    expect(t1.trialVersion).toBe('T1');
    expect(t1.rawMaterials.length).toBe(4);
    expect(t1.recipeVersion).toBe('New formula');

    // Result cannot be entered before the trial is made (material issued)
    fail(await call((c) => c.recordTrialResult(t1.id, { trialResult: 'Rejected', testRemarks: 'x' })));
    ok(await call((c) => c.planBatch(t1.id)));
    for (const r of t1.rawMaterials) ok(await call((c) => c.issueMaterialToBatch(t1.id, r.rawMaterialId, r.finalRequiredQty)));
    expect(erp().batches[0].status).toBe('In Progress');
    expect(rm(sys, w.lldpe.id).availableStock).toBeCloseTo(5249.1, 5); // trial consumes real stock

    ok(await call((c) => c.recordTrialResult(t1.id, { trialResult: 'Rejected', testRemarks: 'whiteness is low' })));
    expect(erp().batches[0].status).toBe('Completed');
    // locked: cannot be re-entered
    fail(await call((c) => c.recordTrialResult(t1.id, { trialResult: 'Accepted', testRemarks: 'try again' })));
    // trial output is a sample, never Grade Stock
    expect(erp().gradeStockLedger.length).toBe(0);
    fail(await call((c) => c.recordProductionForBatch(t1.id, { producedQty: 1 })));

    // Recipe cannot be created from a rejected trial
    fail(await call((c) => c.createRecipeFromTrial(t1.id)));

    // T2 is copied from T1 and the user adjusts it
    ok(await call((c) => c.createNextTrial(t1.id)));
    const t2 = erp().batches[0];
    expect(t2.trialVersion).toBe('T2');
    expect(t2.rawMaterials.map((r) => r.finalRequiredQty)).toEqual([0.9, 0.05, 0.04, 0.01]);
    // A second "next trial" from T1 is refused (T2 already continues it)
    fail(await call((c) => c.createNextTrial(t1.id)));

    // change without a remark is refused, with a remark it is accepted
    const rows = (master: number, lldpe: number, remark?: string) => [
      { rawMaterialId: w.lldpe.id, finalRequiredQty: lldpe, changeRemark: remark },
      { rawMaterialId: w.master.id, finalRequiredQty: master, changeRemark: remark },
      { rawMaterialId: w.caco3.id, finalRequiredQty: 0.04 },
      { rawMaterialId: w.anti.id, finalRequiredQty: 0.01 }
    ];
    fail(await call((c) => c.updateBatch(t2.id, { requiredQuantity: 1, replaceFormula: true, customRawMaterials: rows(0.06, 0.89) })));
    ok(await call((c) => c.updateBatch(t2.id, { requiredQuantity: 1, replaceFormula: true, customRawMaterials: rows(0.06, 0.89, 'more masterbatch for whiteness') })));
    ok(await call((c) => c.planBatch(t2.id)));
    for (const r of erp().batches[0].rawMaterials) ok(await call((c) => c.issueMaterialToBatch(t2.id, r.rawMaterialId, r.finalRequiredQty)));
    ok(await call((c) => c.recordTrialResult(t2.id, { trialResult: 'Accepted', testRemarks: 'whiteness OK' })));

    // Accepted -> Draft recipe. Quantities are scaled from 1 KG to the 100 KG base batch
    ok(await call((c) => c.createRecipeFromTrial(t2.id)));
    const recipe = erp().recipes.find((r) => r.gradeId === g2.id)!;
    expect(recipe.id).toMatch(/^REC-\d{3}$/);
    expect(recipe.status).toBe('Draft');
    expect(recipe.version).toBe('V1');
    expect(recipe.baseBatchQuantity).toBe(100);
    const q = (id: string) => recipe.items.find((i) => i.rawMaterialId === id)!.quantity;
    expect([q(w.lldpe.id), q(w.master.id), q(w.caco3.id), q(w.anti.id)]).toEqual([89, 6, 4, 1]);
    expect(recipe.items.reduce((a, i) => a + i.percentageOfBatch, 0)).toBeCloseTo(100, 2);
    expect(recipe.remarks).toContain('Trial T2');
    expect(erp().batches[0].createdRecipeId).toBe(recipe.id);

    // only one recipe per trial
    fail(await call((c) => c.createRecipeFromTrial(t2.id)));
    expect(erp().recipes.filter((r) => r.gradeId === g2.id).length).toBe(1);
    // ...which the Admin activates
    ok(await call((c) => c.activateRecipe(recipe.id)));
    expect(erp().recipes.find((r) => r.id === recipe.id)!.status).toBe('Active');
    expect(erp().grades.find((g) => g.id === g2.id)!.activeRecipeVersion).toBe('V1');
  });

  it('Production Manager can save a recipe as Draft but cannot activate it; Sales User cannot complete a batch', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    const pm = sys.reopenAs('Production Manager');
    await pm.call((c) => c.createRecipe({ gradeId: w.grade.id, baseBatchQuantity: 100, baseBatchUnitId: w.unit('KG'), status: 'Active', items: [{ rawMaterialId: w.lldpe.id, quantity: 100, unitId: w.unit('KG') }] })).then(fail);
    ok(await pm.call((c) => c.createRecipe({ gradeId: w.grade.id, baseBatchQuantity: 100, baseBatchUnitId: w.unit('KG'), status: 'Draft', items: [{ rawMaterialId: w.lldpe.id, quantity: 100, unitId: w.unit('KG') }] })));
    const draft = pm.erp().recipes.find((r) => r.status === 'Draft')!;
    fail(await pm.call((c) => c.activateRecipe(draft.id)));

    // Activating a recipe retires only the ACTIVE one; other drafts are untouched
    const admin = pm.reopenAs('Admin');
    ok(await admin.call((c) => c.createRecipe({ gradeId: w.grade.id, baseBatchQuantity: 100, baseBatchUnitId: w.unit('KG'), status: 'Draft', items: [{ rawMaterialId: w.lldpe.id, quantity: 90, unitId: w.unit('KG') }] })));
    const statuses = () => admin.erp().recipes.filter((r) => r.gradeId === w.grade.id).map((r) => `${r.version}:${r.status}`).sort();
    expect(statuses()).toEqual(['V1:Active', 'V2:Draft', 'V3:Draft']);
    ok(await admin.call((c) => c.activateRecipe(admin.erp().recipes.find((r) => r.version === 'V2')!.id)));
    expect(statuses()).toEqual(['V1:Inactive', 'V2:Active', 'V3:Draft']);

    // a retired (Inactive) recipe is history and cannot be edited
    const retired = admin.erp().recipes.find((r) => r.version === 'V1')!;
    fail(await admin.call((c) => c.editRecipe(retired.id, { baseBatchQuantity: 100, baseBatchUnitId: w.unit('KG'), status: 'Draft', items: [{ rawMaterialId: w.lldpe.id, quantity: 1, unitId: w.unit('KG') }] })));
    expect(admin.erp().recipes.find((r) => r.id === retired.id)!.items[0].quantity).toBe(89);
  });
});

describe('Dispatch safety (VM-036 10.4, 10.8)', () => {
  it('two Draft dispatches cannot both be executed against the same stock', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 3500, reason: 'opening FG stock' })));
    // a big order, so that Pending Qty is not what stops the second dispatch - the stock check is
    ok(await call((c) => c.updateSalesOrder(w.so.id, { deliveryDate: '2026-11-30', items: [{ gradeId: w.grade.id, orderedQty: 10000 }] })));

    const draft = async (qty: number) =>
      call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Partial Dispatch', status: 'Draft', items: [{ gradeId: w.grade.id, dispatchQty: qty }] }));
    ok(await draft(3000));
    ok(await draft(3000)); // both pass at creation: 3,000 <= 3,500 each
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(3500); // drafts do not move stock

    const [d2, d1] = erp().dispatches; // newest first
    ok(await call((c) => c.executeDispatch(d1.id)));
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(500);
    fail(await call((c) => c.executeDispatch(d2.id))); // would have driven stock to -2,500
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(500);
    expect(erp().salesOrders[0].items[0].dispatchedQty).toBe(3000);
    expect(erp().dispatches.find((d) => d.id === d2.id)!.status).toBe('Draft');
  });

  it('a Draft cannot be executed after its Sales Order was cancelled; type is derived (Full vs Partial)', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 6000, reason: 'FG stock' }));

    // "Full" with less than the whole pending quantity is refused
    fail(await call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Full Dispatch', status: 'Draft', items: [{ gradeId: w.grade.id, dispatchQty: 4000 }] })));
    // "Partial" equal to the whole pending quantity becomes Full (BRD 10.5)
    ok(await call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Partial Dispatch', status: 'Draft', items: [{ gradeId: w.grade.id, dispatchQty: 5000 }] })));
    expect(erp().dispatches[0].dispatchType).toBe('Full Dispatch');

    ok(await call((c) => c.cancelSalesOrder(w.so.id, 'order withdrawn')));
    fail(await call((c) => c.executeDispatch(erp().dispatches[0].id)));
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(6000);
  });

  it('cancelling a dispatched record restores stock and the order, and the stock columns still reconcile', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 4000, reason: 'FG stock' }));
    ok(await call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Partial Dispatch', status: 'Dispatched', items: [{ gradeId: w.grade.id, dispatchQty: 3000 }] })));
    expect(erp().salesOrders[0].status).toBe('Partially Dispatched');

    ok(await call((c) => c.cancelDispatch(erp().dispatches[0].id, 'wrong consignment')));
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(4000);
    expect(erp().salesOrders[0].items[0].dispatchedQty).toBe(0);
    expect(erp().salesOrders[0].items[0].pendingQty).toBe(5000);
    expect(erp().salesOrders[0].status).toBe('Open');
    expect(erp().salesOrders[0].linkedDispatches.length).toBe(0);

    const sum = summarizeGradeLedger(erp().gradeStockLedger.filter((l) => l.customerName === w.customer.name));
    expect(sum.dispatched).toBe(0); // the cancelled dispatch is netted out
    expect(sum.available).toBe(4000);
    expect(sum.adjustments).toBe(4000);
  });
});

describe('Batch lifecycle rules (VM-036 7.7 - 7.11)', () => {
  it('completing releases unused reservation; guards on status, production and role', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, customerId: w.customer.id, requiredQuantity: 5000, status: 'Draft' })));
    const id = erp().batches[0].id;

    fail(await call((c) => c.completeBatch(id))); // Draft
    fail(await call((c) => c.issueMaterialToBatch(id, w.lldpe.id, 10))); // Draft: no issue
    ok(await call((c) => c.planBatch(id)));
    fail(await call((c) => c.recordProductionForBatch(id, { producedQty: 100 }))); // nothing issued yet
    fail(await call((c) => c.issueMaterialToBatch(id, w.lldpe.id, 5000))); // more than balance to issue (4,450)

    // issue only half of LLDPE and nothing else
    ok(await call((c) => c.issueMaterialToBatch(id, w.lldpe.id, 2000)));
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(2450);
    fail(await call((c) => c.completeBatch(id))); // nothing produced yet
    ok(await call((c) => c.recordProductionForBatch(id, { producedQty: 2000 })));

    const sales = sys.reopenAs('Sales User');
    fail(await sales.call((c) => c.completeBatch(id))); // role not allowed
    const admin = sales.reopenAs('Admin');
    ok(await admin.call((c) => c.completeBatch(id)));
    // every reserved-but-unused quantity is released
    for (const m of [w.lldpe, w.master, w.caco3, w.anti]) {
      expect(admin.erp().rawMaterials.find((x) => x.id === m.id)!.reservedQty).toBe(0);
    }
    // a finished batch takes no more material or production
    fail(await admin.call((c) => c.issueMaterialToBatch(id, w.lldpe.id, 1)));
    fail(await admin.call((c) => c.recordProductionForBatch(id, { producedQty: 1 })));
  });

  it('editing a Planned batch rescales the formula and keeps reservations in step', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 5000, status: 'Planned' })));
    const id = erp().batches[0].id;
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(4450);

    ok(await call((c) => c.updateBatch(id, { requiredQuantity: 2000 })));
    const b = erp().batches[0];
    expect(b.requiredQuantity).toBe(2000);
    expect(b.rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.finalRequiredQty).toBe(1780);
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(1780);
    expect(rm(sys, w.master.id).reservedQty).toBe(120);

    // cannot be raised above what stock can cover
    fail(await call((c) => c.updateBatch(id, { requiredQuantity: 50000 })));
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(1780);
  });

  it('a batch for a planned shortage is refused, a Draft is allowed', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    fail(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100000, status: 'Planned' })));
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100000, status: 'Draft' })));
    expect(erp().batches[0].rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.result).toMatch(/^Short by/);
    fail(await call((c) => c.planBatch(erp().batches[0].id)));
  });
});

describe('Customer, receipts, sales orders, waste', () => {
  it('Supplier management: unique code/name, deactivation blocked if default supplier to active raw material', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);

    // Create supplier
    const supRes = await call((c) =>
      c.createSupplier({
        name: 'Reliance Petrochem Ltd',
        contactPerson: 'Mr. Varma',
        mobile: '9820011223',
        status: 'Active'
      })
    );
    ok(supRes);
    const createdSup = erp().suppliers.find((s) => s.name === 'Reliance Petrochem Ltd')!;
    expect(createdSup.code).toMatch(/^SUP-\d{3}$/);

    // Duplicate name is blocked
    fail(
      await call((c) =>
        c.createSupplier({
          name: 'Reliance Petrochem Ltd',
          contactPerson: 'Another Person',
          mobile: '9820011224'
        })
      )
    );

    // Assign supplier as defaultSupplier on active raw material w.lldpe
    await call((c) =>
      c.updateRawMaterial(w.lldpe.id, {
        name: w.lldpe.name,
        categoryId: w.lldpe.categoryId,
        unitId: w.lldpe.unitId,
        reorderLevel: w.lldpe.reorderLevel,
        defaultSupplier: createdSup.name
      })
    );

    // Deactivation is blocked because supplier is default supplier of an active raw material (VM-036 Doc 2, Section 2.5)
    fail(await call((c) => c.toggleSupplierStatus(createdSup.id)));
    fail(
      await call((c) =>
        c.updateSupplier(createdSup.id, {
          name: createdSup.name,
          contactPerson: createdSup.contactPerson,
          mobile: createdSup.mobile,
          status: 'Inactive'
        })
      )
    );
    expect(erp().suppliers.find((s) => s.id === createdSup.id)!.status).toBe('Active');

    // Change raw material default supplier away
    await call((c) =>
      c.updateRawMaterial(w.lldpe.id, {
        name: w.lldpe.name,
        categoryId: w.lldpe.categoryId,
        unitId: w.lldpe.unitId,
        reorderLevel: w.lldpe.reorderLevel,
        defaultSupplier: 'Other Supplier'
      })
    );

    // Now deactivation succeeds
    ok(await call((c) => c.toggleSupplierStatus(createdSup.id)));
    expect(erp().suppliers.find((s) => s.id === createdSup.id)!.status).toBe('Inactive');

    // Reactivation succeeds
    ok(await call((c) => c.toggleSupplierStatus(createdSup.id)));
    expect(erp().suppliers.find((s) => s.id === createdSup.id)!.status).toBe('Active');
  });

  it('renaming a customer carries Grade Stock with it; deactivation is blocked while stock/orders exist', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 100, reason: 'stock' }));

    // open Sales Order + stock: deactivation is blocked on BOTH paths
    fail(await call((c) => c.toggleCustomerStatus(w.customer.id)));
    fail(await call((c) => c.updateCustomer(w.customer.id, { name: w.customer.name, contactPerson: 'A', mobile: '9876543210', billingAddress: 'x', status: 'Inactive' })));
    expect(erp().customers[0].status).toBe('Active');

    ok(await call((c) => c.updateCustomer(w.customer.id, { name: 'ABC Packaging Industries', contactPerson: 'A', mobile: '9876543210', billingAddress: 'x' })));
    expect(gradeStock(sys, w.grade.id, 'ABC Packaging Industries')).toBe(100);
    expect(gradeStock(sys, w.grade.id, 'ABC Packaging Pvt. Ltd.')).toBe(0);
    expect(erp().salesOrders[0].customerName).toBe('ABC Packaging Industries');
    // the reserved word cannot be used as a name
    fail(await call((c) => c.updateCustomer(w.customer.id, { name: 'General Stock', contactPerson: 'A', mobile: '9876543210', billingAddress: 'x' })));
  });

  it('approved receipt cancel: Admin only, blocked when material was consumed', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-1', status: 'Approved', items: [{ rawMaterialId: w.anti.id, receivedQty: 50, rejectedQty: 0 }] })));
    expect(rm(sys, w.anti.id).availableStock).toBe(200);
    // a draft changes nothing
    ok(await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-2', status: 'Draft', items: [{ rawMaterialId: w.anti.id, receivedQty: 10, rejectedQty: 0 }] })));
    expect(rm(sys, w.anti.id).availableStock).toBe(200);
    // rejected > received is refused; future date is refused
    fail(await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-3', items: [{ rawMaterialId: w.anti.id, receivedQty: 5, rejectedQty: 6 }] })));
    fail(await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-4', receiptDate: '2030-01-01', items: [{ rawMaterialId: w.anti.id, receivedQty: 5 }] })));

    // consume most of it by a stock adjustment, then the cancel would go negative
    ok(await call((c) => c.recordStockAdjustment({ rawMaterialId: w.anti.id, adjustmentDelta: -190, reason: 'consumed' })));
    const approved = erp().rawMaterialReceipts.find((r) => r.status === 'Approved')!;
    fail(await call((c) => c.cancelRawMaterialReceipt(approved.id, 'wrong')));
    expect(rm(sys, w.anti.id).availableStock).toBe(10);

    const store = sys.reopenAs('Purchase / Store User');
    ok(await store.call((c) => c.recordStockAdjustment({ rawMaterialId: w.anti.id, adjustmentDelta: 200, reason: 'recount' })));
    fail(await store.call((c) => c.cancelRawMaterialReceipt(approved.id, 'wrong'))); // not Admin
    const admin = store.reopenAs('Admin');
    fail(await admin.call((c) => c.cancelRawMaterialReceipt(approved.id, ''))); // reason mandatory
    ok(await admin.call((c) => c.cancelRawMaterialReceipt(approved.id, 'wrong supplier')));
    expect(admin.erp().rawMaterials.find((m) => m.id === w.anti.id)!.availableStock).toBe(160);
  });

  it('receipt unit conversion: 2 MT received -> 2,000 KG approved', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-1', status: 'Approved', items: [{ rawMaterialId: w.caco3.id, unitId: w.unit('MT'), receivedQty: 2, rejectedQty: 0.1 }] })));
    expect(erp().rawMaterialReceipts[0].items[0].approvedQty).toBe(1900);
    expect(rm(sys, w.caco3.id).availableStock).toBe(5400);
  });

  it('Sales Order edits: cannot drop a dispatched line; ordering exactly the dispatched qty completes it', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.createGrade({ name: 'Second Grade', categoryId: w.grCat, unitId: w.unit('KG') }));
    const g2 = erp().grades.find((g) => g.name === 'Second Grade')!;
    ok(await call((c) => c.updateSalesOrder(w.so.id, { deliveryDate: '2026-11-30', items: [{ gradeId: w.grade.id, orderedQty: 5000 }, { gradeId: g2.id, orderedQty: 100 }] })));
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 1000, reason: 'stock' }));
    ok(await call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Partial Dispatch', status: 'Dispatched', items: [{ gradeId: w.grade.id, dispatchQty: 1000 }] })));

    // drop the dispatched line: refused
    fail(await call((c) => c.updateSalesOrder(w.so.id, { deliveryDate: '2026-11-30', items: [{ gradeId: g2.id, orderedQty: 100 }] })));
    // reduce below dispatched: refused
    fail(await call((c) => c.updateSalesOrder(w.so.id, { deliveryDate: '2026-11-30', items: [{ gradeId: w.grade.id, orderedQty: 900 }, { gradeId: g2.id, orderedQty: 100 }] })));
    // drop the untouched second line and order exactly what was dispatched: now complete
    ok(await call((c) => c.updateSalesOrder(w.so.id, { deliveryDate: '2026-11-30', items: [{ gradeId: w.grade.id, orderedQty: 1000 }] })));
    expect(erp().salesOrders[0].status).toBe('Completed');
  });

  it('a Sales Order can only come from a Won enquiry; reserved Lost Reason rule', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createEnquiry({ customerId: w.customer.id, items: [{ gradeId: w.grade.id, requiredQuantity: 100 }] })));
    const enq = erp().enquiries[0];
    fail(await call((c) => c.convertEnquiryToSalesOrder(enq.id)));
    fail(await call((c) => c.createSalesOrder({ customerId: w.customer.id, enquiryId: enq.id, deliveryDate: '2026-12-01', items: [{ gradeId: w.grade.id, orderedQty: 100 }] })));
    fail(await call((c) => c.changeEnquiryStage(enq.id, 'Lost')));
    fail(await call((c) => c.updateEnquiry(enq.id, { stage: 'Lost' })));
    ok(await call((c) => c.changeEnquiryStage(enq.id, 'Won', 'confirmed')));
    ok(await call((c) => c.convertEnquiryToSalesOrder(enq.id)));
    // closed enquiry: only remarks can change
    ok(await call((c) => c.updateEnquiry(enq.id, { remarks: 'note', followUpDate: '2030-01-01' })));
    expect(erp().enquiries[0].followUpDate).toBeUndefined();
    expect(erp().enquiries[0].remarks).toBe('note');
    // only Won/Lost enquiries can be re-opened
    ok(await call((c) => c.reopenEnquiry(enq.id)));
    fail(await call((c) => c.reopenEnquiry(enq.id)));
  });

  it('Production Waste needs a batch of the grade; Production Manager cannot adjust Grade Stock', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: 'General Stock', adjustmentDelta: 100, reason: 's' }));
    fail(await call((c) => c.recordGradeWaste({ wasteType: 'Production Waste', gradeId: w.grade.id, customerName: 'General Stock', wasteQuantity: 1, wasteReason: 'Damaged in Storage' })));
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    ok(await call((c) => c.recordGradeWaste({ wasteType: 'Production Waste', gradeId: w.grade.id, customerName: 'General Stock', batchNo: erp().batches[0].batchNo, wasteQuantity: 1, wasteReason: 'Damaged in Storage' })));
    expect(gradeStock(sys, w.grade.id, 'General Stock')).toBe(100); // production waste never touches stock
    // "Other" requires remarks
    fail(await call((c) => c.recordGradeWaste({ wasteType: 'Stock Waste', gradeId: w.grade.id, customerName: 'General Stock', wasteQuantity: 1, wasteReason: 'Other' })));

    const pm = sys.reopenAs('Production Manager');
    ok(await pm.call((c) => c.recordGradeWaste({ wasteType: 'Stock Waste', gradeId: w.grade.id, customerName: 'General Stock', wasteQuantity: 5, wasteReason: 'Damaged in Storage' })));
    fail(await pm.call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: 'General Stock', adjustmentDelta: 50, reason: 'x' })));
    expect(gradeStock(pm, w.grade.id, 'General Stock')).toBe(95);
  });
});

describe('Permissions match the BRD role tables (Doc 2, 1.5) and Admin-only masters', () => {
  const R = PermissionService;
  it('role matrix', () => {
    // Customer / Enquiry / Sales Order
    expect(R.getSupplierPermission('Admin').canCreate).toBe(true);
    expect(R.getSupplierPermission('Purchase / Store User').canCreate).toBe(true);
    expect(R.getSupplierPermission('Production Manager').canView).toBe(true);
    expect(R.getSupplierPermission('Production Manager').canCreate).toBe(false);
    expect(R.getSupplierPermission('Sales User').canView).toBe(false);
    expect(R.getSupplierPermission('Dispatch Team').canView).toBe(false);
    expect(R.getCustomerPermission('Purchase / Store User').canView).toBe(false);
    expect(R.getEnquiryPermission('Purchase / Store User').canView).toBe(false);
    expect(R.getEnquiryPermission('Dispatch Team').canView).toBe(false);
    expect(R.getSalesOrderPermission('Purchase / Store User').canView).toBe(false);
    expect(R.getCustomerPermission('Dispatch Team').canView).toBe(true);
    expect(R.getSalesOrderPermission('Dispatch Team').canView).toBe(true);
    expect(R.getCustomerPermission('Sales User').canCreate).toBe(true);
    expect(R.getCustomerPermission('Production Manager').canEdit).toBe(false);
    // Production
    expect(R.getBatchPermission('Purchase / Store User').canIssueMaterial).toBe(true);
    expect(R.getBatchPermission('Purchase / Store User').canCreate).toBe(false);
    expect(R.getBatchPermission('Sales User').canIssueMaterial).toBe(false);
    expect(R.getStockPermission('Production Manager').canRecordWaste).toBe(true);
    expect(R.getStockPermission('Production Manager').canAdjustStock).toBe(false);
    expect(R.getStockPermission('Admin').canAdjustStock).toBe(true);
    // Dispatch
    expect(R.getDispatchPermission('Purchase / Store User').canView).toBe(false);
    expect(R.getDispatchPermission('Production Manager').canDispatch).toBe(false);
    expect(R.getDispatchPermission('Dispatch Team').canCreate).toBe(true);
    // Recipes: Admin activates
    expect(R.getRecipePermission('Production Manager').canCreate).toBe(true);
    expect(R.getRecipePermission('Production Manager').canActivateRecipe).toBe(false);
    expect(R.getRecipePermission('Admin').canActivateRecipe).toBe(true);
  });
  it('route guard: hidden screens cannot be opened by URL', () => {
    expect(R.canAccessTab('Sales User', 'suppliers')).toBe(false);
    expect(R.canAccessTab('Dispatch Team', 'suppliers')).toBe(false);
    expect(R.canAccessTab('Purchase / Store User', 'suppliers')).toBe(true);
    expect(R.canAccessTab('Production Manager', 'suppliers')).toBe(true);
    expect(R.canAccessTab('Admin', 'suppliers')).toBe(true);
    expect(R.canAccessTab('Purchase / Store User', 'customers')).toBe(false);
    expect(R.canAccessTab('Sales User', 'rm-receipts')).toBe(false);
    expect(R.canAccessTab('Sales User', 'units')).toBe(false);
    expect(R.canAccessTab('Production Manager', 'audit-trail')).toBe(false);
    expect(R.canAccessTab('Admin', 'units')).toBe(true);
    expect(R.canAccessTab('Dispatch Team', 'dispatches')).toBe(true);
    expect(R.canAccessTab('Dispatch Team', 'nonsense')).toBe(false);
    for (const role of ['Admin', 'Sales User', 'Dispatch Team', 'Production Manager', 'Purchase / Store User'] as const) {
      expect(R.canAccessTab(role, 'dashboard')).toBe(true);
    }
  });
  it('only the Admin can flush all data', async () => {
    const sys = bootstrap('Admin');
    await buildBrdWorld(sys);
    const sales = sys.reopenAs('Sales User');
    await sales.call((c) => c.flushAllTestData());
    expect(sales.erp().rawMaterials.length).toBe(4); // untouched
  });
});

describe('Dates and formats', () => {
  it('todayLocal follows the user time zone (India, 01:30 IST is still the 21st, not the 20th)', async () => {
    process.env.TZ = 'Asia/Kolkata';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-20T20:00:00Z')); // = 21-Oct-2026 01:30 IST
    expect(new Date().toISOString().split('T')[0]).toBe('2026-10-20'); // what the app used to use
    expect(todayLocal()).toBe('2026-10-21');
  });
  it('a receipt dated today (IST early morning) is accepted, tomorrow is not', async () => {
    process.env.TZ = 'Asia/Kolkata';
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    vi.setSystemTime(new Date('2026-10-20T20:00:00Z')); // 21-Oct 01:30 IST
    ok(await sys.call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-1', receiptDate: '2026-10-21', status: 'Approved', items: [{ rawMaterialId: w.anti.id, receivedQty: 1 }] })));
    fail(await sys.call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-2', receiptDate: '2026-10-22', items: [{ rawMaterialId: w.anti.id, receivedQty: 1 }] })));
  });
  it('GST must be a real GSTIN', () => {
    expect(isValidGstNumber('24AAACP1234A1Z5')).toBe(true);
    expect(isValidGstNumber('24aaacp1234a1z5')).toBe(true);
    expect(isValidGstNumber('123456789012345')).toBe(false); // 15 chars but not GSTIN
    expect(isValidGstNumber('24AAACP1234A1X5')).toBe(false); // 14th char must be Z
    expect(isValidGstNumber('24AAACP1234A1Z')).toBe(false);
  });
});
